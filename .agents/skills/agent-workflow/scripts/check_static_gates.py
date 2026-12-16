#!/usr/bin/env python3
"""mjqlk Tier-1 Offline Static Gate Runner.

Checks:
1. ES module syntax (`node --check`) for all `src/**/*.js`.
2. Static relative import resolution, cycle detection, and unidirectional DAG boundaries.
3. Single-Source-of-Truth (`src/data/registries.js`) consumer coverage.
4. Zero orphan `.js` modules under `src/` unreachable from `src/main.js`.
5. Markdown relative file link integrity across `AGENTS.md`, `README.md`, `.agents/`, and active `docs/`.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SRC_DIR = ROOT / "src"

ALLOWED_DEPS = {
    "data": set(),
    "core": {"data", "core"},
    "render": {"data", "core", "render"},
    "ui": {"data", "core", "ui"},
    "main": {"data", "core", "render", "ui", "main"},
}

IMPORT_RE = re.compile(
    r"""(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]""",
    re.MULTILINE,
)
MD_LINK_RE = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
FENCED_CODE_RE = re.compile(r"```.*?```", re.DOTALL)


def layer_of(rel_path: Path) -> str:
    parts = rel_path.parts
    if len(parts) == 2 and parts[0] == "src" and parts[1] == "main.js":
        return "main"
    if len(parts) >= 2 and parts[0] == "src":
        return parts[1]
    return "unknown"


def check_js_syntax(js_files: list[Path]) -> list[str]:
    errors: list[str] = []
    for path in js_files:
        try:
            proc = subprocess.run(
                ["node", "--check", str(path)],
                cwd=ROOT,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=15,
            )
            if proc.returncode != 0:
                msg = (proc.stderr or proc.stdout).strip()
                errors.append(f"[Syntax] {path.relative_to(ROOT)}: {msg}")
        except (OSError, subprocess.TimeoutExpired) as exc:
            errors.append(f"[Syntax] {path.relative_to(ROOT)} failed: {exc}")
    return errors


def check_dag_and_orphans(js_files: list[Path]) -> list[str]:
    if not js_files:
        return []
    errors: list[str] = []
    entry = SRC_DIR / "main.js"
    if not entry.exists():
        errors.append("[DAG] Missing entry point src/main.js")
        return errors

    graph: dict[Path, list[Path]] = {f: [] for f in js_files}
    for f in js_files:
        src_layer = layer_of(f.relative_to(ROOT))
        if src_layer not in ALLOWED_DEPS:
            errors.append(f"[DAG] Unknown layer for {f.relative_to(ROOT)}")
            continue
        text = f.read_text(encoding="utf-8", errors="replace")
        for match in IMPORT_RE.finditer(text):
            spec = match.group(1)
            target = (f.parent / spec).resolve()
            if not target.exists():
                errors.append(f"[Import] Unresolved import '{spec}' in {f.relative_to(ROOT)}")
                continue
            graph[f].append(target)
            dst_layer = layer_of(target.relative_to(ROOT))
            if dst_layer not in ALLOWED_DEPS[src_layer]:
                errors.append(
                    f"[DAG] Layer violation: {f.relative_to(ROOT)} ({src_layer}) "
                    f"must not import {target.relative_to(ROOT)} ({dst_layer})"
                )

    visiting: set[Path] = set()
    visited: set[Path] = set()

    def dfs(node: Path, stack: list[Path]) -> None:
        visiting.add(node)
        for nxt in graph.get(node, []):
            if nxt in visiting:
                cycle = " -> ".join(str(p.relative_to(ROOT)) for p in [*stack, nxt])
                errors.append(f"[Cycle] Circular dependency: {cycle}")
            elif nxt not in visited:
                dfs(nxt, [*stack, nxt])
        visiting.remove(node)
        visited.add(node)

    dfs(entry, [entry])

    for f in js_files:
        if f not in visited:
            errors.append(f"[Orphan] {f.relative_to(ROOT)} is not reachable from src/main.js")

    return errors


def check_ssot_registries(js_files: list[Path]) -> list[str]:
    reg_file = SRC_DIR / "data" / "registries.js"
    if not js_files or not reg_file.exists():
        return []
    errors: list[str] = []
    probe = (
        "import * as r from './src/data/registries.js';"
        "console.log(JSON.stringify({"
        "vehicles:(r.VEHICLES||[]).map(x=>x.id),"
        "characters:(r.CHARACTERS||[]).map(x=>x.id),"
        "tracks:(r.TRACKS||[]).map(x=>x.id),"
        "mods:(r.MOD_MODULES||[]).map(x=>x.id)"
        "}));"
    )
    try:
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", probe],
            cwd=ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        if proc.returncode != 0:
            errors.append(f"[SSOT] Failed reading src/data/registries.js: {proc.stderr.strip()}")
            return errors
        data = json.loads(proc.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        errors.append(f"[SSOT] Registry probe failed: {exc}")
        return errors

    def verify_tokens(ids: list[str], consumer_rel: str, label: str) -> None:
        p = ROOT / consumer_rel
        if not p.exists():
            errors.append(f"[SSOT] Missing consumer {consumer_rel} for {label}")
            return
        body = p.read_text(encoding="utf-8", errors="replace")
        for item_id in ids:
            if not re.search(rf"""['"`]{re.escape(item_id)}['"`]""", body):
                errors.append(
                    f"[SSOT] {label} id '{item_id}' defined in registries.js is not referenced in {consumer_rel}"
                )

    verify_tokens(data.get("vehicles", []), "src/render/vehicleBuilder.js", "VEHICLES")
    verify_tokens(data.get("characters", []), "src/render/characterBuilder.js", "CHARACTERS")
    verify_tokens(data.get("tracks", []), "src/render/worldBuilder.js", "TRACKS")

    save_file = ROOT / "src/core/saveState.js"
    if not save_file.exists():
        errors.append("[SSOT] Missing src/core/saveState.js for MOD_MODULES")
    else:
        save_body = save_file.read_text(encoding="utf-8", errors="replace")
        if "MOD_MODULES" not in save_body:
            errors.append("[SSOT] saveState.js must consume MOD_MODULES dynamically from registries.js")

    return errors


def check_markdown_links() -> list[str]:
    errors: list[str] = []
    md_files: list[Path] = []
    for name in ("AGENTS.md", "README.md"):
        candidate = ROOT / name
        if candidate.exists():
            md_files.append(candidate)
    skills_dir = ROOT / ".agents" / "skills"
    if skills_dir.exists():
        for md in sorted(skills_dir.rglob("*.md")):
            if "templates" in md.parts:
                continue
            md_files.append(md)
    docs_dir = ROOT / "docs"
    if docs_dir.exists():
        for md in sorted(docs_dir.rglob("*.md")):
            if "已归档" in md.parts:
                continue
            md_files.append(md)

    for md in md_files:
        raw = md.read_text(encoding="utf-8", errors="replace")
        stripped = FENCED_CODE_RE.sub("", raw)
        for match in MD_LINK_RE.finditer(stripped):
            href = match.group(1).strip()
            if (
                not href
                or href.startswith(("http://", "https://", "mailto:", "file://", "#"))
            ):
                continue
            rel_part = href.split("#", 1)[0]
            if not rel_part:
                continue
            target = (md.parent / rel_part).resolve()
            if not target.exists():
                errors.append(f"[MD Link] Broken link '{href}' in {md.relative_to(ROOT)}")
    return errors


def main() -> int:
    js_files = sorted(SRC_DIR.rglob("*.js")) if SRC_DIR.exists() else []
    errors: list[str] = []
    errors.extend(check_js_syntax(js_files))
    errors.extend(check_dag_and_orphans(js_files))
    errors.extend(check_ssot_registries(js_files))
    errors.extend(check_markdown_links())

    print(f"[Gate] Checked JS files: {len(js_files)}")
    if errors:
        print(f"[Gate] FAILED ({len(errors)} issue(s)):")
        for err in errors:
            print("  -", err)
        return 1
    print("[Gate] PASSED (0 errors across syntax, DAG, SSOT, orphans, and markdown links)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
