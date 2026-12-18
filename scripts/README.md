# scripts 说明

- `rename-iife.mjs`：`npm run build` 末尾把 `dist/widget.iife.js` 改名为 `dist/widget.js`，与 manifest 的 `entry` 对应。
- `sync-samples.mjs`：由 `samples/data/*.json` 生成 `samples/<id>.json`（RenderRequest）、`preview/fixtures.json` 夹具，并回写 `manifest.json` 的 `samples`。改样例数据后必须重跑 `npm run samples:sync`。
- `render-snapshots.mjs`：用纯 Node 跑解析与渲染，把 7 个样例的 HTML 快照写入 `output/render-snapshots/`，并生成 `summary.json`。不启动浏览器、不联网。
