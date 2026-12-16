---
name: browser-qa
description: >-
  mjqlk 真实无头浏览器 3D WebGL 与游玩闭环验收规范。用于启动本地预览服务后检查零控制台报错、
  改装购买持久化、弯道漂移、蓄力喷射慢放特写与移动端适配。
---

# 3D WebGL 实机浏览器验收规范 (`browser-qa`)

本 Skill 隶属 [agent-workflow](../agent-workflow/SKILL.md)，完整标准见 [static-and-visual-qa](../agent-workflow/references/static-and-visual-qa.md)。

## 执行步骤

1. 先通过 Tier 1 静态离线门禁：`python .agents/skills/agent-workflow/scripts/check_static_gates.py`。
2. 确认本地 HTTP 预览服务运行（如 `python -m http.server 8765 --bind 127.0.0.1`，`IsDaemon: true`）。
3. 委派 `browser` 子代理（固定 `Model: "flash"`）依次完成：
   - 核验 **0 Console Errors / 0 Page Errors / 0 WebGL Shader Errors**；
   - 桌面端（`1440×900`）车库购买/改装触发金币扣减并刷新验证 `localStorage` 持久化；
   - 进入实跑，校验桌面端驾驶 HUD 可见按钮数 `<= 3`，测试右转/左转弯道 + 漂移蓄力加速 + 菊花蓄力炮及 `0.22×` 慢放特写；
   - 移动端（`390×844`）布局及触控键可用性截图。
4. 主代理对照 `BROWSER_HOST_FACTS` 并使用 `read_file` 打开截图亲自目检画面后方可放行。
