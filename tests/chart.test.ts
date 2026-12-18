import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  BRANCH_COLORS,
  buildChartDomains,
  buildCurvePath,
  cycleColor,
  computeTicks,
  linearScale,
  niceStep,
  padDomain,
  renderChartSvg,
  type ChartSeries,
} from "../src/core/chart.ts";
import { isBatteryResult, parseContent } from "../src/core/model.ts";

async function defaultModel() {
  const text = await readFile(new URL("../samples/data/default.json", import.meta.url), "utf8");
  const parsed = parseContent(text, { fileName: "example_result.json", byteSize: text.length });
  assert.equal(isBatteryResult(parsed), true);
  if (!isBatteryResult(parsed)) throw new Error("unreachable");
  return parsed;
}

test("niceStep / padDomain / computeTicks 生成稳定刻度", () => {
  assert.equal(niceStep(5, 5), 1);
  assert.equal(niceStep(1.2, 5), 0.5);
  assert.equal(niceStep(0.01, 5), 0.002);
  assert.equal(niceStep(0, 5), 1);
  assert.equal(niceStep(Number.NaN, 5), 1);
  assert.deepEqual(computeTicks(3.0, 4.2), [3, 3.5, 4]);
  assert.deepEqual(computeTicks(0, 5), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(computeTicks(5, 5), [5]);
  assert.equal(padDomain(3.6, 3.6)[0] < 3.6, true);
  assert.equal(padDomain(3.6, 3.6)[1] > 3.6, true);
  assert.deepEqual(padDomain(0, 0), [-0.5, 0.5]);
  assert.deepEqual(padDomain(4, 1), padDomain(1, 4));
  assert.deepEqual(padDomain(Number.NaN, 1), [0, 1]);
});

test("buildChartDomains 覆盖曲线与峰位，Y 轴包含 0", () => {
  const series: ChartSeries[] = [
    {
      key: "s1",
      label: "S1",
      color: "#2563eb",
      points: [{ v: 3.0, dqdv: 0.5 }, { v: 4.2, dqdv: 4.6 }],
      peaks: [{ v: 3.6, height: 4.9, fwhm: 0.1, ref: null, showLabel: true }],
    },
  ];
  const { xDomain, yDomain } = buildChartDomains(series);
  assert.ok(xDomain[0] < 3.0 && xDomain[1] > 4.2);
  assert.equal(yDomain[0] <= 0, true);
  assert.ok(yDomain[1] > 4.9);
  assert.deepEqual(buildChartDomains([]), { xDomain: [0, 1], yDomain: [0, 1] });
});

test("linearScale 与 buildCurvePath：坐标映射、单点与空数组", () => {
  const x = linearScale(3, 4.2, 58, 504);
  const y = linearScale(0, 5, 294, 18);
  assert.ok(Math.abs(x(3) - 58) < 1e-6);
  assert.ok(Math.abs(x(4.2) - 504) < 1e-6);
  assert.ok(Math.abs(y(0) - 294) < 1e-6);
  assert.ok(Math.abs(y(5) - 18) < 1e-6);
  const path = buildCurvePath([{ v: 3, dqdv: 0 }, { v: 4.2, dqdv: 5 }], x, y);
  assert.equal(path, "M58 294 L504 18");
  assert.equal(buildCurvePath([], x, y), "");
  assert.equal(buildCurvePath([{ v: 3.6, dqdv: 2.5 }], x, y), "M281 156");
  assert.equal(buildCurvePath([{ v: 3, dqdv: Number.NaN }], x, y), "");
  assert.equal(linearScale(1, 1, 10, 20)(1), 15);
});

test("单循环充电分支 SVG：坐标轴、路径、峰标记、标签与悬停引用", async () => {
  const model = await defaultModel();
  const cycle = model.cycles[0];
  const charge = cycle.dqdv.charge;
  const series: ChartSeries = {
    key: "cycle-0-charge",
    label: "充电分支",
    color: BRANCH_COLORS.charge,
    points: charge.curve.map((p) => ({ v: p.v, dqdv: p.dqdv })),
    peaks: charge.peaks.map((p, pi) => ({ v: p.v, height: p.height, fwhm: p.fwhmV, ref: { cycleIndex: 0, branch: "charge" as const, peakIndex: pi }, showLabel: true })),
  };
  const svg = renderChartSvg({ viewKey: "cycle-0-charge", branch: "charge", series: [series] });
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes('viewBox="0 0 520 340"'));
  assert.ok(svg.includes("充电分支 dQ/dV 曲线图：1 条曲线、119 个曲线点、1 个峰"));
  assert.ok(svg.includes("电压 (V)"));
  assert.ok(svg.includes("dQ/dV (Ah/V)"));
  assert.ok(svg.includes('id="dq-clip-cycle-0-charge"'));
  assert.ok(svg.includes('class="dq-curve"'));
  assert.ok(svg.includes('data-series="cycle-0-charge"'));
  const pathMatch = /class="dq-curve"[^>]* d="([^"]+)"/.exec(svg);
  assert.ok(pathMatch);
  const d = pathMatch[1];
  assert.equal((d.match(/M/g) ?? []).length, 1);
  assert.equal((d.match(/L/g) ?? []).length, 118);
  assert.ok(!/NaN|Infinity|undefined/.test(svg));
  assert.ok(svg.includes('data-peak="0:charge:0"'));
  assert.ok(svg.includes('class="dq-peak-mark"'));
  assert.ok(svg.includes('class="dq-peak-label"'));
  assert.ok(svg.includes(">3.6 V</text>"));
  assert.ok(svg.includes("峰位 3.6039 V · 峰高 4.8978 Ah/V · FWHM 0.1014 V"));
  const dotMatch = /data-peak="0:charge:0"[^>]*>.*?<circle class="dq-peak-dot" cx="([\d.]+)" cy="([\d.]+)"/.exec(svg);
  assert.ok(dotMatch);
  const cx = Number(dotMatch[1]);
  const cy = Number(dotMatch[2]);
  assert.ok(cx >= 58 && cx <= 504, `峰标记 x=${cx} 应在绘图区`);
  assert.ok(cy >= 18 && cy <= 294, `峰标记 y=${cy} 应在绘图区`);
  assert.ok((svg.match(/<text class="dq-axis"/g) ?? []).length >= 4);
});

test("叠加视图：多条曲线各自成路径，峰标记按循环着色且不显示文字标签", () => {
  const series: ChartSeries[] = [
    {
      key: "cycle-0",
      label: "循环 1",
      color: cycleColor(0),
      points: [{ v: 3.1, dqdv: 1 }, { v: 3.6, dqdv: 4.9 }, { v: 4.1, dqdv: 1.2 }],
      peaks: [{ v: 3.6, height: 4.9, fwhm: 0.1, ref: { cycleIndex: 0, branch: "charge", peakIndex: 0 }, showLabel: false }],
    },
    {
      key: "cycle-1",
      label: "循环 2",
      color: cycleColor(1),
      points: [{ v: 3.1, dqdv: 1.1 }, { v: 3.58, dqdv: 4.8 }, { v: 4.1, dqdv: 1.3 }],
      peaks: [{ v: 3.58, height: 4.8, fwhm: null, ref: { cycleIndex: 1, branch: "charge", peakIndex: 0 }, showLabel: false }],
    },
  ];
  const svg = renderChartSvg({ viewKey: "overlay-charge", branch: "charge", series });
  assert.ok(svg.includes("充电分支 dQ/dV 曲线图：2 条曲线、6 个曲线点、2 个峰"));
  assert.equal((svg.match(/class="dq-curve"/g) ?? []).length, 2);
  assert.equal((svg.match(/class="dq-peak-mark"/g) ?? []).length, 2);
  assert.ok(svg.includes('data-peak="0:charge:0"'));
  assert.ok(svg.includes('data-peak="1:charge:0"'));
  assert.ok(svg.includes('stroke="#2563eb"'));
  assert.ok(svg.includes('stroke="#dc2626"'));
  assert.ok(svg.includes("FWHM 未计算"));
  assert.equal(svg.includes('class="dq-peak-label"'), false);
});

test("单点曲线画圆点；负值曲线绘制零线；全零/退化域不产生 NaN", () => {
  const solo = renderChartSvg({
    viewKey: "solo",
    branch: "discharge",
    series: [{ key: "a", label: "A", color: "#2563eb", points: [{ v: 3.5, dqdv: 2 }], peaks: [] }],
  });
  assert.ok(solo.includes('class="dq-curve-solo"'));
  assert.ok(!solo.includes('class="dq-curve"'));

  const neg = renderChartSvg({
    viewKey: "neg",
    branch: "discharge",
    series: [
      {
        key: "b",
        label: "B",
        color: "#2563eb",
        points: [{ v: 3.0, dqdv: -1 }, { v: 3.5, dqdv: 0 }, { v: 4.0, dqdv: 2 }],
        peaks: [],
      },
    ],
  });
  assert.ok(neg.includes('class="dq-zero"'));
  assert.ok(!/NaN|Infinity/.test(neg));

  const flat = renderChartSvg({
    viewKey: "flat",
    branch: "charge",
    series: [{ key: "c", label: "C", color: "#d97706", points: [{ v: 3.6, dqdv: 0 }, { v: 3.6, dqdv: 0 }], peaks: [] }],
  });
  assert.ok(!/NaN|Infinity/.test(flat));
  assert.ok(flat.includes('class="dq-curve"'));

  const empty = renderChartSvg({ viewKey: "empty", branch: "charge", series: [] });
  assert.ok(empty.includes("<svg "));
  assert.ok(!/NaN|Infinity/.test(empty));
});

test("图表属性转义：series key 中的 HTML 不原样输出", () => {
  const svg = renderChartSvg({
    viewKey: `v"><script>alert(1)</script>`,
    branch: "charge",
    series: [
      {
        key: `x"><script>alert(1)</script>`,
        label: "L",
        color: "#2563eb",
        points: [{ v: 3.1, dqdv: 1 }, { v: 3.6, dqdv: 2 }],
        peaks: [],
      },
    ],
  });
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("&lt;script&gt;"));
  assert.ok(svg.includes('d="M'));
  assert.ok(!svg.includes('id="dq-clip-v"><'));
});

test("cycleColor 循环取色且负索引安全", () => {
  assert.equal(cycleColor(0), "#2563eb");
  assert.equal(cycleColor(1), "#dc2626");
  assert.equal(cycleColor(8), cycleColor(0));
  assert.equal(cycleColor(-1), cycleColor(7));
});
