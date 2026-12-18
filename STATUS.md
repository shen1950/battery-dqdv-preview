# STATUS — battery-dqdv-preview

## 目标

开发并发布玻尔 `file-preview` Widget「电池 dQ/dV 分析结果预览」（`battery-dqdv-preview`）：打开 `battery-dqdv` 技能产出的 `schema: battery-dqdv.result.v1` JSON 时，渲染多循环充/放电 dQ/dV 曲线与峰位标记（可切换循环或叠加）、容量/效率表、老化摘要（容量衰减斜率、保持率、主峰漂移与 tracks）、每循环警告、假设与醒目的免责声明；对缺曲线、缺字段、部分循环、非本 schema、畸形、空 JSON 友好降级，全文本转义、不联网。

## 当前状态（2026-12-18）

- 本地工程完成：`src/core/*` 纯逻辑与 `src/widget.ts` 胶水分离；7 个样例（真实示例 JSON + 真实生成的 `--curve none` + 5 个手写合成/降级样例）；`preview/fixtures.json` 与 `manifest.json` 的 `samples` 由 `npm run samples:sync` 生成。
- 本地验证全部通过：
  - `npm test`：54/54 通过（`output/tests.log`）
  - `tsc --noEmit`：通过
  - `npm run build`：`dist/widget.js` 136,766 B（< 1 MiB）
  - `bohr-widget check . --json`：`ok=true`，6 项全过（`output/check.json`）
  - `bohr-widget doctor . --json`：`ok=true, ready=true, hostCompatibility=unknown`（`output/doctor.json`）
  - `bohr-widget pack`：`ok=true`，ZIP 147,655 B，9 个资源，sha256 `bd87ccfc0f661b7f5a36ccf8c9249aab3ef78ad50878fc9c5c3733942bd126c8`（`output/pack.json`）
  - 离线渲染快照：7 个 HTML + `summary.json`（`output/render-snapshots/`）
- 平台发布（`bohr` CLI 3.2.0，个人账号 AccessKey 已登录）：
  - 查重：`bohr widgets list --query battery-dqdv` 0 条（`output/widgets-list-before.json`）。
  - `+publish --visibility private --dry-run`：4 步计划，digest 与 ZIP 一致（`output/publish-dryrun.json`）。
  - private 真实发布：**成功**。`widgetId = 6YQR8-NmPsEJMz4H`，`mode = created`，`versionId = cebfab10489d6d9b855a333d953294a6`（v1，`status = active`，`visibility = private`），4 步完成（upload/commit/release-checks/publish）；`releaseChecks.publishable = true`，package/manifest/bundle/package_limits/entry passed，security 为 SDK 自带 `network-api` warning（`output/publish-private.json`、`output/release-checks.json`）。
  - 送审：`bohr widgets versions submit-review cebfab10489d6d9b855a333d953294a6` **成功**，返回 `data.version.status = pending_review`、`visibility = public`（`output/submit-review.json`）。送审后复核：versions list 显示 v1 `pending_review` / `public`；`widgets get` 的 widget 级 `visibility` 仍为 `private`、`package.status = preview`（`output/versions-list-after-review.json`、`output/widget-get-after-review.json`）。
- 回执与离线渲染快照在 `output/`（索引见 `output/VERIFICATION.md`）。

## 发布标识

| 项 | 值 |
|---|---|
| widgetId | `6YQR8-NmPsEJMz4H` |
| versionId（v1） | `cebfab10489d6d9b855a333d953294a6` |
| visibility（当前） | 版本 `pending_review` / `public`；Widget 级仍 `private` |
| bundle digest / ZIP sha256 | `sha256:bd87ccfc0f661b7f5a36ccf8c9249aab3ef78ad50878fc9c5c3733942bd126c8` |
| uploadSessionId | `16ae83ee-28d5-4b1e-8984-9fa88b1bc76d` |
| rollback | `bohr widgets versions unpublish cebfab10489d6d9b855a333d953294a6`（未执行，仅备查） |

## 下一步（待用户）

1. 在玻尔客户端/网页实际打开 7 个 sample 目检渲染与交互（本机严禁启动浏览器/`bohr-widget dev`，未做真实 UI 目检）：重点看曲线在窄面板下的排版、峰位浮层定位、循环切换与叠加视图、点击固定明细。
2. 等待平台公开审核结果：`pending_review` 期间未调用 `set-visibility public`（需要审核通过的版本才允许）。通过后如需公开执行 `bohr widgets set-visibility 6YQR8-NmPsEJMz4H public`；若想撤回送审或恢复私有活跃版本，用 `bohr widgets versions ...` 处理（本次未擅自动作）。
3. 如需绑定 Agent：`bohr agents dev widget-bindings available --agent <agent-id>` 后按手册 set。
4. 若后续要更新版本：改代码 → `npm test` → `npm run build` → `npm run snapshots` → `bohr-widget pack . --out output/battery-dqdv-preview-0.1.0.zip --json` → `bohr widgets +publish --file ... --widget 6YQR8-NmPsEJMz4H --visibility private`。

## 已知坑

- `file-preview` 只能按扩展名匹配；`extensions:["json"]` 会接管工作区全部 `.json` 预览，非本 schema JSON 依赖本 Widget 的降级卡片。
- 真实 `battery-dqdv.result.v1` 的峰位字段是 `v`、`fwhm_v`（`references/input_format.md` 第 7 节示例也是 `v`）；实现兼容 `voltage_v` 别名但以真实字段为准。
- `curve` 为 `null`（`--curve none`）是合法降级状态，不算缺失字段；缺失 `curve` 键才记入 `missingFields`。
- `context.files.read` 统一用 base64 分块 + 字节拼接 + TextDecoder；首块 `resource-limit` 自动减半；旧 Host 无游标字段时按单次完整响应兼容；可重试失败自动重试 1 次。
- 无浏览器环境下悬停/点击只验证了纯逻辑（`parsePeakRef`、`findPeak`、`describeFoundPeak`、`renderPeakTooltipHtml`、`renderPeakDetailHtml` 与转义）以及视图按钮/面板一一对应的 HTML 结构，浮层定位与滚动手感需真实客户端确认。
- `security` 扫描 warning `network-api` 来自 SDK 运行时，不阻断发布，本 Widget 不调用 `context.network`。
- `wsweep` 会把根目录必需的 `manifest.json`、`widget-toolchain.json`、`tsdown.config.ts`、`.widget-build-receipt.json` 当散落文件；已在 `.wsproject` 登记 `keep_in_root`，不要移除。
- 在工程内直接跑 `npx bohr-widget` 会解析到本地 SDK 0.11.1 的 bin，而非全局 0.7.2；构建/检查/打包统一用全局 `bohr-widget`（与 `widget-toolchain.json` 一致）。
- 送审后版本状态由 `active/private` 变为 `pending_review/public`，widget 级 visibility 仍是 `private`；public 切换必须等审核通过。
