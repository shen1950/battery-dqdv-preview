import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const sampleDefs = [
  {
    id: "default",
    title: "battery-dqdv 示例结果（2 循环，充放电曲线与峰位）",
    fileName: "example_result.json",
    data: "samples/data/default.json",
  },
  {
    id: "no-curve",
    title: "未内嵌曲线（--curve none，峰位仍保留）",
    fileName: "example_result_curve_none.json",
    data: "samples/data/no-curve.json",
  },
  {
    id: "partial",
    title: "部分循环缺曲线/缺字段与 null 处理",
    fileName: "partial_result.json",
    data: "samples/data/partial.json",
  },
  {
    id: "missing-fields",
    title: "缺字段降级（缺少 cycles 数组）",
    fileName: "incomplete_result.json",
    data: "samples/data/missing-fields.json",
  },
  {
    id: "malformed",
    title: "畸形/截断 JSON 降级",
    fileName: "malformed_result.json",
    data: "samples/data/malformed.json",
  },
  {
    id: "other-json",
    title: "普通 JSON（非本 schema）降级",
    fileName: "battery_config.json",
    data: "samples/data/other-json.json",
  },
  {
    id: "empty",
    title: "空文件降级",
    fileName: "empty.json",
    data: "samples/data/empty.json",
  },
];

const theme = {
  mode: "light",
  tokens: {
    background: "#ffffff",
    foreground: "#17212b",
    muted: "#f3f5f8",
    mutedForeground: "#5b6673",
    border: "#dbe1e8",
    primary: "#0b6bcb",
    danger: "#c0392b",
  },
};

const capabilities = [
  { name: "files.metadata", limits: { callsPerMinute: 30 } },
  { name: "files.read", limits: { bytesPerRequest: 65536, callsPerMinute: 120 } },
];

const fixtures = { schemaVersion: 1, files: { read: {} } };
const manifestSamples = [];

for (const def of sampleDefs) {
  const dataPath = path.join(root, def.data);
  const content = await readFile(dataPath, "utf8");
  const size = (await stat(dataPath)).size;
  const fileId = `sample-${def.id}`;
  const request = {
    schemaVersion: 1,
    requestId: fileId,
    instanceId: fileId,
    revision: 1,
    contribution: "file-preview",
    state: "complete",
    content: {
      contribution: "file-preview",
      file: {
        id: fileId,
        kind: "file",
        name: def.fileName,
        extension: "json",
        mimeType: "application/json",
        size,
      },
      preview: { format: "text" },
    },
    context: {
      locale: "zh-CN",
      theme,
      viewport: { width: 760, height: 720 },
      capabilities,
      correlationId: fileId,
    },
  };
  await writeFile(path.join(root, "samples", `${def.id}.json`), JSON.stringify(request, null, 2) + "\n", "utf8");
  fixtures.files.read[fileId] = { content, encoding: "utf8" };
  manifestSamples.push({ id: def.id, title: def.title, request: `samples/${def.id}.json` });
}

await mkdir(path.join(root, "preview"), { recursive: true });
await writeFile(path.join(root, "preview", "fixtures.json"), JSON.stringify(fixtures, null, 2) + "\n", "utf8");

const manifestPath = path.join(root, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.samples = manifestSamples;
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ ok: true, samples: manifestSamples.length, fixtures: Object.keys(fixtures.files.read) }, null, 2));
