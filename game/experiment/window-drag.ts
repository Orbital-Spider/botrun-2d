import builtInWinDefaults from "./data/landscape-win-defaults.json";

export interface WindowDragController {
  sync(): void;
  reset(id?: string): void;
  publishLandscapeDefaults(extra?: {
    camPresets?: Record<string, unknown>;
    renderPreset?: number;
  }): Promise<{ ok: boolean; message: string }>;
}

interface DragSpec {
  id: string;
  selector: string;
  handleSelector?: string;
  ignoreSelector?: string;
  allowButtonDrag?: (el: HTMLElement) => boolean;
  getId?: (el: HTMLElement) => string;
}

const POS_STORAGE_KEY = "botrun.winPos.v1";
const SIZE_STORAGE_KEY = "botrun.winSize.v1";

const SPECS: readonly DragSpec[] = [
  {
    id: "camp-equip",
    selector: "#camp-equip-group",
    allowButtonDrag: () => true,
  },
  {
    id: "camp-craft",
    selector: "#craft-btn",
    allowButtonDrag: () => true,
  },
  {
    id: "camp-fire",
    selector: "#cook-btn, #fire-btn",
    allowButtonDrag: () => true,
  },
  {
    id: "camp-stash",
    selector: "#stash-btn",
    allowButtonDrag: () => true,
  },
  {
    id: "inventory",
    selector: "#inv-overlay .inv-left-stack",
    handleSelector: ".inv-head, .inv-paperdoll, .inv-substats, .inv-bag-tabs",
    ignoreSelector: "button, .inv-slot, .inv-grid, .inv-sellbar, .shop-drawer, .inv-mark-bar, .inv-stat-row",
  },
  {
    id: "stats",
    selector: "#stats-sheet",
    ignoreSelector: "button",
  },
  {
    id: "craft",
    selector: "#craft-pop",
    handleSelector: ".cr-head, .cr-home",
    ignoreSelector: ".cr-close, .cr-back, .craft-bench, .refine-canvas, [data-win-resize]",
    allowButtonDrag: el => el.classList.contains("view-home"),
    getId: craftWinKey,
  },
  {
    id: "fire",
    selector: "#fire-pop",
    handleSelector: ".cook-head",
    ignoreSelector: "button",
  },
  {
    id: "cook",
    selector: "#cook-pop",
    handleSelector: ".cook-head",
    ignoreSelector: "button",
  },
  {
    id: "chop",
    selector: "#chop-pop",
    handleSelector: ".cook-head",
    ignoreSelector: "button",
  },
  {
    id: "mine",
    selector: "#mine-pop",
    handleSelector: ".cook-head",
    ignoreSelector: "button",
  },
  {
    id: "pray",
    selector: "#pray-pop",
    handleSelector: ".cook-head",
    ignoreSelector: "button",
  },
  {
    id: "fish",
    selector: "#fish-reel-box",
    handleSelector: ".fish-drag-grip",
    ignoreSelector: "button, .fish-canvas",
  },
  {
    id: "enchant",
    selector: "#inv-overlay .ench-modal",
    handleSelector: ".ench-head",
    ignoreSelector: "button",
  },
];

type Vec2Map = Record<string, [number, number]>;
type StoredVec2 = { landscape?: Vec2Map; portrait?: Vec2Map };
type WinDefaultsFile = { pos: Vec2Map; size: Vec2Map };

const round2 = (n: number) => Math.round(n * 100) / 100;

function readStore(key: string): StoredVec2 {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    if (raw && typeof raw === "object") return raw as StoredVec2;
  } catch { /* ignore */ }
  return {};
}

function writeStore(key: string, store: StoredVec2) {
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch { /* ignore */ }
}

function parseTranslate(el: HTMLElement): [number, number] {
  const raw = el.style.translate;
  if (!raw) return [0, 0];
  const parts = raw.trim().split(/\s+/);
  const x = Number.parseFloat(parts[0]) || 0;
  const y = Number.parseFloat(parts[1] ?? "0") || 0;
  return [x, y];
}

function craftWinKey(el: HTMLElement): string {
  if (el.dataset.winKey) return el.dataset.winKey;
  if (el.classList.contains("view-home")) return "craft-home";
  if (el.classList.contains("in-arena")) return "craft-arena";
  const prefix = el.dataset.workbench === "refine" ? "refine" : "craft";
  return el.classList.contains("view-work") ? `${prefix}-work` : `${prefix}-pick`;
}

function craftSizeKey(el: HTMLElement): string | null {
  if (el.classList.contains("view-home")) return null;
  return craftWinKey(el);
}

export function installWindowDragging(view: HTMLElement, isLandscape: () => boolean): WindowDragController {
  let posStore = readStore(POS_STORAGE_KEY);
  let sizeStore = readStore(SIZE_STORAGE_KEY);
  const builtIn = builtInWinDefaults as unknown as Partial<WinDefaultsFile>;
  const defaults: WinDefaultsFile = {
    pos: { ...(builtIn.pos ?? {}) },
    size: { ...(builtIn.size ?? {}) },
  };
  const landscapeUnit = () => {
    const w = view.clientWidth || window.innerWidth || 1;
    const h = view.clientHeight || window.innerHeight || 1;
    return Math.max(1, Math.min(h / 100, w * 0.0045));
  };
  // One-time migration: clear legacy flexbox-relative landscape camp button offsets now that camp buttons use fixed absolute anchors.
  try {
    if (!localStorage.getItem("botrun.campAnchorV2")) {
      const lb = posStore.landscape;
      if (lb) {
        let cleared = false;
        for (const k of ["camp", "camp-equip", "camp-craft", "camp-fire", "camp-stash"]) {
          if (k in lb) {
            delete lb[k];
            cleared = true;
          }
        }
        if (cleared) writeStore(POS_STORAGE_KEY, posStore);
      }
      localStorage.setItem("botrun.campAnchorV2", "1");
    }
  } catch { /* ignore */ }
  const modeKey = (): keyof StoredVec2 => (isLandscape() ? "landscape" : "portrait");
  let suppressClickUntil = 0;
  let lastTapId = "";
  let lastTapAt = 0;

  function clampTranslateForEl(el: HTMLElement, spec: DragSpec, dx: number, dy: number): [number, number] {
    const vr = view.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    if (!(vr.width > 0 && vr.height > 0 && er.width > 0 && er.height > 0)) return [dx, dy];
    const zoom = (view.clientWidth > 0 ? vr.width / view.clientWidth : 1) || 1;
    const [curDx, curDy] = parseTranslate(el);
    const baseLeft = er.left - curDx * zoom;
    const baseTop = er.top - curDy * zoom;
    const isBtn = Boolean(spec.allowButtonDrag?.(el));
    const pad = isBtn ? 2 * zoom : 4 * zoom;
    const minDx = isBtn
      ? (vr.left + pad - baseLeft) / zoom
      : (vr.left + Math.min(48 * zoom, er.width) - (baseLeft + er.width)) / zoom;
    const maxDx = isBtn
      ? (vr.right - pad - (baseLeft + er.width)) / zoom
      : (vr.right - Math.min(48 * zoom, er.width) - baseLeft) / zoom;
    const minDy = (vr.top + pad - baseTop) / zoom;
    const maxDy = isBtn
      ? (vr.bottom - pad - (baseTop + er.height)) / zoom
      : (vr.bottom - Math.min(40 * zoom, er.height) - baseTop) / zoom;
    return [
      minDx <= maxDx ? Math.max(minDx, Math.min(maxDx, dx)) : dx,
      minDy <= maxDy ? Math.max(minDy, Math.min(maxDy, dy)) : dy,
    ];
  }

  function applySavedPos(spec: DragSpec) {
    const mode = modeKey();
    const u = mode === "landscape" ? landscapeUnit() : 1;
    for (const el of view.querySelectorAll<HTMLElement>(spec.selector)) {
      if (el.hasAttribute("data-ui-adjusted")) continue;
      const id = spec.getId ? spec.getId(el) : spec.id;
      const localPos = posStore[mode]?.[id];
      const defPos = mode === "landscape" ? defaults.pos[id] : undefined;
      const raw: [number, number] | undefined = localPos ?? (defPos ? [defPos[0] * u, defPos[1] * u] : undefined);
      if (raw && (Math.abs(raw[0]) >= 0.5 || Math.abs(raw[1]) >= 0.5)) {
        const [cx, cy] = clampTranslateForEl(el, spec, raw[0], raw[1]);
        el.style.translate = `${Math.round(cx)}px ${Math.round(cy)}px`;
      } else {
        el.style.removeProperty("translate");
      }
    }
  }

  function applyCraftSize() {
    const el = view.querySelector<HTMLElement>("#craft-pop");
    if (!el || el.hasAttribute("data-ui-adjusted")) return;
    const mode = modeKey();
    const key = craftSizeKey(el);
    const localSz = key ? sizeStore[mode]?.[key] : undefined;
    const defSz = mode === "landscape" && key ? defaults.size[key] : undefined;
    const u = mode === "landscape" ? landscapeUnit() : 1;
    const sz: [number, number] | undefined = localSz ?? (defSz ? [defSz[0] * u, defSz[1] * u] : undefined);
    if (sz && sz[0] > 0 && sz[1] > 0) {
      el.style.width = `${Math.round(sz[0])}px`;
      el.style.height = `${Math.round(sz[1])}px`;
      el.style.right = "auto";
      el.style.maxHeight = "none";
    } else {
      el.style.removeProperty("width");
      el.style.removeProperty("height");
      el.style.removeProperty("right");
      el.style.removeProperty("max-height");
    }
  }

  function sync() {
    if (document.getElementById("hud-editor")) return;
    for (const spec of SPECS) applySavedPos(spec);
    applyCraftSize();
  }

  function savePos(id: string, dx: number, dy: number) {
    const key = modeKey();
    const bucket = (posStore[key] ??= {});
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
      delete bucket[id];
    } else {
      bucket[id] = [Math.round(dx), Math.round(dy)];
    }
    writeStore(POS_STORAGE_KEY, posStore);
  }

  function saveCraftSize(keyId: string, w: number, h: number) {
    const key = modeKey();
    const bucket = (sizeStore[key] ??= {});
    bucket[keyId] = [Math.round(w), Math.round(h)];
    writeStore(SIZE_STORAGE_KEY, sizeStore);
  }

  function resetCraftSize(keyId: string) {
    const key = modeKey();
    if (sizeStore[key]) delete sizeStore[key]![keyId];
    writeStore(SIZE_STORAGE_KEY, sizeStore);
    applyCraftSize();
  }

  function reset(id?: string) {
    const key = modeKey();
    if (id) {
      if (posStore[key]) delete posStore[key]![id];
      for (const spec of SPECS) {
        for (const el of view.querySelectorAll<HTMLElement>(spec.selector)) {
          const curId = spec.getId ? spec.getId(el) : spec.id;
          if (curId === id) applySavedPos(spec);
        }
      }
    } else {
      posStore[key] = {};
      sync();
    }
    writeStore(POS_STORAGE_KEY, posStore);
  }

  function getLandscapeDefaultsSnapshot(): WinDefaultsFile {
    const u = landscapeUnit();
    const mergedPos: Vec2Map = { ...defaults.pos };
    for (const [k, v] of Object.entries(posStore.landscape ?? {})) {
      if (k === "camp" || !Array.isArray(v) || v.length !== 2) continue;
      if (Math.abs(v[0]) < 1 && Math.abs(v[1]) < 1) delete mergedPos[k];
      else mergedPos[k] = [round2(v[0] / u), round2(v[1] / u)];
    }
    const mergedSize: Vec2Map = { ...defaults.size };
    for (const [k, v] of Object.entries(sizeStore.landscape ?? {})) {
      if (!Array.isArray(v) || v.length !== 2 || v[0] <= 0 || v[1] <= 0) continue;
      mergedSize[k] = [round2(v[0] / u), round2(v[1] / u)];
    }
    return { pos: mergedPos, size: mergedSize };
  }

  function commitPublishedDefaults(next: WinDefaultsFile) {
    defaults.pos = next.pos;
    defaults.size = next.size;
    posStore.landscape = {};
    sizeStore.landscape = {};
    writeStore(POS_STORAGE_KEY, posStore);
    writeStore(SIZE_STORAGE_KEY, sizeStore);
    sync();
  }

  async function publishLandscapeDefaults(extra?: {
    camPresets?: Record<string, unknown>;
    renderPreset?: number;
  }): Promise<{ ok: boolean; message: string }> {
    const winDefaults = isLandscape() ? getLandscapeDefaultsSnapshot() : undefined;
    const payload: Record<string, unknown> = {};
    if (winDefaults) payload.winDefaults = winDefaults;
    if (extra?.camPresets) payload.camPresets = extra.camPresets;
    if (extra?.renderPreset !== undefined) payload.renderPreset = extra.renderPreset;
    if (!Object.keys(payload).length) return { ok: false, message: "Nothing to publish" };
    try {
      let code = "";
      for (;;) {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (code) headers["X-Botrun-Code"] = code;
        const res = await fetch("/__hud/save/phone-defaults", {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          if (winDefaults) commitPublishedDefaults(winDefaults);
          const parts: string[] = [];
          if (winDefaults) parts.push(`UI (${Object.keys(winDefaults.pos).length} pos, ${Object.keys(winDefaults.size).length} size)`);
          if (extra?.camPresets) parts.push("Cam 1/2");
          if (extra?.renderPreset !== undefined) parts.push(`Render ${extra.renderPreset ? `${extra.renderPreset}%` : "Auto"}`);
          return { ok: true, message: `Published: ${parts.join(" + ")}` };
        }
        if (res.status !== 401) {
          const err = (await res.json().catch(() => ({ error: "Publish failed" }))).error ?? "Publish failed";
          return { ok: false, message: err };
        }
        const next = window.prompt(
          (code ? "Incorrect code. " : "") + "Enter the 6-digit code from the Preview on phone terminal on your PC."
        );
        code = next?.trim() ?? "";
        if (!code) return { ok: false, message: "Publish cancelled" };
      }
    } catch {
      return { ok: false, message: "Publish failed — check Wi-Fi and local preview" };
    }
  }

  const craftSpec = SPECS.find(s => s.id === "craft");
  const craftEl = view.querySelector<HTMLElement>("#craft-pop");
  if (craftEl) {
    const obs = new MutationObserver(() => {
      if (document.getElementById("hud-editor")) return;
      if (craftSpec && craftEl.dataset.dragging !== "1") applySavedPos(craftSpec);
      if (craftEl.dataset.resizing !== "1") applyCraftSize();
    });
    obs.observe(craftEl, { attributes: true, attributeFilter: ["class", "data-win-key"] });
  }

  view.addEventListener(
    "click",
    e => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );

  view.addEventListener(
    "pointerdown",
    e => {
      if (document.getElementById("hud-editor")) return;
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const resizeHandle = target.closest<HTMLElement>("[data-win-resize]");
      if (resizeHandle) {
        const el = resizeHandle.closest<HTMLElement>("#craft-pop");
        const sKey = el ? craftSizeKey(el) : null;
        if (!el || !sKey || el.hasAttribute("data-ui-adjusted")) return;
        e.preventDefault();
        e.stopPropagation();

        const pointerId = e.pointerId;
        const startX = e.clientX;
        const startY = e.clientY;
        const vr = view.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        const zoom = (view.clientWidth > 0 ? vr.width / view.clientWidth : 1) || 1;
        const startW = er.width / zoom;
        const startH = er.height / zoom;
        const centered = el.classList.contains("in-arena");
        const minW = centered ? 240 : 210;
        const minH = centered ? 150 : 165;
        const maxW = centered
          ? Math.max(minW, (vr.width - 16 * zoom) / zoom)
          : Math.max(minW, (vr.right - er.left - 8 * zoom) / zoom);
        const maxH = centered
          ? Math.max(minH, (vr.height - 16 * zoom) / zoom)
          : Math.max(minH, (vr.bottom - er.top - 8 * zoom) / zoom);

        let resizing = false;
        let curW = startW;
        let curH = startH;

        const cleanup = () => {
          window.removeEventListener("pointermove", onResizeMove, true);
          window.removeEventListener("pointerup", onResizeUp, true);
          window.removeEventListener("pointercancel", onResizeUp, true);
        };

        const onResizeMove = (ev: PointerEvent) => {
          if (ev.pointerId !== pointerId) return;
          const dw = (ev.clientX - startX) / zoom;
          const dh = (ev.clientY - startY) / zoom;
          if (!resizing) {
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
            resizing = true;
            el.dataset.resizing = "1";
            el.style.right = "auto";
            el.style.maxHeight = "none";
          }
          ev.preventDefault();
          ev.stopPropagation();
          curW = Math.max(minW, Math.min(maxW, startW + (centered ? dw * 2 : dw)));
          curH = Math.max(minH, Math.min(maxH, startH + (centered ? dh * 2 : dh)));
          el.style.width = `${curW.toFixed(1)}px`;
          el.style.height = `${curH.toFixed(1)}px`;
        };

        const onResizeUp = (ev: PointerEvent) => {
          if (ev.pointerId !== pointerId) return;
          cleanup();
          delete el.dataset.resizing;
          if (resizing) {
            ev.preventDefault();
            ev.stopPropagation();
            suppressClickUntil = performance.now() + 80;
            const fw = Math.round(curW);
            const fh = Math.round(curH);
            el.style.width = `${fw}px`;
            el.style.height = `${fh}px`;
            saveCraftSize(sKey, fw, fh);
            return;
          }
          const now = performance.now();
          if (ev.type === "pointerup" && lastTapId === `size:${sKey}` && now - lastTapAt < 320) {
            lastTapId = "";
            lastTapAt = 0;
            resetCraftSize(sKey);
          } else if (ev.type === "pointerup") {
            lastTapId = `size:${sKey}`;
            lastTapAt = now;
          }
        };

        window.addEventListener("pointermove", onResizeMove, true);
        window.addEventListener("pointerup", onResizeUp, true);
        window.addEventListener("pointercancel", onResizeUp, true);
        return;
      }

      let matchedSpec: DragSpec | null = null;
      let matchedEl: HTMLElement | null = null;
      for (const spec of SPECS) {
        const el = target.closest<HTMLElement>(spec.selector);
        if (!el || el.hidden || el.hasAttribute("data-ui-adjusted")) continue;
        if (spec.ignoreSelector && target.closest(spec.ignoreSelector)) continue;
        if (!spec.allowButtonDrag?.(el) && target.closest("button")) continue;
        if (spec.handleSelector && !target.closest(spec.handleSelector)) continue;
        matchedSpec = spec;
        matchedEl = el;
        break;
      }
      if (!matchedSpec || !matchedEl) return;

      const spec = matchedSpec;
      const el = matchedEl;
      const specId = spec.getId ? spec.getId(el) : spec.id;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const [startDx, startDy] = parseTranslate(el);

      const vr = view.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      const zoom = (view.clientWidth > 0 ? vr.width / view.clientWidth : 1) || 1;
      let minDx = -Infinity;
      let maxDx = Infinity;
      let minDy = -Infinity;
      let maxDy = Infinity;
      if (vr.width > 0 && vr.height > 0 && er.width > 0 && er.height > 0) {
        const baseLeft = er.left - startDx * zoom;
        const baseTop = er.top - startDy * zoom;
        const isBtn = Boolean(spec.allowButtonDrag?.(el));
        const pad = isBtn ? 2 * zoom : 4 * zoom;
        const minVisX = Math.min(48 * zoom, er.width);
        const minVisY = Math.min(40 * zoom, er.height);
        minDx = isBtn ? (vr.left + pad - baseLeft) / zoom : (vr.left + minVisX - (baseLeft + er.width)) / zoom;
        maxDx = isBtn ? (vr.right - pad - (baseLeft + er.width)) / zoom : (vr.right - minVisX - baseLeft) / zoom;
        minDy = (vr.top + pad - baseTop) / zoom;
        maxDy = isBtn ? (vr.bottom - pad - (baseTop + er.height)) / zoom : (vr.bottom - minVisY - baseTop) / zoom;
      }

      let dragging = false;
      let curDx = startDx;
      let curDy = startDy;
      const dragThreshold = spec.allowButtonDrag?.(el) ? 5 : 4;

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onUp, true);
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const moveX = (ev.clientX - startX) / zoom;
        const moveY = (ev.clientY - startY) / zoom;
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < dragThreshold) return;
          dragging = true;
          el.dataset.dragging = "1";
          el.style.willChange = "translate";
        }
        ev.preventDefault();
        ev.stopPropagation();
        curDx = Math.max(minDx, Math.min(maxDx, startDx + moveX));
        curDy = Math.max(minDy, Math.min(maxDy, startDy + moveY));
        el.style.translate = `${curDx.toFixed(1)}px ${curDy.toFixed(1)}px`;
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        cleanup();
        delete el.dataset.dragging;
        el.style.removeProperty("will-change");
        if (dragging) {
          ev.preventDefault();
          ev.stopPropagation();
          suppressClickUntil = performance.now() + 260;
          const fx = Math.round(curDx);
          const fy = Math.round(curDy);
          savePos(specId, fx, fy);
          applySavedPos(spec);
          return;
        }
        const now = performance.now();
        if (ev.type === "pointerup" && !target.closest("button") && lastTapId === specId && now - lastTapAt < 320) {
          lastTapId = "";
          lastTapAt = 0;
          reset(specId);
        } else if (ev.type === "pointerup" && !target.closest("button")) {
          lastTapId = specId;
          lastTapAt = now;
        }
      };

      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onUp, true);
    },
    true
  );

  window.addEventListener("resize", sync);
  sync();
  return { sync, reset, publishLandscapeDefaults };
}
