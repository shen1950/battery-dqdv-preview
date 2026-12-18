export function toFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function toFiniteInt(value: unknown): number | undefined {
  const n = toFiniteNumber(value);
  return n === undefined ? undefined : Math.trunc(n);
}

export function trimNumber(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  if (Object.is(rounded, -0) || rounded === 0) return "0";
  return String(rounded);
}

export function fmtNullableNumber(value: number | null | undefined, digits = 4, nullText = "未计算"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return nullText;
  return trimNumber(value, digits);
}

export function fmtRatioPercent(value: number | null | undefined, digits = 2, nullText = "未计算"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return nullText;
  return `${trimNumber(value * 100, digits)} %`;
}

export function fmtPercentValue(value: number | null | undefined, digits = 2, nullText = "未计算"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return nullText;
  return `${trimNumber(value, digits)} %`;
}

export function fmtAxisNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 10000 || abs < 0.001)) return value.toExponential(1);
  return trimNumber(value, 4);
}

export function fmtBytes(size: unknown): string {
  const n = toFiniteNumber(size);
  if (n === undefined) return "";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}
