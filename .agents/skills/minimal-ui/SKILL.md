---
name: minimal-ui
description: >-
  mjqlk 极简高信噪比 UI 与游戏交互控制规范。在修改 index.html、HUD 布局、Hub 车库弹窗、
  移动端触控按钮或精简操作门槛时激活。
---

# 游戏极简交互与界面规范 (`minimal-ui`)

本 Skill 是 [agent-workflow](../agent-workflow/SKILL.md) 的前端界面专项入口，完整细则见 [minimal-ui-standard](../agent-workflow/references/minimal-ui-standard.md)。

## 必查硬清单

1. **驾驶 HUD 按钮严格 `<= 4` 个（桌面端）**：只留 `#btnPoop`、`#btnNitro`、`#btnSound`、`#btnPause`；所有涂装、车手、改装、选图、成长任务、说明与重置统一收进非驾驶态的 `#hubOverlay`。
2. **经典竞速按键图例统一靠右、拒绝长篇废话**：桌面端局内按键胶囊统一位于右侧速度表上方并随按键实时点亮，工坊操作提示同样置于右侧栏；长段说明统一收入 `?` 气泡弹窗。
3. **动态真源卡片**：所有赛道/车辆/改装/角色/任务卡片必须从 `src/data/registries.js` 渲染，严禁静态 HTML 手写副本。
4. **双端响应式隔离**：`< 768px` 或触屏才显示虚拟转向/漂移触控按钮；桌面大屏视野净空优先。
