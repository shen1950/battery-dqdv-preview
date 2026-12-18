import type { FileReference, RenderRequest, WidgetContext } from "@dp-bohrium/widget-sdk";
import type { PeakRef } from "./core/chart.ts";
import type { ReadFn } from "./core/file-reader.ts";
import { readFileText } from "./core/file-reader.ts";
import type { ParsedContent } from "./core/model.ts";
import { isBatteryResult, parseContent } from "./core/model.ts";
import {
  parsePeakRef,
  renderLoadingHtml,
  renderParsedHtml,
  renderPeakDetailHtml,
  renderPeakTooltipHtml,
  renderReadErrorHtml,
  renderUnsupportedRequestHtml,
  safeColor,
  WIDGET_CSS,
} from "./core/render.ts";

const CHUNK_BYTES = 65536;
const MAX_BYTES = 4_000_000;
const RETRY_ATTEMPTS = 1;
const RETRY_DELAY_MS = 150;
const PINNED_DEFAULT =
  '<span class="dq-muted">点击曲线上的峰位圆点或峰表行，固定显示该峰的电压、峰高、突出度与半峰宽。</span>';

interface CacheEntry {
  key: string;
  parsed: ParsedContent;
}

function activate(context: WidgetContext) {
  const style = document.createElement("style");
  style.textContent = WIDGET_CSS;
  document.head.append(style);
  context.subscriptions.add(() => style.remove());

  const root = document.createElement("div");
  root.className = "dq-root";
  document.body.replaceChildren(root);
  context.subscriptions.add(() => root.remove());

  let seq = 0;
  let resized = false;
  let currentRequest: RenderRequest | null = null;
  let cache: CacheEntry | null = null;
  let currentModel: ParsedContent | null = null;

  const paint = (html: string): void => {
    if (root.innerHTML !== html) root.innerHTML = html;
  };

  const applyTheme = (request: RenderRequest): void => {
    const tokens = request.context?.theme?.tokens;
    root.style.setProperty("--dq-bg", safeColor(tokens?.background, "#ffffff"));
    root.style.setProperty("--dq-fg", safeColor(tokens?.foreground, "#17212b"));
    root.style.setProperty("--dq-muted", safeColor(tokens?.muted, "#f3f5f8"));
    root.style.setProperty("--dq-muted-fg", safeColor(tokens?.mutedForeground, "#5b6673"));
    root.style.setProperty("--dq-border", safeColor(tokens?.border, "#dbe1e8"));
    root.style.setProperty("--dq-primary", safeColor(tokens?.primary, "#0b6bcb"));
    root.style.setProperty("--dq-danger", safeColor(tokens?.danger, "#c0392b"));
  };

  const makeReadFn = (file: FileReference): ReadFn => {
    return (input) =>
      context.files.read(
        {
          file,
          offset: input.offset,
          length: input.length,
          encoding: input.encoding,
          ...(input.expectedRevision !== undefined ? { expectedRevision: input.expectedRevision } : {}),
        },
        { signal: context.signal },
      );
  };

  const showParsed = (parsed: ParsedContent): void => {
    currentModel = isBatteryResult(parsed) ? parsed : null;
    paint(renderParsedHtml(parsed));
  };

  const load = async (mySeq: number, file: FileReference, fileName: string, key: string): Promise<void> => {
    const sizeHint = typeof file.size === "number" && Number.isFinite(file.size) ? file.size : undefined;
    let outcome;
    try {
      outcome = await readFileText(makeReadFn(file), file, {
        chunkBytes: CHUNK_BYTES,
        maxBytes: MAX_BYTES,
        ...(sizeHint !== undefined ? { sizeHint } : {}),
        retryAttempts: RETRY_ATTEMPTS,
        retryDelayMs: RETRY_DELAY_MS,
      });
    } catch (error) {
      if (mySeq !== seq) return;
      currentModel = null;
      const message = error instanceof Error ? error.message : String(error);
      paint(renderReadErrorHtml({ fileName, reason: "exception", message, canRetry: true }));
      return;
    }
    if (mySeq !== seq) return;
    if (!outcome.ok) {
      currentModel = null;
      const canRetry =
        outcome.retryable || outcome.reason === "timeout" || outcome.reason === "internal-error" || outcome.reason === "exception";
      paint(
        renderReadErrorHtml({
          fileName,
          reason: outcome.reason,
          message: outcome.message,
          retryable: outcome.retryable,
          canRetry,
        }),
      );
      return;
    }
    const parsed = parseContent(outcome.text, {
      fileName,
      ...(sizeHint !== undefined ? { byteSize: sizeHint } : {}),
      truncated: outcome.truncated,
    });
    cache = { key, parsed };
    showParsed(parsed);
  };

  const handleRender = (request: RenderRequest): void => {
    applyTheme(request);
    if (!resized) {
      resized = true;
      try {
        context.resize(760, 720);
      } catch {
        // 旧 Host 或已填充布局的宿主可能不支持尺寸请求，忽略。
      }
    }
    currentRequest = request;
    const mySeq = ++seq;

    if (request.contribution !== "file-preview") {
      currentModel = null;
      paint(renderUnsupportedRequestHtml("当前内容类型不是 file-preview，无法按文件预览渲染。"));
      return;
    }
    const content = request.content;
    const file: FileReference | undefined = content && typeof content === "object" ? content.file : undefined;
    if (!file || typeof file.id !== "string" || file.kind !== "file") {
      currentModel = null;
      paint(renderUnsupportedRequestHtml("预览请求缺少有效的文件引用（file）。"));
      return;
    }
    const fileName = typeof file.name === "string" && file.name !== "" ? file.name : "未命名.json";

    if (request.state === "loading") {
      paint(renderLoadingHtml(fileName));
      return;
    }
    if (request.state === "error") {
      currentModel = null;
      paint(renderReadErrorHtml({ fileName, reason: "render-state-error" }));
      return;
    }

    const key = [
      file.id,
      typeof file.revision === "string" ? file.revision : "",
      typeof file.size === "number" ? String(file.size) : "",
      String(request.revision ?? ""),
      request.state ?? "",
    ].join("|");
    if (cache && cache.key === key) {
      showParsed(cache.parsed);
      return;
    }

    currentModel = null;
    paint(renderLoadingHtml(fileName));
    void load(mySeq, file, fileName, key);
  };

  const clearSelection = (): void => {
    root.querySelectorAll("[data-peak].is-selected").forEach((el) => el.classList.remove("is-selected"));
    const pinned = root.querySelector("#dq-pinned") as HTMLElement | null;
    if (pinned) pinned.innerHTML = PINNED_DEFAULT;
  };

  const hideTooltip = (): void => {
    const tip = root.querySelector("#dq-tooltip") as HTMLElement | null;
    if (tip) tip.style.display = "none";
  };

  const switchView = (view: string): void => {
    const buttons = Array.from(root.querySelectorAll("[data-dq-view]"));
    if (!buttons.some((btn) => btn.getAttribute("data-dq-view") === view)) return;
    for (const btn of buttons) {
      const active = btn.getAttribute("data-dq-view") === view;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    for (const panel of Array.from(root.querySelectorAll("[data-dq-view-panel]"))) {
      const active = panel.getAttribute("data-dq-view-panel") === view;
      panel.classList.toggle("is-active", active);
      if (active) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "");
    }
    hideTooltip();
    clearSelection();
  };

  const peakFromEvent = (event: Event): { ref: PeakRef; el: Element } | null => {
    if (!currentModel || !isBatteryResult(currentModel)) return null;
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== "function") return null;
    const el = target.closest("[data-peak]");
    if (!el) return null;
    const ref = parsePeakRef(el.getAttribute("data-peak"));
    if (!ref) return null;
    return { ref, el };
  };

  const showTooltip = (event: Event, ref: PeakRef): void => {
    if (!currentModel || !isBatteryResult(currentModel)) return;
    const area = root.querySelector(".dq-chart-area") as HTMLElement | null;
    const tip = root.querySelector("#dq-tooltip") as HTMLElement | null;
    if (!area || !tip) return;
    tip.innerHTML = renderPeakTooltipHtml(currentModel, ref);
    tip.style.display = "block";
    const rect = area.getBoundingClientRect();
    const mouse = event as MouseEvent;
    const clientX = typeof mouse.clientX === "number" ? mouse.clientX : rect.left + 12;
    const clientY = typeof mouse.clientY === "number" ? mouse.clientY : rect.top + 12;
    let x = clientX - rect.left + 14;
    const y = clientY - rect.top + 14;
    const maxX = area.clientWidth - tip.offsetWidth - 6;
    if (x > maxX) x = Math.max(4, clientX - rect.left - tip.offsetWidth - 14);
    tip.style.left = `${Math.max(4, Math.round(x))}px`;
    tip.style.top = `${Math.max(4, Math.round(y))}px`;
  };

  const onClick = (event: Event): void => {
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== "function") return;
    const action = target.closest("[data-dq-action]");
    if (action && action.getAttribute("data-dq-action") === "retry" && currentRequest) {
      cache = null;
      handleRender(currentRequest);
      return;
    }
    const viewBtn = target.closest("[data-dq-view]");
    if (viewBtn) {
      const view = viewBtn.getAttribute("data-dq-view");
      if (view) switchView(view);
      return;
    }
    const hit = peakFromEvent(event);
    if (!hit || !currentModel || !isBatteryResult(currentModel)) return;
    const pinned = root.querySelector("#dq-pinned") as HTMLElement | null;
    if (pinned) pinned.innerHTML = renderPeakDetailHtml(currentModel, hit.ref);
    root.querySelectorAll("[data-peak].is-selected").forEach((el) => el.classList.remove("is-selected"));
    hit.el.classList.add("is-selected");
    hideTooltip();
  };

  const onMouseOver = (event: Event): void => {
    const hit = peakFromEvent(event);
    if (hit) showTooltip(event, hit.ref);
  };

  const onMouseMove = (event: Event): void => {
    const hit = peakFromEvent(event);
    if (hit) showTooltip(event, hit.ref);
  };

  const onMouseOut = (event: Event): void => {
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== "function") return;
    const peakEl = target.closest("[data-peak]");
    if (!peakEl) return;
    const related = (event as MouseEvent).relatedTarget as Node | null;
    if (related && peakEl.contains(related)) return;
    hideTooltip();
  };

  root.addEventListener("click", onClick);
  root.addEventListener("mouseover", onMouseOver);
  root.addEventListener("mousemove", onMouseMove);
  root.addEventListener("mouseout", onMouseOut);
  context.subscriptions.add(() => root.removeEventListener("click", onClick));
  context.subscriptions.add(() => root.removeEventListener("mouseover", onMouseOver));
  context.subscriptions.add(() => root.removeEventListener("mousemove", onMouseMove));
  context.subscriptions.add(() => root.removeEventListener("mouseout", onMouseOut));
  context.subscriptions.add(() => {
    seq += 1;
  });

  context.render((request) => {
    handleRender(request);
  });
}

export { activate };
