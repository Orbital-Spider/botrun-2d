// 3D camera modes (player setting) + player tuner panel for the third-person "HD-2D" experiment.
// world.ts owns the camera math (devPersp / setDevPerspEnabled / setMaxResOverride); hud-layout.ts owns HUD variants.
import { devPersp, isEditorMode, setDevPerspEnabled, setMaxResOverride, type DevPerspSettings } from "./world";
import { setHudVariant } from "./hud-layout";
import builtInPresets from "./data/cam-presets.json";

type BoolKey = "enabled" | "fogBlack" | "followRoad" | "backdrop";
type NumKey = Exclude<keyof DevPerspSettings, BoolKey>;
type Snapshot = Partial<Record<NumKey, number>> & { fogBlack?: boolean; followRoad?: boolean; backdrop?: boolean };
export type CamMode = "classic" | "cam1" | "cam2";

const MODE_KEY = "botrun.camMode.v1";
const PRESETS_KEY = "botrun.devPersp.presets.v1";
const AB_KEY = "botrun.devPersp.ab.v1";
const overrideKey = (m: CamMode) => `botrun.devPersp.mode.${m}.v1`;
const MODES: CamMode[] = ["classic", "cam2", "cam1"];
const MODE_PRESET: Record<Exclude<CamMode, "classic">, string> = { cam1: "Cam 1", cam2: "Cam 2" };
const MODE_LABEL: Record<CamMode, string> = { classic: "Classic", cam1: "3D Cam 1", cam2: "3D Cam 2" };

const SLIDERS: { key: NumKey; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: "pitchDeg", label: "Pitch", min: 0, max: 75, step: 1, unit: "°" },
  { key: "fovDeg", label: "FOV", min: 20, max: 100, step: 1, unit: "°" },
  { key: "distance", label: "Distance", min: 40, max: 1200, step: 5, unit: "" },
  { key: "height", label: "Aim height", min: 0, max: 300, step: 2, unit: "" },
  { key: "lookAhead", label: "Look ahead", min: -200, max: 600, step: 5, unit: "" },
  { key: "smooth", label: "Smoothing", min: 0, max: 100, step: 1, unit: "" },
  { key: "turnDeg", label: "Turn angle", min: 0, max: 35, step: 1, unit: "°" },
  { key: "orbitPercent", label: "Orbit share", min: 0, max: 100, step: 5, unit: "%" },
  { key: "sideOffsetPercent", label: "Bot offset", min: 0, max: 35, step: 1, unit: "%" },
  { key: "turnSpeedPercent", label: "Turn speed", min: 50, max: 200, step: 5, unit: "%" },
  { key: "fogStart", label: "Fog start", min: 100, max: 3000, step: 25, unit: "" },
  { key: "fogEnd", label: "Fog end", min: 200, max: 4000, step: 25, unit: "" },
  { key: "renderDist", label: "Render dist", min: 300, max: 4000, step: 50, unit: "" },
];
const BOOL_KEYS = ["fogBlack", "followRoad", "backdrop"] as const;

function snapshot(): Snapshot {
  const out: Snapshot = { fogBlack: devPersp.fogBlack, followRoad: devPersp.followRoad, backdrop: devPersp.backdrop };
  for (const s of SLIDERS) out[s.key] = devPersp[s.key];
  return out;
}
const DEFAULTS: Snapshot = snapshot();

function applySnapshot(raw: Snapshot) {
  for (const s of SLIDERS) {
    const v = raw[s.key];
    if (typeof v === "number" && Number.isFinite(v)) devPersp[s.key] = Math.max(s.min, Math.min(s.max, v));
  }
  for (const k of BOOL_KEYS) {
    const v = raw[k];
    if (typeof v === "boolean") devPersp[k] = v;
  }
}
function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return raw && typeof raw === "object" ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

// ── Camera modes (player-facing, remembered across sessions) ──
let camMode: CamMode = (() => {
  if (isEditorMode) return "classic";
  try {
    const m = localStorage.getItem(MODE_KEY) as CamMode | null;
    if (m && MODES.includes(m)) return m;
  } catch {
    /* storage unavailable */
  }
  return "cam2";
})();
const modeListeners = new Set<() => void>();
export function getCamMode() {
  return camMode;
}
function builtInPreset(m: Exclude<CamMode, "classic">): Snapshot {
  return ((builtInPresets as Record<string, Snapshot>)[MODE_PRESET[m]] ?? {}) as Snapshot;
}
/** Merge built-in presets, saved local presets, and live per-mode phone tuning for publishing to `cam-presets.json`. */
export function getPublishableCamPresets(): Record<string, Snapshot> {
  const local = readJson<Record<string, Snapshot>>(PRESETS_KEY, {});
  const out: Record<string, Snapshot> = { ...(builtInPresets as Record<string, Snapshot>) };
  for (const mode of ["cam1", "cam2"] as const) {
    const name = MODE_PRESET[mode];
    const modeOverride = readJson<Snapshot>(overrideKey(mode), {});
    const live = camMode === mode ? snapshot() : {};
    out[name] = {
      ...DEFAULTS,
      ...builtInPreset(mode),
      ...(local[name] ?? {}),
      ...modeOverride,
      ...live,
    };
  }
  return out;
}
function loadSavedPreset(snap: Snapshot) {
  applySnapshot(DEFAULTS);
  if (camMode !== "classic") applySnapshot(builtInPreset(camMode));
  applySnapshot(snap);
}
/** 3D cameras share render quality and HUD settings. Classic restores its own zoom and HUD. */
export function setCamMode(m: CamMode) {
  if (isEditorMode) return;
  camMode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* storage unavailable */
  }
  if (m === "classic") {
    setDevPerspEnabled(false);
    setMaxResOverride(false);
    setHudVariant("classic");
  } else {
    applySnapshot(DEFAULTS);
    applySnapshot(builtInPreset(m));
    // Saved names are explicit loads. Reset must always restore the published camera.
    applySnapshot(readJson<Snapshot>(overrideKey(m), {}));
    setMaxResOverride(true);
    setDevPerspEnabled(true);
    setHudVariant("3d");
  }
  for (const fn of modeListeners) fn();
}
export function preferred3dCamMode(): "cam1" | "cam2" {
  return document.querySelector("main.landscape") ? "cam2" : "cam1";
}
export function cycleCamMode() {
  setCamMode(camMode === "classic" ? preferred3dCamMode() : "classic");
}
function saveModeOverride() {
  if (camMode !== "classic") writeJson(overrideKey(camMode), snapshot());
}

const CSS = `
#dev-persp-panel{
  position:absolute;left:50%;top:calc(max(6px,env(safe-area-inset-top)) + 42px);transform:translateX(-50%);z-index:32;
  width:min(392px,calc(100% - 12px));max-height:calc(100% - 110px);overflow-y:auto;overscroll-behavior:contain;
  box-sizing:border-box;padding:6px;border:1px solid #c9ab70a6;border-radius:10px;
  background:rgba(12,16,14,.62);box-shadow:0 3px 12px #0005;text-shadow:0 1px 3px #000,0 0 4px #000;
  color:#fff4d8;font:700 13px/1.1 system-ui;pointer-events:auto;touch-action:manipulation;
}
#dev-persp-panel [hidden],#dev-persp-panel[hidden]{display:none}
#dev-persp-panel .dp-top{display:flex;gap:4px;align-items:center}
#dev-persp-panel .dp-top + .dp-top,#dev-persp-panel .dp-page{margin-top:4px}
#dev-persp-panel button,#dev-persp-panel select{
  height:44px;min-width:44px;padding:0 6px;border-radius:6px;background:#1a211ec2;border:1px solid #beb48e66;
  color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;white-space:nowrap;text-shadow:inherit;
}
#dev-persp-panel .dp-grow{flex:1}
#dev-persp-panel button:active,#dev-persp-panel .on,#dev-persp-panel .cur{background:#58451edb;border-color:#e4c47d;color:#ffe5a1}
#dev-persp-panel .dp-close{color:#ffb4a8;font-size:23px}
#dev-persp-panel select{flex:1;min-width:0;font-size:16px;background:#182019d9}
#dev-persp-panel option{background:#182019}
#dev-persp-panel label{display:grid;grid-template-columns:78px minmax(0,1fr) 42px;gap:6px;align-items:center}
#dev-persp-panel .dp-val{text-align:right;font:800 13px/1 ui-monospace,monospace;color:#ffe494}
#dev-persp-panel .dp-hint{font:600 12px/1.2 system-ui;text-align:center}
#dev-persp-panel input[type=range]{
  appearance:none;width:100%;min-width:0;height:44px;margin:0;background:transparent;touch-action:none;
}
#dev-persp-panel input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:4px;background:#dbcfac88}
#dev-persp-panel input[type=range]::-moz-range-track{height:6px;border-radius:4px;background:#dbcfac88}
#dev-persp-panel input[type=range]::-webkit-slider-thumb{
  appearance:none;width:26px;height:26px;margin-top:-10px;border-radius:50%;background:#c59b4f;border:2px solid #fff1c4;box-shadow:0 1px 4px #000a;
}
#dev-persp-panel input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#c59b4f;border:2px solid #fff1c4}
`;

function mkButton(text: string, cls: string, onTap: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = text;
  b.addEventListener("click", e => {
    e.preventDefault();
    e.stopPropagation();
    onTap();
  });
  return b;
}
function row(...children: HTMLElement[]) {
  const r = document.createElement("div");
  r.className = "dp-top";
  r.append(...children);
  return r;
}

export function createDevPerspPanel(tunerBtn: HTMLButtonElement, modeBtn: HTMLButtonElement, host: HTMLElement) {
  if (!document.getElementById("dev-persp-css")) {
    const style = document.createElement("style");
    style.id = "dev-persp-css";
    style.textContent = CSS;
    document.head.append(style);
  }
  const lobbyMode = document.querySelector<HTMLButtonElement>("#mm-cam-mode")!;
  const panel = document.createElement("div");
  panel.id = "dev-persp-panel";
  panel.hidden = true;
  // Keep taps inside the tuner from steering the hero or closing menus (bubble phase: buttons still fire).
  for (const ev of ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup", "click", "wheel"]) {
    panel.addEventListener(ev, e => e.stopPropagation());
  }
  const changed = () => {
    saveModeOverride();
    sync();
  };

  // Row 1: camera mode, reset, close.
  const modeCycleBtn = mkButton("", "dp-grow", () => setCamMode(camMode === "cam2" ? "cam1" : "cam2"));
  const resetBtn = mkButton("Reset", "", () => {
    if (camMode === "classic") return;
    try {
      localStorage.removeItem(overrideKey(camMode));
    } catch {
      /* storage unavailable */
    }
    setCamMode(camMode);
  });
  const closeBtn = mkButton("×", "dp-close", () => {
    panel.hidden = true; // the active camera mode keeps running
  });
  closeBtn.setAttribute("aria-label", "Close 3D camera tuner");
  panel.append(row(modeCycleBtn, resetBtn, closeBtn));

  // Keep the live view visible while tuning. Each page has at most four full-width sliders.
  const pageNames = ["Turn", "View", "Motion", "World", "Presets"];
  const pages = pageNames.map(() => {
    const page = document.createElement("div");
    page.className = "dp-page";
    return page;
  });
  const tabs: HTMLButtonElement[] = [];
  function selectPage(index: number) {
    pages.forEach((page, i) => {
      page.hidden = i !== index;
      tabs[i].classList.toggle("on", i === index);
      tabs[i].setAttribute("aria-pressed", String(i === index));
    });
  }
  for (const [i, name] of pageNames.entries()) {
    tabs.push(mkButton(name, "dp-grow", () => selectPage(i)));
  }
  panel.append(row(...tabs), ...pages);
  selectPage(0);
  const [turnPage, view, motion, world, presetsPage] = pages;

  const roadBtn = mkButton("", "dp-grow", () => {
    devPersp.followRoad = !devPersp.followRoad;
    changed();
  });
  const backdropBtn = mkButton("", "dp-grow", () => {
    devPersp.backdrop = !devPersp.backdrop;
    changed();
  });
  const fogBtn = mkButton("", "dp-grow", () => {
    devPersp.fogBlack = !devPersp.fogBlack;
    changed();
  });
  motion.append(row(roadBtn));
  world.append(row(backdropBtn, fogBtn));

  // Named presets live on this device. Only the local preview can publish them.
  const presetSel = document.createElement("select");
  presetSel.setAttribute("aria-label", "Load saved camera preset");
  const refreshPresets = (selected = "") => {
    const names = Object.keys(readJson<Record<string, Snapshot>>(PRESETS_KEY, {})).sort((a, b) => a.localeCompare(b));
    presetSel.replaceChildren();
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = names.length ? "Load preset…" : "No presets yet";
    presetSel.append(ph);
    for (const n of names) {
      const o = document.createElement("option");
      o.value = n;
      o.textContent = n;
      presetSel.append(o);
    }
    presetSel.value = names.includes(selected) ? selected : "";
  };
  presetSel.addEventListener("change", () => {
    const snap = readJson<Record<string, Snapshot>>(PRESETS_KEY, {})[presetSel.value];
    if (!snap) return;
    loadSavedPreset(snap);
    changed();
  });
  const savePresetBtn = mkButton("Save", "", () => {
    const presets = readJson<Record<string, Snapshot>>(PRESETS_KEY, {});
    const suggested = presetSel.value || (camMode === "cam1" ? "Cam 1" : "Cam 2");
    const name = window.prompt("Save camera preset as:", suggested)?.trim();
    if (!name) return;
    if (Object.hasOwn(presets, name) && !window.confirm(`Replace camera preset "${name}"?`)) return;
    presets[name] = snapshot();
    writeJson(PRESETS_KEY, presets);
    refreshPresets(name);
  });
  const delPresetBtn = mkButton("Del", "", () => {
    const name = presetSel.value;
    if (!name || !window.confirm(`Delete camera preset "${name}"?`)) return;
    const presets = readJson<Record<string, Snapshot>>(PRESETS_KEY, {});
    delete presets[name];
    writeJson(PRESETS_KEY, presets);
    refreshPresets();
  });
  presetsPage.append(row(presetSel, savePresetBtn, delPresetBtn));
  refreshPresets();

  if (import.meta.env.DEV) {
    const publishHint = document.createElement("div");
    publishHint.className = "dp-hint dp-grow";
    publishHint.textContent = "Publish sends current Cam 1 & Cam 2 settings to the project";
    const publishBtn = mkButton("Publish", "", async () => {
      const presets = getPublishableCamPresets();
      publishHint.textContent = "Publishing…";
      try {
        let code = "";
        for (;;) {
          const res = await fetch("/__hud/save/cam", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Botrun-Code": code },
            body: JSON.stringify({ presets }),
            signal: AbortSignal.timeout(10000),
          });
          if (res.ok) {
            publishHint.textContent = "Published · built-in after reload";
            return;
          }
          if (res.status !== 401) {
            publishHint.textContent = (await res.json().catch(() => ({ error: "Publish failed" }))).error ?? "Publish failed";
            return;
          }
          const next = window.prompt((code ? "Incorrect code. " : "") + "Enter the 6-digit code from the Preview on phone window on your PC.");
          code = next?.trim() ?? "";
          if (!code) {
            publishHint.textContent = "Publish cancelled";
            return;
          }
        }
      } catch {
        publishHint.textContent = "Publish unconfirmed — check Wi-Fi and retry";
      }
    });
    presetsPage.append(row(publishBtn, publishHint));
  }

  // Row 4: A/B quick slots (tap = load, hold = store current setup).
  let currentAB: "A" | "B" | "" = "";
  const abButtons: Record<"A" | "B", HTMLButtonElement> = {
    A: document.createElement("button"),
    B: document.createElement("button"),
  };
  const abHint = document.createElement("div");
  abHint.className = "dp-hint dp-grow";
  abHint.textContent = "A/B: tap to load · hold to store";
  for (const slot of ["A", "B"] as const) {
    const b = abButtons[slot];
    b.type = "button";
    b.className = "dp-ab";
    b.textContent = slot;
    let holdTimer = 0;
    let held = false;
    b.addEventListener("pointerdown", e => {
      e.stopPropagation();
      held = false;
      holdTimer = window.setTimeout(() => {
        held = true;
        const ab = readJson<Record<string, Snapshot>>(AB_KEY, {});
        ab[slot] = snapshot();
        writeJson(AB_KEY, ab);
        currentAB = slot;
        abHint.textContent = `Stored current setup in ${slot}`;
        sync();
      }, 600);
    });
    const cancel = () => window.clearTimeout(holdTimer);
    b.addEventListener("pointerup", cancel);
    b.addEventListener("pointerleave", cancel);
    b.addEventListener("pointercancel", cancel);
    b.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      if (held) return;
      const snap = readJson<Record<string, Snapshot>>(AB_KEY, {})[slot];
      if (!snap) {
        abHint.textContent = `${slot} is empty — hold to store`;
        return;
      }
      loadSavedPreset(snap);
      currentAB = slot;
      abHint.textContent = `Loaded ${slot}`;
      changed();
    });
  }
  presetsPage.append(row(abButtons.A, abButtons.B, abHint));

  // Sliders.
  const inputs = new Map<NumKey, { input: HTMLInputElement; val: HTMLSpanElement; unit: string }>();
  for (const s of SLIDERS) {
    const r = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = s.label;
    const input = document.createElement("input");
    input.type = "range";
    input.setAttribute("aria-label", s.label);
    input.min = String(s.min);
    input.max = String(s.max);
    input.step = String(s.step);
    const val = document.createElement("span");
    val.className = "dp-val";
    input.addEventListener("input", () => {
      devPersp[s.key] = Number(input.value);
      if (s.key === "fogStart" && devPersp.fogEnd <= devPersp.fogStart) devPersp.fogEnd = devPersp.fogStart + 100;
      if (s.key === "fogEnd" && devPersp.fogStart >= devPersp.fogEnd) devPersp.fogStart = Math.max(100, devPersp.fogEnd - 100);
      sync();
    });
    input.addEventListener("change", saveModeOverride);
    r.append(name, input, val);
    const page = ["turnDeg", "orbitPercent", "sideOffsetPercent", "turnSpeedPercent"].includes(s.key) ? turnPage
      : s.key === "smooth" || s.key === "lookAhead" ? motion
      : s.key === "fogStart" || s.key === "fogEnd" || s.key === "renderDist" ? world : view;
    page.append(r);
    inputs.set(s.key, { input, val, unit: s.unit });
  }
  const orbitHint = document.createElement("div");
  orbitHint.className = "dp-hint";
  orbitHint.textContent = "Lower Orbit share keeps scenery steadier during turns.";
  turnPage.append(orbitHint);
  host.append(panel);

  function sync() {
    modeCycleBtn.textContent = `${MODE_LABEL[camMode]} ⇄`;
    modeCycleBtn.classList.toggle("on", camMode !== "classic");
    resetBtn.disabled = camMode === "classic";
    roadBtn.textContent = devPersp.followRoad ? "Cam: Road" : "Cam: North";
    roadBtn.classList.toggle("on", devPersp.followRoad);
    backdropBtn.textContent = devPersp.backdrop ? "Backdrop: On" : "Backdrop: Off";
    backdropBtn.classList.toggle("on", devPersp.backdrop);
    fogBtn.textContent = devPersp.fogBlack ? "Fog: Black" : "Fog: Sky";
    abButtons.A.classList.toggle("cur", currentAB === "A");
    abButtons.B.classList.toggle("cur", currentAB === "B");
    lobbyMode.textContent = modeBtn.textContent = `Camera: ${MODE_LABEL[camMode]}`;
    tunerBtn.textContent = "3D Camera Tuner";
    for (const [key, r] of inputs) {
      r.input.value = String(devPersp[key]);
      r.val.textContent = `${Number.isInteger(devPersp[key]) ? devPersp[key] : devPersp[key].toFixed(1)}${r.unit}`;
    }
  }
  modeListeners.add(() => {
    if (camMode === "classic") panel.hidden = true;
    presetSel.value = "";
    currentAB = "";
    sync();
  });
  modeBtn.addEventListener("click", e => {
    e.preventDefault();
    e.stopPropagation();
    cycleCamMode();
  });
  // Start with the camera mode the player picked last session.
  setCamMode(camMode);

  return {
    toggle() {
      if (camMode === "classic") setCamMode(preferred3dCamMode());
      panel.hidden = !panel.hidden;
      sync();
    },
  };
}
