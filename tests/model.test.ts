import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { EXPECTED_SCHEMA, isBatteryResult, parseContent } from "../src/core/model.ts";

async function sampleText(name: string): Promise<string> {
  return readFile(new URL(`../samples/data/${name}.json`, import.meta.url), "utf8");
}

async function sampleResult(name: string, fileName = `${name}.json`) {
  const text = await sampleText(name);
  const parsed = parseContent(text, { fileName, byteSize: text.length });
  assert.equal(parsed.kind, "battery-result", `${name} 应解析为 battery-result`);
  if (!isBatteryResult(parsed)) throw new Error("unreachable");
  return { parsed, text };
}

function parseJson(value: unknown, fileName = "inline.json") {
  const text = JSON.stringify(value);
  return parseContent(text, { fileName, byteSize: Buffer.byteLength(text, "utf8") });
}

function minimalResult(overrides: Record<string, unknown> = {}) {
  return {
    schema: EXPECTED_SCHEMA,
    tool: { name: "battery-dqdv", version: "1.0.0" },
    inputs: {
      files: [],
      columns: { time: "t", voltage: "v", current: "i", cycle: null, capacity: null, mode: "mode" },
      options: { curve: "embed", dv: 0.01 },
    },
    units: { voltage: "V", capacity: "Ah" },
    cycles: [
      {
        id: "c#1",
        source: "c.csv",
        cycle: "1",
        order_index: 0,
        charge: { capacity_ah: 1.0, energy_wh: 3.6, n_points: 10, n_runs: 1, voltage_min: 3, voltage_max: 4.2 },
        discharge: { capacity_ah: 0.95, energy_wh: 3.3, n_points: 10, n_runs: 1, voltage_min: 3, voltage_max: 4.2 },
        coulombic_efficiency: 0.95,
        energy_efficiency: 0.9167,
        dqdv: {
          charge: { status: "ok", peaks: [{ v: 3.6, height: 4.9, prominence: 3.9, fwhm_v: 0.1, index: 1 }], curve: [{ v: 3.1, dqdv: 1 }, { v: 3.6, dqdv: 4.9 }], stats: {} },
          discharge: { status: "no_peaks", peaks: [], curve: [{ v: 3.1, dqdv: 0.8 }, { v: 3.6, dqdv: 2.2 }], stats: {} },
        },
        warnings: [],
      },
    ],
    aging_summary: {
      cycle_count: 1,
      capacity: {
        charge_ah: [1.0],
        discharge_ah: [0.95],
        coulombic_efficiency: [0.95],
        energy_efficiency: [0.9167],
        charge_capacity_slope_ah_per_cycle: null,
        discharge_capacity_slope_ah_per_cycle: null,
        discharge_capacity_slope_pct_per_cycle: null,
        coulombic_efficiency_slope_per_cycle: null,
        capacity_retention_pct: null,
      },
      peak_drift: {
        charge: { dominant: { points: [], drift_v: null, slope_v_per_cycle: null, slope_height_per_cycle: null }, tracks: [] },
        discharge: { dominant: { points: [], drift_v: null, slope_v_per_cycle: null, slope_height_per_cycle: null }, tracks: [] },
      },
    },
    warnings: [],
    assumptions: ["假设一"],
    not_evaluated: ["未评估一"],
    disclaimer: "固定声明",
    ...overrides,
  };
}

test("真实样例 default：schema、工具、输入文件/列/参数、单位按契约解析", async () => {
  const { parsed, text } = await sampleResult("default", "example_result.json");
  assert.equal(parsed.schema, EXPECTED_SCHEMA);
  assert.equal(parsed.toolName, "battery-dqdv");
  assert.equal(parsed.toolVersion, "1.0.0");
  assert.equal(parsed.fileName, "example_result.json");
  assert.equal(parsed.byteSize, text.length);
  assert.equal(parsed.sourceCurveMode, "embed");
  assert.equal(parsed.inputFiles.length, 1);
  const file = parsed.inputFiles[0];
  assert.equal(file.file, "example_cycle.csv");
  assert.equal(file.hasCurrent, true);
  assert.equal(file.hasCapacity, false);
  assert.equal(file.capacitySource, "current");
  assert.equal(file.skippedRows, 0);
  assert.equal(file.cycleCount, 2);
  const cols = Object.fromEntries(parsed.columns.map((c) => [c.key, c.column]));
  assert.deepEqual(cols, { time: "time_s", voltage: "voltage_v", current: "current_a", cycle: "cycle", capacity: null, mode: "mode" });
  assert.equal(parsed.columnsMissing, false);
  const opts = Object.fromEntries(parsed.options.map((o) => [o.key, o.value]));
  assert.equal(opts.dv, "0.01");
  assert.equal(opts.smooth_window, "5");
  assert.equal(opts.curve, "embed（内嵌曲线）");
  assert.equal(opts.peak_min_prominence, "auto（默认：高度范围 2%）");
  assert.equal(parsed.optionsMissing, false);
  assert.equal(parsed.units.length, 15);
  const units = Object.fromEntries(parsed.units.map((u) => [u.key, u.value]));
  assert.equal(units.capacity, "Ah");
  assert.equal(units.dqdv, "Ah/V");
  assert.equal(units.capacity_retention, "%");
  assert.equal(parsed.disclaimerFromSource?.startsWith("本结果由确定性的增量容量"), true);
  assert.equal(parsed.assumptions.length, 7);
  assert.equal(parsed.notEvaluated.length, 1);
  assert.deepEqual(parsed.warnings, []);
  assert.deepEqual(parsed.missingFields, []);
  assert.deepEqual(parsed.dataWarnings, []);
  assert.equal(parsed.truncated, false);
});

test("真实样例 default：两个循环的容量/效率、dQ/dV 曲线与峰位", async () => {
  const { parsed } = await sampleResult("default", "example_result.json");
  assert.equal(parsed.cycles.length, 2);
  assert.equal(parsed.stats.cycleCount, 2);
  assert.equal(parsed.stats.peakCount, 4);
  assert.equal(parsed.stats.curvePointCount, 476);
  assert.equal(parsed.stats.cyclesWithCurve, 2);
  assert.equal(parsed.presentCurveBranches, 4);
  assert.equal(parsed.totalBranches, 4);
  assert.equal(parsed.hasCurveData, true);

  const c0 = parsed.cycles[0];
  assert.equal(c0.id, "example_cycle.csv#1");
  assert.equal(c0.source, "example_cycle.csv");
  assert.equal(c0.cycle, "1");
  assert.equal(c0.orderIndex, 0);
  assert.equal(c0.charge.capacityAh, 1.554491);
  assert.equal(c0.charge.energyWh, 5.596167);
  assert.equal(c0.discharge.capacityAh, 1.554491);
  assert.equal(c0.coulombicEfficiency, 1);
  assert.equal(c0.energyEfficiency, 1);
  assert.equal(c0.warnings.length, 0);
  const ch = c0.dqdv.charge;
  assert.equal(ch.present, true);
  assert.equal(ch.status, "ok");
  assert.equal(ch.curveState, "present");
  assert.equal(ch.curve.length, 119);
  assert.ok(ch.curve.every((p, i) => i === 0 || ch.curve[i - 1].v <= p.v), "curve 应按电压升序");
  assert.equal(ch.curve[0].v, 3.014573);
  assert.equal(ch.curve[0].dqdv, 1);
  assert.equal(ch.curve[0].q, 0.014573);
  assert.equal(ch.curve[0].n, 3);
  assert.equal(ch.peaks.length, 1);
  assert.deepEqual(ch.peaks[0], { v: 3.603912, height: 4.897789, prominence: 3.897792, fwhmV: 0.101402, index: 59 });
  assert.equal(ch.stats?.nCurvePoints, 119);
  assert.equal(ch.stats?.capacityAh, 1.554491);
  assert.equal(ch.stats?.promMode, "auto");
  assert.equal(c0.dqdv.discharge.status, "ok");
  assert.equal(c0.dqdv.discharge.curve.length, 119);
  assert.equal(c0.dqdv.discharge.peaks[0].v, 3.603912);

  const c1 = parsed.cycles[1];
  assert.equal(c1.id, "example_cycle.csv#2");
  assert.equal(c1.cycle, "2");
  assert.equal(c1.charge.capacityAh, 1.530491);
  assert.equal(c1.dqdv.charge.peaks[0].v, 3.583961);
  assert.equal(c1.dqdv.charge.peaks[0].height, 4.878928);
});

test("真实样例 default：aging_summary 的斜率、保持率、主峰漂移与 tracks", async () => {
  const { parsed } = await sampleResult("default", "example_result.json");
  const aging = parsed.aging;
  assert.equal(aging.present, true);
  assert.equal(aging.cycleCount, 2);
  assert.ok(aging.capacity);
  assert.deepEqual(aging.capacity.chargeAh, [1.554491, 1.530491]);
  assert.deepEqual(aging.capacity.dischargeAh, [1.554491, 1.530491]);
  assert.deepEqual(aging.capacity.coulombicEfficiency, [1, 1]);
  assert.deepEqual(aging.capacity.energyEfficiency, [1, 1]);
  assert.equal(aging.capacity.dischargeSlopeAhPerCycle, -0.024);
  assert.equal(aging.capacity.dischargeSlopePctPerCycle, -1.543914);
  assert.equal(aging.capacity.ceSlopePerCycle, 0);
  assert.equal(aging.capacity.chargeSlopeAhPerCycle, -0.024);
  assert.equal(aging.capacity.retentionPct, 98.456086);
  assert.ok(aging.peakDrift);
  for (const branch of ["charge", "discharge"] as const) {
    const drift = aging.peakDrift[branch];
    assert.equal(drift.present, true);
    assert.ok(drift.dominant);
    assert.equal(drift.dominant.points.length, 2);
    assert.equal(drift.dominant.points[0].v, 3.603912);
    assert.equal(drift.dominant.points[1].cycle, "2");
    assert.equal(drift.dominant.driftV, -0.019951);
    assert.equal(drift.dominant.slopeVPerCycle, -0.019951);
    assert.equal(drift.dominant.slopeHeightPerCycle, -0.018861);
    assert.equal(drift.tracks.length, 1);
    assert.equal(drift.tracks[0].refV, 3.603912);
    assert.equal(drift.tracks[0].matchedCycles, 2);
    assert.equal(drift.tracks[0].points.length, 2);
    assert.equal(drift.tracks[0].driftV, -0.019951);
  }
});

test("no-curve 样例：curve 全为 null → 无曲线但峰位与数据完整保留", async () => {
  const { parsed } = await sampleResult("no-curve");
  assert.equal(parsed.sourceCurveMode, "none");
  assert.equal(parsed.hasCurveData, false);
  assert.equal(parsed.presentCurveBranches, 0);
  assert.equal(parsed.totalBranches, 4);
  assert.equal(parsed.stats.curvePointCount, 0);
  assert.equal(parsed.stats.peakCount, 4);
  assert.equal(parsed.cycles.length, 2);
  const opts = Object.fromEntries(parsed.options.map((o) => [o.key, o.value]));
  assert.equal(opts.curve, "none（不内嵌曲线）");
  for (const cycle of parsed.cycles) {
    for (const branch of ["charge", "discharge"] as const) {
      const b = cycle.dqdv[branch];
      assert.equal(b.curveState, "null");
      assert.equal(b.curve.length, 0);
      assert.equal(b.peaks.length, 1);
    }
  }
  assert.equal(parsed.missingFields.includes("cycles[0].dqdv.charge.curve"), false, "curve 为 null 是合法降级状态，不算缺失字段");
  assert.equal(parsed.aging.capacity?.retentionPct, 98.456086);
});

test("partial 样例：跳过非对象循环、部分分支缺曲线/缺 dqdv、null 与逐循环警告", async () => {
  const { parsed } = await sampleResult("partial");
  assert.equal(parsed.cycles.length, 3);
  assert.equal(parsed.stats.cycleCount, 3);
  assert.equal(parsed.totalBranches, 6);
  assert.equal(parsed.presentCurveBranches, 3);
  assert.equal(parsed.hasCurveData, true);
  assert.equal(parsed.stats.cyclesWithCurve, 2);
  assert.equal(parsed.stats.peakCount, 3);
  assert.equal(parsed.stats.curvePointCount, 20);
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycles[3] 不是对象，已忽略")));
  assert.ok(parsed.missingFields.includes("cycles[2].dqdv"));
  assert.ok(parsed.missingFields.includes("cycles[2].dqdv.charge"));

  const c0 = parsed.cycles[0];
  assert.equal(c0.dqdv.charge.curveState, "present");
  assert.equal(c0.dqdv.charge.curve.length, 9);
  assert.equal(c0.dqdv.charge.peaks.length, 2);
  assert.equal(c0.dqdv.charge.peaks[0].fwhmV, 0.1);
  assert.equal(c0.dqdv.charge.peaks[1].fwhmV, null);
  assert.equal(c0.coulombicEfficiency, 0.986667);

  const c1 = parsed.cycles[1];
  assert.equal(c1.coulombicEfficiency, null);
  assert.equal(c1.energyEfficiency, null);
  assert.equal(c1.discharge.energyWh, null);
  assert.equal(c1.charge.capacityAh, 1.47);
  assert.equal(c1.dqdv.charge.status, "no_peaks");
  assert.equal(c1.dqdv.charge.curveState, "present");
  assert.equal(c1.dqdv.charge.peaks.length, 0);
  assert.equal(c1.dqdv.discharge.status, "no_data");
  assert.equal(c1.dqdv.discharge.curveState, "null");
  assert.equal(c1.warnings.length, 2);

  const c2 = parsed.cycles[2];
  assert.equal(c2.dqdvPresent, false);
  assert.equal(c2.dqdv.charge.present, false);
  assert.equal(c2.dqdv.charge.curveState, "missing");
  assert.equal(c2.energyEfficiency, null);
  assert.equal(c2.coulombicEfficiency, 0.985714);
  assert.equal(c2.warnings.length, 1);

  assert.ok(parsed.aging.capacity);
  assert.equal(parsed.aging.capacity.coulombicEfficiency[1], null);
  assert.equal(parsed.aging.capacity.energyEfficiency[2], null);
  assert.equal(parsed.aging.capacity.ceSlopePerCycle, -0.000476);
  assert.equal(parsed.aging.capacity.retentionPct, 93.243243);
  assert.ok(parsed.aging.peakDrift);
  assert.equal(parsed.aging.peakDrift.charge.dominant?.driftV, -0.02);
  assert.equal(parsed.aging.peakDrift.charge.tracks.length, 1);
  assert.equal(parsed.aging.peakDrift.discharge.dominant?.driftV, null);
  assert.equal(parsed.aging.peakDrift.discharge.dominant?.points.length, 0);
  assert.equal(parsed.aging.peakDrift.discharge.tracks.length, 0);
  assert.equal(parsed.warnings.length, 2);
  assert.equal(parsed.assumptions.length, 2);
});

test("空文件 → empty；畸形 JSON → invalid-json 并保留原文节选", async () => {
  const emptyText = await sampleText("empty");
  assert.equal(parseContent(emptyText, { fileName: "empty.json" }).kind, "empty");
  assert.equal(parseContent("   \n\t ", { fileName: "blank.json" }).kind, "empty");

  const malformed = await sampleText("malformed");
  const parsed = parseContent(malformed, { fileName: "malformed_result.json", byteSize: malformed.length });
  assert.equal(parsed.kind, "invalid-json");
  if (parsed.kind !== "invalid-json") return;
  assert.ok(parsed.message.length > 0);
  assert.ok(parsed.excerpt.includes("<script>alert('xss')</script>"), "原文节选保留未转义文本，由渲染层转义");
  assert.equal(parsed.truncated, false);
});

test("普通 JSON 无 schema → non-result（missing-schema）；其他 schema → schema-mismatch", async () => {
  const other = await sampleText("other-json");
  const parsed = parseContent(other, { fileName: "battery_config.json" });
  assert.equal(parsed.kind, "non-result");
  if (parsed.kind !== "non-result") return;
  assert.equal(parsed.reason, "missing-schema");
  assert.equal(parsed.valueType, "object");
  assert.equal(parsed.foundSchema, null);
  assert.ok(parsed.topKeys.includes("name"));
  assert.ok(parsed.topKeys.includes("cell"));
  assert.ok(parsed.excerpt.includes("<img src=x onerror=alert(1)>"));

  const mismatch = parseJson({ schema: "battery-dqdv.result.v2", cycles: [] });
  assert.equal(mismatch.kind, "non-result");
  if (mismatch.kind === "non-result") {
    assert.equal(mismatch.reason, "schema-mismatch");
    assert.equal(mismatch.foundSchema, "battery-dqdv.result.v2");
  }

  const arrayRoot = parseContent("[1,2,3]", { fileName: "arr.json" });
  assert.equal(arrayRoot.kind, "non-result");
  if (arrayRoot.kind === "non-result") {
    assert.equal(arrayRoot.reason, "not-object");
    assert.equal(arrayRoot.valueType, "array");
  }
  const nullRoot = parseContent("null", { fileName: "null.json" });
  assert.equal(nullRoot.kind, "non-result");
  if (nullRoot.kind === "non-result") assert.equal(nullRoot.valueType, "null");
});

test("schema 匹配但 cycles 缺失/为空/无有效对象 → incomplete 并列出问题", async () => {
  const missing = await sampleText("missing-fields");
  const parsed = parseContent(missing, { fileName: "incomplete_result.json" });
  assert.equal(parsed.kind, "incomplete");
  if (parsed.kind !== "incomplete") return;
  assert.equal(parsed.schema, EXPECTED_SCHEMA);
  assert.ok(parsed.problems.some((p) => p.includes("缺少字段 cycles")));
  assert.ok(parsed.presentKeys.includes("inputs"));
  assert.ok(parsed.presentKeys.includes("disclaimer"));

  const notArray = parseJson({ schema: EXPECTED_SCHEMA, cycles: "oops" });
  assert.equal(notArray.kind, "incomplete");
  if (notArray.kind === "incomplete") assert.ok(notArray.problems.some((p) => p.includes("cycles 应为数组")));

  const emptyArr = parseJson({ schema: EXPECTED_SCHEMA, cycles: [] });
  assert.equal(emptyArr.kind, "incomplete");
  if (emptyArr.kind === "incomplete") assert.ok(emptyArr.problems.some((p) => p.includes("cycles 为空数组")));

  const allInvalid = parseJson({ schema: EXPECTED_SCHEMA, cycles: [null, "x", 3] });
  assert.equal(allInvalid.kind, "incomplete");
  if (allInvalid.kind === "incomplete") assert.ok(allInvalid.problems.some((p) => p.includes("没有任何有效的循环对象")));
});

test("缺字段容错：无 aging_summary、无 inputs/units/tool 等时按缺省处理并列出 missingFields", () => {
  const raw = minimalResult();
  delete (raw as Record<string, unknown>).aging_summary;
  delete (raw as Record<string, unknown>).inputs;
  delete (raw as Record<string, unknown>).units;
  delete (raw as Record<string, unknown>).tool;
  delete (raw as Record<string, unknown>).assumptions;
  delete (raw as Record<string, unknown>).not_evaluated;
  delete (raw as Record<string, unknown>).warnings;
  delete (raw as Record<string, unknown>).disclaimer;
  const parsed = parseJson(raw);
  assert.equal(parsed.kind, "battery-result");
  if (!isBatteryResult(parsed)) return;
  assert.equal(parsed.aging.present, false);
  assert.equal(parsed.aging.capacity, null);
  assert.equal(parsed.aging.peakDrift, null);
  assert.equal(parsed.inputsMissing, true);
  assert.equal(parsed.unitsMissing, true);
  assert.equal(parsed.columnsMissing, true);
  assert.equal(parsed.optionsMissing, true);
  assert.equal(parsed.disclaimerFromSource, null);
  for (const field of ["aging_summary", "inputs", "units", "tool", "assumptions", "not_evaluated", "warnings", "disclaimer"]) {
    assert.ok(parsed.missingFields.includes(field), `missingFields 应包含 ${field}`);
  }
  assert.equal(parsed.cycles[0].dqdv.charge.curve.length, 2);
  assert.equal(parsed.cycles[0].dqdv.charge.curve[0].q, null);
});

test("异常值容错：非数字容量/效率按 null + 数据提示；无效曲线点与峰被跳过", () => {
  const raw = minimalResult();
  const rawAny = raw as any;
  rawAny.cycles[0].charge.capacity_ah = "oops";
  rawAny.cycles[0].coulombic_efficiency = "bad";
  rawAny.cycles[0].dqdv.charge.peaks.push({ v: 4.1 }, null, { voltage_v: 4.0, height: 2.2, fwhm_v: null });
  rawAny.cycles[0].dqdv.charge.curve.push({ v: 3.9, dqdv: "NaN" }, null, { v: 3.8, dqdv: 3.3, q: "bad", n: 2 });
  const parsed = parseJson(raw);
  assert.equal(parsed.kind, "battery-result");
  if (!isBatteryResult(parsed)) return;
  const c = parsed.cycles[0];
  assert.equal(c.charge.capacityAh, null);
  assert.equal(c.coulombicEfficiency, null);
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycles[0].charge.capacity_ah")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycles[0].coulombic_efficiency")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycles[0].dqdv.charge.peaks") && w.includes("2 个峰")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycles[0].dqdv.charge.curve") && w.includes("2 个点")));
  const peaks = c.dqdv.charge.peaks;
  assert.equal(peaks.length, 2);
  assert.equal(peaks[0].v, 3.6);
  assert.equal(peaks[1].v, 4.0, "兼容 voltage_v 别名");
  assert.equal(peaks[1].fwhmV, null);
  assert.equal(c.dqdv.charge.curve.length, 3);
  assert.deepEqual(c.dqdv.charge.curve.map((p) => p.v), [3.1, 3.6, 3.8]);
  assert.equal(c.dqdv.charge.curve[2].q, null);
  assert.equal(c.dqdv.charge.curve[2].n, 2);
});

test("质量提示：截断标记、aging 长度与 cycle_count 不一致、非法数值字段", () => {
  const raw = minimalResult() as any;
  raw.aging_summary.cycle_count = 3;
  raw.aging_summary.capacity.discharge_ah = [0.95, 0.9];
  raw.aging_summary.capacity.capacity_retention_pct = "nope";
  const text = JSON.stringify(raw);
  const parsed = parseContent(text, { fileName: "inline.json", truncated: true });
  assert.equal(parsed.kind, "battery-result");
  if (!isBatteryResult(parsed)) return;
  assert.equal(parsed.truncated, true);
  assert.ok(parsed.dataWarnings.some((w) => w.includes("读取被截断")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("cycle_count（3）与 cycles 数量（1）不一致")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("discharge_ah 长度（2）与 cycles 数量（1）不一致")));
  assert.ok(parsed.dataWarnings.some((w) => w.includes("aging_summary.capacity.capacity_retention_pct")));
  assert.equal(parsed.aging.capacity?.retentionPct, null);
});

test("aging peak_drift 缺失/空 tracks 时保持 null 与空数组，不编造", () => {
  const raw = minimalResult() as any;
  raw.aging_summary.peak_drift = {
    charge: { dominant: { points: [], drift_v: null, slope_v_per_cycle: null, slope_height_per_cycle: null }, tracks: [] },
  };
  const parsed = parseJson(raw);
  assert.equal(parsed.kind, "battery-result");
  if (!isBatteryResult(parsed)) return;
  assert.ok(parsed.aging.peakDrift);
  assert.equal(parsed.aging.peakDrift.charge.dominant?.driftV, null);
  assert.equal(parsed.aging.peakDrift.charge.tracks.length, 0);
  assert.equal(parsed.aging.peakDrift.discharge.present, false);
  assert.ok(parsed.missingFields.includes("aging_summary.peak_drift.discharge"));
});
