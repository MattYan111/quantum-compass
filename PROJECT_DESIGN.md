# Quantum Compass — Project Visual Foundation (Zürich Specimen)

本文件为 Quantum Compass 的视觉单一真相源（与 [`design-tokens.json`](./design-tokens.json) 和 [`src/tokens.css`](./src/tokens.css) 同步），锁定以下 8 项地基决策，后续所有前端迭代与对外材料必须遵守：

1. **色彩与面层层级**
   - 85%–90% 保持冷静中性：硫酸钡矿物灰画布 `--color-canvas (#EAECEF)`、纯白标本板 `--color-surface (#FFFFFF)`、浅灰凹陷操作区 `--color-surface-recessed (#F4F5F7)`。
   - 文字层级严格区分：`--color-ink-primary (#131517)`、`--color-ink-secondary (#4F555E)`、`--color-ink-muted (#7E8590)`，避免纯黑 `#000000`。
   - 唯一功能强调色：**Laser Ruby `--color-accent (#A61C3C)`**，仅用于主计算/导出按钮、激活标签底线、晶胞线框、费米能级与关键带隙高亮。

2. **字阶与数字规范**
   - 标题与界面控件：`"Helvetica Neue", "Noto Sans CJK SC", "Source Han Sans SC", "Noto Sans SC", "PingFang SC", sans-serif`（SemiBold 600 / Bold 700，大标题字距 `-0.02em` ~ `-0.03em`）。
   - 说明与物理笔记正文：`"Times New Roman", "Noto Serif CJK SC", "Source Han Serif SC", "Noto Serif SC", "Songti SC", serif`（行高 `1.7`），严禁 `SimSun`。
   - 全部物理数值（能隙、费米能、总能、截断能、k 网格、晶格参数、原子坐标）强制启用 `font-variant-numeric: tabular-nums`。

3. **空间与页面栅格**
   - 间距严格遵循 `4px` 整数倍；页面最大宽度 `1280px`。
   - 主工作区采用非对称 **5 : 7 双栏栅格**（左 5 栏：结构与参数设置；右 7 栏：生成输入文件与能带/DOS 图谱），为 3D 晶体与图谱留出宽敞呼吸感。
   - 禁止大框套小框，优先用空白间距与面层差分组，不用装饰分割线切碎版面。

4. **形状与深度策略**
   - 统一 **2px 建筑锐角**（`--radius-control: 2px`、`--radius-surface: 2px`、浮层 Tooltip `--radius-modal: 4px`），停用胶囊大圆角（`rounded-full`）。
   - 采用 `tonal-surface-only` 深度策略：以冷灰画布托起纯白标本板与 1px 极细边，彻底移除厚重投影与毛玻璃（`backdrop-filter`）。

5. **交互态与微动效**
   - 统一 `150ms cubic-bezier(0.2, 0, 0, 1)` 过渡，无弹跳缩放。
   - 所有可交互元素完整支持 `hover / active / focus-visible / disabled`，键盘焦点环统一为 `2px solid var(--color-accent)`。

6. **核心组件原语清单**
   - **主按钮**：Laser Ruby 实心 `2px` 矩形（`Generate QE Input Files`、`Download .zip`、`Plot`）。
   - **次按钮**：纯白底 + `1px` 细边或浅灰面层（`Copy`、单文件下载、`SVG`/`PNG` 导出）。
   - **标签切换**：顶部导航 QE Demos、Structure Presets/CIF、图谱模式切换全部采用干净底线指示（`role="tab"` + `aria-selected`）。
   - **输入框与开关**：`2px` 浅灰凹陷输入框，聚焦切回纯白并显露 Laser Ruby 细边；Radix Tooltip 与 Switch 全部使用 Tokens 变量。

7. **影像与图标语言**
   - 不使用装饰配图与廉价插图，由 **Three.js 真实 3D 晶格** 与 **Plotly 实算能带/DOS 图谱** 承担画面视觉主体。
   - 图标统一使用 **Lucide**，`1.5px` 描边，置于规整光学容器内保持重心一致。

8. **文案语气与格式**
   - 保持客观、简洁的科研工具语气；按钮使用清晰动宾短语（`Generate QE Input Files`、`Download .zip`、`Export JSON`）。
   - 严禁标题上方全大写编号眉标（如 `STEP 1`、`01 / 02`）、严禁中圆点 `·` 硬拼属性词组、严禁段落左侧装饰竖线（`border-left`）与 Emoji。
