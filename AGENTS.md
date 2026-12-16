# MJQLK · 3D 二轮车竞速

Three.js r160 网页端 3D 二轮车竞速小游戏（原生 ES 模块架构，免构建直接托管于静态 HTTP / GitHub Pages）。

## 工作入口

在仓库内执行任何需求分析、文件修改、UI 改造、实施计划、质量核验或 Git 操作前，**必须先读取并遵守** [agent-workflow](.agents/skills/agent-workflow/SKILL.md) 及其核心治理规范 [governance](.agents/skills/agent-workflow/references/governance.md)。

## 项目 Skills

| Skill 入口 | 核心职责 |
|---|---|
| [agent-workflow](.agents/skills/agent-workflow/SKILL.md) | 统一工程与产品研发工作流：许愿式需求自动补齐、单真源架构、实施计划与 6 项自查、双层验收门禁与计划归档 |
| [minimal-ui](.agents/skills/minimal-ui/SKILL.md) | 游戏极简界面规范：少字折叠、驾驶 HUD 按钮克制（桌面端 `<= 4` 按钮 + 经典按键图例）、Hub 收纳与移动端触控隔离 |
| [art-direction](.agents/skills/art-direction/SKILL.md) | 黑黄街头漫画 × 3D 赛璐璐美术指导规范：配色系统、卡通描边、2D 漫画图形叠加与车库空间构图 |
| [browser-qa](.agents/skills/browser-qa/SKILL.md) | 真实无头浏览器 WebGL / PBR / 漂移与经济持久化端到端视觉验收规程 |

## 共用知识真源

- 架构全景与模块依赖导航：[Wiki 首页](docs/Wiki/README.md)
- 静态离线全检门禁：`.agents/skills/agent-workflow/scripts/check_static_gates.py`

## 沟通与术语输出约定

- 架构设计、方案权衡与缺陷归因结论，须给出清晰因果推理（Why）、源码/运行实证（Evidence）与边界风险（Caveats），核心专业名词统一采用 `中文（English）` 对照格式（如 `单一真源（Single Source of Truth, SSOT）`、`单向无环图（Directed Acyclic Graph, DAG）`、`基于物理的渲染（Physically Based Rendering, PBR）`、`角动量漂移（Drift Boost State Machine）`）；日常状态播报保持精炼。
- `.agents/skills/` 与本文件为仓库唯一工作流真源；任何 `git push` 均须用户明确授权，日常本地测试与静态门禁由代理自主执行并给出实测证据。
