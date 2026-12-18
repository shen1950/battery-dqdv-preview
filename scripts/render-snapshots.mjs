import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isBatteryResult, parseContent } from "../src/core/model.ts";
import { renderParsedHtml, WIDGET_CSS } from "../src/core/render.ts";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "output", "render-snapshots");
const samples = [
  { id: "default", data: "samples/data/default.json", fileName: "example_result.json" },
  { id: "no-curve", data: "samples/data/no-curve.json", fileName: "example_result_curve_none.json" },
  { id: "partial", data: "samples/data/partial.json", fileName: "partial_result.json" },
  { id: "missing-fields", data: "samples/data/missing-fields.json", fileName: "incomplete_result.json" },
  { id: "malformed", data: "samples/data/malformed.json", fileName: "malformed_result.json" },
  { id: "other-json", data: "samples/data/other-json.json", fileName: "battery_config.json" },
  { id: "empty", data: "samples/data/empty.json", fileName: "empty.json" },
];
const varStyle =
  "--dq-bg:#ffffff;--dq-fg:#17212b;--dq-muted:#f3f5f8;--dq-muted-fg:#5b6673;--dq-border:#dbe1e8;--dq-primary:#0b6bcb;--dq-danger:#c0392b;";

await mkdir(outDir, { recursive: true });
const summary = [];
for (const sample of samples) {
  const text = await readFile(path.join(root, sample.data), "utf8");
  const parsed = parseContent(text, { fileName: sample.fileName, byteSize: Buffer.byteLength(text, "utf8") });
  const body = renderParsedHtml(parsed);
  const doc =
    `<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${sample.fileName} · 电池 dQ/dV 分析结果预览</title><style>${WIDGET_CSS}</style></head>` +
    `<body><div class="dq-root" style="${varStyle}">${body}</div></body></html>\n`;
  await writeFile(path.join(outDir, `${sample.id}.html`), doc, "utf8");
  const entry = {
    id: sample.id,
    kind: parsed.kind,
    htmlBytes: Buffer.byteLength(doc, "utf8"),
    svgCount: (body.match(/<svg /g) ?? []).length,
    curvePaths: (body.match(/class="dq-curve"/g) ?? []).length,
    peakMarkers: (body.match(/class="dq-peak-mark"/g) ?? []).length,
    viewTabs: (body.match(/data-dq-view="/g) ?? []).length,
    viewPanels: (body.match(/data-dq-view-panel="/g) ?? []).length,
    peakRows: (body.match(/<tr data-peak="/g) ?? []).length,
  };
  if (isBatteryResult(parsed)) {
    entry.cycleCount = parsed.stats.cycleCount;
    entry.peakCount = parsed.stats.peakCount;
    entry.curvePointCount = parsed.stats.curvePointCount;
    entry.hasCurveData = parsed.hasCurveData;
    entry.presentCurveBranches = parsed.presentCurveBranches;
    entry.totalBranches = parsed.totalBranches;
    entry.sourceCurveMode = parsed.sourceCurveMode;
    entry.dataWarnings = parsed.dataWarnings.length;
    entry.missingFields = parsed.missingFields.length;
  }
  summary.push(entry);
}
await writeFile(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
console.log(JSON.stringify(summary, null, 2));
