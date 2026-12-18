import {
  BRANCH_COLORS,
  cycleColor,
  renderChartSvg,
  type ChartPeak,
  type ChartSeries,
  type PeakRef,
} from "./chart.ts";
import { escapeHtml } from "./escape.ts";
import { fmtBytes, fmtNullableNumber, fmtPercentValue, fmtRatioPercent, trimNumber } from "./format.ts";
import {
  BRANCH_LABELS,
  BRANCH_ORDER,
  CURVE_STATUS_LABELS,
  DEFAULT_DISCLAIMER,
  DISCLAIMER_CORE,
  type BatteryResult,
  type Branch,
  type BranchDqdv,
  type Cycle,
  type EmptyContent,
  type IncompleteContent,
  type InvalidJsonContent,
  type NonResultContent,
  type ParsedContent,
  type Peak,
} from "./model.ts";

export const WIDGET_VERSION = "0.1.0";

export function safeColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const text = value.trim();
  if (text === "" || text.length > 64) return fallback;
  if (/^#[0-9a-fA-F]{3,8}$/.test(text)) return text;
  if (/^[a-zA-Z]{3,24}$/.test(text)) return text;
  if (/^rgba?\(\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*){2,3}\)$/.test(text)) return text;
  if (/^hsla?\(\s*[\d.]+(?:deg)?\s*(,\s*[\d.]+%?\s*){2,3}\)$/.test(text)) return text;
  return fallback;
}

export function describeReadFailure(reason: string): string {
  switch (reason) {
    case "permission-denied":
      return "当前预览没有获得读取该文件的权限（files.read）。";
    case "resource-limit":
      return "读取请求超出宿主授予的额度或大小限制。";
    case "timeout":
      return "读取文件超时。";
    case "unsupported":
      return "当前宿主不支持读取该文件。";
    case "invalid-reference":
      return "文件引用无效或已失效，请重新打开该文件。";
    case "revision-conflict":
      return "文件在读取过程中发生了变化，请重新打开预览。";
    case "internal-error":
      return "宿主内部错误导致读取失败。";
    case "render-state-error":
      return "宿主未能准备该文件的预览请求。";
    case "invalid-encoding":
      return "文件内容编码异常，无法解码为文本。";
    case "exception":
      return "读取文件时发生异常。";
    default:
      return "无法读取文件内容。";
  }
}

export const WIDGET_CSS = `
* { box-sizing: border-box; }
html, body { height: 100%; min-height: 0; margin: 0; }
body { font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif; overflow: hidden; background: var(--dq-bg, #ffffff); color: var(--dq-fg, #17212b); }
.dq-root { position: relative; height: 100%; min-height: 0; min-width: 0; overflow: auto; -webkit-overflow-scrolling: touch; background: var(--dq-bg, #ffffff); color: var(--dq-fg, #17212b); }
.dq-root button { font: inherit; }
.dq { max-width: 1020px; margin: 0 auto; padding: 16px 18px 28px; display: flex; flex-direction: column; gap: 14px; line-height: 1.55; font-size: 14px; }
.dq h1, .dq h2, .dq h3, .dq p { margin: 0; }
.dq code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: rgba(127, 127, 127, 0.14); border-radius: 4px; padding: 1px 5px; word-break: break-all; }
.dq-muted { color: var(--dq-muted-fg, #5b6673); font-size: 13px; }
.dq-head { display: flex; flex-direction: column; gap: 8px; }
.dq-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dq-title-row h1 { font-size: 19px; font-weight: 650; word-break: break-all; }
.dq-file { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; color: var(--dq-muted-fg, #5b6673); word-break: break-all; }
.dq-badge { display: inline-block; font-size: 12px; font-weight: 600; padding: 2px 9px; border-radius: 999px; background: rgba(37, 99, 235, 0.13); border: 1px solid rgba(37, 99, 235, 0.35); white-space: nowrap; }
.dq-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--dq-muted-fg, #5b6673); }
.dq-meta span { word-break: break-word; }
.dq-disclaimer { border: 1px solid rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.12); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.dq-disclaimer strong { font-size: 14px; }
.dq-disclaimer p { color: var(--dq-fg, #17212b); }
.dq-disclaimer-bottom { border-style: dashed; }
.dq-card { border: 1px solid var(--dq-border, #dbe1e8); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dq-card h2 { font-size: 15px; font-weight: 650; }
.dq-card h3 { font-size: 13.5px; font-weight: 650; }
.dq-card ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.dq-card li { overflow-wrap: anywhere; }
.dq-card-warn { border-color: rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.08); }
.dq-card-soft { border-style: dashed; }
.dq-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.dq-chip { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; padding: 1px 7px; border-radius: 5px; background: rgba(127, 127, 127, 0.12); border: 1px solid var(--dq-border, #dbe1e8); overflow-wrap: anywhere; }
.dq-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.dq-stat { border: 1px solid var(--dq-border, #dbe1e8); border-radius: 10px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dq-stat-label { font-size: 11.5px; color: var(--dq-muted-fg, #5b6673); }
.dq-stat-value { font-size: 17px; font-weight: 650; word-break: break-word; }
.dq-stat-hint { font-size: 11px; color: var(--dq-muted-fg, #5b6673); word-break: break-word; }
.dq-stat-good { border-color: rgba(22, 163, 74, 0.45); }
.dq-stat-warn { border-color: rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.08); }
.dq-sub { font-size: 12px; color: var(--dq-muted-fg, #5b6673); }
.dq-subhead { font-size: 12.5px; font-weight: 650; }
.dq-overview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px; align-items: start; }
.dq-subcard { border: 1px solid var(--dq-border, #dbe1e8); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dq-file-item { display: flex; flex-direction: column; gap: 4px; border-bottom: 1px dashed var(--dq-border, #dbe1e8); padding-bottom: 6px; }
.dq-file-item:last-child { border-bottom: none; padding-bottom: 0; }
.dq-file-name { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.dq-options { margin: 0; display: grid; grid-template-columns: 1fr; gap: 4px; }
.dq-option { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; border-bottom: 1px dashed var(--dq-border, #dbe1e8); padding-bottom: 3px; min-width: 0; }
.dq-option dt { color: var(--dq-muted-fg, #5b6673); font-size: 12px; margin: 0; }
.dq-option dd { margin: 0; font-weight: 600; font-size: 12.5px; text-align: right; word-break: break-word; }
.dq-chart-head { display: flex; flex-direction: column; gap: 2px; }
.dq-chart-area { position: relative; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.dq-toolbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.dq-tab { appearance: none; font-size: 12.5px; padding: 4px 11px; border-radius: 999px; border: 1px solid var(--dq-border, #dbe1e8); background: transparent; color: var(--dq-fg, #17212b); cursor: pointer; }
.dq-tab.is-active { background: var(--dq-primary, #0b6bcb); border-color: var(--dq-primary, #0b6bcb); color: #ffffff; }
.dq-view[hidden] { display: none; }
.dq-chart-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 12px; align-items: start; }
.dq-branch-panel { border: 1px solid var(--dq-border, #dbe1e8); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dq-branch-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dq-branch-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
.dq-status { font-size: 11.5px; font-weight: 600; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--dq-border, #dbe1e8); white-space: nowrap; }
.dq-status-ok { border-color: rgba(22, 163, 74, 0.45); background: rgba(22, 163, 74, 0.1); color: #166534; }
.dq-status-warn { border-color: rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.1); color: #92400e; }
.dq-svg { display: block; width: 100%; height: auto; font-family: inherit; }
.dq-grid { stroke: var(--dq-border, #dbe1e8); stroke-width: 0.7; stroke-dasharray: 3 3; }
.dq-axis-line { stroke: #94a3b8; stroke-width: 1; }
.dq-zero { stroke: #94a3b8; stroke-width: 1; stroke-dasharray: 5 4; }
.dq-axis { fill: var(--dq-muted-fg, #5b6673); font-size: 10px; }
.dq-axis-title { fill: var(--dq-muted-fg, #5b6673); font-size: 11px; font-weight: 600; }
.dq-peak-mark { cursor: pointer; }
.dq-peak-guide { stroke-width: 0.8; stroke-dasharray: 2 3; opacity: 0.45; }
.dq-peak-mark:hover .dq-peak-dot, .dq-peak-mark.is-selected .dq-peak-dot { stroke: var(--dq-fg, #17212b); stroke-width: 2.4; }
.dq-peak-label { font-size: 10px; font-weight: 600; pointer-events: none; user-select: none; }
.dq-curve { vector-effect: non-scaling-stroke; }
.dq-no-curve { border: 1px dashed var(--dq-border, #dbe1e8); border-radius: 8px; padding: 10px 12px; background: rgba(127, 127, 127, 0.06); font-size: 12.5px; display: flex; flex-direction: column; gap: 4px; }
.dq-empty-inline { border: 1px solid rgba(217, 119, 6, 0.55); background: rgba(217, 119, 6, 0.1); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.dq-legend { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; color: var(--dq-muted-fg, #5b6673); }
.dq-legend-item { display: inline-flex; align-items: center; gap: 4px; }
.dq-legend-swatch { width: 14px; height: 3px; border-radius: 2px; display: inline-block; flex: none; }
.dq-table-wrap { overflow-x: auto; }
.dq-table { border-collapse: collapse; width: 100%; font-size: 12.5px; }
.dq-table th, .dq-table td { border: 1px solid var(--dq-border, #dbe1e8); padding: 4px 8px; text-align: right; white-space: nowrap; }
.dq-table thead th { background: rgba(127, 127, 127, 0.1); font-weight: 600; }
.dq-table tbody th { background: rgba(127, 127, 127, 0.06); font-weight: 600; text-align: left; }
.dq-table td.dq-left, .dq-table th.dq-left { text-align: left; white-space: normal; }
.dq-table td.dq-wrap { white-space: normal; min-width: 160px; overflow-wrap: anywhere; }
.dq-table td.dq-null { color: var(--dq-muted-fg, #6b7280); }
.dq-table tr[data-peak] { cursor: pointer; }
.dq-table tr[data-peak]:hover td { background: rgba(37, 99, 235, 0.06); }
.dq-table tr[data-peak].is-selected td { background: rgba(37, 99, 235, 0.12); }
.dq-tooltip { position: absolute; display: none; z-index: 5; pointer-events: none; width: max-content; max-width: 260px; background: var(--dq-bg, #ffffff); color: var(--dq-fg, #17212b); border: 1px solid var(--dq-border, #dbe1e8); border-radius: 8px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18); padding: 8px 10px; font-size: 12px; line-height: 1.5; }
.dq-tip-hint { margin-top: 6px; font-size: 11px; color: var(--dq-muted-fg, #5b6673); }
.dq-detail-grid { margin: 0; display: grid; grid-template-columns: 1fr; gap: 3px; }
.dq-detail-item { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
.dq-detail-item dt { color: var(--dq-muted-fg, #5b6673); font-size: 12px; margin: 0; }
.dq-detail-item dd { margin: 0; font-weight: 600; font-size: 12.5px; text-align: right; word-break: break-word; }
.dq-pinned { border: 1px dashed var(--dq-border, #dbe1e8); border-radius: 10px; padding: 9px 12px; display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; }
.dq-pinned-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dq-pinned .dq-detail-grid { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
.dq-cycle-warns { display: flex; flex-direction: column; gap: 6px; }
.dq-cycle-warn { border-bottom: 1px dashed var(--dq-border, #dbe1e8); padding-bottom: 6px; display: flex; flex-direction: column; gap: 3px; }
.dq-cycle-warn:last-child { border-bottom: none; padding-bottom: 0; }
.dq-branch-drift { display: flex; flex-direction: column; gap: 6px; border-top: 1px dashed var(--dq-border, #dbe1e8); padding-top: 10px; }
.dq-drift-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dq-empty-card { border: 1px dashed var(--dq-border, #dbe1e8); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 8px; background: rgba(127, 127, 127, 0.06); }
.dq-empty-card p { overflow-wrap: anywhere; }
.dq-warn-inline { color: #b45309; }
.dq-code { margin: 0; padding: 8px 10px; border-radius: 6px; background: rgba(127, 127, 127, 0.12); border: 1px solid var(--dq-border, #dbe1e8); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.dq-problem-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.dq-loading { display: flex; align-items: center; justify-content: center; min-height: 160px; padding: 24px; font-size: 14px; color: var(--dq-muted-fg, #5b6673); text-align: center; }
.dq-action { appearance: none; font-size: 13px; padding: 6px 14px; border-radius: 6px; border: 1px solid var(--dq-primary, #0b6bcb); background: var(--dq-primary, #0b6bcb); color: #ffffff; cursor: pointer; align-self: flex-start; }
.dq-foot { font-size: 12px; color: var(--dq-muted-fg, #5b6673); padding-top: 4px; }
@media (max-width: 560px) {
  .dq { padding: 12px 10px 20px; }
  .dq-title-row h1 { font-size: 17px; }
  .dq-stats { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); }
  .dq-stat-value { font-size: 15px; }
  .dq-chart-grid { grid-template-columns: 1fr; }
}
`;

function page(kind: string, inner: string): string {
  return `<div class="dq" data-kind="${kind}">${inner}<footer class="dq-foot">battery-dqdv-preview v${WIDGET_VERSION} · 离线渲染，不发起网络请求</footer></div>`;
}

function noticeHead(title: string, fileName: string): string {
  return `<header class="dq-head"><div class="dq-title-row"><h1>${escapeHtml(title)}</h1>${
    fileName ? `<span class="dq-file">${escapeHtml(fileName)}</span>` : ""
  }</div></header>`;
}

function statCard(value: string, label: string, hint: string, tone = ""): string {
  return `<div class="dq-stat${tone ? ` ${tone}` : ""}"><div class="dq-stat-value">${escapeHtml(value)}</div><div class="dq-stat-label">${escapeHtml(label)}</div>${
    hint ? `<div class="dq-stat-hint">${escapeHtml(hint)}</div>` : ""
  }</div>`;
}

export interface DetailItem {
  label: string;
  value: string;
}

function renderDetailGrid(items: DetailItem[]): string {
  return `<dl class="dq-detail-grid">${items
    .map((item) => `<div class="dq-detail-item"><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`)
    .join("")}</dl>`;
}

function withUnit(value: number | null | undefined, unit: string, digits = 4, nullText = "未计算"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return nullText;
  return `${trimNumber(value, digits)} ${unit}`;
}

function statusLabel(status: string): string {
  if (status === "") return "状态未提供";
  return CURVE_STATUS_LABELS[status] ?? status;
}

function statusTone(status: string): string {
  if (status === "ok") return "dq-status-ok";
  if (status === "no_peaks") return "";
  return "dq-status-warn";
}

function curveFallbackText(branch: Branch, data: BranchDqdv): string {
  if (!data.present) return `该循环缺少 dqdv.${branch} 数据，无法绘制${BRANCH_LABELS[branch]}分支曲线。`;
  switch (data.curveState) {
    case "null":
      return "curve 为 null（生成时可能使用了 --curve none），未内嵌曲线数据。";
    case "missing":
      return "该分支缺少 curve 字段，无法绘制曲线。";
    case "empty":
      return "curve 为空数组（有效曲线点为 0），无法绘制曲线。";
    case "invalid":
      return "curve 数组中没有有效曲线点（v 与 dqdv 需为有限数字）。";
    default:
      return "没有可绘制的曲线数据。";
  }
}

function branchSeries(cycle: Cycle, branch: Branch, cycleIndex: number): ChartSeries {
  const data = cycle.dqdv[branch];
  const peaks: ChartPeak[] = data.peaks.map((peak, peakIndex) => ({
    v: peak.v,
    height: peak.height,
    fwhm: peak.fwhmV,
    ref: { cycleIndex, branch, peakIndex },
    showLabel: true,
  }));
  return {
    key: `cycle-${cycleIndex}-${branch}`,
    label: `${BRANCH_LABELS[branch]}分支`,
    color: BRANCH_COLORS[branch],
    points: data.curve.map((p) => ({ v: p.v, dqdv: p.dqdv })),
    peaks,
  };
}

function peakTableHtml(cycle: Cycle, branch: Branch, cycleIndex: number): string {
  const data = cycle.dqdv[branch];
  if (data.peaks.length === 0) {
    return `<p class="dq-sub">未检出峰（状态：${escapeHtml(statusLabel(data.status))}）。</p>`;
  }
  const rows = data.peaks
    .map((peak, peakIndex) => {
      const fwhm = peak.fwhmV === null ? "未计算" : `${trimNumber(peak.fwhmV, 4)} V`;
      const prominence = peak.prominence === null ? "未计算" : trimNumber(peak.prominence, 4);
      return `<tr data-peak="${cycleIndex}:${branch}:${peakIndex}"><td>${escapeHtml(trimNumber(peak.v, 4))}</td><td>${escapeHtml(trimNumber(peak.height, 4))}</td><td>${escapeHtml(prominence)}</td><td${peak.fwhmV === null ? ' class="dq-null"' : ""}>${escapeHtml(fwhm)}</td><td>${escapeHtml(peak.index === null ? "—" : String(peak.index))}</td></tr>`;
    })
    .join("");
  return `<div class="dq-table-wrap"><table class="dq-table"><thead><tr><th>峰位 (V)</th><th>峰高 (Ah/V)</th><th>突出度 (Ah/V)</th><th>半峰宽 FWHM</th><th>曲线索引</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function branchStatsText(cycle: Cycle, branch: Branch): string {
  const data = cycle.dqdv[branch];
  const stats = data.stats;
  const totals = cycle[branch];
  const nCurve = stats?.nCurvePoints ?? (data.curveState === "present" ? data.curve.length : null);
  const nPoints = stats?.nPoints ?? totals.nPoints;
  const nRuns = stats?.nRuns ?? totals.nRuns;
  const capacity = stats?.capacityAh ?? totals.capacityAh;
  const energy = stats?.energyWh ?? totals.energyWh;
  const parts = [
    `曲线点 ${fmtNullableNumber(nCurve, 0, "—")}`,
    `采样点 ${fmtNullableNumber(nPoints, 0, "—")}`,
    `分支段 ${fmtNullableNumber(nRuns, 0, "—")}`,
    `容量 ${fmtNullableNumber(capacity, 4, "—")} Ah`,
    `能量 ${energy === null ? "未计算" : `${trimNumber(energy, 4)} Wh`}`,
  ];
  return parts.join(" · ");
}

function renderCycleBranchPanel(cycle: Cycle, branch: Branch, cycleIndex: number): string {
  const data = cycle.dqdv[branch];
  const hasCurve = data.curveState === "present" && data.curve.length > 0;
  const chart = hasCurve
    ? renderChartSvg({ viewKey: `cycle-${cycleIndex}-${branch}`, branch, series: [branchSeries(cycle, branch, cycleIndex)] })
    : `<div class="dq-no-curve"><strong>未绘制${BRANCH_LABELS[branch]}曲线</strong><span>${escapeHtml(curveFallbackText(branch, data))}</span></div>`;
  return `<article class="dq-branch-panel" data-branch="${branch}" data-cycle-index="${cycleIndex}">
<div class="dq-branch-head"><span class="dq-branch-dot" style="background:${BRANCH_COLORS[branch]}"></span><h3>${BRANCH_LABELS[branch]}分支</h3><span class="dq-status ${statusTone(data.status)}">${escapeHtml(statusLabel(data.status))}</span></div>
<div class="dq-sub">${escapeHtml(branchStatsText(cycle, branch))}</div>
${chart}
${peakTableHtml(cycle, branch, cycleIndex)}
</article>`;
}

function renderOverlayPanel(result: BatteryResult, branch: Branch): string {
  const series: ChartSeries[] = [];
  const missingCycles: Cycle[] = [];
  let peakCount = 0;
  result.cycles.forEach((cycle, cycleIndex) => {
    const data = cycle.dqdv[branch];
    if (data.curveState === "present" && data.curve.length > 0) {
      series.push({
        key: `cycle-${cycleIndex}`,
        label: `循环 ${cycle.cycle}（${cycle.id}）`,
        color: cycleColor(cycleIndex),
        points: data.curve.map((p) => ({ v: p.v, dqdv: p.dqdv })),
        peaks: data.peaks.map((peak, peakIndex) => ({
          v: peak.v,
          height: peak.height,
          fwhm: peak.fwhmV,
          ref: { cycleIndex, branch, peakIndex },
          showLabel: false,
        })),
      });
      peakCount += data.peaks.length;
    } else {
      missingCycles.push(cycle);
    }
  });
  const badge = `<span class="dq-status">曲线 ${series.length} / ${result.cycles.length} 个循环</span>`;
  const head = `<div class="dq-branch-head"><span class="dq-branch-dot" style="background:${BRANCH_COLORS[branch]}"></span><h3>${BRANCH_LABELS[branch]}分支 · 叠加全部循环</h3>${badge}</div>`;
  if (series.length === 0) {
    return `<article class="dq-branch-panel" data-branch="${branch}" data-overlay="true">${head}<div class="dq-no-curve"><strong>没有可叠加的${BRANCH_LABELS[branch]}曲线</strong><span>所有循环的 ${branch} 分支均未内嵌有效曲线（curve 为 null、空或缺失）。请切换到单个循环查看降级说明与峰位表。</span></div></article>`;
  }
  const chart = renderChartSvg({ viewKey: `overlay-${branch}`, branch, series });
  const legend = `<div class="dq-legend">${series
    .map((s) => `<span class="dq-legend-item"><span class="dq-legend-swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>`)
    .join("")}</div>`;
  const missingNote =
    missingCycles.length > 0
      ? `<p class="dq-sub">未绘制曲线的循环：${escapeHtml(missingCycles.map((c) => `循环 ${c.cycle}`).join("、"))}</p>`
      : "";
  return `<article class="dq-branch-panel" data-branch="${branch}" data-overlay="true">${head}<div class="dq-sub">曲线 ${series.length} 条 · 峰位圆点 ${peakCount} 个（叠加视图不显示峰位文字标签）</div>${chart}${legend}${missingNote}<p class="dq-sub">叠加视图用于对比循环间曲线形状与峰位移动；切换到单个循环可查看峰位标签、峰表与悬停/点击明细。</p></article>`;
}

function renderChartArea(result: BatteryResult): string {
  const parts: string[] = [];
  const subBits = ["X 轴：电压 (V)", "Y 轴：dQ/dV (Ah/V)", "充电/放电分支分面板展示", "悬停或点击峰位圆点或峰表行查看电压、峰高、半峰宽"];
  parts.push(
    `<div class="dq-chart-head"><h2>dQ/dV 曲线与峰位</h2><span class="dq-sub">${escapeHtml(subBits.join(" · "))}</span></div>`,
  );
  const area: string[] = [];
  if (!result.hasCurveData) {
    const lead =
      result.sourceCurveMode === "none"
        ? "未内嵌 dQ/dV 曲线（--curve none）"
        : "没有可绘制的 dQ/dV 曲线数据";
    area.push(
      `<div class="dq-empty-inline" role="status"><strong>${escapeHtml(lead)}</strong><p>${
        result.sourceCurveMode === "none"
          ? "JSON 的 inputs.options.curve 为 none，cycles[].dqdv.*.curve 为 null。下方仍显示峰位表、容量与效率表、老化摘要，不编造曲线。"
          : "所有循环分支的 curve 缺失、为 null 或没有有效曲线点。下方仍显示峰位表、容量与效率表、老化摘要，不编造曲线。"
      }</p></div>`,
    );
  } else if (result.presentCurveBranches < result.totalBranches) {
    area.push(
      `<p class="dq-sub">部分降级：${result.presentCurveBranches} / ${result.totalBranches} 个分支有可用曲线，其余分支以说明与峰位表替代曲线。</p>`,
    );
  }
  if (result.cycles.length > 1) {
    const tabs = result.cycles
      .map(
        (cycle, ci) =>
          `<button type="button" class="dq-tab${ci === 0 ? " is-active" : ""}" data-dq-view="cycle:${ci}" aria-pressed="${ci === 0 ? "true" : "false"}">循环 ${escapeHtml(cycle.cycle)}</button>`,
      )
      .join("");
    area.push(
      `<div class="dq-toolbar" role="group" aria-label="dQ/dV 视图切换"><span class="dq-sub">视图：</span>${tabs}<button type="button" class="dq-tab" data-dq-view="overlay" aria-pressed="false">叠加全部循环</button></div>`,
    );
  }
  result.cycles.forEach((cycle, ci) => {
    const hidden = ci === 0 ? "" : " hidden";
    area.push(
      `<div class="dq-view${ci === 0 ? " is-active" : ""}" data-dq-view-panel="cycle:${ci}"${hidden}><div class="dq-chart-grid">${BRANCH_ORDER.map((branch) => renderCycleBranchPanel(cycle, branch, ci)).join("")}</div></div>`,
    );
  });
  if (result.cycles.length > 1) {
    area.push(
      `<div class="dq-view" data-dq-view-panel="overlay" hidden><div class="dq-chart-grid">${BRANCH_ORDER.map((branch) => renderOverlayPanel(result, branch)).join("")}</div></div>`,
    );
  }
  area.push(`<div id="dq-tooltip" class="dq-tooltip" style="display:none"></div>`);
  area.push(
    `<div id="dq-pinned" class="dq-pinned" aria-live="polite"><span class="dq-muted">点击曲线上的峰位圆点或峰表行，固定显示该峰的电压、峰高、突出度与半峰宽。</span></div>`,
  );
  parts.push(`<div class="dq-chart-area">${area.join("")}</div>`);
  return `<section class="dq-card dq-chart-card">${parts.join("")}</section>`;
}

function renderOverview(result: BatteryResult): string {
  const filesHtml = (() => {
    if (result.inputsMissing) {
      return `<p class="dq-muted">JSON 缺少 inputs 字段，无法展示输入文件、列映射与参数回显。</p>`;
    }
    if (result.inputFiles.length === 0) {
      return `<p class="dq-muted">inputs.files 为空或缺失，没有记录输入文件。</p>`;
    }
    return result.inputFiles
      .map((file) => {
        const metaChips: string[] = [];
        if (file.hasCurrent !== null) metaChips.push(`电流列：${file.hasCurrent ? "有" : "无"}`);
        if (file.hasCapacity !== null) metaChips.push(`容量列：${file.hasCapacity ? "有" : "无"}`);
        if (file.capacitySource !== "") metaChips.push(`容量来源：${file.capacitySource}`);
        if (file.skippedRows !== null) metaChips.push(`跳过行：${file.skippedRows}`);
        if (file.cycleCount !== null) metaChips.push(`文件内循环数：${file.cycleCount}`);
        const colChips = file.columns
          .map((col) => `<span class="dq-chip">${escapeHtml(col.label)}=${escapeHtml(col.column ?? "未使用")}</span>`)
          .join("");
        return `<div class="dq-file-item"><span class="dq-file-name">${escapeHtml(file.file)}</span>${
          metaChips.length > 0 ? `<div class="dq-chips">${metaChips.map((c) => `<span class="dq-chip">${escapeHtml(c)}</span>`).join("")}</div>` : ""
        }${colChips ? `<div class="dq-chips">${colChips}</div>` : ""}</div>`;
      })
      .join("");
  })();

  const sharedColumns =
    !result.inputsMissing && result.columns.length > 0
      ? `<div><p class="dq-sub">统一列映射（inputs.columns）：</p><div class="dq-chips">${result.columns
          .map((col) => `<span class="dq-chip">${escapeHtml(col.label)}=${escapeHtml(col.column ?? "未使用")}</span>`)
          .join("")}</div></div>`
      : "";

  const optionsHtml = result.optionsMissing
    ? `<p class="dq-muted">inputs.options 缺失，无法展示分析参数。</p>`
    : result.options.length === 0
      ? `<p class="dq-muted">inputs.options 为空，没有可展示的参数。</p>`
      : `<dl class="dq-options">${result.options
          .map((opt) => `<div class="dq-option"><dt>${escapeHtml(opt.label)}</dt><dd>${escapeHtml(opt.value)}</dd></div>`)
          .join("")}</dl>`;

  const unitsHtml = result.unitsMissing
    ? `<p class="dq-muted">JSON 缺少 units 字段。</p>`
    : result.units.length === 0
      ? `<p class="dq-muted">units 为空对象。</p>`
      : `<div class="dq-chips">${result.units
          .map((unit) => `<span class="dq-chip">${escapeHtml(unit.key)}=${escapeHtml(unit.value)}</span>`)
          .join("")}</div>`;

  return `<section class="dq-card"><h2>输入与参数概览</h2><div class="dq-overview-grid">
<div class="dq-subcard"><h3>输入文件与列映射</h3>${filesHtml}${sharedColumns}</div>
<div class="dq-subcard"><h3>分析参数</h3>${optionsHtml}</div>
<div class="dq-subcard"><h3>单位字典</h3>${unitsHtml}</div>
</div></section>`;
}

function renderStats(result: BatteryResult): string {
  const fileHint = result.inputsMissing
    ? "inputs 信息缺失"
    : `${result.inputFiles.length} 个输入文件`;
  const retention = result.aging.capacity?.retentionPct ?? null;
  const retentionValue = retention === null ? "未计算" : fmtPercentValue(retention, 2);
  const retentionHint = retention === null ? "需 ≥2 个有效放电容量的循环" : "末次/首次放电容量（capacity_retention_pct）";
  return `<div class="dq-stats">
${statCard(String(result.stats.cycleCount), "循环数", fileHint)}
${statCard(`${result.presentCurveBranches} / ${result.totalBranches}`, "含曲线分支", `曲线点 ${result.stats.curvePointCount} 个 · ${result.stats.cyclesWithCurve} 个循环有曲线`, result.hasCurveData ? "" : "dq-stat-warn")}
${statCard(String(result.stats.peakCount), "检出峰数", "各循环充电/放电分支 peaks 汇总", result.stats.peakCount > 0 ? "dq-stat-good" : "dq-stat-warn")}
${statCard(retentionValue, "容量保持率", retentionHint, retention === null ? "dq-stat-warn" : "dq-stat-good")}
</div>`;
}

function renderCapacityTable(result: BatteryResult): string {
  const rows = result.cycles
    .map((cycle) => {
      const cellNum = (value: number | null, digits = 4) => {
        if (value === null) return `<td class="dq-null">未计算</td>`;
        return `<td>${escapeHtml(trimNumber(value, digits))}</td>`;
      };
      const cellRatio = (value: number | null) => {
        if (value === null) return `<td class="dq-null">未计算</td>`;
        return `<td title="源值 ${escapeHtml(trimNumber(value, 6))}（比值）">${escapeHtml(fmtRatioPercent(value, 2))}</td>`;
      };
      return `<tr data-cycle-row="${escapeHtml(cycle.id)}"><th scope="row">循环 ${escapeHtml(cycle.cycle)}<br><span class="dq-sub">${escapeHtml(cycle.id)}</span></th><td class="dq-left">${escapeHtml(cycle.source || "—")}</td>${cellNum(cycle.charge.capacityAh)}${cellNum(cycle.discharge.capacityAh)}${cellNum(cycle.charge.energyWh)}${cellNum(cycle.discharge.energyWh)}${cellRatio(cycle.coulombicEfficiency)}${cellRatio(cycle.energyEfficiency)}</tr>`;
    })
    .join("");
  return `<section class="dq-card"><h2>容量与效率表（逐循环）</h2><div class="dq-table-wrap"><table class="dq-table"><thead><tr><th>循环</th><th class="dq-left">来源</th><th>充电容量 (Ah)</th><th>放电容量 (Ah)</th><th>充电能量 (Wh)</th><th>放电能量 (Wh)</th><th>库伦效率 CE</th><th>能量效率 EE</th></tr></thead><tbody>${rows}</tbody></table></div><p class="dq-sub">null 显示「未计算」，不表示 0；效率取自源 JSON 的比值并 ×100 显示（1 = 100 %）。</p></section>`;
}

function renderDriftPoints(points: { cycle: string; cycleId: string; v: number | null; height: number | null }[]): string {
  const shown = points.slice(0, 8);
  const text = shown
    .map(
      (p) =>
        `循环 ${p.cycle || "?"}：${fmtNullableNumber(p.v, 4, "—")} V @ ${fmtNullableNumber(p.height, 4, "—")} Ah/V`,
    )
    .join("；");
  return points.length > shown.length ? `${text}；…（共 ${points.length} 个点）` : text;
}

function renderBranchDrift(result: BatteryResult, branch: Branch): string {
  const drift = result.aging.peakDrift?.[branch] ?? null;
  const dot = `<span class="dq-branch-dot" style="background:${BRANCH_COLORS[branch]}"></span>`;
  if (drift === null || !drift.present) {
    return `<div class="dq-branch-drift" data-drift-branch="${branch}"><div class="dq-drift-head">${dot}<strong>${BRANCH_LABELS[branch]}分支峰位漂移</strong></div><p class="dq-muted">JSON 未提供 ${escapeHtml(branch)} 分支的 peak_drift 数据，不展示也不推测漂移。</p></div>`;
  }
  const dominant = drift.dominant;
  let dominantHtml: string;
  if (dominant === null) {
    dominantHtml = `<p class="dq-muted">未提供 dominant 主峰漂移数据。</p>`;
  } else {
    const hasTwo = dominant.points.length >= 2;
    const nullHint = hasTwo ? "源字段为 null，不可计算" : "需 ≥2 个检出主峰的循环";
    const driftText = withUnit(dominant.driftV, "V", 4, "未计算");
    const slopeText = withUnit(dominant.slopeVPerCycle, "V/cycle", 4, "未计算");
    const hSlopeText = withUnit(dominant.slopeHeightPerCycle, "(Ah/V)/cycle", 4, "未计算");
    const cards = `<div class="dq-stats">
${statCard(driftText, "主峰漂移 ΔV", dominant.driftV === null ? nullHint : "末次 − 首次主峰电压", dominant.driftV === null ? "dq-stat-warn" : "")}
${statCard(slopeText, "主峰漂移斜率", dominant.slopeVPerCycle === null ? nullHint : "主峰电压对循环序号的 OLS 斜率", dominant.slopeVPerCycle === null ? "dq-stat-warn" : "")}
${statCard(hSlopeText, "主峰峰高斜率", dominant.slopeHeightPerCycle === null ? nullHint : "主峰峰高对循环序号的 OLS 斜率", dominant.slopeHeightPerCycle === null ? "dq-stat-warn" : "")}
${statCard(`${dominant.points.length} 个`, "主峰检出循环", dominant.points.length > 0 ? "dominant.points" : "各循环均未检出主峰")}
</div>`;
    const pointsHtml =
      dominant.points.length > 0
        ? `<p class="dq-sub">主峰逐循环：${escapeHtml(renderDriftPoints(dominant.points))}</p>`
        : `<p class="dq-sub">各循环均未检出${BRANCH_LABELS[branch]}分支峰，主峰漂移未计算。</p>`;
    dominantHtml = `${cards}${pointsHtml}`;
  }

  let tracksHtml: string;
  if (drift.tracks.length === 0) {
    tracksHtml = `<p class="dq-muted">未形成匹配 ≥2 个循环的参考峰跟踪（tracks 为空），不给出跟踪漂移结论。</p>`;
  } else {
    const rows = drift.tracks
      .map(
        (track) =>
          `<tr><td>${escapeHtml(fmtNullableNumber(track.refV, 4, "—"))}</td><td>${escapeHtml(track.matchedCycles === null ? "—" : String(track.matchedCycles))}</td><td${track.driftV === null ? ' class="dq-null"' : ""}>${escapeHtml(withUnit(track.driftV, "V", 4))}</td><td${track.slopeVPerCycle === null ? ' class="dq-null"' : ""}>${escapeHtml(withUnit(track.slopeVPerCycle, "V/cycle", 4))}</td><td${track.slopeHeightPerCycle === null ? ' class="dq-null"' : ""}>${escapeHtml(withUnit(track.slopeHeightPerCycle, "(Ah/V)/cycle", 4))}</td><td class="dq-left dq-wrap">${escapeHtml(renderDriftPoints(track.points))}</td></tr>`,
      )
      .join("");
    tracksHtml = `<div class="dq-table-wrap"><table class="dq-table"><thead><tr><th>参考峰位 (V)</th><th>匹配循环数</th><th>漂移 ΔV</th><th>斜率 V/cycle</th><th>峰高斜率 (Ah/V)/cycle</th><th class="dq-left">匹配点</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  return `<div class="dq-branch-drift" data-drift-branch="${branch}"><div class="dq-drift-head">${dot}<strong>${BRANCH_LABELS[branch]}分支峰位漂移</strong></div>${dominantHtml}<p class="dq-subhead">参考峰跟踪（tracks）</p>${tracksHtml}</div>`;
}

function renderAging(result: BatteryResult): string {
  const aging = result.aging;
  if (!aging.present) {
    return `<section class="dq-card"><h2>老化摘要</h2><p class="dq-muted">JSON 缺少 aging_summary 字段，无法展示容量衰减斜率、保持率与峰位漂移；本页不自行计算或猜测这些指标。</p></section>`;
  }
  const capacity = aging.capacity;
  let capacityHtml: string;
  if (capacity === null) {
    capacityHtml = `<p class="dq-muted">aging_summary.capacity 缺失，不展示容量衰减、保持率与效率斜率。</p>`;
  } else {
    const nullSlopeHint = "源字段为 null（通常为单循环或有效数据不足），不补算";
    capacityHtml = `<div class="dq-stats">
${statCard(fmtNullableNumber(capacity.dischargeSlopeAhPerCycle, 4), "放电容量斜率", capacity.dischargeSlopeAhPerCycle === null ? nullSlopeHint : "单位 Ah/cycle（对循环序号 OLS）", capacity.dischargeSlopeAhPerCycle === null ? "dq-stat-warn" : "")}
${statCard(fmtNullableNumber(capacity.dischargeSlopePctPerCycle, 3), "放电容量衰减速率", capacity.dischargeSlopePctPerCycle === null ? nullSlopeHint : "单位 %/cycle（相对首次有效放电容量）", capacity.dischargeSlopePctPerCycle === null ? "dq-stat-warn" : "")}
${statCard(fmtNullableNumber(capacity.chargeSlopeAhPerCycle, 4), "充电容量斜率", capacity.chargeSlopeAhPerCycle === null ? nullSlopeHint : "单位 Ah/cycle", capacity.chargeSlopeAhPerCycle === null ? "dq-stat-warn" : "")}
${statCard(fmtPercentValue(capacity.retentionPct, 2, "未计算"), "容量保持率", capacity.retentionPct === null ? "需 ≥2 个有效放电容量的循环" : "末次/首次放电容量，单位 %", capacity.retentionPct === null ? "dq-stat-warn" : "dq-stat-good")}
${statCard(fmtNullableNumber(capacity.ceSlopePerCycle, 6), "库伦效率斜率", capacity.ceSlopePerCycle === null ? nullSlopeHint : `单位 /cycle（源比值斜率）`, capacity.ceSlopePerCycle === null ? "dq-stat-warn" : "")}
${statCard(aging.cycleCount === null ? "未提供" : String(aging.cycleCount), "老化统计循环数", `cycles 实际 ${result.cycles.length} 个`)}
</div>`;
  }

  const driftHtml =
    aging.peakDrift === null
      ? `<p class="dq-muted">aging_summary.peak_drift 缺失，不展示峰位漂移与参考峰跟踪。</p>`
      : BRANCH_ORDER.map((branch) => renderBranchDrift(result, branch)).join("");

  return `<section class="dq-card"><h2>老化摘要</h2><p class="dq-sub">以下数值直接取自 JSON 的 aging_summary；null 表示不可计算（如单循环、分支缺失或有效数据不足），显示为「未计算」，本页不补算。</p>${capacityHtml}${driftHtml}</section>`;
}

function renderWarnings(result: BatteryResult): string {
  const parts: string[] = [];
  if (result.warnings.length > 0) {
    parts.push(
      `<section class="dq-card dq-card-warn" role="alert"><h2>全局警告（${result.warnings.length}）</h2><ul>${result.warnings
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join("")}</ul></section>`,
    );
  }
  const withWarnings = result.cycles.map((cycle, ci) => ({ cycle, ci })).filter((item) => item.cycle.warnings.length > 0);
  let perCycle: string;
  if (withWarnings.length === 0) {
    perCycle = `<p class="dq-muted">所有循环均无警告（${result.cycles.length} 个循环）。</p>`;
  } else {
    const items = withWarnings
      .map(
        ({ cycle, ci }) =>
          `<div class="dq-cycle-warn" data-cycle-warning="${ci}"><strong>循环 ${escapeHtml(cycle.cycle)}</strong> <span class="dq-sub">${escapeHtml(cycle.id)}</span><ul>${cycle.warnings
            .map((w) => `<li>${escapeHtml(w)}</li>`)
            .join("")}</ul></div>`,
      )
      .join("");
    const quiet = result.cycles.length - withWarnings.length;
    perCycle = `${items}${quiet > 0 ? `<p class="dq-sub">其余 ${quiet} 个循环无警告。</p>` : ""}`;
  }
  parts.push(`<section class="dq-card"><h2>每循环警告</h2><div class="dq-cycle-warns">${perCycle}</div></section>`);
  return parts.join("");
}

function renderListCard(title: string, items: string[], cls: string, emptyText: string): string {
  return `<section class="dq-card${cls ? ` ${cls}` : ""}"><h2>${escapeHtml(title)}</h2>${
    items.length > 0
      ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
      : `<p class="dq-muted">${escapeHtml(emptyText)}</p>`
  }</section>`;
}

export function renderResultHtml(result: BatteryResult): string {
  const sizeText = result.byteSize !== undefined && result.byteSize > 0 ? ` · 文件大小 ${fmtBytes(result.byteSize)}` : "";
  const toolText = result.toolName === "" ? "工具未注明" : `${result.toolName}${result.toolVersion ? ` ${result.toolVersion}` : ""}`;
  const truncatedBlock = result.truncated
    ? `<section class="dq-card dq-card-warn" role="alert"><h2>读取被截断</h2><p>文件超过读取上限，仅解析了前部内容；下方结果可能不完整。</p></section>`
    : "";
  const dataWarningsBlock =
    result.dataWarnings.length > 0
      ? `<section class="dq-card dq-card-soft"><h2>数据提示（${result.dataWarnings.length}）</h2><ul>${result.dataWarnings
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join("")}</ul></section>`
      : "";
  const missingBlock =
    result.missingFields.length > 0
      ? `<section class="dq-card dq-card-soft"><h2>缺失字段（已按缺省处理）</h2><p class="dq-muted">以下契约字段未提供或格式不符，页面已降级展示可用内容：</p><div class="dq-chips">${result.missingFields
          .map((field) => `<span class="dq-chip">${escapeHtml(field)}</span>`)
          .join("")}</div></section>`
      : "";
  const disclaimerBody =
    result.disclaimerFromSource !== null
      ? `<p>来源声明：${escapeHtml(result.disclaimerFromSource)}</p>`
      : `<p class="dq-muted">JSON 缺少 disclaimer 字段，已显示固定声明：${escapeHtml(DEFAULT_DISCLAIMER)}</p>`;

  const inner = `<header class="dq-head">
<div class="dq-title-row"><h1>电池 dQ/dV 分析结果</h1><span class="dq-badge">${escapeHtml(result.schema)}</span><span class="dq-file">${escapeHtml(result.fileName || "未命名.json")}</span></div>
<div class="dq-meta"><span>工具：${escapeHtml(toolText)}</span><span>循环：${result.stats.cycleCount} 个</span><span>schema：<code>${escapeHtml(result.schema)}</code></span><span>展示：${result.totalBranches} 个分支${escapeHtml(sizeText)}</span></div>
</header>
<section class="dq-disclaimer" role="note"><strong>${escapeHtml(DISCLAIMER_CORE)}</strong>${disclaimerBody}</section>
${truncatedBlock}${dataWarningsBlock}${missingBlock}
${renderStats(result)}
${renderOverview(result)}
${renderChartArea(result)}
${renderCapacityTable(result)}
${renderAging(result)}
${renderWarnings(result)}
${renderListCard("分析假设", result.assumptions, "", "未提供分析假设。")}
${renderListCard("未评估项", result.notEvaluated, "", "未列出未评估项。")}
<section class="dq-disclaimer dq-disclaimer-bottom" role="note"><strong>${escapeHtml(DISCLAIMER_CORE)}</strong><p>本页仅整理 battery-dqdv 输出的数值结果；分析假设、未评估项与来源声明见上，峰位与老化指标不能作为电化学机理或寿命结论。</p></section>`;
  return page("battery-result", inner);
}

function renderEmptyHtml(content: EmptyContent): string {
  return page(
    "empty",
    `${noticeHead("文件为空", content.fileName)}<section class="dq-empty-card"><p>当前 JSON 文件没有内容（0 字节或仅空白字符），无法绘制 dQ/dV 曲线。</p><p class="dq-muted">请确认文件已完整写出，或重新运行 battery-dqdv 并加 <code>--out-json</code> 生成 JSON。</p></section>`,
  );
}

function renderInvalidJsonHtml(content: InvalidJsonContent): string {
  const truncatedNote = content.truncated
    ? `<p class="dq-warn-inline">读取被截断：文件超过读取上限，只读到前部内容，JSON 未能闭合。</p>`
    : "";
  return page(
    "invalid-json",
    `${noticeHead("JSON 解析失败", content.fileName)}<section class="dq-empty-card"><p>无法解析该 JSON 文件：${escapeHtml(
      content.message,
    )}</p>${truncatedNote}<p class="dq-muted">这通常是文件被截断、手工编辑出错或写入未完成导致。期望的有效内容是 schema 为 <code>battery-dqdv.result.v1</code> 的 dQ/dV 分析结果 JSON。</p><pre class="dq-code">${escapeHtml(
      content.excerpt,
    )}</pre></section>`,
  );
}

function renderNonResultHtml(content: NonResultContent): string {
  let title = "该文件不是 JSON 对象";
  let detail = `<p>顶层 JSON 的类型是 <code>${escapeHtml(content.valueType)}</code>，而 dQ/dV 分析结果应为 JSON 对象。</p>`;
  if (content.reason === "missing-schema") {
    title = "该 JSON 不是电池 dQ/dV 分析结果";
    detail = `<p>顶层对象缺少 <code>schema</code> 字段，无法识别为 <code>battery-dqdv.result.v1</code>。</p>`;
  } else if (content.reason === "schema-mismatch") {
    title = "该 JSON 的 schema 不是电池 dQ/dV 分析结果";
    const extra =
      content.foundSchema !== null && content.foundSchema.startsWith("battery-dqdv")
        ? `<p class="dq-muted">检测到这是 battery-dqdv 的另一版本输出（${escapeHtml(
            content.foundSchema,
          )}），当前预览只支持 <code>battery-dqdv.result.v1</code>。</p>`
        : "";
    detail = `<p>检测到的 schema：<code>${escapeHtml(content.foundSchema ?? "")}</code>；本预览只识别 <code>battery-dqdv.result.v1</code>。</p>${extra}`;
  }
  const keysBlock =
    content.topKeys.length > 0
      ? `<p class="dq-muted">顶层字段（共 ${content.keyCount} 个${content.keyCount > content.topKeys.length ? `，显示前 ${content.topKeys.length} 个` : ""}）：</p><div class="dq-chips">${content.topKeys
          .map((key) => `<span class="dq-chip">${escapeHtml(key)}</span>`)
          .join("")}</div>`
      : "";
  return page(
    "non-result",
    `${noticeHead(title, content.fileName)}<section class="dq-empty-card">${detail}${keysBlock}<p class="dq-muted">预览只识别 schema 为 <code>battery-dqdv.result.v1</code> 的 dQ/dV 分析结果 JSON（battery-dqdv 的 --out-json 输出）。以下为文件内容节选：</p><pre class="dq-code">${escapeHtml(
      content.excerpt,
    )}</pre></section>`,
  );
}

function renderIncompleteHtml(content: IncompleteContent): string {
  const problems = content.problems.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const keys =
    content.presentKeys.length > 0
      ? `<p class="dq-muted">文件中已有的顶层字段：</p><div class="dq-chips">${content.presentKeys
          .map((key) => `<span class="dq-chip">${escapeHtml(key)}</span>`)
          .join("")}</div>`
      : "";
  return page(
    "incomplete",
    `${noticeHead("电池 dQ/dV JSON 结构不完整", content.fileName)}<section class="dq-empty-card"><p>schema 匹配 <code>${escapeHtml(
      content.schema,
    )}</code>，但核心字段 <code>cycles</code> 缺失或没有有效循环，无法展示分析结果。问题清单：</p><ul class="dq-problem-list">${problems}</ul><p class="dq-muted">核心字段要求：<code>schema = "battery-dqdv.result.v1"</code>、<code>cycles</code>（非空数组，每项为一个循环的容量/效率、<code>dqdv.charge/discharge</code> 与 <code>warnings</code>）。完整契约见 battery-dqdv 的 <code>references/input_format.md</code> 第 7 节。</p>${keys}</section>`,
  );
}

export function renderParsedHtml(parsed: ParsedContent): string {
  switch (parsed.kind) {
    case "battery-result":
      return renderResultHtml(parsed);
    case "empty":
      return renderEmptyHtml(parsed);
    case "invalid-json":
      return renderInvalidJsonHtml(parsed);
    case "non-result":
      return renderNonResultHtml(parsed);
    case "incomplete":
      return renderIncompleteHtml(parsed);
    default: {
      const never: never = parsed;
      return String(never);
    }
  }
}

export interface FoundPeak {
  peak: Peak;
  branch: Branch;
  cycleIndex: number;
  peakIndex: number;
  cycleLabel: string;
  cycleId: string;
}

export function parsePeakRef(value: string | null | undefined): PeakRef | null {
  if (typeof value !== "string") return null;
  const match = /^(\d+):(charge|discharge):(\d+)$/.exec(value.trim());
  if (!match) return null;
  const cycleIndex = Number(match[1]);
  const peakIndex = Number(match[3]);
  if (!Number.isInteger(cycleIndex) || !Number.isInteger(peakIndex)) return null;
  return { cycleIndex, branch: match[2] as Branch, peakIndex };
}

export function findPeak(model: BatteryResult, ref: PeakRef): FoundPeak | null {
  const cycle = model.cycles[ref.cycleIndex];
  if (!cycle) return null;
  const branchData = cycle.dqdv[ref.branch];
  if (!branchData) return null;
  const peak = branchData.peaks[ref.peakIndex];
  if (!peak) return null;
  return {
    peak,
    branch: ref.branch,
    cycleIndex: ref.cycleIndex,
    peakIndex: ref.peakIndex,
    cycleLabel: cycle.cycle,
    cycleId: cycle.id,
  };
}

export function describeFoundPeak(found: FoundPeak): DetailItem[] {
  const p = found.peak;
  return [
    { label: "循环", value: `${found.cycleLabel}（${found.cycleId}）` },
    { label: "分支", value: `${BRANCH_LABELS[found.branch]}分支` },
    { label: "峰位电压", value: `${trimNumber(p.v, 4)} V` },
    { label: "峰高 dQ/dV", value: `${trimNumber(p.height, 4)} Ah/V` },
    { label: "突出度 prominence", value: p.prominence === null ? "未计算" : `${trimNumber(p.prominence, 4)} Ah/V` },
    { label: "半峰宽 FWHM", value: p.fwhmV === null ? "未计算" : `${trimNumber(p.fwhmV, 4)} V` },
    { label: "曲线索引", value: p.index === null ? "—" : String(p.index) },
  ];
}

export function renderPeakTooltipHtml(model: BatteryResult, ref: PeakRef): string {
  const found = findPeak(model, ref);
  if (found === null) return `<div class="dq-muted">峰位数据不可用。</div>`;
  const all = describeFoundPeak(found);
  const wanted = new Set(["循环", "分支", "峰位电压", "峰高 dQ/dV", "半峰宽 FWHM"]);
  const items = all.filter((item) => wanted.has(item.label));
  return `${renderDetailGrid(items)}<div class="dq-tip-hint">点击固定显示完整峰位明细</div>`;
}

export function renderPeakDetailHtml(model: BatteryResult, ref: PeakRef): string {
  const found = findPeak(model, ref);
  if (found === null) return `<span class="dq-muted">峰位数据不可用（可能文件已更新）。</span>`;
  const p = found.peak;
  return `<div class="dq-pinned-head"><strong>峰位明细：循环 ${escapeHtml(found.cycleLabel)} · ${escapeHtml(
    BRANCH_LABELS[found.branch],
  )}分支</strong><span class="dq-badge">${escapeHtml(trimNumber(p.v, 4))} V · ${escapeHtml(trimNumber(p.height, 4))} Ah/V</span></div>${renderDetailGrid(
    describeFoundPeak(found),
  )}`;
}

export function renderLoadingHtml(fileName: string): string {
  return page("loading", `<div class="dq-loading">正在读取 ${escapeHtml(fileName || "JSON 文件")} …</div>`);
}

export interface ReadErrorInfo {
  fileName?: string;
  reason: string;
  message?: string;
  retryable?: boolean;
  canRetry?: boolean;
}

export function renderReadErrorHtml(info: ReadErrorInfo): string {
  const retry =
    info.canRetry === true
      ? `<button type="button" class="dq-action" data-dq-action="retry">重试读取</button>`
      : "";
  return page(
    "read-error",
    `${noticeHead("无法读取 JSON 文件", info.fileName ?? "")}<section class="dq-empty-card"><p>${escapeHtml(
      describeReadFailure(info.reason),
    )}</p><p class="dq-muted">错误原因：${escapeHtml(info.reason)}${
      info.message ? ` · ${escapeHtml(info.message)}` : ""
    }</p>${retry}</section>`,
  );
}

export function renderUnsupportedRequestHtml(message: string): string {
  return page("unsupported", `${noticeHead("无法预览该内容", "")}<section class="dq-empty-card"><p>${escapeHtml(message)}</p></section>`);
}
