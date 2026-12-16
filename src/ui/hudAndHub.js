import {
  VEHICLES,
  CHARACTERS,
  TRACKS,
  MOD_MODULES,
  MISSIONS,
  getById
} from "../data/registries.js";
import {
  computeLevel,
  computeEffectiveStats,
  getMissionProgress
} from "../core/saveState.js";

function hexColor(num) {
  return `#${(num >>> 0).toString(16).padStart(6, "0")}`;
}

function buildTrackMiniSvg(points = []) {
  if (!points.length) return "";
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  const w = 120, h = 40, pad = 6;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) * 0.5;
  const oz = (h - spanZ * scale) * 0.5;
  const mapped = points.map(pt => [
    Number((ox + (pt.x - minX) * scale).toFixed(1)),
    Number((oz + (pt.z - minZ) * scale).toFixed(1))
  ]);
  const ptsStr = mapped.map(p => `${p[0]},${p[1]}`).join(" ");
  const [sx, sy] = mapped[0];
  return `
    <svg class="track-mini-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <polygon points="${ptsStr}" fill="none" stroke="#2c3545" stroke-width="5" stroke-linejoin="round"/>
      <polygon points="${ptsStr}" fill="none" stroke="#f2ff02" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="${sx}" cy="${sy}" r="3" fill="#ff2e43" stroke="#050608" stroke-width="1"/>
    </svg>`;
}

function computePerfMetrics(eff) {
  const topSpeed = eff.topSpeed;
  const accel = eff.accel;
  const drift = eff.driftChargeRate;
  const nitro = eff.boostCapAdd * eff.nitroPowerMult;
  const grip = eff.handling * eff.grip;
  const pr = Math.round(topSpeed * 1.15 + accel * 1.1 + drift * 38 + nitro * 1.2 + grip * 34);
  let grade = "C";
  let gradeClass = "grade-c";
  if (pr >= 390) { grade = "S+"; gradeClass = "grade-sp"; }
  else if (pr >= 340) { grade = "S"; gradeClass = "grade-s"; }
  else if (pr >= 295) { grade = "A"; gradeClass = "grade-a"; }
  else if (pr >= 255) { grade = "B"; gradeClass = "grade-b"; }
  return { topSpeed, accel, drift, nitro, grip, pr, grade, gradeClass };
}

function buildRadarSvg(baseMetrics, activeMetrics, previewMetrics = null) {
  const cx = 46, cy = 40, r = 31;
  const ratios = m => [
    Math.min(1, Math.max(0.15, m.topSpeed / 155)),
    Math.min(1, Math.max(0.15, m.accel / 118)),
    Math.min(1, Math.max(0.15, m.drift / 2.25)),
    Math.min(1, Math.max(0.15, m.nitro / 62)),
    Math.min(1, Math.max(0.15, m.grip / 2.25))
  ];
  const poly = vals => vals.map((v, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    return `${(cx + Math.cos(ang) * r * v).toFixed(1)},${(cy + Math.sin(ang) * r * v).toFixed(1)}`;
  }).join(" ");

  const outerRing = poly([1, 1, 1, 1, 1]);
  const midRing = poly([0.55, 0.55, 0.55, 0.55, 0.55]);
  const axisLines = [0, 1, 2, 3, 4].map(i => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(ang) * r).toFixed(1)}" y2="${(cy + Math.sin(ang) * r).toFixed(1)}" stroke="#26303e" stroke-width="1"/>`;
  }).join("");
  const previewPoly = previewMetrics
    ? `<polygon points="${poly(ratios(previewMetrics))}" fill="rgba(56,242,120,0.18)" stroke="#38f278" stroke-width="1.6" stroke-dasharray="3 2"/>`
    : "";

  return `
    <svg class="spec-radar-svg" viewBox="0 0 92 80" aria-hidden="true">
      <polygon points="${outerRing}" fill="none" stroke="#2c3747" stroke-width="1.2"/>
      <polygon points="${midRing}" fill="none" stroke="#202834" stroke-width="1"/>
      ${axisLines}
      <polygon points="${poly(ratios(activeMetrics))}" fill="rgba(0,229,255,0.22)" stroke="#00e5ff" stroke-width="1.5"/>
      <polygon points="${poly(ratios(baseMetrics))}" fill="rgba(242,255,2,0.26)" stroke="#f2ff02" stroke-width="1.6"/>
      ${previewPoly}
    </svg>`;
}

const SUB_TITLES = {
  garage: "车库与性能改装",
  chars: "车手档案",
  missions: "成长任务",
  tracks: "选择赛道出发"
};

export class HudAndHubController {
  constructor(callbacks) {
    this.cb = callbacks;
    this.activeTab = "garage";
    this.garageSubTab = "vehicles";
    this.menuLevel = "root"; // "root" | "sub" | "tracks"
    this.lastSave = null;
    this.previewSave = null;
    this.toastTimer = 0;
    this._popTimer = 0;

    this.hubOverlay = document.getElementById("hubOverlay");
    this.hubSubTitleEl = document.getElementById("hubSubTitle");
    this.btnHubBackEl = document.getElementById("btnHubBack");
    this.garageSubSwitchEl = document.getElementById("garageSubSwitch");
    this.raceHud = document.getElementById("raceHud");
    this.countdownOverlay = document.getElementById("countdownOverlay");
    this.countdownText = document.getElementById("countdownText");
    this.resultsModal = document.getElementById("resultsModal");
    this.helpModal = document.getElementById("helpModal");
    this.toastEl = document.getElementById("gameToast");

    this.hubCoinsEl = document.getElementById("hubCoins");
    this.hubRankTextEl = document.getElementById("hubRankText");
    this.hubXpFillEl = document.getElementById("hubXpFill");
    this.hubXpNumsEl = document.getElementById("hubXpNums");
    this.hubTabBody = document.getElementById("hubTabBody");
    this.hubSpecCardEl = document.getElementById("hubSpecCard");
    this.hubMiniSpecEl = document.getElementById("hubMiniSpec");
    this.comicPopEl = document.getElementById("comicPop");
    this.missionDotEl = document.getElementById("missionDot");
    this.loadoutSummaryEl = document.getElementById("loadoutSummary");
    this.chkSlowMoEl = document.getElementById("chkSlowMo");

    this.hudRankEl = document.getElementById("hudRank");
    this.hudLapEl = document.getElementById("hudLap");
    this.hudTotalLapsEl = document.getElementById("hudTotalLaps");
    this.hudCoinsEl = document.getElementById("hudCoins");
    this.hudLevelEl = document.getElementById("hudLevel");
    this.hudSpeedEl = document.getElementById("hudSpeed");
    this.hudSpeedArcEl = document.getElementById("hudSpeedArc");
    this.hudDriftBarEl = document.getElementById("hudDriftBar");
    this.hudDriftTagEl = document.getElementById("hudDriftTag");
    this.hudNitroTrackEl = document.getElementById("hudNitroTrack");
    this.hudNitroBarEl = document.getElementById("hudNitroBar");
    this.hudNitroTextEl = document.getElementById("hudNitroText");
    this.btnPoopEl = document.getElementById("btnPoop");
    this.btnPoopSpanEl = this.btnPoopEl.querySelector(".skill-txt");
    this.btnNitroEl = document.getElementById("btnNitro");
    this.btnNitroSpanEl = this.btnNitroEl.querySelector(".skill-txt");
    this.btnTouchNitroEl = document.getElementById("btnTouchNitro");
    this.touchNitroPctEl = document.getElementById("touchNitroPct");
    this.btnSoundEl = document.getElementById("btnSound");
    this.resRankStampEl = document.getElementById("resRankStamp");
    this.keyCaps = Array.from(document.querySelectorAll("#keyLegend kbd[data-key]"));

    this.minimapCanvas = document.getElementById("minimapCanvas");
    this.minimapCtx = this.minimapCanvas.getContext("2d");

    this._bindEvents();
  }

  _bindEvents() {
    document.querySelectorAll("#hubTabs .hub-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        this.openSubMenu(btn.dataset.tab);
      });
    });

    this.garageSubSwitchEl?.querySelectorAll(".sub-seg").forEach(seg => {
      seg.addEventListener("click", () => {
        this.setGarageSubTab(seg.dataset.sub);
      });
    });

    this.btnHubBackEl?.addEventListener("click", () => this.closeSubMenu());
    document.getElementById("btnStartRace").addEventListener("click", () => this.openTrackSelect());
    document.getElementById("btnConfirmRace").addEventListener("click", () => this.cb.onStartRace());
    document.getElementById("btnPause").addEventListener("click", () => this.cb.onReturnToHub());
    this.btnSoundEl.addEventListener("click", () => this.cb.onToggleSound());

    document.getElementById("btnHelp").addEventListener("click", () => this.helpModal.classList.add("active"));
    document.getElementById("btnCloseHelp").addEventListener("click", () => this.helpModal.classList.remove("active"));
    this.chkSlowMoEl.addEventListener("change", () => this.cb.onToggleSlowMo(this.chkSlowMoEl.checked));

    let resetConfirmArmed = false;
    const btnReset = document.getElementById("btnResetSave");
    btnReset.addEventListener("click", () => {
      if (!resetConfirmArmed) {
        resetConfirmArmed = true;
        btnReset.textContent = "再次点击确认清零存档!";
        setTimeout(() => {
          resetConfirmArmed = false;
          btnReset.textContent = "重置本地存档";
        }, 3000);
        return;
      }
      resetConfirmArmed = false;
      btnReset.textContent = "重置本地存档";
      this.helpModal.classList.remove("active");
      this.cb.onResetSave();
    });

    document.getElementById("btnResHub").addEventListener("click", () => {
      this.resultsModal.classList.remove("active");
      this.cb.onReturnToHub();
    });
    document.getElementById("btnResRetry").addEventListener("click", () => {
      this.resultsModal.classList.remove("active");
      this.cb.onStartRace();
    });
  }

  _syncSubHeader() {
    const isGarageSub = this.menuLevel === "sub" && this.activeTab === "garage";
    if (this.garageSubSwitchEl) {
      this.garageSubSwitchEl.classList.toggle("show", isGarageSub);
      this.garageSubSwitchEl.querySelectorAll(".sub-seg").forEach(seg => {
        seg.classList.toggle("active", seg.dataset.sub === this.garageSubTab);
      });
    }
    if (this.hubSubTitleEl) {
      this.hubSubTitleEl.textContent = this.menuLevel === "tracks"
        ? SUB_TITLES.tracks
        : (SUB_TITLES[this.activeTab] || "工坊列表");
    }
  }

  openSubMenu(tabId) {
    this.activeTab = tabId || this.activeTab || "garage";
    this.menuLevel = "sub";
    this.previewSave = null;
    if (this.hubOverlay) this.hubOverlay.dataset.menu = "sub";
    document.querySelectorAll("#hubTabs .hub-tab").forEach(t => {
      t.classList.toggle("active", t.dataset.tab === this.activeTab);
    });
    this._syncSubHeader();
    this.cb.onMenuChange?.("sub", this.activeTab);
    this.cb.onTabSwitch?.();
  }

  setGarageSubTab(sub) {
    this.garageSubTab = sub === "mods" ? "mods" : "vehicles";
    this.previewSave = null;
    this._syncSubHeader();
    this.cb.onTabSwitch?.();
  }

  openTrackSelect() {
    this.menuLevel = "tracks";
    this.previewSave = null;
    if (this.hubOverlay) this.hubOverlay.dataset.menu = "tracks";
    this._syncSubHeader();
    this.cb.onMenuChange?.("tracks", null);
    this.cb.onTabSwitch?.();
  }

  closeSubMenu() {
    this.menuLevel = "root";
    this.previewSave = null;
    if (this.hubOverlay) this.hubOverlay.dataset.menu = "root";
    this._syncSubHeader();
    if (this.lastSave) this._renderSpecCard(this.lastSave);
    this.cb.onMenuChange?.("root", null);
  }

  showToast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove("show"), 2000);
  }

  showComicPop(text, alert = false) {
    if (!this.comicPopEl) return;
    this.comicPopEl.textContent = text;
    this.comicPopEl.classList.toggle("alert", Boolean(alert));
    this.comicPopEl.classList.add("show");
    clearTimeout(this._popTimer);
    this._popTimer = setTimeout(() => this.comicPopEl.classList.remove("show"), 700);
  }

  clearComicPop() {
    clearTimeout(this._popTimer);
    if (this.comicPopEl) {
      this.comicPopEl.classList.remove("show", "alert");
    }
  }

  setMode(mode, trackLaps = 2) {
    const inHub = mode === "HUB";
    this.hubOverlay.classList.toggle("active", inHub);
    this.raceHud.classList.toggle("active", !inHub);
    this.countdownOverlay.classList.toggle("active", mode === "COUNTDOWN");
    if (inHub) {
      this.clearComicPop();
      this.closeSubMenu();
    } else {
      this.resultsModal.classList.remove("active");
      this.hudTotalLapsEl.textContent = String(trackLaps);
    }
  }

  setCountdown(sec) {
    this.countdownOverlay.classList.add("active");
    this.countdownText.textContent = sec > 0 ? String(sec) : "GO!";
    this.countdownText.classList.remove("pop");
    void this.countdownText.offsetWidth;
    this.countdownText.classList.add("pop");
    if (sec <= 0) {
      setTimeout(() => this.countdownOverlay.classList.remove("active"), 550);
    }
  }

  setSlowMoActive(on, kind = "poop") {
    document.body.classList.toggle("slowmo", on);
    const badge = document.getElementById("slowmoBadge");
    if (on && badge) {
      badge.textContent = kind === "redegg"
        ? "0.22× SLOW-MO 特写 · 红色爆蛋发射!"
        : "0.22× SLOW-MO 特写 · 黄金拉屎冲击!";
    }
  }

  setSoundState(on) {
    this.btnSoundEl.classList.toggle("is-muted", !on);
    this.btnSoundEl.setAttribute("aria-pressed", String(Boolean(on)));
    this.btnSoundEl.title = on ? "关闭声浪" : "开启声浪";
  }

  _bindTileHandlers(card, btn, onAct, previewFn = null) {
    btn.addEventListener("click", () => {
      this.previewSave = null;
      onAct();
    });
    card.addEventListener("click", e => {
      if (e.target.closest("button") || btn.disabled) return;
      btn.click();
    });
    if (previewFn) {
      card.addEventListener("pointerenter", () => {
        if (!this.lastSave) return;
        this.previewSave = previewFn(this.lastSave);
        this._renderSpecCard(this.lastSave);
      });
      card.addEventListener("pointerleave", () => {
        if (!this.lastSave || !this.previewSave) return;
        this.previewSave = null;
        this._renderSpecCard(this.lastSave);
      });
    }
  }

  _renderSpecCard(save) {
    const viewSave = this.previewSave || save;
    const baseZeroMods = {};
    for (const m of MOD_MODULES) baseZeroMods[m.id] = 1;
    const baseEff = computeEffectiveStats({ ...viewSave, mods: baseZeroMods });
    const actEff = computeEffectiveStats(save);
    const prevEff = computeEffectiveStats(viewSave);

    const baseM = computePerfMetrics(baseEff);
    const actM = computePerfMetrics(actEff);
    const prevM = computePerfMetrics(prevEff);

    const veh = getById(VEHICLES, viewSave.equippedVehicle);
    const ch = getById(CHARACTERS, viewSave.equippedCharacter);

    if (this.hubMiniSpecEl) {
      this.hubMiniSpecEl.innerHTML =
        `<b>${prevM.grade}</b> · <b>PR ${prevM.pr}</b> · ${Math.round(prevM.topSpeed)} km/h`;
    }

    if (!this.hubSpecCardEl) return;

    const deltaTag = (cur, next, digits = 0) => {
      if (!this.previewSave) return "";
      const diff = next - cur;
      if (Math.abs(diff) < (digits ? 0.02 : 0.6)) return "";
      const cls = diff > 0 ? "up" : "down";
      const sym = diff > 0 ? "▲+" : "▼";
      return `<span class="spec-delta ${cls}">${sym}${diff.toFixed(digits)}</span>`;
    };

    const rows = [
      { label: "最高极速", base: baseM.topSpeed, show: prevM.topSpeed, max: 155, cur: actM.topSpeed, fmt: v => `${Math.round(v)}`, digits: 0 },
      { label: "起步加速", base: baseM.accel, show: prevM.accel, max: 118, cur: actM.accel, fmt: v => `${Math.round(v)}`, digits: 0 },
      { label: "漂移集气", base: baseM.drift, show: prevM.drift, max: 2.25, cur: actM.drift, fmt: v => `×${v.toFixed(2)}`, digits: 2 },
      { label: "氮气推力", base: baseM.nitro, show: prevM.nitro, max: 62, cur: actM.nitro, fmt: v => `+${Math.round(v)}`, digits: 0 },
      { label: "弯道抓地", base: baseM.grip, show: prevM.grip, max: 2.25, cur: actM.grip, fmt: v => `${v.toFixed(2)}`, digits: 2 }
    ];

    const barsHtml = rows.map(r => {
      const basePct = Math.min(100, Math.max(4, Math.round((r.base / r.max) * 100)));
      const totalPct = Math.min(100, Math.max(basePct, Math.round((r.show / r.max) * 100)));
      const modPct = Math.max(0, totalPct - basePct);
      return `
        <div class="spec-row">
          <span>${r.label}</span>
          <div class="spec-track">
            <div class="spec-fill-base" style="width:${basePct}%"></div>
            <div class="spec-fill-mod" style="width:${modPct}%"></div>
          </div>
          <span class="spec-val-wrap">${r.fmt(r.show)}${deltaTag(r.cur, r.show, r.digits)}</span>
        </div>`;
    }).join("");

    const prDiffTag = deltaTag(actM.pr, prevM.pr, 0);
    const radarHtml = buildRadarSvg(baseM, actM, this.previewSave ? prevM : null);

    this.hubSpecCardEl.innerHTML = `
      <div class="spec-top">
        <div class="spec-names">
          <div class="spec-head">${veh.name}</div>
          <div class="spec-sub">${ch.name} · ${ch.title}</div>
        </div>
        <div class="spec-grade-box">
          <span class="grade-badge ${prevM.gradeClass}">${prevM.grade}</span>
          <span class="pr-readout">PR <em>${prevM.pr}</em>${prDiffTag}</span>
        </div>
      </div>
      <div class="spec-radar-row">
        ${radarHtml}
        <div class="radar-legend">
          <span class="legend-dot base"><i></i>车身基础属性</span>
          <span class="legend-dot mod"><i></i>改装部件强化</span>
          <div class="spec-perk-mini">${ch.perkText}</div>
        </div>
      </div>
      <div class="spec-bars">${barsHtml}</div>`;
  }

  renderHub(save) {
    this.lastSave = save;
    const lvInfo = computeLevel(save.xp);
    const eff = computeEffectiveStats(save);
    const curVeh = getById(VEHICLES, save.equippedVehicle);
    const curChar = getById(CHARACTERS, save.equippedCharacter);
    const curTrack = getById(TRACKS, save.selectedTrack);

    this.hubCoinsEl.textContent = save.coins.toLocaleString();
    this.hubRankTextEl.innerHTML = `<span class="rank-lv">Lv.${lvInfo.level}</span><span class="rank-name"> ${lvInfo.title}</span>`;
    this.chkSlowMoEl.checked = Boolean(save.settings.slowMo);

    if (lvInfo.nextXp) {
      const span = lvInfo.nextXp - lvInfo.curFloorXp;
      const pct = Math.min(100, Math.max(4, Math.round(((save.xp - lvInfo.curFloorXp) / span) * 100)));
      this.hubXpFillEl.style.width = `${pct}%`;
      this.hubXpNumsEl.textContent = `${save.xp}/${lvInfo.nextXp} XP`;
    } else {
      this.hubXpFillEl.style.width = "100%";
      this.hubXpNumsEl.textContent = `${save.xp} MAX`;
    }

    const claimableCount = MISSIONS.filter(
      m => !save.claimedMissions.includes(m.id) && getMissionProgress(save, m) >= m.target
    ).length;
    this.missionDotEl.classList.toggle("show", claimableCount > 0);

    this.loadoutSummaryEl.innerHTML =
      `<b>${curVeh.name}</b> × <b>${curChar.name}</b> · <b>${curTrack.name}</b> · ${Math.round(eff.topSpeed)} km/h`;

    this._renderSpecCard(save);
    this._syncSubHeader();
    this._renderTabBody(save);
  }

  _renderTabBody(save) {
    const body = this.hubTabBody;
    body.innerHTML = "";

    // Post-GO Track Selection View
    if (this.menuLevel === "tracks") {
      for (const tr of TRACKS) {
        const unlocked = save.unlockedTracks.includes(tr.id);
        const selected = save.selectedTrack === tr.id;
        const bestMs = save.bestLapMs[tr.id];
        const bestTxt = bestMs ? `最快 ${(bestMs / 1000).toFixed(1)}s` : `冠军 +${tr.rewardCoins}`;

        const card = document.createElement("div");
        card.className = `hub-card${selected ? " selected" : ""}`;
        card.innerHTML = `
          <div class="card-info">
            <div class="tile-head">
              <div class="card-title">${tr.name}</div>
              <span class="tile-tag">${tr.laps} LAP</span>
            </div>
            ${buildTrackMiniSvg(tr.controlPoints)}
            <div class="card-sub">${tr.subtitle} · ${bestTxt}</div>
          </div>`;
        const btn = document.createElement("button");
        if (selected) {
          btn.className = "card-btn equipped";
          btn.textContent = "已选定赛道";
        } else if (unlocked) {
          btn.className = "card-btn";
          btn.textContent = "选用此图";
        } else if (save.level < tr.unlockLevel) {
          btn.className = "card-btn";
          btn.disabled = true;
          btn.textContent = `需 Lv.${tr.unlockLevel}`;
        } else {
          btn.className = "card-btn buy";
          btn.disabled = save.coins < tr.unlockCost;
          btn.textContent = `解锁 ${tr.unlockCost}`;
        }
        this._bindTileHandlers(card, btn, () => this.cb.onSelectOrUnlockTrack(tr.id));
        card.appendChild(btn);
        body.appendChild(card);
      }
      return;
    }

    // Merged Garage & Mods ("garage") -> "vehicles" | "mods"
    if (this.activeTab === "garage" && this.garageSubTab === "vehicles") {
      for (const v of VEHICLES) {
        const unlocked = save.unlockedVehicles.includes(v.id);
        const equipped = save.equippedVehicle === v.id;
        const p = v.palette || { primary: 0x181d1c, secondary: 0x2a312f, accent: 0xf2ff02 };
        const card = document.createElement("div");
        card.className = `hub-card${equipped ? " selected" : ""}`;
        card.innerHTML = `
          <div class="card-info">
            <div class="tile-head">
              <div class="card-title">${v.name}</div>
              <span class="tile-tag">${v.stats.topSpeed} KM/H</span>
            </div>
            <div class="livery-bar" aria-hidden="true">
              <span style="background:${hexColor(p.primary)}"></span>
              <span style="background:${hexColor(p.secondary)}"></span>
              <span style="background:${hexColor(p.accent)}"></span>
            </div>
            <div class="card-sub">${v.tagline}</div>
            <div class="stat-mini">
              <span>ACC ${v.stats.accel}</span>
              <span>DRF ×${v.stats.driftFactor.toFixed(1)}</span>
              <span>NOS +${v.stats.boostPower}</span>
            </div>
          </div>`;
        const btn = document.createElement("button");
        if (equipped) {
          btn.className = "card-btn equipped";
          btn.textContent = "出战中";
        } else if (unlocked) {
          btn.className = "card-btn";
          btn.textContent = "装配";
        } else {
          btn.className = "card-btn buy";
          btn.disabled = save.coins < v.price;
          btn.textContent = `解锁 ${v.price}`;
        }
        this._bindTileHandlers(
          card,
          btn,
          () => this.cb.onBuyOrEquipVehicle(v.id),
          curSave => ({ ...curSave, equippedVehicle: v.id })
        );
        card.appendChild(btn);
        body.appendChild(card);
      }
      return;
    }

    if (this.activeTab === "garage" && this.garageSubTab === "mods") {
      for (const mod of MOD_MODULES) {
        const lv = save.mods[mod.id] || 1;
        const isMax = lv >= mod.maxLevel;
        const cost = isMax ? 0 : mod.costs[lv];
        let pipsHtml = "";
        for (let i = 1; i <= mod.maxLevel; i++) {
          pipsHtml += `<span class="pip${i <= lv ? " on" : ""}"></span>`;
        }
        const card = document.createElement("div");
        card.className = "hub-card";
        card.innerHTML = `
          <div class="card-info">
            <div class="tile-head">
              <div class="card-title">${mod.name}</div>
              <span class="tile-tag">Lv.${lv}/${mod.maxLevel}</span>
            </div>
            <div class="card-sub">${mod.unit}</div>
            <div class="pips">${pipsHtml}</div>
          </div>`;
        const btn = document.createElement("button");
        btn.dataset.modId = mod.id;
        if (isMax) {
          btn.className = "card-btn equipped";
          btn.disabled = true;
          btn.textContent = "已满级";
        } else {
          btn.className = "card-btn buy";
          btn.disabled = save.coins < cost;
          btn.textContent = `强化 ${cost}`;
        }
        this._bindTileHandlers(
          card,
          btn,
          () => this.cb.onUpgradeMod(mod.id),
          isMax ? null : curSave => ({
            ...curSave,
            mods: { ...curSave.mods, [mod.id]: Math.min(mod.maxLevel, lv + 1) }
          })
        );
        card.appendChild(btn);
        body.appendChild(card);
      }
      return;
    }

    if (this.activeTab === "chars") {
      for (const ch of CHARACTERS) {
        const unlocked = save.unlockedCharacters.includes(ch.id);
        const equipped = save.equippedCharacter === ch.id;
        const card = document.createElement("div");
        card.className = `hub-card${equipped ? " selected" : ""}`;
        card.innerHTML = `
          <div class="card-info">
            <div class="tile-head">
              <div class="card-title">${ch.name}</div>
              <span class="tile-tag">${ch.title}</span>
            </div>
            <div class="card-sub" style="color:var(--cyan);">天赋：${ch.perkText}</div>
          </div>`;
        const btn = document.createElement("button");
        if (equipped) {
          btn.className = "card-btn equipped";
          btn.textContent = "上场中";
        } else if (unlocked) {
          btn.className = "card-btn";
          btn.textContent = "切换";
        } else {
          btn.className = "card-btn buy";
          btn.disabled = save.coins < ch.price;
          btn.textContent = `招募 ${ch.price}`;
        }
        this._bindTileHandlers(
          card,
          btn,
          () => this.cb.onBuyOrEquipCharacter(ch.id),
          curSave => ({ ...curSave, equippedCharacter: ch.id })
        );
        card.appendChild(btn);
        body.appendChild(card);
      }
      return;
    }

    // Missions tab
    for (const ms of MISSIONS) {
      const claimed = save.claimedMissions.includes(ms.id);
      const prog = Math.min(ms.target, getMissionProgress(save, ms));
      const ready = !claimed && prog >= ms.target;
      const card = document.createElement("div");
      card.className = `hub-card${ready ? " selected" : ""}`;
      card.innerHTML = `
        <div class="card-info">
          <div class="tile-head">
            <div class="card-title">${ms.name}</div>
            <span class="tile-tag">${prog}/${ms.target}</span>
          </div>
          <div class="card-sub">${ms.desc} · +${ms.rewardCoins} 金币 / +${ms.rewardXp} XP</div>
        </div>`;
      const btn = document.createElement("button");
      if (claimed) {
        btn.className = "card-btn";
        btn.disabled = true;
        btn.textContent = "已领取";
      } else if (ready) {
        btn.className = "card-btn buy";
        btn.textContent = "领取奖励";
      } else {
        btn.className = "card-btn";
        btn.disabled = true;
        btn.textContent = "进行中";
      }
      this._bindTileHandlers(card, btn, () => this.cb.onClaimMission(ms.id));
      card.appendChild(btn);
      body.appendChild(card);
    }
  }

  updateRaceHud(sim, save, inputState = {}) {
    const p = sim.player;
    this.hudRankEl.textContent = String(sim.rank);
    this.hudLapEl.textContent = String(Math.min(sim.totalLaps, p.lap + 1));
    this.hudCoinsEl.textContent = String(save.coins + sim.coinsCollected + sim.driftCoins + sim.hitCoins);
    this.hudLevelEl.textContent = `Lv.${save.level}`;
    this.hudSpeedEl.textContent = String(Math.round(p.speedKmh));

    if (this.hudSpeedArcEl) {
      const arcRatio = Math.min(1, Math.max(0, p.speedKmh / 155));
      this.hudSpeedArcEl.style.strokeDashoffset = (100 - arcRatio * 100).toFixed(1);
    }

    const driftColors = ["#00e5ff", "#00e5ff", "#ff8c14", "#f2ff02"];
    const barPct = p.drifting
      ? Math.min(100, Math.round((p.driftCharge / 2.05) * 100))
      : (p.boostTimer > 0 ? Math.min(100, Math.round(p.boostTimer * 48)) : 0);
    this.hudDriftBarEl.style.width = `${barPct}%`;
    this.hudDriftBarEl.style.backgroundColor = p.boostTimer > 0 && !p.drifting ? "#f2ff02" : driftColors[p.driftTier];

    if (p.drifting) {
      const names = ["蓄气中", "一段蓝焰", "二段烈橙", "三段金焰!"];
      this.hudDriftTagEl.textContent = `漂移 ${names[p.driftTier]}`;
    } else if (p.boostTimer > 0) {
      this.hudDriftTagEl.textContent = "涡轮冲刺爆发!";
    } else {
      this.hudDriftTagEl.textContent = "入弯按 Space 漂移攒气";
    }

    const nPct = Math.max(0, Math.min(100, Math.round((p.nitro || 0) * 100)));
    const nitroReady = (p.nitro || 0) >= 0.15;
    this.hudNitroBarEl.style.width = `${nPct}%`;
    this.hudNitroTrackEl.classList.toggle("active", Boolean(p.nitroActive));
    this.btnNitroEl.style.setProperty("--nitro-pct", `${nPct}%`);
    this.btnNitroEl.classList.toggle("ready", nitroReady && !p.nitroActive);
    this.btnNitroEl.classList.toggle("active", Boolean(p.nitroActive));

    if (this.btnTouchNitroEl) {
      this.btnTouchNitroEl.style.setProperty("--nitro-pct", `${nPct}%`);
      this.btnTouchNitroEl.classList.toggle("ready", nitroReady && !p.nitroActive);
      this.btnTouchNitroEl.classList.toggle("active", Boolean(p.nitroActive));
    }
    if (this.touchNitroPctEl) {
      this.touchNitroPctEl.textContent = `${nPct}%`;
    }

    if (p.nitroActive) {
      this.hudNitroTextEl.textContent = `扑翅放屁拉稀爆发中! ${nPct}%`;
      this.btnNitroSpanEl.textContent = `放屁狂飙 ${nPct}%`;
    } else if (nitroReady) {
      this.hudNitroTextEl.textContent = `氮气就绪 ${nPct}% [Shift/E]`;
      this.btnNitroSpanEl.textContent = `放屁氮气 [E] ${nPct}%`;
    } else {
      this.hudNitroTextEl.textContent = `氮气 ${nPct}% · 漂移/拉蛋充能`;
      this.btnNitroSpanEl.textContent = `氮气充能 ${nPct}%`;
    }

    const cPct = Math.round(p.cloacaCharge * 100);
    this.btnPoopEl.style.setProperty("--charge-pct", `${cPct}%`);
    if (p.wasCharging || p.cloacaCharge > 0.25) {
      this.btnPoopSpanEl.textContent = p.cloacaCharge >= 0.72
        ? `红蛋就绪 ${cPct}%`
        : `蓄力拉蛋 ${cPct}%`;
    } else {
      this.btnPoopSpanEl.textContent = "蓄力拉蛋 [Q]";
    }

    for (const kbd of this.keyCaps) {
      kbd.classList.toggle("lit", Boolean(inputState[kbd.dataset.key]));
    }
  }

  drawMinimap(spline, player, rivals) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 6);
    ctx.lineTo(w * 0.5, h - 6);
    ctx.moveTo(6, h * 0.5);
    ctx.lineTo(w - 6, h * 0.5);
    ctx.stroke();

    const { minX, maxX, minZ, maxZ } = spline.bounds;
    const span = Math.max(1, maxX - minX, maxZ - minZ);
    const pad = 14;
    const scale = (w - pad * 2) / span;
    const ox = (w - (maxX - minX) * scale) * 0.5;
    const oz = (h - (maxZ - minZ) * scale) * 0.5;

    const projX = wx => w - (ox + (wx - minX) * scale);
    const projY = wz => h - (oz + (wz - minZ) * scale);

    ctx.lineJoin = "round";
    ctx.beginPath();
    spline.minimapPts.forEach((pt, idx) => {
      const px = projX(pt.x);
      const py = projY(pt.z);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = "#050608";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = "rgba(210, 224, 240, 0.36)";
    ctx.lineWidth = 3;
    ctx.stroke();

    for (const r of rivals) {
      const rf = spline.sampleAt(r.s);
      ctx.fillStyle = "#ff2e43";
      ctx.strokeStyle = "#050608";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(projX(rf.pos.x), projY(rf.pos.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const pf = spline.sampleAt(player.s);
    ctx.fillStyle = "#f2ff02";
    ctx.strokeStyle = "#050608";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(projX(pf.pos.x), projY(pf.pos.z), 5.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  showResults(track, raceRes, saveDelta) {
    const ordinals = ["1ST", "2ND", "3RD", "4TH"];
    if (this.resRankStampEl) {
      this.resRankStampEl.textContent = ordinals[Math.min(3, Math.max(0, raceRes.rank - 1))];
      this.resRankStampEl.className = `rank-stamp rank-${raceRes.rank}`;
    }
    document.getElementById("resTitle").textContent = raceRes.rank === 1
      ? "赛道夺冠 · 冲线胜利"
      : `完赛结算 · 第 ${raceRes.rank} 名`;
    const secStr = (raceRes.totalTimeMs / 1000).toFixed(1);
    document.getElementById("resSub").textContent =
      `${track.name} · ${secStr}s${saveDelta.isNewRecord ? " · 新赛道纪录!" : ""}`;

    const lvLine = saveDelta.leveledUp
      ? `<div class="res-row full" style="color:var(--cyan);font-weight:900;"><span>段位晋升</span><span>Lv.${saveDelta.prevLevel} → Lv.${saveDelta.newLevel}</span></div>`
      : "";

    document.getElementById("resRows").innerHTML = `
      <div class="res-row"><span>名次奖金</span><b>+${saveDelta.placementCoins}</b></div>
      <div class="res-row"><span>弯道拾金</span><b>+${raceRes.coinsCollected}</b></div>
      <div class="res-row"><span>漂移技巧 (${Math.round(raceRes.driftMeters)}m)</span><b>+${raceRes.driftCoins}</b></div>
      <div class="res-row"><span>菊花命中 (${raceRes.rivalHits} 次)</span><b>+${raceRes.hitCoins}</b></div>
      <div class="res-row full"><span>经验成长</span><b>+${saveDelta.xpGained} XP</b></div>
      ${lvLine}
      <div class="res-row total"><span>本局总入账</span><b>+${saveDelta.totalEarned} 金币</b></div>`;
    this.resultsModal.classList.add("active");
  }
}
