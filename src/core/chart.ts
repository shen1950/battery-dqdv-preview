import { escapeHtml } from "./escape.ts";
import { fmtAxisNumber, trimNumber } from "./format.ts";
import { BRANCH_LABELS, type Branch } from "./model.ts";

export interface Point2 {
  v: number;
  dqdv: number;
}

export interface PeakRef {
  cycleIndex: number;
  branch: Branch;
  peakIndex: number;
}

export interface ChartPeak {
  v: number;
  height: number;
  fwhm: number | null;
  ref: PeakRef | null;
  showLabel: boolean;
}

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  points: Point2[];
  peaks: ChartPeak[];
}

export interface ChartInput {
  viewKey: string;
  branch: Branch;
  series: ChartSeries[];
}

export const BRANCH_COLORS: Record<Branch, string> = {
  charge: "#d97706",
  discharge: "#2563eb",
};

export const CYCLE_COLORS = [
  "#2563eb",
  "#dc2626",
  "#059669",
  "#7c3aed",
  "#d97706",
  "#0891b2",
  "#be185d",
  "#4d7c0f",
];

export function cycleColor(index: number): string {
  const n = CYCLE_COLORS.length;
  return CYCLE_COLORS[((index % n) + n) % n];
}

export interface ChartLayout {
  width: number;
  height: number;
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
  plotRight: number;
  plotBottom: number;
}

export const CHART_LAYOUT: ChartLayout = {
  width: 520,
  height: 340,
  plotLeft: 58,
  plotTop: 18,
  plotWidth: 446,
  plotHeight: 276,
  plotRight: 504,
  plotBottom: 294,
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function niceStep(span: number, targetTicks = 5): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const target = Math.max(2, Math.floor(targetTicks));
  const raw = span / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  let nice: number;
  if (fraction <= 1) nice = 1;
  else if (fraction <= 2) nice = 2;
  else if (fraction <= 5) nice = 5;
  else nice = 10;
  return nice * power;
}

export function padDomain(min: number, max: number, padFraction = 0.06): [number, number] {
  let lo = min;
  let hi = max;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (lo > hi) [lo, hi] = [hi, lo];
  const span = hi - lo;
  if (span <= 0) {
    const pad = Math.abs(lo) > 1e-12 ? Math.abs(lo) * 0.08 : 0.5;
    return [lo - pad, hi + pad];
  }
  const pad = span * padFraction;
  return [lo - pad, hi + pad];
}

export function computeTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  let lo = min;
  let hi = max;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (hi - lo <= 0) return [lo];
  const step = niceStep(hi - lo, target);
  const start = Math.ceil(lo / step - 1e-9);
  const end = Math.floor(hi / step + 1e-9);
  const ticks: number[] = [];
  for (let i = start; i <= end; i += 1) {
    const value = Number((i * step).toPrecision(12));
    if (value >= lo - 1e-9 && value <= hi + 1e-9) ticks.push(value);
  }
  if (ticks.length < 2) return [Number(lo.toPrecision(12)), Number(hi.toPrecision(12))];
  return ticks;
}

export function linearScale(domainMin: number, domainMax: number, rangeMin: number, rangeMax: number): (value: number) => number {
  const span = domainMax - domainMin;
  if (!Number.isFinite(span) || span === 0) return () => (rangeMin + rangeMax) / 2;
  return (value: number) => rangeMin + ((value - domainMin) / span) * (rangeMax - rangeMin);
}

export function buildChartDomains(series: ChartSeries[]): { xDomain: [number, number]; yDomain: [number, number] } {
  const xs: number[] = [];
  const ys: number[] = [0];
  for (const s of series) {
    for (const p of s.points) {
      xs.push(p.v);
      ys.push(p.dqdv);
    }
    for (const peak of s.peaks) {
      xs.push(peak.v);
      ys.push(peak.height);
    }
  }
  if (xs.length === 0) return { xDomain: [0, 1], yDomain: [0, 1] };
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  let yMin = Math.min(...ys);
  let yMax = Math.max(...ys);
  if (yMin === yMax) {
    yMin -= 1;
    yMax += 1;
  }
  return { xDomain: padDomain(xMin, xMax, 0.05), yDomain: padDomain(yMin, yMax, 0.08) };
}

export function buildCurvePath(points: Point2[], xScale: (v: number) => number, yScale: (v: number) => number): string {
  if (points.length === 0) return "";
  const parts: string[] = [];
  points.forEach((p, idx) => {
    if (!Number.isFinite(p.v) || !Number.isFinite(p.dqdv)) return;
    parts.push(`${parts.length === 0 ? "M" : "L"}${round2(xScale(p.v))} ${round2(yScale(p.dqdv))}`);
  });
  return parts.join(" ");
}

function sanitizeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-");
}

function clamp(value: number, lo: number, hi: number): number {
  if (hi < lo) return lo;
  return Math.min(hi, Math.max(lo, value));
}

interface ScaledPeak {
  x: number;
  y: number;
  peak: ChartPeak;
  series: ChartSeries;
  labelX: number;
  labelY: number;
  labelAnchor: string;
}

function placePeakLabels(peaks: ScaledPeak[], layout: ChartLayout): void {
  const placed: Array<{ x: number; y: number }> = [];
  const ordered = [...peaks].sort((a, b) => a.x - b.x || a.y - b.y);
  for (const p of ordered) {
    const labelX = clamp(p.x, layout.plotLeft + 22, layout.plotRight - 22);
    let labelY = p.y - 9;
    if (labelY < layout.plotTop + 11) labelY = p.y + 19;
    for (let guard = 0; guard < 6; guard += 1) {
      const hit = placed.find((q) => Math.abs(q.x - labelX) < 44 && Math.abs(q.y - labelY) < 12);
      if (!hit) break;
      labelY -= 13;
      if (labelY < layout.plotTop + 11) labelY = hit.y + 14;
    }
    labelY = clamp(labelY, layout.plotTop + 11, layout.plotBottom - 4);
    p.labelX = labelX;
    p.labelY = labelY;
    p.labelAnchor = "middle";
    placed.push({ x: labelX, y: labelY });
  }
}

export function renderChartSvg(input: ChartInput): string {
  const layout = CHART_LAYOUT;
  const { xDomain, yDomain } = buildChartDomains(input.series);
  const xScale = linearScale(xDomain[0], xDomain[1], layout.plotLeft, layout.plotRight);
  const yScale = linearScale(yDomain[0], yDomain[1], layout.plotBottom, layout.plotTop);
  const xTicks = computeTicks(xDomain[0], xDomain[1], 5);
  const yTicks = computeTicks(yDomain[0], yDomain[1], 5);
  const clipId = `dq-clip-${sanitizeId(input.viewKey)}`;

  const grid: string[] = [];
  for (const t of yTicks) {
    const y = round2(yScale(t));
    grid.push(`<line class="dq-grid" x1="${layout.plotLeft}" y1="${y}" x2="${layout.plotRight}" y2="${y}"/>`);
    grid.push(
      `<text class="dq-axis" x="${layout.plotLeft - 8}" y="${round2(y + 3)}" text-anchor="end">${escapeHtml(fmtAxisNumber(t))}</text>`,
    );
  }
  for (const t of xTicks) {
    const x = round2(xScale(t));
    grid.push(`<line class="dq-grid" x1="${x}" y1="${layout.plotTop}" x2="${x}" y2="${layout.plotBottom}"/>`);
    grid.push(
      `<text class="dq-axis" x="${x}" y="${layout.plotBottom + 17}" text-anchor="middle">${escapeHtml(fmtAxisNumber(t))}</text>`,
    );
  }
  const zeroLine =
    yDomain[0] < 0 && yDomain[1] > 0
      ? `<line class="dq-zero" x1="${layout.plotLeft}" y1="${round2(yScale(0))}" x2="${layout.plotRight}" y2="${round2(yScale(0))}"/>`
      : "";

  const curveParts: string[] = [];
  const scaledPeaks: ScaledPeak[] = [];
  let pointCount = 0;
  for (const s of input.series) {
    pointCount += s.points.length;
    const d = buildCurvePath(s.points, xScale, yScale);
    if (s.points.length === 1) {
      const p = s.points[0];
      curveParts.push(
        `<circle class="dq-curve-solo" cx="${round2(xScale(p.v))}" cy="${round2(yScale(p.dqdv))}" r="3" fill="${s.color}" clip-path="url(#${clipId})"/>`,
      );
    } else if (d !== "") {
      curveParts.push(
        `<path class="dq-curve" data-series="${escapeHtml(s.key)}" d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#${clipId})"/>`,
      );
    }
    for (const peak of s.peaks) {
      scaledPeaks.push({
        x: xScale(peak.v),
        y: yScale(peak.height),
        peak,
        series: s,
        labelX: 0,
        labelY: 0,
        labelAnchor: "middle",
      });
    }
  }
  placePeakLabels(scaledPeaks, layout);

  const peakParts: string[] = [];
  for (const sp of scaledPeaks) {
    const peak = sp.peak;
    const refAttr = peak.ref ? ` data-peak="${peak.ref.cycleIndex}:${peak.ref.branch}:${peak.ref.peakIndex}"` : "";
    const fwhmText = peak.fwhm === null ? "未计算" : `${trimNumber(peak.fwhm, 4)} V`;
    const detail = `峰位 ${trimNumber(peak.v, 4)} V · 峰高 ${trimNumber(peak.height, 4)} Ah/V · FWHM ${fwhmText}`;
    const x = round2(sp.x);
    const y = round2(sp.y);
    const guide = `<line class="dq-peak-guide" x1="${x}" y1="${y}" x2="${x}" y2="${layout.plotBottom}" stroke="${sp.series.color}"/>`;
    const dot = `<circle class="dq-peak-dot" cx="${x}" cy="${y}" r="4.2" fill="${sp.series.color}" stroke="#ffffff" stroke-width="1.4"/>`;
    const label =
      peak.showLabel
        ? `<text class="dq-peak-label" x="${round2(sp.labelX)}" y="${round2(sp.labelY)}" text-anchor="${sp.labelAnchor}" fill="${sp.series.color}">${escapeHtml(`${trimNumber(peak.v, 2)} V`)}</text>`
        : "";
    peakParts.push(
      `<g class="dq-peak-mark"${refAttr} data-series="${escapeHtml(sp.series.key)}" aria-label="${escapeHtml(detail)}"><title>${escapeHtml(detail)}</title>${guide}${dot}${label}</g>`,
    );
  }

  const peakTotal = input.series.reduce((sum, s) => sum + s.peaks.length, 0);
  const ariaLabel = `${BRANCH_LABELS[input.branch]}分支 dQ/dV 曲线图：${input.series.length} 条曲线、${pointCount} 个曲线点、${peakTotal} 个峰`;

  return `<svg class="dq-svg" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="${escapeHtml(ariaLabel)}" preserveAspectRatio="xMidYMid meet">
<defs><clipPath id="${clipId}"><rect x="${layout.plotLeft}" y="${layout.plotTop}" width="${layout.plotWidth}" height="${layout.plotHeight}"/></clipPath></defs>
<g class="dq-grid-layer">${grid.join("")}</g>
${zeroLine}
<line class="dq-axis-line" x1="${layout.plotLeft}" y1="${layout.plotTop}" x2="${layout.plotLeft}" y2="${layout.plotBottom}"/>
<line class="dq-axis-line" x1="${layout.plotLeft}" y1="${layout.plotBottom}" x2="${layout.plotRight}" y2="${layout.plotBottom}"/>
<g class="dq-curves">${curveParts.join("")}</g>
<g class="dq-peaks">${peakParts.join("")}</g>
<text class="dq-axis-title" x="${layout.plotLeft + layout.plotWidth / 2}" y="${layout.height - 10}" text-anchor="middle">电压 (V)</text>
<text class="dq-axis-title" x="14" y="${layout.plotTop + layout.plotHeight / 2}" text-anchor="middle" transform="rotate(-90 14 ${layout.plotTop + layout.plotHeight / 2})">dQ/dV (Ah/V)</text>
</svg>`;
}
