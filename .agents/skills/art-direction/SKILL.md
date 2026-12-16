---
name: art-direction
description: >-
  MJQLK 黑黄街头赛璐璐风（Black & Volt Yellow 2D×3D Street-Comic Cel-Shading）美术指导规范。
  在设计车库/大厅 UI 构图、色彩系统、3D 卡通着色与描边（MeshToonMaterial + BackSide Outline）、
  2D 漫画网点/斜切面板与局内动作拟声词贴纸时激活。
---

# MJQLK 美术指导规范 (`art-direction`)

本仓库采用 **黑黄街头漫画 × 3D 赛璐璐混搭风格（Street-Anime / ZZZ / Spider-Verse Hybrid）**，彻底摒弃灰蒙蒙的通用后台面板或悬浮侧边大列表。

---

## 1. 黑黄高对比色彩体系（Black & Volt Yellow）

| 角色语义 | 色值 | 使用场景与约束 |
| :--- | :--- | :--- |
| **碳黑底（Carbon Black）** | `#090B0E` / `#14181E` | 场景主底色、卡片暗底、工坊地面与背板；禁用平庸灰蓝毛玻璃大框 |
| **电光黄（Volt Yellow）** | `#F2FF02` / `#F5E614` | 核心品牌标牌、选中高亮描边、硬偏移阴影、核心 CTA 底色与警示条纹 |
| **漫画纯墨黑（Comic Ink）** | `#050608` | 所有 UI 卡片硬边框（`2.5px ~ 3px solid #050608`）、3D 反向壳黑描边、按钮文字 |
| **硬切漫画投影** | `4px 4px 0 #F2FF02` / `4px 4px 0 #050608` | 严格禁止柔光大模糊盒子阴影压过漫画锐利感，统一用硬偏移块状投影 |
| **高信号语义点缀** | `#FF2E43`（爆蛋红）/ `#00E5FF`（漂移蓝）/ `#9EFF2E`（臭屁绿） | 仅用于瞬时状态条、警报或粒子特效，不得稀释黑黄主调 |

---

## 2. 2D × 3D 混合赛璐璐渲染规约

1. **赛璐璐梯度明暗（`MeshToonMaterial` + `DataTexture`）**
   - 车体彩漆与车手羽毛/冠喙材质统一使用 `THREE.MeshToonMaterial` 并挂载 4 阶离散灰度阶梯贴图（`THREE.RGBAFormat`, `NearestFilter`, `generateMipmaps = false`），形成干脆利落的动漫硬切阴影交界。
   - 铬合金件、橡胶胎纹与湿地水洼保留局部 PBR 金属高光对比，营造“2D 动漫感角色骑在真实质感街头座驾”的混搭张力。
2. **统一黑色墨线描边（Inverted Hull `BackSide` Outline）**
   - 通过 `attachComicOutlines(rootGroup, scaleMult)` 为车辆与车手实心主轮廓自动附加 `THREE.BackSide` 纯墨黑（`#050608`）反向外扩网格，并打标 `userData.isOutline = true` 防止重复包裹；跳过滤火花、尾气光环与透明玻璃件。
3. **2D 漫画图形叠层**
   - UI 容器采用斜切张力角度（`transform: skewX(-6deg)`，内文字回正或保持锐利）、黑黄警示斜杠（`repeating-linear-gradient(-45deg, #F2FF02 0 10px, #050608 10px 20px)`）与网点肌理（`radial-gradient` Halftone）。
   - 局内碰撞、漂移爆发、撞飞路障与放屁氮气时，屏幕中央上方瞬间弹出斜切漫画拟声词爆框 `#comicPop`（如 `DRIFT!`, `BUMP!`, `SMASH!`, `RAM +30!`, `FART NITRO!`）。

---

## 3. 车库 / 展厅空间构图铁律

- **全屏 3D 工坊主舞台优先**：中央至少 `70%` 视口完全通透留给 3D 赛车与鸡车手，**严禁用半屏左侧栏遮挡主体**。
- **三段式漫画排版**：
  1. **左上/右上极简顶栏**：斜切黄底墨字 `MJQLK // WORKSHOP` 徽章、段位 XP 胶囊、金币块与 `?` 入口。
  2. **左侧主导轨 + 右侧数值/操作/出发专栏**：左侧竖排 3 项入口（`车库改装` 合并车辆与改装、`车手档案`、`成长任务`）；右侧统一悬浮**直观性能雷达与评级面板 `#hubSpecCard`**（`C~S+` 评级、PR 战力、五维 SVG 雷达与基线+青色改装双色条、悬停对比增量）、**统一右侧操作提示 `#hubControlHints`** 及 **`开始竞速 GO!` 按钮**。
  3. **低光污染黑色物理工坊 + 底部二级抽屉 & GO 后选图**：工坊舞台采用暗哑黑钢铁壁板、水泥地面、液压举升转盘与实景维修道具，配合分车 3D Socket 与解析两骨 IK 骑姿；一级默认收起卡片释放工坊中央，点击左栏或 `GO!` 后一律在**底部**滑出 `#hubSubDock` 二级列表（带 `#btnHubBack` 返回键，点击 `GO!` 后弹出 4 条赛道挑选与 `确认发车 START!`）。桌面局内操作按键图鉴 `#keyLegend` 亦统一收束至右侧速度表上方。

---

## 4. 去 Web 化游戏界面与全端四姿态响应式矩阵

1. **彻底去除 Web/SaaS 表单痕迹**：样式统一收敛于 `src/ui/styles.css`；采用硬边斜切铭牌、SVG 弧形速度表盘、程序化 SVG 赛道缩略轮廓、车辆三色涂装条（`palette`）、斜切分段氮气/改装格与自定义切换开关，禁用毛玻璃圆角卡片及原生丑陋滚动条。
2. **四姿态自适应体系（`html[data-layout]` + `@media`）**：
   - `desktop`（宽屏）：顶部命令条 + 右浮属性卡 + 底部横向车库卡带 + 局内 SVG 转速速度表与 `<kbd>` 键帽架。
   - `landscape-compact`（手机横屏 `h <= 540`）：车库切为「左侧 5 键竖排导轨 + 中左 3D 展台 + 右侧抽屉列表与置底开始键」左右分屏驾驶舱；局内精简 1 栏顶条与中下微速表，左右拇指分区防误触。
   - `portrait`（手机竖屏及折叠窄副屏 `aspect < 0.82`）：`clamp()` 弹性顶栏（`<= 360px` 隐藏次要 XP/文字避免溢出）+ 5 等分底部页签 + 独立一排速览数值条 `#hubMiniSpec` + 全宽置底 `GO!` 键；局内采用双拇指热区且上提 `#btnPoop` 避让车尾中心视线。
   - `fold-square`（折叠屏展开/方屏 `0.82 <= aspect <= 1.35 && w >= 600`）：车库卡带自动切换多列网格军械库展示；兼顾 `100dvh` / `env(safe-area-inset-*)` 及 `@media (horizontal-viewport-segments: 2)` 双屏物理折痕避让，同步按姿态调整 `applyHubCamera` 与局内基础 FOV。
