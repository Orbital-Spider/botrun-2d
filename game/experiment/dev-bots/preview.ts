import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { RunState } from "../state";
import { getResolutionInfo, renderPresets, scene, setRenderPreset } from "../world";
import "./preview.css";

// Each strip retains the original PixelLab pixels in Botrun row order.
// Inclusive first/last opaque scanlines, measured at the actor alpha cutoff.
const rows = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
function strip(url: string, side: number, bounds: [number, number][]) {
  const frames = bounds.map(([top, last]) => {
    // The original idle pose is 60 art pixels tall, 1 pixel above its floor pivot.
    const unit = 60 / (last - top + 1);
    return { width: side * unit, bottom: 1 - (side - last - 1) * unit };
  });
  return { url, frames, side };
}

// PixelLab character IDs for future animation or clothing tests.
const variants = [
  // 3f575fc2-bf91-4569-a4f6-f6eb85bd1ddd
  strip(new URL("./bot-96.png", import.meta.url).href, 96, [[4,91],[4,92],[4,91],[4,92],[4,91],[4,90],[4,89],[4,90]]),
  // f26894bc-64ec-4ba9-b76b-74f65da86aae
  strip(new URL("./bot-128.png", import.meta.url).href, 128, [[6,122],[5,123],[5,122],[5,123],[6,123],[5,119],[5,118],[5,119]]),
  // ab54d65a-a44e-4c0c-8c8f-fc00ddecb32d
  strip(new URL("./bot-168.png", import.meta.url).href, 168, [[9,159],[9,159],[9,158],[9,159],[9,159],[9,157],[9,157],[9,157]]),
  // 514511c0-f762-4a6d-b9a8-d3e290fbfe1f
  strip(new URL("./bot-256.png", import.meta.url).href, 256, [[15,245],[14,243],[15,240],[15,243],[15,244],[14,240],[15,238],[14,240]]),
];

export interface BotPreview {
  texture: Texture;
  frames: ReturnType<typeof strip>["frames"];
  scale: number;
  facing?: number;
}

export function createBotTuner(state: RunState, viewport: HTMLElement, notify: (message: string) => void, onResolutionChange: () => void) {
  const panel = document.createElement("section");
  panel.id = "bot-tuner";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Dev Bot variants");
  panel.innerHTML = `
    <div class="bot-choices">
      ${variants.map((v, i) => `<button type="button" data-variant="${i}">${v.side} px</button>`).join("")}
    </div>
    <div class="bot-adjust">
      <select aria-label="Bot facing">
        <option value="">Auto</option>
        ${rows.map((r, i) => `<option value="${i}">${r}</option>`).join("")}
      </select>
      <button type="button" data-delta="-10" aria-label="Smaller Bot">−</button>
      <button type="button" data-delta="0" aria-label="Reset Bot size">100%</button>
      <button type="button" data-delta="10" aria-label="Larger Bot">+</button>
      <button type="button" data-exit aria-label="Exit and restore original Bot">Exit</button>
    </div>
    <div class="bot-render" hidden>
      <span></span>
      ${[...renderPresets].reverse().map(p => `<button type="button" data-render="${p}">${p ? p + "%" : "Auto"}</button>`).join("")}
    </div>`;
  viewport.append(panel);
  const renderRow = panel.querySelector<HTMLElement>(".bot-render")!;
  function syncResolution(info: ReturnType<typeof getResolutionInfo>) {
    renderRow.hidden = info.renderPreset === null;
    renderRow.querySelector("span")!.textContent = `Render ${info.renderPercent}%\n${info.renderWidth}×${info.renderHeight}`;
    renderRow.querySelectorAll("button").forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.render) === info.renderPreset));
    });
  }
  const facing = panel.querySelector("select")!;
  const scaleLabel = panel.querySelector<HTMLButtonElement>('[data-delta="0"]')!;
  const cache = new Map<string, Promise<Texture>>();
  let selected = 0;
  let percent = 100;
  let request = 0;
  function close() {
    request++;
    panel.hidden = true;
    state.devBot = undefined;
  }
  function updateControls() {
    scaleLabel.textContent = percent + "%";
    panel.querySelectorAll("button").forEach(button => {
      const { variant, delta } = button.dataset;
      if (variant !== undefined) button.setAttribute("aria-pressed", String(Number(variant) === selected));
      if (delta) button.disabled = percent + Number(delta) < 50 || percent + Number(delta) > 200;
    });
    if (state.devBot) {
      state.devBot.scale = percent / 100;
      state.devBot.facing = facing.value === "" ? undefined : Number(facing.value);
    }
  }
  async function show() {
    const ticket = ++request;
    const { url, frames } = variants[selected];
    panel.hidden = false;
    panel.setAttribute("aria-busy", "true");
    updateControls();
    if (!cache.has(url)) {
      cache.set(url, new Promise<Texture>((resolve, reject) => {
        const tex = new Texture(url, scene, true, true, Texture.NEAREST_SAMPLINGMODE,
          () => resolve(tex), () => { tex.dispose(); reject(new Error("Bot texture unavailable")); });
        tex.hasAlpha = true;
        tex.anisotropicFilteringLevel = 1;
      }));
    }
    try {
      const texture = await cache.get(url)!;
      if (ticket !== request || state.mode !== "dev") return;
      state.devBot = { texture, frames, scale: percent / 100 };
      updateControls();
    } catch {
      cache.delete(url);
      if (ticket !== request) return;
      close();
      notify("Bot variant unavailable. Try again.");
    } finally {
      if (ticket === request) panel.removeAttribute("aria-busy");
    }
  }
  panel.addEventListener("pointerdown", e => e.stopPropagation());
  panel.addEventListener("click", e => {
    e.stopPropagation();
    const btn = (e.target as HTMLElement).closest("button");
    if (!btn) return;
    const data = btn.dataset;
    if (data.render !== undefined) {
      const preset = renderPresets.find(p => p === Number(data.render));
      if (preset !== undefined) {
        setRenderPreset(preset);
        onResolutionChange();
      }
      return;
    }
    if (data.exit !== undefined) return close();
    if (data.delta !== undefined) {
      percent = Number(data.delta) ? percent + Number(data.delta) : 100;
      return updateControls();
    }
    if (data.variant === undefined) return;
    selected = Number(data.variant);
    void show();
  });
  facing.onchange = updateControls;
  return { open: show, close, syncResolution };
}
