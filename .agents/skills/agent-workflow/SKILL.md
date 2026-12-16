---
name: agent-workflow
description: >-
  mjqlk 项目大型 AI 工程与产品交付统一工作流（参考 MoonPolymarketTrader 治理体系设计）。
  在需求扩展（尤其是“许愿式编程”高概括愿望自动补齐）、架构拆解、实施计划制定与 6 项 Review 自查、
  单向 DAG 编码、多代理协作分工、离线静态门禁及真实浏览器视觉验收时使用。
---

# AI 工程大型工作流总控 (`agent-workflow`)

执行任何实质性开发、重构、UI 迭代或发布前，按本次任务阶段按需加载下述规范，**不堆叠重复规则**：

1. **治理铁律与许愿式需求补齐**：[governance](./references/governance.md)
   - 包含 `Wish-to-Spec` 五步展开协议、单一真源（SSOT）防双轨规则、权限/推送边界及改后零死代码清零门禁。
2. **计划规范与强制 6 项自查**：[planning-and-review](./references/planning-and-review.md)
   - 包含活跃计划目录（`docs/计划/计划-YY-MM-DD-<Name>/`）、多计划合集模式、改动点全量清单、实时 Markdown TODO（`- [ ]` → `- [x]`）与归档流转；复用模板 [plan-overview.template.md](./templates/plan-overview.template.md)。
3. **极简 UI 与美术风格指导**：[minimal-ui-standard](./references/minimal-ui-standard.md)、[minimal-ui](../minimal-ui/SKILL.md) 及黑黄 2D×3D 漫画规范 [art-direction](../art-direction/SKILL.md)
   - 少字原则、`?` 折叠说明、局内驾驶 HUD 按钮严格上限（桌面 `<= 4` 按钮 + 常驻按键图例）、黑黄硬边卡通 UI 与移动端触控分离。
4. **多代理拆分与集成协作**：[multi-agent-orchestration](./references/multi-agent-orchestration.md)
   - 何时并行 vs 串行、一文件一写入负责人、`invoke_subagent` 与 `run_workflow` 编排模式、浏览器子代理结果核验。
5. **双层质量验收与视觉检查**：[static-and-visual-qa](./references/static-and-visual-qa.md) 及快捷入口 [browser-qa](../browser-qa/SKILL.md)
   - **Tier 1（静态门禁）**：执行 [check_static_gates.py](./scripts/check_static_gates.py)（语法、ES 导入与单向 DAG、SSOT 注册表闭环、孤儿文件、Markdown 断链）。
   - **Tier 2（浏览器实机验收）**：启动本地预览服务并派发 `browser` 子代理执行 WebGL 渲染、玩法/经济操作流验证，并用 `read_file` 亲眼核对截图。

## 核心知识与文档导航

- 系统模块分层与开发不变量见 [Wiki 首页](../../../docs/Wiki/README.md)。
- 复杂任务按标准流程推进：`读取需求 → Wish-to-Spec 补齐 → 落盘活跃计划并过 6 项自查 → 单一真源数据先行 → 核心仿真 → PBR 3D 与极简 UI 集成 → Tier 1 静态门禁 → Tier 2 浏览器实机与截图目检 → 同步 Wiki/README 并归档计划`。
