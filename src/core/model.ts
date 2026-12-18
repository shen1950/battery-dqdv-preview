import { toFiniteInt, toFiniteNumber, trimNumber } from "./format.ts";

export const EXPECTED_SCHEMA = "battery-dqdv.result.v1";
export const DISCLAIMER_CORE = "增量容量（dQ/dV）分析仅作辅助，不能替代电化学诊断、寿命评估或安全认证。";
export const DEFAULT_DISCLAIMER = "增量容量（dQ/dV）数值分析仅用于数据整理、趋势对比与峰位初筛，不构成电化学机理诊断或寿命承诺。";

export type Branch = "charge" | "discharge";

export const BRANCH_ORDER: Branch[] = ["charge", "discharge"];

export const BRANCH_LABELS: Record<Branch, string> = {
  charge: "充电",
  discharge: "放电",
};

export const CURVE_STATUS_LABELS: Record<string, string> = {
  ok: "检出峰",
  no_peaks: "有曲线但未检出峰",
  insufficient_points: "有效曲线点不足",
  no_data: "该分支无数据",
};

export const COLUMN_ROLE_LABELS: Record<string, string> = {
  time: "时间列",
  voltage: "电压列",
  current: "电流列",
  cycle: "循环号列",
  capacity: "容量列",
  mode: "工步/状态列",
};

export const OPTION_DEFS: Array<{ key: string; label: string }> = [
  { key: "time_unit", label: "时间单位" },
  { key: "capacity_unit", label: "容量列单位" },
  { key: "capacity_source", label: "容量来源" },
  { key: "positive", label: "电流正方向" },
  { key: "current_deadband_a", label: "电流死区（A）" },
  { key: "smooth_window", label: "平滑窗口点数" },
  { key: "dv", label: "电压分箱宽度 dv（V）" },
  { key: "peak_min_height", label: "峰最小峰高（Ah/V）" },
  { key: "peak_min_prominence", label: "峰最小突出度（Ah/V）" },
  { key: "peak_min_distance_v", label: "相邻峰最小间距（V）" },
  { key: "match_tolerance_v", label: "跨循环峰位匹配容差（V）" },
  { key: "curve", label: "曲线输出模式" },
];

type Rec = Record<string, unknown>;

export function isRecord(value: unknown): value is Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonTypeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function boundedExcerpt(text: string, max = 800): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…（内容过长，已截断显示前 ${max} 字符）`;
}

function boundedJsonPreview(value: unknown, max = 1200): string {
  try {
    const text = JSON.stringify(value, null, 2);
    if (typeof text !== "string") return "";
    return boundedExcerpt(text, max);
  } catch {
    return "";
  }
}

function labelString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function displayString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return trimNumber(value, 8);
  if (typeof value === "boolean") return value ? "是" : "否";
  if (value === null || value === undefined) return "";
  return boundedJsonPreview(value, 200);
}

export interface ParseMeta {
  fileName: string;
  byteSize?: number;
  truncated?: boolean;
}

export interface EmptyContent {
  kind: "empty";
  fileName: string;
  byteSize?: number;
}

export interface InvalidJsonContent {
  kind: "invalid-json";
  fileName: string;
  byteSize?: number;
  message: string;
  excerpt: string;
  truncated: boolean;
}

export interface NonResultContent {
  kind: "non-result";
  fileName: string;
  byteSize?: number;
  reason: "not-object" | "missing-schema" | "schema-mismatch";
  valueType: string;
  foundSchema: string | null;
  topKeys: string[];
  keyCount: number;
  excerpt: string;
}

export interface IncompleteContent {
  kind: "incomplete";
  fileName: string;
  byteSize?: number;
  schema: string;
  problems: string[];
  presentKeys: string[];
}

export interface CurvePoint {
  v: number;
  dqdv: number;
  q: number | null;
  n: number | null;
  index: number;
}

export interface Peak {
  v: number;
  height: number;
  prominence: number | null;
  fwhmV: number | null;
  index: number | null;
}

export type CurveState = "present" | "null" | "empty" | "missing" | "invalid";

export interface BranchStats {
  nPoints: number | null;
  nRuns: number | null;
  nCurvePoints: number | null;
  nNegativeDqdv: number | null;
  voltageMin: number | null;
  voltageMax: number | null;
  capacityAh: number | null;
  energyWh: number | null;
  promUsed: number | null;
  promMode: string | null;
}

export interface BranchDqdv {
  present: boolean;
  status: string;
  peaks: Peak[];
  curve: CurvePoint[];
  curveState: CurveState;
  stats: BranchStats | null;
}

export interface BranchTotals {
  present: boolean;
  capacityAh: number | null;
  energyWh: number | null;
  nPoints: number | null;
  nRuns: number | null;
  voltageMin: number | null;
  voltageMax: number | null;
}

export interface Cycle {
  id: string;
  source: string;
  cycle: string;
  orderIndex: number;
  charge: BranchTotals;
  discharge: BranchTotals;
  coulombicEfficiency: number | null;
  energyEfficiency: number | null;
  dqdv: Record<Branch, BranchDqdv>;
  dqdvPresent: boolean;
  warnings: string[];
}

export interface ColumnMapping {
  key: string;
  label: string;
  column: string | null;
}

export interface InputFileInfo {
  file: string;
  columns: ColumnMapping[];
  hasCurrent: boolean | null;
  hasCapacity: boolean | null;
  capacitySource: string;
  skippedRows: number | null;
  cycleCount: number | null;
}

export interface OptionEntry {
  key: string;
  label: string;
  value: string;
}

export interface UnitsEntry {
  key: string;
  value: string;
}

export interface DriftPoint {
  orderIndex: number | null;
  cycleId: string;
  cycle: string;
  v: number | null;
  height: number | null;
}

export interface PeakDriftEntry {
  points: DriftPoint[];
  driftV: number | null;
  slopeVPerCycle: number | null;
  slopeHeightPerCycle: number | null;
}

export interface PeakTrack {
  refV: number | null;
  matchedCycles: number | null;
  points: DriftPoint[];
  driftV: number | null;
  slopeVPerCycle: number | null;
  slopeHeightPerCycle: number | null;
}

export interface BranchDrift {
  present: boolean;
  dominant: PeakDriftEntry | null;
  tracks: PeakTrack[];
}

export interface AgingCapacity {
  chargeAh: (number | null)[];
  dischargeAh: (number | null)[];
  coulombicEfficiency: (number | null)[];
  energyEfficiency: (number | null)[];
  chargeSlopeAhPerCycle: number | null;
  dischargeSlopeAhPerCycle: number | null;
  dischargeSlopePctPerCycle: number | null;
  ceSlopePerCycle: number | null;
  retentionPct: number | null;
}

export interface AgingSummary {
  present: boolean;
  cycleCount: number | null;
  capacity: AgingCapacity | null;
  peakDrift: Record<Branch, BranchDrift> | null;
}

export interface BatteryResult {
  kind: "battery-result";
  fileName: string;
  byteSize?: number;
  truncated: boolean;
  schema: string;
  toolName: string;
  toolVersion: string;
  disclaimerFromSource: string | null;
  inputFiles: InputFileInfo[];
  inputsMissing: boolean;
  columns: ColumnMapping[];
  columnsMissing: boolean;
  options: OptionEntry[];
  optionsMissing: boolean;
  sourceCurveMode: string | null;
  units: UnitsEntry[];
  unitsMissing: boolean;
  cycles: Cycle[];
  aging: AgingSummary;
  warnings: string[];
  assumptions: string[];
  notEvaluated: string[];
  dataWarnings: string[];
  missingFields: string[];
  hasCurveData: boolean;
  presentCurveBranches: number;
  totalBranches: number;
  stats: {
    cycleCount: number;
    peakCount: number;
    curvePointCount: number;
    cyclesWithCurve: number;
  };
}

export type ParsedContent =
  | BatteryResult
  | EmptyContent
  | InvalidJsonContent
  | NonResultContent
  | IncompleteContent;

export function isBatteryResult(parsed: ParsedContent): parsed is BatteryResult {
  return parsed.kind === "battery-result";
}

interface ReadCtx {
  dataWarnings: string[];
  missingFields: string[];
}

function numOrNull(value: unknown, path: string, ctx: ReadCtx): number | null {
  if (value === null || value === undefined) return null;
  const n = toFiniteNumber(value);
  if (n === undefined) {
    ctx.dataWarnings.push(`${path} 不是有限数字或 null，已按 null（未计算）处理。`);
    return null;
  }
  return n;
}

function optNum(rec: Rec, key: string, path: string, ctx: ReadCtx): number | null {
  if (!(key in rec)) return null;
  return numOrNull(rec[key], `${path}.${key}`, ctx);
}

function optInt(rec: Rec, key: string, path: string, ctx: ReadCtx): number | null {
  if (!(key in rec)) return null;
  const value = rec[key];
  if (value === null || value === undefined) return null;
  const n = toFiniteInt(value);
  if (n === undefined) {
    ctx.dataWarnings.push(`${path}.${key} 不是有限整数或 null，已按 null 处理。`);
    return null;
  }
  return n;
}

function readStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") out.push(item);
    else if (typeof item === "number" || typeof item === "boolean") out.push(String(item));
    else if (item !== null && item !== undefined) out.push(boundedJsonPreview(item, 400));
  }
  return out;
}

function readColumns(value: unknown): ColumnMapping[] {
  if (!isRecord(value)) return [];
  const out: ColumnMapping[] = [];
  const known = new Set<string>();
  for (const key of Object.keys(COLUMN_ROLE_LABELS)) {
    if (!(key in value)) continue;
    known.add(key);
    const raw = value[key];
    const col = typeof raw === "string" && raw.trim() !== "" ? raw : null;
    out.push({ key, label: COLUMN_ROLE_LABELS[key], column: col });
  }
  for (const key of Object.keys(value)) {
    if (known.has(key)) continue;
    const raw = value[key];
    const col = typeof raw === "string" && raw.trim() !== "" ? raw : null;
    out.push({ key, label: key, column: col });
  }
  return out;
}

function formatOptionValue(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    if (key === "peak_min_prominence") return "auto（默认：高度范围 2%）";
    return "未提供";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "—";
    return trimNumber(value, 8);
  }
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string") {
    if (key === "curve") {
      if (value === "embed") return "embed（内嵌曲线）";
      if (value === "none") return "none（不内嵌曲线）";
    }
    if (key === "peak_min_prominence" && value === "auto") return "auto（默认：高度范围 2%）";
    return value;
  }
  return boundedJsonPreview(value, 120);
}

function parseOptions(value: unknown): OptionEntry[] {
  if (!isRecord(value)) return [];
  const out: OptionEntry[] = [];
  const known = new Set<string>();
  for (const def of OPTION_DEFS) {
    if (!(def.key in value)) continue;
    known.add(def.key);
    out.push({ key: def.key, label: def.label, value: formatOptionValue(def.key, value[def.key]) });
  }
  for (const key of Object.keys(value)) {
    if (known.has(key)) continue;
    out.push({ key, label: key, value: formatOptionValue(key, value[key]) });
  }
  return out;
}

function parseUnits(value: unknown): UnitsEntry[] {
  if (!isRecord(value)) return [];
  return Object.entries(value).map(([key, raw]) => ({
    key,
    value: typeof raw === "string" ? raw : displayString(raw),
  }));
}

function parseBranchTotals(
  value: unknown,
  path: string,
  ctx: ReadCtx,
  missingFields: string[],
): BranchTotals {
  if (!isRecord(value)) {
    missingFields.push(path);
    return { present: false, capacityAh: null, energyWh: null, nPoints: null, nRuns: null, voltageMin: null, voltageMax: null };
  }
  return {
    present: true,
    capacityAh: optNum(value, "capacity_ah", path, ctx),
    energyWh: optNum(value, "energy_wh", path, ctx),
    nPoints: optInt(value, "n_points", path, ctx),
    nRuns: optInt(value, "n_runs", path, ctx),
    voltageMin: optNum(value, "voltage_min", path, ctx),
    voltageMax: optNum(value, "voltage_max", path, ctx),
  };
}

function parsePeaks(raw: unknown, path: string, ctx: ReadCtx): Peak[] {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) ctx.dataWarnings.push(`${path} 不是数组，已按无峰处理。`);
    return [];
  }
  const peaks: Peak[] = [];
  let skipped = 0;
  for (const item of raw) {
    if (!isRecord(item)) {
      skipped += 1;
      continue;
    }
    const v = toFiniteNumber(item.v) ?? toFiniteNumber(item.voltage_v);
    const height = toFiniteNumber(item.height);
    if (v === undefined || height === undefined) {
      skipped += 1;
      continue;
    }
    const fwhmRaw = "fwhm_v" in item ? item.fwhm_v : item.fwhm;
    peaks.push({
      v,
      height,
      prominence: toFiniteNumber(item.prominence) ?? null,
      fwhmV: toFiniteNumber(fwhmRaw) ?? null,
      index: toFiniteInt(item.index) ?? null,
    });
  }
  if (skipped > 0) {
    ctx.dataWarnings.push(`${path} 中有 ${skipped} 个峰缺少有效 v/height 或不是对象，已忽略。`);
  }
  return peaks;
}

function parseCurve(
  raw: unknown,
  path: string,
  ctx: ReadCtx,
  missingFields: string[],
): { points: CurvePoint[]; state: CurveState } {
  if (raw === undefined) {
    missingFields.push(path);
    return { points: [], state: "missing" };
  }
  if (raw === null) return { points: [], state: "null" };
  if (!Array.isArray(raw)) {
    ctx.dataWarnings.push(`${path} 不是数组或 null，已忽略曲线。`);
    return { points: [], state: "invalid" };
  }
  if (raw.length === 0) return { points: [], state: "empty" };
  const points: CurvePoint[] = [];
  let skipped = 0;
  raw.forEach((item, idx) => {
    if (!isRecord(item)) {
      skipped += 1;
      return;
    }
    const v = toFiniteNumber(item.v);
    const dqdv = toFiniteNumber(item.dqdv);
    if (v === undefined || dqdv === undefined) {
      skipped += 1;
      return;
    }
    points.push({
      v,
      dqdv,
      q: toFiniteNumber(item.q) ?? null,
      n: toFiniteInt(item.n) ?? null,
      index: idx,
    });
  });
  if (skipped > 0) {
    ctx.dataWarnings.push(`${path} 中有 ${skipped} 个点不是有效对象或 v/dqdv 不是有限数字，已跳过。`);
  }
  if (points.length === 0) return { points: [], state: "invalid" };
  points.sort((a, b) => (a.v === b.v ? a.index - b.index : a.v - b.v));
  return { points, state: "present" };
}

function parseStats(raw: unknown, path: string, ctx: ReadCtx): BranchStats | null {
  if (!isRecord(raw)) {
    if (raw !== undefined && raw !== null) ctx.dataWarnings.push(`${path} 不是对象，已忽略。`);
    return null;
  }
  const mode = raw.peak_min_prominence_mode;
  return {
    nPoints: optInt(raw, "n_points", path, ctx),
    nRuns: optInt(raw, "n_runs", path, ctx),
    nCurvePoints: optInt(raw, "n_curve_points", path, ctx),
    nNegativeDqdv: optInt(raw, "n_negative_dqdv", path, ctx),
    voltageMin: optNum(raw, "voltage_min", path, ctx),
    voltageMax: optNum(raw, "voltage_max", path, ctx),
    capacityAh: optNum(raw, "capacity_ah", path, ctx),
    energyWh: optNum(raw, "energy_wh", path, ctx),
    promUsed: optNum(raw, "peak_min_prominence_used", path, ctx),
    promMode: typeof mode === "string" && mode !== "" ? mode : null,
  };
}

function parseBranchDqdv(raw: unknown, path: string, ctx: ReadCtx, missingFields: string[]): BranchDqdv {
  if (!isRecord(raw)) {
    missingFields.push(path);
    return { present: false, status: "", peaks: [], curve: [], curveState: "missing", stats: null };
  }
  let status = typeof raw.status === "string" ? raw.status.trim() : "";
  if (status === "") {
    ctx.dataWarnings.push(`${path}.status 缺失或不是字符串，状态按未知显示。`);
    status = "";
  }
  const peaks = "peaks" in raw ? parsePeaks(raw.peaks, `${path}.peaks`, ctx) : (ctx.missingFields.push(`${path}.peaks`), []);
  const curve = parseCurve(raw.curve, `${path}.curve`, ctx, missingFields);
  const stats = "stats" in raw ? parseStats(raw.stats, `${path}.stats`, ctx) : (ctx.missingFields.push(`${path}.stats`), null);
  return { present: true, status, peaks, curve: curve.points, curveState: curve.state, stats };
}

function parseCycle(raw: unknown, idx: number, ctx: ReadCtx, missingFields: string[]): Cycle {
  const value = isRecord(raw) ? raw : {};
  const path = `cycles[${idx}]`;
  const id = labelString(value.id) || `#${idx + 1}`;
  const source = labelString(value.source);
  const cycle = labelString(value.cycle) || String(idx + 1);
  const orderRaw = toFiniteInt(value.order_index);
  const charge = parseBranchTotals(value.charge, `${path}.charge`, ctx, missingFields);
  const discharge = parseBranchTotals(value.discharge, `${path}.discharge`, ctx, missingFields);
  const coulombicEfficiency = "coulombic_efficiency" in value ? numOrNull(value.coulombic_efficiency, `${path}.coulombic_efficiency`, ctx) : (missingFields.push(`${path}.coulombic_efficiency`), null);
  const energyEfficiency = "energy_efficiency" in value ? numOrNull(value.energy_efficiency, `${path}.energy_efficiency`, ctx) : (missingFields.push(`${path}.energy_efficiency`), null);
  const dqdvRaw = isRecord(value.dqdv) ? value.dqdv : null;
  const dqdvPresent = dqdvRaw !== null;
  if (!dqdvPresent) missingFields.push(`${path}.dqdv`);
  const dqdvCharge = dqdvPresent ? parseBranchDqdv(dqdvRaw.charge, `${path}.dqdv.charge`, ctx, missingFields) : parseBranchDqdv(undefined, `${path}.dqdv.charge`, ctx, missingFields);
  const dqdvDischarge = dqdvPresent ? parseBranchDqdv(dqdvRaw.discharge, `${path}.dqdv.discharge`, ctx, missingFields) : parseBranchDqdv(undefined, `${path}.dqdv.discharge`, ctx, missingFields);
  const warningsRaw = readStringList(value.warnings);
  if (warningsRaw === null) missingFields.push(`${path}.warnings`);
  return {
    id,
    source,
    cycle,
    orderIndex: orderRaw ?? idx,
    charge,
    discharge,
    coulombicEfficiency,
    energyEfficiency,
    dqdv: { charge: dqdvCharge, discharge: dqdvDischarge },
    dqdvPresent,
    warnings: warningsRaw ?? [],
  };
}

function parseDriftPoints(raw: unknown, path: string, ctx: ReadCtx): DriftPoint[] {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) ctx.dataWarnings.push(`${path} 不是数组，已按无匹配点处理。`);
    return [];
  }
  const points: DriftPoint[] = [];
  raw.forEach((item, idx) => {
    if (!isRecord(item)) {
      ctx.dataWarnings.push(`${path}[${idx}] 不是对象，已忽略。`);
      return;
    }
    const v = toFiniteNumber(item.v) ?? toFiniteNumber(item.voltage_v) ?? null;
    const height = toFiniteNumber(item.height) ?? null;
    points.push({
      orderIndex: toFiniteInt(item.order_index) ?? null,
      cycleId: labelString(item.cycle_id),
      cycle: labelString(item.cycle),
      v,
      height,
    });
  });
  return points;
}

function parseDominant(raw: unknown, path: string, ctx: ReadCtx): PeakDriftEntry | null {
  if (!isRecord(raw)) return null;
  return {
    points: parseDriftPoints(raw.points, `${path}.points`, ctx),
    driftV: optNum(raw, "drift_v", path, ctx),
    slopeVPerCycle: optNum(raw, "slope_v_per_cycle", path, ctx),
    slopeHeightPerCycle: optNum(raw, "slope_height_per_cycle", path, ctx),
  };
}

function parseTracks(raw: unknown, path: string, ctx: ReadCtx): PeakTrack[] {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) ctx.dataWarnings.push(`${path} 不是数组，已按空跟踪列表处理。`);
    return [];
  }
  const tracks: PeakTrack[] = [];
  raw.forEach((item, idx) => {
    if (!isRecord(item)) {
      ctx.dataWarnings.push(`${path}[${idx}] 不是对象，已忽略。`);
      return;
    }
    const p = `${path}[${idx}]`;
    tracks.push({
      refV: optNum(item, "ref_v", p, ctx),
      matchedCycles: optInt(item, "matched_cycles", p, ctx),
      points: parseDriftPoints(item.points, `${p}.points`, ctx),
      driftV: optNum(item, "drift_v", p, ctx),
      slopeVPerCycle: optNum(item, "slope_v_per_cycle", p, ctx),
      slopeHeightPerCycle: optNum(item, "slope_height_per_cycle", p, ctx),
    });
  });
  return tracks;
}

function parseBranchDrift(raw: unknown, path: string, ctx: ReadCtx): BranchDrift {
  if (!isRecord(raw)) {
    ctx.missingFields.push(path);
    return { present: false, dominant: null, tracks: [] };
  }
  const dominant = "dominant" in raw ? parseDominant(raw.dominant, `${path}.dominant`, ctx) : null;
  if (!("dominant" in raw)) ctx.missingFields.push(`${path}.dominant`);
  const tracks = "tracks" in raw ? parseTracks(raw.tracks, `${path}.tracks`, ctx) : (ctx.missingFields.push(`${path}.tracks`), []);
  return { present: true, dominant, tracks };
}

function nullableSeries(raw: unknown, path: string, ctx: ReadCtx): (number | null)[] | null {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) ctx.dataWarnings.push(`${path} 不是数组，已忽略。`);
    return null;
  }
  return raw.map((item, idx) => numOrNull(item, `${path}[${idx}]`, ctx));
}

function parseAging(root: Rec, cycleCount: number, ctx: ReadCtx): AgingSummary {
  const raw = root.aging_summary;
  if (!isRecord(raw)) {
    ctx.missingFields.push("aging_summary");
    return { present: false, cycleCount: null, capacity: null, peakDrift: null };
  }
  const path = "aging_summary";
  const agingCycleCount = optInt(raw, "cycle_count", path, ctx);
  if (agingCycleCount !== null && agingCycleCount !== cycleCount) {
    ctx.dataWarnings.push(`aging_summary.cycle_count（${agingCycleCount}）与 cycles 数量（${cycleCount}）不一致，以 cycles 为准。`);
  }
  let capacity: AgingCapacity | null = null;
  if (!isRecord(raw.capacity)) {
    ctx.missingFields.push("aging_summary.capacity");
  } else {
    const cp = `${path}.capacity`;
    const cap = raw.capacity;
    const chargeAh = nullableSeries(cap.charge_ah, `${cp}.charge_ah`, ctx) ?? [];
    const dischargeAh = nullableSeries(cap.discharge_ah, `${cp}.discharge_ah`, ctx) ?? [];
    const ceSeries = nullableSeries(cap.coulombic_efficiency, `${cp}.coulombic_efficiency`, ctx) ?? [];
    const eeSeries = nullableSeries(cap.energy_efficiency, `${cp}.energy_efficiency`, ctx) ?? [];
    const checkLen = (label: string, arr: (number | null)[]) => {
      if (arr.length > 0 && arr.length !== cycleCount) {
        ctx.dataWarnings.push(`${cp}.${label} 长度（${arr.length}）与 cycles 数量（${cycleCount}）不一致。`);
      }
    };
    checkLen("charge_ah", chargeAh);
    checkLen("discharge_ah", dischargeAh);
    checkLen("coulombic_efficiency", ceSeries);
    checkLen("energy_efficiency", eeSeries);
    capacity = {
      chargeAh,
      dischargeAh,
      coulombicEfficiency: ceSeries,
      energyEfficiency: eeSeries,
      chargeSlopeAhPerCycle: optNum(cap, "charge_capacity_slope_ah_per_cycle", cp, ctx),
      dischargeSlopeAhPerCycle: optNum(cap, "discharge_capacity_slope_ah_per_cycle", cp, ctx),
      dischargeSlopePctPerCycle: optNum(cap, "discharge_capacity_slope_pct_per_cycle", cp, ctx),
      ceSlopePerCycle: optNum(cap, "coulombic_efficiency_slope_per_cycle", cp, ctx),
      retentionPct: optNum(cap, "capacity_retention_pct", cp, ctx),
    };
  }
  let peakDrift: Record<Branch, BranchDrift> | null = null;
  if (!isRecord(raw.peak_drift)) {
    ctx.missingFields.push("aging_summary.peak_drift");
  } else {
    peakDrift = {
      charge: parseBranchDrift(raw.peak_drift.charge, `${path}.peak_drift.charge`, ctx),
      discharge: parseBranchDrift(raw.peak_drift.discharge, `${path}.peak_drift.discharge`, ctx),
    };
  }
  return { present: true, cycleCount: agingCycleCount, capacity, peakDrift };
}

export function parseContent(text: string, meta: ParseMeta): ParsedContent {
  const fileName = meta.fileName;
  const byteSize = meta.byteSize;

  if (text.trim() === "") {
    return { kind: "empty", fileName, ...(byteSize !== undefined ? { byteSize } : {}) };
  }

  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      kind: "invalid-json",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      message,
      excerpt: boundedExcerpt(text, 600),
      truncated: meta.truncated === true,
    };
  }

  if (!isRecord(root)) {
    return {
      kind: "non-result",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "not-object",
      valueType: jsonTypeOf(root),
      foundSchema: null,
      topKeys: [],
      keyCount: 0,
      excerpt: boundedJsonPreview(root, 800),
    };
  }

  const schemaValue = root.schema;
  if (typeof schemaValue !== "string" || schemaValue === "") {
    const keys = Object.keys(root);
    return {
      kind: "non-result",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "missing-schema",
      valueType: "object",
      foundSchema: null,
      topKeys: keys.slice(0, 30),
      keyCount: keys.length,
      excerpt: boundedJsonPreview(root),
    };
  }
  if (schemaValue !== EXPECTED_SCHEMA) {
    const keys = Object.keys(root);
    return {
      kind: "non-result",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      reason: "schema-mismatch",
      valueType: "object",
      foundSchema: schemaValue,
      topKeys: keys.slice(0, 30),
      keyCount: keys.length,
      excerpt: boundedJsonPreview(root),
    };
  }

  const problems: string[] = [];
  if (!("cycles" in root)) problems.push("缺少字段 cycles（循环结果数组）");
  else if (!Array.isArray(root.cycles)) problems.push("cycles 应为数组，每个元素是一个循环的结果对象");
  else if (root.cycles.length === 0) problems.push("cycles 为空数组，没有任何循环结果");

  const ctx: ReadCtx = { dataWarnings: [], missingFields: [] };
  const parsedCycles: Cycle[] = [];
  if (Array.isArray(root.cycles)) {
    root.cycles.forEach((raw, idx) => {
      if (!isRecord(raw)) {
        ctx.dataWarnings.push(`cycles[${idx}] 不是对象，已忽略。`);
        return;
      }
      parsedCycles.push(parseCycle(raw, idx, ctx, ctx.missingFields));
    });
    if (root.cycles.length > 0 && parsedCycles.length === 0) {
      problems.push("cycles 中没有任何有效的循环对象");
    }
  }

  if (problems.length > 0) {
    return {
      kind: "incomplete",
      fileName,
      ...(byteSize !== undefined ? { byteSize } : {}),
      schema: schemaValue,
      problems,
      presentKeys: Object.keys(root),
    };
  }

  if (meta.truncated) {
    ctx.dataWarnings.push("读取被截断：文件超过读取上限，仅解析了前部内容，结果可能不完整。");
  }

  const toolRaw = root.tool;
  let toolName = "";
  let toolVersion = "";
  if (isRecord(toolRaw)) {
    toolName = labelString(toolRaw.name);
    toolVersion = labelString(toolRaw.version);
  } else if (typeof toolRaw === "string") {
    toolName = toolRaw;
  } else {
    ctx.missingFields.push("tool");
  }

  const inputsRaw = isRecord(root.inputs) ? root.inputs : null;
  if (inputsRaw === null) ctx.missingFields.push("inputs");
  const inputFiles: InputFileInfo[] = [];
  if (inputsRaw !== null) {
    if (!Array.isArray(inputsRaw.files)) {
      ctx.missingFields.push("inputs.files");
    } else {
      inputsRaw.files.forEach((item, idx) => {
        if (!isRecord(item)) {
          ctx.dataWarnings.push(`inputs.files[${idx}] 不是对象，已忽略。`);
          return;
        }
        inputFiles.push({
          file: labelString(item.file) || `未命名文件 ${idx + 1}`,
          columns: readColumns(item.columns),
          hasCurrent: typeof item.has_current === "boolean" ? item.has_current : null,
          hasCapacity: typeof item.has_capacity === "boolean" ? item.has_capacity : null,
          capacitySource: labelString(item.capacity_source),
          skippedRows: optInt(item, "skipped_rows", `inputs.files[${idx}]`, ctx),
          cycleCount: optInt(item, "cycle_count", `inputs.files[${idx}]`, ctx),
        });
      });
    }
  }
  const columnsRaw = inputsRaw !== null && isRecord(inputsRaw.columns) ? inputsRaw.columns : null;
  const columnsMissing = columnsRaw === null;
  if (inputsRaw !== null && columnsMissing) ctx.missingFields.push("inputs.columns");
  const columns = readColumns(columnsRaw);
  const optionsRaw = inputsRaw !== null && isRecord(inputsRaw.options) ? inputsRaw.options : null;
  const optionsMissing = optionsRaw === null;
  if (inputsRaw !== null && optionsMissing) ctx.missingFields.push("inputs.options");
  const options = parseOptions(optionsRaw);
  let sourceCurveMode: string | null = null;
  if (optionsRaw !== null) {
    if (typeof optionsRaw.curve === "string") sourceCurveMode = optionsRaw.curve;
  }

  const unitsRaw = root.units;
  const unitsMissing = !isRecord(unitsRaw);
  if (unitsMissing) ctx.missingFields.push("units");
  const units = parseUnits(unitsRaw);

  const warningsRaw = readStringList(root.warnings);
  if (warningsRaw === null) ctx.missingFields.push("warnings");
  const assumptionsRaw = readStringList(root.assumptions);
  if (assumptionsRaw === null) ctx.missingFields.push("assumptions");
  const notEvaluatedRaw = readStringList(root.not_evaluated);
  if (notEvaluatedRaw === null) ctx.missingFields.push("not_evaluated");
  const disclaimerSource = typeof root.disclaimer === "string" && root.disclaimer.trim() !== "" ? root.disclaimer.trim() : null;
  if (disclaimerSource === null) ctx.missingFields.push("disclaimer");

  const aging = parseAging(root, parsedCycles.length, ctx);

  let peakCount = 0;
  let curvePointCount = 0;
  let presentCurveBranches = 0;
  let cyclesWithCurve = 0;
  for (const cycle of parsedCycles) {
    let cycleHasCurve = false;
    for (const branch of BRANCH_ORDER) {
      const b = cycle.dqdv[branch];
      peakCount += b.peaks.length;
      if (b.curveState === "present") {
        presentCurveBranches += 1;
        curvePointCount += b.curve.length;
        cycleHasCurve = true;
      }
    }
    if (cycleHasCurve) cyclesWithCurve += 1;
  }

  return {
    kind: "battery-result",
    fileName,
    ...(byteSize !== undefined ? { byteSize } : {}),
    truncated: meta.truncated === true,
    schema: schemaValue,
    toolName,
    toolVersion,
    disclaimerFromSource: disclaimerSource,
    inputFiles,
    inputsMissing: inputsRaw === null,
    columns,
    columnsMissing,
    options,
    optionsMissing,
    sourceCurveMode,
    units,
    unitsMissing,
    cycles: parsedCycles,
    aging,
    warnings: warningsRaw ?? [],
    assumptions: assumptionsRaw ?? [],
    notEvaluated: notEvaluatedRaw ?? [],
    dataWarnings: ctx.dataWarnings,
    missingFields: ctx.missingFields,
    hasCurveData: curvePointCount > 0,
    presentCurveBranches,
    totalBranches: parsedCycles.length * 2,
    stats: {
      cycleCount: parsedCycles.length,
      peakCount,
      curvePointCount,
      cyclesWithCurve,
    },
  };
}
