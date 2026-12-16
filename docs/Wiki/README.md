# MJQLK 工程架构与知识 Wiki

本页是项目模块分层、单一真源契约与运行门禁的总索引；工作流规则统一由 [agent-workflow](../../.agents/skills/agent-workflow/SKILL.md) 维护，本页只陈述系统现役事实，不重复操作流程正文。

## 1. 系统分层（严格单向无环 DAG）

```text
index.html + src/ui/styles.css (左侧菜单导轨 / 右侧直观雷达与提示 / 底部二级与 GO 后选赛道抽屉)
    └── src/main.js (Three.js r160 渲染管线 / 分场景 Bloom / 滚轮缩放 / 四姿态相机与 Socket 同步)
          ├── src/ui/hudAndHub.js (车库改装合一 / PR 五维雷达与悬停对比 / GO 后选赛道 / 战术雷达)
          ├── src/render/* (分车物理 Socket 与 2-Bone 骨骼 IK、黑色物理工坊、赛道世界、Web Audio)
          └── src/core/* (存档与数值计算、Catmull-Rom 弯道数学、竞速物理与漂移)
                └── src/data/registries.js (唯一定义真源: 车/人/赛道/改装/任务/段位)
```

## 2. 四项核心开发不变量

1. **单一真源（SSOT）**：所有游戏实体（`VEHICLES`、`CHARACTERS`、`TRACKS`、`MOD_MODULES`、`MISSIONS`、`RANKS`）仅在 `src/data/registries.js` 维护；UI 与存档禁止复制第二份映射表。
2. **极简界面与按钮克制**：桌面端局内驾驶 HUD 严格控制在 `<= 4` 个可见交互按钮，辅以左下角经典 `<kbd>` 按键图例；低频功能与数值说明全部收进车库 Hub 或 `?` 提示。
3. **Three.js r160 渲染规约**：`UnrealBloomPass` 后必须接 `OutputPass`；环境光反射强度设在材质 `envMapIntensity`；`Reflector` 仅挂载于平坦赛道；切换赛道必须 `dispose()` 旧网格与材质。
4. **双层验收过门**：代码变更后先跑离线静态门禁 [check_static_gates.py](../../.agents/skills/agent-workflow/scripts/check_static_gates.py)，再由浏览器完成真实 WebGL 实机渲染与持久化检验。
