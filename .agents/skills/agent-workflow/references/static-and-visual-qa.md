# 双层质量验收门禁（静态门禁 + 浏览器视觉实测）

任何阶段性交付或大型玩法迭代完成，**必须同时通过以下两层真实核验**：

## Tier 1：离线静态全检（`check_static_gates.py`）

在仓库根目录执行（须设置显式 `NotificationTimeoutSeconds`）：

```powershell
python .agents/skills/agent-workflow/scripts/check_static_gates.py
```

必须 100% 全部绿灯通过，涵盖 5 项零容错校验：
1. **ES 模块语法全检**：扫描 `src/**/*.js` 并调用 `node --check` 逐一验证无语法错误。
2. **相对导入与单向 DAG 校验**：解析所有相对 `import ... from '...'`，确认目标存在、无循环依赖，且严格服从 `data → core → (render, ui) → main.js` 单向分层。
3. **单一真源（SSOT）注册表闭环检查**：确认 `src/data/registries.js` 内注册的每一辆车、每一位角色、每一条赛道 `id` 均在对应构建器中存在真实消费分支，防止新增配置后“无 3D 模型可渲染”。
4. **零孤儿模块检查**：确认 `src/` 下所有 `.js` 模块均可从 `src/main.js` 到达，无遗留废代码文件。
5. **Markdown 相对路径链接检查**：校验 `AGENTS.md`、`.agents/skills/**/*.md` 与活跃 `docs/**/*.md`（排除 `docs/计划/已归档/`）内部所有相对文件链接真实有效（`0` 断链）。

## Tier 2：真实无头浏览器 WebGL 实机与视觉目检

禁止用 `curl` 或静态阅读替代真实浏览器测试，必须遵循 [browser-qa](../../browser-qa/SKILL.md) 执行：
1. 后台启动本地静态预览服务（`python -m http.server 8765 --bind 127.0.0.1`，`IsDaemon: true`），严禁未授权时直接推送公网测试。
2. 派发 `browser` 子代理（`Model: "flash"`）实机覆盖：
   - 控制台（Console Errors）与未捕获异常（Page Errors / WebGL Shader Errors）必须为 **0**；
   - Hub 3D 展台、购买角色/车辆或改装升级扣除金币并刷新保留（`localStorage` 持久化验证）；
   - 开赛后桌面端驾驶 HUD 按钮数确认 `<= 3`、自动前进与转向弯道小地图同步；
   - 蓄力漂移变色冒火并释放触发加速、菊花炮喷射与慢放特写镜头正常拉近与自动复原；
   - 移动端（`390×844`）不遮挡关键 3D 视野与虚拟触控正常。
3. 主代理使用 `read_file` 查看所有关键环节截图，亲眼确认无背景过花、无材质穿帮、无 UI 重叠后再宣布通过。
