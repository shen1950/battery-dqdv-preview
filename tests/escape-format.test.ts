import assert from "node:assert/strict";
import test from "node:test";
import { escapeHtml } from "../src/core/escape.ts";
import {
  fmtAxisNumber,
  fmtBytes,
  fmtNullableNumber,
  fmtPercentValue,
  fmtRatioPercent,
  toFiniteInt,
  toFiniteNumber,
  trimNumber,
} from "../src/core/format.ts";
import { safeColor } from "../src/core/render.ts";

test("escapeHtml 转义 HTML 特殊字符并保留中文", () => {
  assert.equal(escapeHtml(`<script>alert("x&y'z")</script>`), "&lt;script&gt;alert(&quot;x&amp;y&#39;z&quot;)&lt;/script&gt;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(0), "0");
  assert.equal(escapeHtml("增量容量 dQ/dV 分析"), "增量容量 dQ/dV 分析");
});

test("toFiniteNumber / toFiniteInt 只接受有限数字", () => {
  assert.equal(toFiniteNumber(3.5), 3.5);
  assert.equal(toFiniteNumber(0), 0);
  assert.equal(toFiniteNumber(Number.NaN), undefined);
  assert.equal(toFiniteNumber(Number.POSITIVE_INFINITY), undefined);
  assert.equal(toFiniteNumber("3.5"), undefined);
  assert.equal(toFiniteNumber(null), undefined);
  assert.equal(toFiniteNumber(undefined), undefined);
  assert.equal(toFiniteInt(2.9), 2);
  assert.equal(toFiniteInt(-2.9), -2);
  assert.equal(toFiniteInt("2"), undefined);
  assert.equal(toFiniteInt(Number.NaN), undefined);
});

test("trimNumber 去除多余零并处理 -0 与非有限值", () => {
  assert.equal(trimNumber(3.603912, 4), "3.6039");
  assert.equal(trimNumber(1.00004, 4), "1");
  assert.equal(trimNumber(-0.024, 4), "-0.024");
  assert.equal(trimNumber(0.0003, 8), "0.0003");
  assert.equal(trimNumber(-0, 4), "0");
  assert.equal(trimNumber(-1e-12, 4), "0");
  assert.equal(trimNumber(Number.NaN), "—");
});

test("null 语义：null 显示「未计算」而不是 0 或 —", () => {
  assert.equal(fmtNullableNumber(null), "未计算");
  assert.equal(fmtNullableNumber(undefined), "未计算");
  assert.equal(fmtNullableNumber(0), "0");
  assert.equal(fmtNullableNumber(1.554491, 4), "1.5545");
  assert.equal(fmtNullableNumber(null, 4, "—"), "—");
  assert.equal(fmtRatioPercent(null), "未计算");
  assert.equal(fmtRatioPercent(1, 2), "100 %");
  assert.equal(fmtRatioPercent(0.986667, 2), "98.67 %");
  assert.equal(fmtRatioPercent(0.986667, 2, "—"), "98.67 %");
  assert.equal(fmtPercentValue(null), "未计算");
  assert.equal(fmtPercentValue(98.456086, 2), "98.46 %");
  assert.equal(fmtPercentValue(-1.543914, 3), "-1.544 %");
});

test("fmtAxisNumber 与 fmtBytes", () => {
  assert.equal(fmtAxisNumber(3.6), "3.6");
  assert.equal(fmtAxisNumber(0.012), "0.012");
  assert.equal(fmtAxisNumber(12000), "1.2e+4");
  assert.equal(fmtAxisNumber(0.0001), "1.0e-4");
  assert.equal(fmtBytes(0), "0 B");
  assert.equal(fmtBytes(80812), "78.9 KiB");
  assert.equal(fmtBytes(1024 * 1024 * 2), "2.00 MiB");
  assert.equal(fmtBytes(undefined), "");
});

test("safeColor 仅接受合法颜色值，拒绝 CSS 注入", () => {
  assert.equal(safeColor("#0b6bcb", "#fff"), "#0b6bcb");
  assert.equal(safeColor("#abc", "#fff"), "#abc");
  assert.equal(safeColor("rgba(10, 20, 30, 0.5)", "#fff"), "rgba(10, 20, 30, 0.5)");
  assert.equal(safeColor("hsl(200, 50%, 40%)", "#fff"), "hsl(200, 50%, 40%)");
  assert.equal(safeColor("white", "#fff"), "white");
  assert.equal(safeColor("red; background:url(//evil)", "#fff"), "#fff");
  assert.equal(safeColor("url(javascript:alert(1))", "#fff"), "#fff");
  assert.equal(safeColor("expression(alert(1))", "#fff"), "#fff");
  assert.equal(safeColor("#123456789012345678901234567890123456789012345678901234567890123456789", "#fff"), "#fff");
  assert.equal(safeColor(42, "#fff"), "#fff");
  assert.equal(safeColor(undefined, "#fff"), "#fff");
});
