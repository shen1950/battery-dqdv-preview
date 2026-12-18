# battery-dqdv-preview — 电池 dQ/dV 分析结果预览

玻尔（Bohrium / 科学空间）的 `file-preview` 类型 Widget：在玻尔里点开 `battery-dqdv` 技能产出的 dQ/dV 分析 JSON（`schema = "battery-dqdv.result.v1"`）时，直接渲染中文可视化。

- Widget 名称：`battery-dqdv-preview`，显示名「电池 dQ/dV 分析结果预览」，版本 `0.1.0`
- 已发布 widgetId：`6YQR8-NmPsEJMz4H`（v1 `cebfab10489d6d9b855a333d953294a6`，先 private 发布，后送审 `pending_review`，见 [STATUS.md](./STATUS.md)）
- SDK：`@dp-bohrium/widget-sdk@0.11.1`，工具链锁 `widget-toolchain.json`（CLI 0.7.2）

## 界面功能

打开符合契约的 JSON 时：

1. **顶部概览**：循环数、含曲线分支数、检出峰数、曲线点数、容量保持率；输入文件（列映射、电流/容量列有无、容量来源、跳过行、文件内循环数）、分析参数（`dv`、`smooth_window`、峰检测参数、匹配容差、`curve` 模式等）与单位字典。
2. **dQ/dV 曲线与峰位**：
   - X 轴电压 (V)、Y 轴 dQ/dV (Ah/V)；**充电分支与放电分支分两个面板**（充电橙色 `#d97706`，放电蓝色 `#2563eb`），虚线网格、刻度与零线。
   - **多循环切换**：2 个及以上循环时顶部出现 `循环 1`、`循环 2`… 与 `叠加全部循环` 按钮；单循环视图显示峰位文字标签（如 `3.6 V`），叠加视图在同一坐标系叠画各循环曲线（按循环取色、带图例，峰位只画圆点不写文字标签，避免重叠）。
   - **峰位标记与明细**：峰位画圆点 + 竖直虚线 + 标签；悬停（圆点或下方峰表行）弹出浮层显示循环、分支、峰位电压、峰高 dQ/dV、半峰宽 FWHM；点击固定到「峰位明细」面板，另列出突出度与曲线索引。半峰宽为 `null` 时显示「未计算」。
   - 每个分支面板列出状态（`ok` 检出峰 / `no_peaks` 有曲线但未检出峰 / `insufficient_points` 有效曲线点不足 / `no_data` 该分支无数据）、曲线点/采样点/分支段/容量/能量统计，以及可点击的峰表。
3. **容量与效率表（逐循环）**：充电/放电容量 (Ah)、充电/放电能量 (Wh)、库伦效率 CE、能量效率 EE（源 JSON 比值为 1 表示 100 %，显示时 ×100 并标 `%`）；任一值为 `null` 时单元格显示「未计算」，不写作 0。
4. **老化摘要**：直接取自 `aging_summary`，不补算：
   - 容量：放电/充电容量斜率 (Ah/cycle)、放电容量衰减速率 (%/cycle)、容量保持率 (%)、库伦效率斜率、老化统计循环数；`null` 显示「未计算」并给出原因提示。
   - 峰位漂移：充电/放电分支分别展示 `dominant`（主峰逐循环点、漂移 ΔV、斜率 V/cycle、峰高斜率）与 `tracks`（参考峰位、匹配循环数、漂移、斜率、峰高斜率、匹配点）；`drift_v` 为 `null` 显示「未计算」，`tracks` 为空时明确说明「未形成匹配 ≥2 个循环的参考峰跟踪」。
   - `aging_summary`、`capacity`、`peak_drift` 任一缺失时显示「未提供」说明，不推测、不编造。
5. **警告**：顶层 `warnings` 单独成卡；`cycles[].warnings` 按循环列在「每循环警告」卡中，全部无警告时显示「所有循环均无警告」。
6. **声明与假设**：顶部醒目标注「增量容量（dQ/dV）分析仅作辅助，不能替代电化学诊断、寿命评估或安全认证」并附 JSON 的 `disclaimer` 原文（缺失时用固定声明兜底）；底部再次标注同一固定声明。`assumptions`、`not_evaluated` 各自成卡。
7. **数据提示与缺失字段**：读取截断、非法数值、无效曲线点/峰被跳过、`aging_summary` 长度或 `cycle_count` 与 `cycles` 不一致等列入「数据提示」；缺失的契约字段列入「缺失字段（已按缺省处理）」。

## 降级行为（不白屏、不编造）

| 输入情形 | `data-kind` | 页面 |
|---|---|---|
| 空文件 / 纯空白 | `empty` | 「文件为空」+ 重新生成提示 |
| JSON 解析失败 / 截断 | `invalid-json` | 「JSON 解析失败」+ 错误信息 + 转义后的原文节选 |
| 顶层不是对象（数组/字符串/数字/布尔/null） | `non-result` | 「该文件不是 JSON 对象」+ 实际类型 |
| 对象缺少 `schema` | `non-result` | 「该 JSON 不是电池 dQ/dV 分析结果」+ 顶层字段 chips + 节选 |
| `schema` 不是 `battery-dqdv.result.v1` | `non-result` | 列出检测到的 schema；同为 `battery-dqdv*` 时提示是另一版本输出 |
| `schema` 匹配但 `cycles` 缺失/非数组/为空/无有效循环对象 | `incomplete` | 「电池 dQ/dV JSON 结构不完整」+ 问题清单 + 已有字段 |
| `cycles` 合法但 `curve` 全为 `null`（`--curve none`） | `battery-result` | 顶部醒目说明未内嵌曲线；不画 SVG，仍显示峰表、容量效率表、老化摘要 |
| 部分循环/分支缺曲线、缺 `dqdv` 或缺字段 | `battery-result` | 对应分支面板显示降级说明；其余照常渲染；「缺失字段」「部分降级」提示 |
| 部分 `cycles` 元素不是对象 | `battery-result` | 跳过并写入「数据提示」，有效循环继续渲染 |
| 读取失败 | `read-error` | 中文原因映射 + 错误信息；可重试错误提供「重试读取」按钮 |
| 非 `file-preview` 请求或缺文件引用 | `unsupported` | 说明无法预览 |

安全：所有来自 JSON、文件名、列名、单位、循环标识的文本经 `escapeHtml` 转义；主题色经 `safeColor` 白名单校验；曲线颜色只来自内置常量；图表 `clipPath` id 由内部视图键清洗生成；Widget 不调用 `context.network`，不发起任何网络请求。

## 输入数据契约（以真实 JSON 为准）

只读参考：`../battery-dqdv/references/input_format.md` 第 7 节、`../battery-dqdv/output/example_result.json`、`../battery-dqdv/scripts/battery_dqdv.py` 的结果组装代码。

关键字段（`schema: battery-dqdv.result.v1`）：

- `tool`: `{name, version}`；`inputs`: `{files[], columns{time,voltage,current,cycle,capacity,mode}, options{...}}`；`units` 字典。
- `cycles[]`: `{id, source, cycle, order_index, charge{capacity_ah, energy_wh, n_points, n_runs, voltage_min, voltage_max}, discharge{...}, coulombic_efficiency, energy_efficiency, dqdv{charge, discharge}, warnings[]}`。
- `dqdv.<branch>`: `{status, peaks[], curve, stats}`：
  - `status` 取值 `ok` / `no_peaks` / `insufficient_points` / `no_data`；
  - **峰对象真实字段为 `{v, height, prominence, fwhm_v, index}`**（曲线点 `{v, dqdv, q, n}`）；实现同时兼容解析 `voltage_v` / `fwhm` 别名，但以 `v` / `fwhm_v` 为准；
  - `curve` 在 `--curve none` 时为 `null`，否则为按电压升序的有效点数组；解析时过滤非有限 `v`/`dqdv` 并写入数据提示。
- `aging_summary`: `{cycle_count, cycle_ids, capacity{charge_ah[], discharge_ah[], coulombic_efficiency[], energy_efficiency[], charge_capacity_slope_ah_per_cycle, discharge_capacity_slope_ah_per_cycle, discharge_capacity_slope_pct_per_cycle, coulombic_efficiency_slope_per_cycle, capacity_retention_pct}, peak_drift{charge{dominant{points[], drift_v, slope_v_per_cycle, slope_height_per_cycle}, tracks[{ref_v, matched_cycles, points[], drift_v, slope_v_per_cycle, slope_height_per_cycle}]}, discharge{...}}}`。
- `warnings[]`、`assumptions[]`、`not_evaluated[]`、`disclaimer`。
- 所有 `null` 表示不可计算；页面以「未计算」展示，不当作 0。

样例（`samples/data/`，7 个，均为合成/示例数据，无真实实验数据）：

| id | 来源 | 用途 |
|---|---|---|
| `default` | 用 `battery-dqdv/scripts/battery_dqdv.py` 对 `references/example_cycle.csv` 重新生成，sha256 与 `battery-dqdv/output/example_result.json` 一致（`84dcdd9e…6621`，80,812 B） | 主样例：2 循环、4 分支曲线、4 个峰、完整老化指标 |
| `no-curve` | 同命令加 `--curve none` 真实生成 | `curve` 全为 `null` 的降级（峰位与老化仍在） |
| `partial` | 手写合成夹具 | 3 个有效循环 + 1 个 `null` 条目；缺 `dqdv`、缺曲线、`null` 效率/能量、空 `tracks`、逐循环警告 |
| `missing-fields` | 手写：schema 匹配但缺 `cycles` | `incomplete` 降级页 |
| `malformed` | 手写：截断 JSON，内含 `<script>` 载荷 | `invalid-json` 降级 + 转义 |
| `other-json` | 手写：普通配置 JSON，内含 `<img>` 载荷 | `non-result` 降级 + 转义 |
| `empty` | 0 字节 | `empty` 降级 |

`npm run samples:sync` 会由 `samples/data/*.json` 生成 `samples/<id>.json`（RenderRequest）、`preview/fixtures.json` 夹具并回写 `manifest.json` 的 `samples`。

## 工程结构

```
battery-dqdv-preview/
├── manifest.json                  Widget 声明（displayName/版本/extensions/capabilities/samples）
├── package.json / package-lock.json
├── tsconfig.json / tsdown.config.ts / widget-toolchain.json
├── src/
│   ├── widget.ts                  胶水：主题、文件分块读取、视图切换、峰位悬停/点击事件委托
│   ├── widget-host.ts             入口：runWidgetHost
│   └── core/
│       ├── escape.ts              HTML 转义
│       ├── format.ts              数值/null/百分比/字节格式化
│       ├── file-reader.ts         context.files.read 分块（base64）+ revision 防拼接 + 截断 + 有限重试
│       ├── model.ts               契约解析、降级分类、null/异常值容错、一致性校验（纯函数）
│       ├── chart.ts               坐标域/刻度/线性映射/曲线路径/峰位标记与标签避让/SVG（纯函数）
│       └── render.ts              结果页/降级页/峰位明细的 HTML+CSS 渲染（纯函数）
├── samples/                       样例 RenderRequest（data/ 为样例原文）
├── preview/fixtures.json          check 用的样例文件内容夹具（不随上传 ZIP 打包）
├── scripts/                       rename-iife / sync-samples / render-snapshots
├── tests/                         5 个 node --test 测试文件，共 54 项
└── output/                        发布回执、测试日志、离线渲染快照（索引见 output/VERIFICATION.md）
```

## 命令

```bash
npm ci                 # 安装依赖（SDK 0.11.1 + tsdown 0.22.14 + typescript 5.9.3）
npm test               # 54 项单元测试（escape/format、file-reader、model、chart、render）
npm run build          # tsc --noEmit && tsdown（IIFE，minify）&& 改名 dist/widget.js
bohr-widget check . --json
bohr-widget doctor . --json
npm run snapshots      # 生成 output/render-snapshots/*.html 与 summary.json（不启动浏览器）
bohr-widget pack . --out output/battery-dqdv-preview-0.1.0.zip --json
npm run samples:sync   # 改样例数据后重新生成 RenderRequest/fixtures/manifest.samples
```

## 验证结果（2026-12-18）

- `npm test`：54 通过 / 0 失败（`output/tests.log`）。
- `npm run build`：通过，`dist/widget.js` 136,766 B（< 1 MiB 上限）。
- `bohr-widget check . --json`：`ok=true`，6 项全过（`output/check.json`）。
- `bohr-widget doctor . --json`：`ok=true, ready=true, hostCompatibility=unknown`（`output/doctor.json`）。
- `bohr-widget pack`：`ok=true`，ZIP 147,655 B，sha256 `bd87ccfc0f661b7f5a36ccf8c9249aab3ef78ad50878fc9c5c3733942bd126c8`，9 个资源（`dist/widget.js` + `manifest.json` + 7 个 `samples/*.json`）；唯一 warning 是 `preview/fixtures.json` 不随上传包（预期，`output/pack.json`）。
- 离线渲染快照：7 个样例（`output/render-snapshots/`，`summary.json` 记录 SVG 数/曲线路径数/峰标记数/峰表行数/视图数/循环与曲线点数）。
- 平台：private 发布成功（widgetId `6YQR8-NmPsEJMz4H`，v1 `cebfab10489d6d9b855a333d953294a6`），`versions submit-review` 成功进入 `pending_review` / `public`。详见 [STATUS.md](./STATUS.md) 与 `output/VERIFICATION.md`。

## 读取与重试

沿用 `context.files.read` 分块读取：每块 64 KiB、以 base64 请求并按字节拼接（避免 utf8 分块切断多字节字符）、首块返回的 `revision` 作为后续块 `expectedRevision`、首块遇 `resource-limit` 自动减半块长、文件超过 4 MiB 只嗅探首块并标记截断。`exception` 或 `retryable` 失败自动重试 1 次（间隔 150 ms）；`permission-denied`、`invalid-encoding` 不重试；最终失败显示原因并提供手动「重试读取」按钮。旧 Host 只返回 `{content, encoding}` 时按整份文件兼容。

## 限制与待用户事项

- 本机禁止启动浏览器/Playwright/CDP 与 `bohr-widget dev`，**没有做真实玻尔客户端 UI 目检**；曲线坐标/峰标记/视图切换/明细均由 Node 单测与离线 HTML 快照验证，浮层定位、点击手感与不同面板宽度下的实际排版需在玻尔客户端打开样例确认。
- `contributes.widget.extensions = ["json"]` 会接管工作区全部 `.json` 预览，非 `battery-dqdv.result.v1` 的 JSON 依赖本 Widget 的降级页。
- 超过约 8 个循环时叠加视图循环取色（8 色循环复用）；非常多峰位时单循环标签做了简单避让但可能仍拥挤，可切换叠加视图避免文字重叠。
- 未做图片导出、多文件对比、曲线点级别悬停或大数据虚拟化；曲线点全部内联到 HTML，极端大的 `curve` 数组会使 HTML 体积上升（解析阶段仍受 4 MiB 读取上限约束）。
- 公开上架尚未完成：`versions submit-review` 已成功，版本 v1 处于 `pending_review` / `public`；需等平台审核通过后再 `bohr widgets set-visibility 6YQR8-NmPsEJMz4H public`（本次未执行，待用户决定）。
- 服务端 `release-checks` 的 `security` warning 来自打包进 `dist/widget.js` 的 SDK 运行时（`network-api` 特征），本 Widget 自身不发起网络请求。
- 未执行 `bohr-widget dev`、未启动任何浏览器。

## 已知坑

- `wsweep` 会把工程根必需的 `manifest.json`、`widget-toolchain.json`、`tsdown.config.ts`、`.widget-build-receipt.json` 当散落文件，已在 `.wsproject` 的 `keep_in_root` 登记，不要移除。
- 改样例数据后必须 `npm run samples:sync`，否则 `check` 的 fixtures 覆盖检查会失败；`manifest.json` 的 `samples` 也由该脚本回写。
- `preview/fixtures.json` 只供本地 `check` 使用，不进上传包；`pack` 的 warning 属预期。
- 测试直接跑 `.ts`（Node v24 原生类型剥离），只使用可擦除的 TS 语法（无 enum/namespace），类型导入需带 `type` 关键字。
- 真实 JSON 的峰位字段是 `v`、`fwhm_v`（不是 `voltage_v`）；修改解析时不要只按文档示例的猜测字段名改。
- `bohr-widget` 全局 CLI 为 0.7.2；在工程目录内 `npx bohr-widget` 会解析到本地 0.11.1（SDK 自带），构建/检查/打包请用全局 `bohr-widget`，保证与 `widget-toolchain.json` 的 `createdWithCli: 0.7.2` 一致。

## 开源许可与仓库

- GitHub：https://github.com/shen1950/battery-dqdv-preview
- 许可证：MIT（见 [LICENSE](./LICENSE)）
