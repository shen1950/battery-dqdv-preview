import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DISCLAIMER_CORE, isBatteryResult, parseContent, type BatteryResult } from "../src/core/model.ts";
import {
  describeFoundPeak,
  describeReadFailure,
  findPeak,
  parsePeakRef,
  renderLoadingHtml,
  renderParsedHtml,
  renderPeakDetailHtml,
  renderPeakTooltipHtml,
  renderReadErrorHtml,
  renderUnsupportedRequestHtml,
} from "../src/core/render.ts";

async function sampleText(name: string): Promise<string> {
  return readFile(new URL(`../samples/data/${name}.json`, import.meta.url), "utf8");
}

async function renderSample(name: string, fileName = `${name}.json`): Promise<string> {
  const text = await sampleText(name);
  const parsed = parseContent(text, { fileName, byteSize: Buffer.byteLength(text, "utf8") });
  return renderParsedHtml(parsed);
}

async function loadModel(name: string, fileName = `${name}.json`): Promise<BatteryResult> {
  const text = await sampleText(name);
  const parsed = parseContent(text, { fileName, byteSize: Buffer.byteLength(text, "utf8") });
  assert.equal(isBatteryResult(parsed), true, `${name} 应解析为 battery-result`);
  if (!isBatteryResult(parsed)) throw new Error("unreachable");
  return parsed;
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

test("默认样例：标题、元信息、顶部声明与底部声明", async () => {
  const html = await renderSample("default", "example_result.json");
  assert.ok(html.includes('data-kind="battery-result"'));
  assert.ok(html.includes("<h1>电池 dQ/dV 分析结果</h1>"));
  assert.ok(html.includes('<span class="dq-badge">battery-dqdv.result.v1</span>'));
  assert.ok(html.includes('<span class="dq-file">example_result.json</span>'));
  assert.ok(html.includes("工具：battery-dqdv 1.0.0"));
  assert.ok(html.includes("循环：2 个"));
  assert.ok(html.includes("展示：4 个分支"));
  assert.equal(count(html, DISCLAIMER_CORE), 2, "顶部与底部各出现一次固定声明");
  assert.ok(html.includes("来源声明：本结果由确定性的增量容量（dQ/dV）数值方法生成"));
  assert.ok(html.includes("dq-disclaimer-bottom"));
  assert.ok(html.includes("battery-dqdv-preview v0.1.0 · 离线渲染，不发起网络请求"));
  assert.ok(!html.includes("缺失字段（已按缺省处理）"));
  assert.ok(!html.includes("数据提示（"));
  assert.ok(!html.includes("读取被截断"));
});

test("默认样例：统计卡、输入文件与列参数摘要、单位字典", async () => {
  const html = await renderSample("default", "example_result.json");
  assert.ok(html.includes('<div class="dq-stat-value">2</div><div class="dq-stat-label">循环数</div>'));
  assert.ok(html.includes('<div class="dq-stat-value">4 / 4</div><div class="dq-stat-label">含曲线分支</div>'));
  assert.ok(html.includes("曲线点 476 个 · 2 个循环有曲线"));
  assert.ok(html.includes('<div class="dq-stat-value">4</div><div class="dq-stat-label">检出峰数</div>'));
  assert.ok(html.includes('<div class="dq-stat-value">98.46 %</div><div class="dq-stat-label">容量保持率</div>'));

  assert.ok(html.includes("输入与参数概览"));
  assert.ok(html.includes('<span class="dq-file-name">example_cycle.csv</span>'));
  assert.ok(html.includes("电流列：有"));
  assert.ok(html.includes("容量列：无"));
  assert.ok(html.includes("容量来源：current"));
  assert.ok(html.includes("跳过行：0"));
  assert.ok(html.includes("文件内循环数：2"));
  assert.ok(html.includes("时间列=time_s"));
  assert.ok(html.includes("电压列=voltage_v"));
  assert.ok(html.includes("电流列=current_a"));
  assert.ok(html.includes("循环号列=cycle"));
  assert.ok(html.includes("容量列=未使用"));
  assert.ok(html.includes("工步/状态列=mode"));
  assert.ok(html.includes("统一列映射（inputs.columns）："));
  assert.ok(html.includes("电压分箱宽度 dv（V）"));
  assert.ok(html.includes("<dd>0.01</dd>"));
  assert.ok(html.includes("曲线输出模式"));
  assert.ok(html.includes("<dd>embed（内嵌曲线）</dd>"));
  assert.ok(html.includes("峰最小突出度（Ah/V）"));
  assert.ok(html.includes("auto（默认：高度范围 2%）"));
  assert.ok(html.includes("单位字典"));
  assert.ok(html.includes('<span class="dq-chip">dqdv=Ah/V</span>'));
  assert.ok(html.includes('<span class="dq-chip">capacity_retention=%</span>'));
});

test("默认样例：多循环视图切换、叠加视图、曲线路径与峰标记", async () => {
  const html = await renderSample("default", "example_result.json");
  assert.equal(count(html, "<svg "), 6, "2 个循环单视图 ×2 分支 + 叠加视图 ×2 分支");
  assert.equal(count(html, 'class="dq-curve"'), 8);
  assert.equal(count(html, 'class="dq-peak-mark"'), 8);
  assert.equal(count(html, 'class="dq-peak-label"'), 4);
  assert.equal(count(html, "<tr data-peak="), 4);
  assert.ok(html.includes("充电分支 dQ/dV 曲线图：1 条曲线、119 个曲线点、1 个峰"));
  assert.ok(html.includes("放电分支 dQ/dV 曲线图：1 条曲线、119 个曲线点、1 个峰"));

  assert.equal(count(html, 'data-dq-view="'), 3);
  assert.ok(html.includes('class="dq-tab is-active" data-dq-view="cycle:0" aria-pressed="true">循环 1</button>'));
  assert.ok(html.includes('class="dq-tab" data-dq-view="cycle:1" aria-pressed="false">循环 2</button>'));
  assert.ok(html.includes('class="dq-tab" data-dq-view="overlay" aria-pressed="false">叠加全部循环</button>'));
  assert.equal(count(html, 'data-dq-view-panel="'), 3);
  assert.ok(html.includes('<div class="dq-view is-active" data-dq-view-panel="cycle:0">'));
  assert.ok(html.includes('<div class="dq-view" data-dq-view-panel="cycle:1" hidden>'));
  assert.ok(html.includes('<div class="dq-view" data-dq-view-panel="overlay" hidden>'));

  assert.ok(html.includes('data-peak="0:charge:0"'));
  assert.ok(html.includes('data-peak="1:discharge:0"'));
  assert.ok(html.includes(">3.6 V</text>"));
  assert.ok(html.includes(">3.58 V</text>"));
  assert.ok(html.includes("电压 (V)"));
  assert.ok(html.includes("dQ/dV (Ah/V)"));
  assert.ok(html.includes("检出峰"));
  assert.ok(html.includes("曲线点 119 · 采样点 161 · 分支段 1 · 容量 1.5545 Ah · 能量 5.5962 Wh"));
  assert.ok(html.includes("3.6039"));
  assert.ok(html.includes("4.8978"));
  assert.ok(html.includes("3.8978"));
  assert.ok(html.includes("0.1014 V"));
  assert.ok(html.includes("叠加全部循环"));
  assert.ok(html.includes("曲线 2 / 2 个循环"));
  assert.ok(html.includes("曲线 2 条 · 峰位圆点 2 个（叠加视图不显示峰位文字标签）"));
  assert.ok(html.includes("id=\"dq-tooltip\""));
  assert.ok(html.includes("id=\"dq-pinned\""));
});

test("默认样例：容量与效率表、老化摘要、每循环警告、假设与未评估项", async () => {
  const html = await renderSample("default", "example_result.json");
  assert.equal(count(html, "<tr data-cycle-row="), 2);
  assert.ok(html.includes('data-cycle-row="example_cycle.csv#1"'));
  assert.ok(html.includes('data-cycle-row="example_cycle.csv#2"'));
  assert.ok(html.includes("循环 1<br>"));
  assert.ok(html.includes("<td>1.5545</td>"));
  assert.ok(html.includes("<td>5.5962</td>"));
  assert.ok(html.includes(">100 %</td>"));
  assert.ok(html.includes("null 显示「未计算」，不表示 0"));
  assert.ok(html.includes("1 = 100 %"));

  assert.ok(html.includes("<h2>老化摘要</h2>"));
  assert.ok(html.includes("以下数值直接取自 JSON 的 aging_summary"));
  assert.ok(html.includes("放电容量斜率"));
  assert.ok(html.includes("<div class=\"dq-stat-value\">-0.024</div>"));
  assert.ok(html.includes("放电容量衰减速率"));
  assert.ok(html.includes("<div class=\"dq-stat-value\">-1.544</div>"));
  assert.ok(html.includes("充电容量斜率"));
  assert.ok(html.includes("库伦效率斜率"));
  assert.ok(html.includes("老化统计循环数"));
  assert.ok(html.includes("主峰漂移 ΔV"));
  assert.ok(html.includes("<div class=\"dq-stat-value\">-0.02 V</div>"));
  assert.ok(html.includes("<div class=\"dq-stat-value\">-0.02 V/cycle</div>"));
  assert.ok(html.includes("-0.0189 (Ah/V)/cycle"));
  assert.ok(html.includes("主峰逐循环：循环 1：3.6039 V @ 4.8978 Ah/V；循环 2：3.584 V @ 4.8789 Ah/V"));
  assert.ok(html.includes("参考峰跟踪（tracks）"));
  assert.ok(html.includes('data-drift-branch="charge"'));
  assert.ok(html.includes('data-drift-branch="discharge"'));
  assert.ok(html.includes('<td class="dq-left dq-wrap">循环 1：3.6039 V @ 4.8978 Ah/V；循环 2：3.584 V @ 4.8789 Ah/V</td>'));

  assert.ok(!html.includes("全局警告（"));
  assert.ok(html.includes("<h2>每循环警告</h2>"));
  assert.ok(html.includes("所有循环均无警告（2 个循环）。"));

  assert.ok(html.includes("<h2>分析假设</h2>"));
  assert.ok(html.includes("时间列按 --time-unit 换算为秒；电压单位 V、电流单位 A；电流正方向由 --positive 指定（默认充电为正）。"));
  assert.ok(html.includes("<h2>未评估项</h2>"));
  assert.ok(html.includes("未评估温度修正、内阻/自放电、SOC 窗口、倍率影响与电化学机理归属"));
});

test("no-curve 样例：不画曲线但保留峰表/容量表/老化，且说明 --curve none", async () => {
  const html = await renderSample("no-curve", "example_result_curve_none.json");
  assert.ok(html.includes('data-kind="battery-result"'));
  assert.ok(html.includes("未内嵌 dQ/dV 曲线（--curve none）"));
  assert.ok(html.includes("inputs.options.curve 为 none"));
  assert.ok(html.includes("不编造曲线"));
  assert.ok(html.includes("未绘制充电曲线"));
  assert.ok(html.includes("curve 为 null（生成时可能使用了 --curve none），未内嵌曲线数据。"));
  assert.equal(count(html, "<svg "), 0);
  assert.equal(count(html, 'class="dq-peak-mark"'), 0);
  assert.equal(count(html, "<tr data-peak="), 4);
  assert.ok(html.includes("没有可叠加的充电曲线"));
  assert.ok(html.includes("所有循环的 charge 分支均未内嵌有效曲线"));
  assert.ok(html.includes("所有循环的 discharge 分支均未内嵌有效曲线"));
  assert.equal(count(html, "<tr data-cycle-row="), 2);
  assert.ok(html.includes("容量保持率"));
  assert.ok(html.includes("98.46 %"));
  assert.ok(html.includes("每循环警告"));
  assert.ok(html.includes('<div class="dq-stat-value">0 / 4</div><div class="dq-stat-label">含曲线分支</div>'));
});

test("partial 样例：缺字段、数据提示、null 未计算、逐循环警告、部分曲线降级", async () => {
  const html = await renderSample("partial", "partial_result.json");
  assert.ok(html.includes('data-kind="battery-result"'));
  assert.ok(html.includes("缺失字段（已按缺省处理）"));
  assert.ok(html.includes("<span class=\"dq-chip\">cycles[2].dqdv</span>"));
  assert.ok(html.includes("<span class=\"dq-chip\">cycles[2].dqdv.charge</span>"));
  assert.ok(html.includes("数据提示（1）"));
  assert.ok(html.includes("cycles[3] 不是对象，已忽略。"));
  assert.ok(html.includes("全局警告（2）"));
  assert.ok(html.includes("仅 1 个循环检出放电分支 dQ/dV 峰，峰位漂移不可评估"));
  assert.ok(html.includes("部分降级：3 / 6 个分支有可用曲线"));
  assert.ok(html.includes("未绘制放电曲线"));
  assert.ok(html.includes("该循环缺少 dqdv.charge 数据"));
  assert.ok(html.includes("未检出峰（状态：有曲线但未检出峰）。"));
  assert.ok(html.includes("未检出峰（状态：该分支无数据）。"));
  assert.ok(html.includes("状态未提供"));
  assert.ok(html.includes("曲线点 4 · 采样点 39 · 分支段 1 · 容量 1.47 Ah · 能量 5.2 Wh"));
  assert.ok(html.includes("容量 1.47 Ah · 能量 5.2 Wh"));
  assert.ok(html.includes('<td class="dq-null">未计算</td>'));
  assert.ok(html.includes("每循环警告"));
  assert.ok(html.includes("缺少有效放电分支（或放电容量为 0）"));
  assert.ok(html.includes("缺少电流列或能量数据，能量效率未计算"));
  assert.ok(html.includes("其余 1 个循环无警告。"));
  assert.ok(html.includes('data-cycle-warning="1"'));
  assert.ok(html.includes('data-cycle-warning="2"'));
  assert.ok(html.includes("各循环均未检出放电分支峰，主峰漂移未计算。"));
  assert.ok(html.includes("未形成匹配 ≥2 个循环的参考峰跟踪（tracks 为空），不给出跟踪漂移结论。"));
  assert.ok(html.includes("需 ≥2 个检出主峰的循环"));
  assert.ok(html.includes("未绘制曲线的循环：循环 2、循环 3"));
  assert.ok(html.includes('<div class="dq-stat-value">93.24 %</div><div class="dq-stat-label">容量保持率</div>'));
  assert.ok(!/NaN|Infinity|undefined/.test(html));
});

test("视图切换契约：按钮与面板一一对应，默认仅第一个循环可见，其余面板隐藏", async () => {
  for (const name of ["default", "no-curve", "partial"]) {
    const html = await renderSample(name);
    const views = Array.from(html.matchAll(/data-dq-view="([^"]+)"/g)).map((m) => m[1]);
    const panels = Array.from(html.matchAll(/data-dq-view-panel="([^"]+)"( hidden)?/g)).map((m) => ({
      id: m[1],
      hidden: Boolean(m[2]),
    }));
    assert.ok(views.length >= 3, `${name} 至少应有 2 个循环 + 叠加视图`);
    assert.deepEqual(panels.map((p) => p.id), views, `${name} 的视图按钮与面板顺序应一致`);
    assert.deepEqual(panels.filter((p) => !p.hidden).map((p) => p.id), [views[0]]);
    assert.ok(views.includes("overlay"));
    const activeButtons = Array.from(html.matchAll(/class="dq-tab is-active" data-dq-view="([^"]+)"/g)).map((m) => m[1]);
    assert.deepEqual(activeButtons, [views[0]]);
    const inactiveCount = count(html, 'aria-pressed="false"');
    assert.equal(inactiveCount, views.length - 1);
  }
});

test("missing-fields 样例：incomplete 说明页，列出问题与已有字段", async () => {
  const html = await renderSample("missing-fields", "incomplete_result.json");
  assert.ok(html.includes('data-kind="incomplete"'));
  assert.ok(html.includes("电池 dQ/dV JSON 结构不完整"));
  assert.ok(html.includes("缺少字段 cycles（循环结果数组）"));
  assert.ok(html.includes("battery-dqdv.result.v1"));
  assert.ok(html.includes("references/input_format.md"));
  assert.ok(html.includes('<span class="dq-chip">inputs</span>'));
  assert.ok(html.includes("incomplete_result.json"));
  assert.ok(!html.includes("<svg "));
});

test("malformed 样例：invalid-json 页，错误信息与内嵌 <script> 载荷全部转义", async () => {
  const html = await renderSample("malformed", "malformed_result.json");
  assert.ok(html.includes('data-kind="invalid-json"'));
  assert.ok(html.includes("JSON 解析失败"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;"));
  assert.ok(html.includes("malformed_result.json"));
  assert.ok(html.includes("dq-code"));
  assert.ok(!html.includes("<svg "));
});

test("other-json 样例：non-result 页（missing-schema），<img> 载荷转义", async () => {
  const html = await renderSample("other-json", "battery_config.json");
  assert.ok(html.includes('data-kind="non-result"'));
  assert.ok(html.includes("该 JSON 不是电池 dQ/dV 分析结果"));
  assert.ok(html.includes("缺少 <code>schema</code> 字段"));
  assert.ok(html.includes('<span class="dq-chip">name</span>'));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("battery_config.json"));
});

test("空文件与 schema 版本不符：各自进入友好降级页", async () => {
  const emptyHtml = await renderSample("empty", "empty.json");
  assert.ok(emptyHtml.includes('data-kind="empty"'));
  assert.ok(emptyHtml.includes("文件为空"));
  assert.ok(emptyHtml.includes("--out-json"));

  const mismatchText = JSON.stringify({ schema: "battery-dqdv.result.v2", cycles: [], disclaimer: "新版输出" });
  const mismatch = parseContent(mismatchText, { fileName: "future.json" });
  const html = renderParsedHtml(mismatch);
  assert.ok(html.includes('data-kind="non-result"'));
  assert.ok(html.includes("该 JSON 的 schema 不是电池 dQ/dV 分析结果"));
  assert.ok(html.includes("battery-dqdv.result.v2"));
  assert.ok(html.includes("当前预览只支持"));
  assert.ok(!html.includes("<svg "));
});

test("合法结果中注入 XSS 载荷：文件名、声明、警告、列名、单位、循环标识均被转义", async () => {
  const raw = JSON.parse(await sampleText("default"));
  raw.disclaimer = `<script>alert("d")</script>`;
  raw.assumptions = [`<img src=x onerror=alert("a")>`];
  raw.warnings = [`<svg onload=alert("w")>`];
  raw.tool.name = `<b onmouseover="x">battery</b>`;
  raw.inputs.files[0].file = `<i>file</i>.csv`;
  raw.inputs.columns.time = `t"><script>alert("c")</script>`;
  raw.units.capacity = `<u>Ah</u>`;
  raw.cycles[0].id = `<script>alert("id")</script>`;
  raw.cycles[0].source = `<img src=x onerror=alert("src")>`;
  raw.cycles[0].cycle = `<b>1</b>`;
  raw.cycles[0].warnings = [`<script>alert("cw")</script>`];
  raw.aging_summary.peak_drift.charge.tracks[0].points[0].cycle_id = `<script>alert("tid")</script>`;
  const text = JSON.stringify(raw);
  const parsed = parseContent(text, { fileName: `<script>alert("f")</script>.json`, byteSize: Buffer.byteLength(text, "utf8") });
  assert.equal(parsed.kind, "battery-result");
  const html = renderParsedHtml(parsed);
  assert.ok(!/<script/i.test(html), "不得出现未转义的 <script");
  assert.ok(!/<img/i.test(html), "不得出现未转义的 <img");
  assert.ok(!/<svg onload/i.test(html), "注入的 svg 不得原样出现");
  assert.ok(!/<b onmouseover/i.test(html));
  assert.ok(!/<i>file<\/i>/.test(html));
  assert.ok(!/<u>Ah<\/u>/.test(html));
  assert.ok(html.includes("&lt;script&gt;alert(&quot;d&quot;)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(&quot;a&quot;)&gt;"));
  assert.ok(html.includes("&lt;script&gt;alert(&quot;f&quot;)&lt;/script&gt;.json"));
  assert.ok(html.includes("时间列=t\&quot;&gt;&lt;script&gt;alert(&quot;c&quot;)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;u&gt;Ah&lt;/u&gt;"), "注入的 HTML 标签应被转义");
  const refs = html.match(/data-peak="[^"]*"/g) ?? [];
  assert.ok(refs.length > 0);
  for (const ref of refs) {
    assert.match(ref, /^data-peak="\d+:(charge|discharge):\d+"$/);
  }
  assert.ok(html.includes("<svg "));
});

test("峰位明细纯函数：解析引用、查找峰、工具提示与固定明细（含 FWHM 为 null）", async () => {
  const model = await loadModel("default", "example_result.json");
  assert.deepEqual(parsePeakRef("0:charge:0"), { cycleIndex: 0, branch: "charge", peakIndex: 0 });
  assert.deepEqual(parsePeakRef(" 1:discharge:2 "), { cycleIndex: 1, branch: "discharge", peakIndex: 2 });
  assert.equal(parsePeakRef("0:foo:0"), null);
  assert.equal(parsePeakRef("a:b:c"), null);
  assert.equal(parsePeakRef("-1:charge:0"), null);
  assert.equal(parsePeakRef(""), null);
  assert.equal(parsePeakRef(null), null);
  assert.equal(parsePeakRef(undefined), null);

  const ref = { cycleIndex: 0, branch: "charge" as const, peakIndex: 0 };
  const found = findPeak(model, ref);
  assert.ok(found);
  assert.equal(found.peak.v, 3.603912);
  assert.equal(found.cycleLabel, "1");
  assert.equal(found.cycleId, "example_cycle.csv#1");
  assert.equal(findPeak(model, { cycleIndex: 9, branch: "charge", peakIndex: 0 }), null);
  assert.equal(findPeak(model, { cycleIndex: 0, branch: "charge", peakIndex: 9 }), null);

  const items = Object.fromEntries(describeFoundPeak(found).map((i) => [i.label, i.value]));
  assert.equal(items["峰位电压"], "3.6039 V");
  assert.equal(items["峰高 dQ/dV"], "4.8978 Ah/V");
  assert.equal(items["突出度 prominence"], "3.8978 Ah/V");
  assert.equal(items["半峰宽 FWHM"], "0.1014 V");
  assert.equal(items["曲线索引"], "59");
  assert.equal(items["分支"], "充电分支");

  const tip = renderPeakTooltipHtml(model, ref);
  assert.ok(tip.includes("峰位电压"));
  assert.ok(tip.includes("3.6039 V"));
  assert.ok(tip.includes("4.8978 Ah/V"));
  assert.ok(tip.includes("半峰宽 FWHM"));
  assert.ok(tip.includes("0.1014 V"));
  assert.ok(tip.includes("点击固定显示完整峰位明细"));
  assert.ok(!tip.includes("突出度"));

  const detail = renderPeakDetailHtml(model, ref);
  assert.ok(detail.includes("峰位明细：循环 1 · 充电分支"));
  assert.ok(detail.includes("突出度 prominence"));
  assert.ok(detail.includes("曲线索引"));
  assert.ok(detail.includes("59"));

  const partial = await loadModel("partial", "partial_result.json");
  const nullFwhmRef = { cycleIndex: 0, branch: "charge" as const, peakIndex: 1 };
  const foundNull = findPeak(partial, nullFwhmRef);
  assert.ok(foundNull);
  assert.equal(foundNull.peak.fwhmV, null);
  const nullItems = Object.fromEntries(describeFoundPeak(foundNull).map((i) => [i.label, i.value]));
  assert.equal(nullItems["半峰宽 FWHM"], "未计算");
  const nullDetail = renderPeakDetailHtml(partial, nullFwhmRef);
  assert.ok(nullDetail.includes("未计算"));
  assert.ok(nullDetail.includes("循环 1 · 充电分支"));

  const missingTip = renderPeakTooltipHtml(model, { cycleIndex: 5, branch: "charge", peakIndex: 0 });
  assert.ok(missingTip.includes("峰位数据不可用"));
  const missingDetail = renderPeakDetailHtml(model, { cycleIndex: 5, branch: "charge", peakIndex: 0 });
  assert.ok(missingDetail.includes("峰位数据不可用"));
});

test("加载、读取错误与不支持请求页面：中文说明、转义与重试按钮", () => {
  const loading = renderLoadingHtml(`<b>x</b>.json`);
  assert.ok(loading.includes('data-kind="loading"'));
  assert.ok(loading.includes("正在读取 &lt;b&gt;x&lt;/b&gt;.json …"));
  assert.ok(!loading.includes("<b>x</b>"));

  const denied = renderReadErrorHtml({ fileName: "a.json", reason: "permission-denied", message: "未授权", canRetry: false });
  assert.ok(denied.includes('data-kind="read-error"'));
  assert.ok(denied.includes("无法读取 JSON 文件"));
  assert.ok(denied.includes("没有获得读取该文件的权限（files.read）"));
  assert.ok(denied.includes("错误原因：permission-denied · 未授权"));
  assert.ok(!denied.includes('data-dq-action="retry"'));

  const retry = renderReadErrorHtml({ fileName: "a.json", reason: "timeout", retryable: true, canRetry: true });
  assert.ok(retry.includes('data-dq-action="retry"'));
  assert.ok(retry.includes("重试读取"));
  assert.ok(retry.includes("读取文件超时。"));

  assert.equal(describeReadFailure("resource-limit"), "读取请求超出宿主授予的额度或大小限制。");
  assert.equal(describeReadFailure("revision-conflict"), "文件在读取过程中发生了变化，请重新打开预览。");
  assert.equal(describeReadFailure("render-state-error"), "宿主未能准备该文件的预览请求。");
  assert.equal(describeReadFailure("exception"), "读取文件时发生异常。");
  assert.equal(describeReadFailure("something-new"), "无法读取文件内容。");

  const unsupported = renderUnsupportedRequestHtml(`<x> 不支持`);
  assert.ok(unsupported.includes('data-kind="unsupported"'));
  assert.ok(unsupported.includes("无法预览该内容"));
  assert.ok(unsupported.includes("&lt;x&gt; 不支持"));
  assert.ok(!unsupported.includes("<x>"));
});

test("渲染页面不含网络调用痕迹（无 fetch/XHR/动态资源地址）", async () => {
  const html = await renderSample("default", "example_result.json");
  assert.ok(!/https?:\/\//i.test(html));
  assert.ok(!/\bfetch\s*\(/.test(html));
  assert.ok(!/XMLHttpRequest/.test(html));
  assert.ok(!/<script/i.test(html));
  assert.ok(!/<link/i.test(html));
  assert.ok(!/src\s*=\s*["']http/i.test(html));
});
