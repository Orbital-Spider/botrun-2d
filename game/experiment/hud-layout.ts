import saved from "./data/hud-layout.json";
import saved3d from "./data/hud-layout-3d.json";
import landscape from "./data/hud-layout-landscape.json";
import selectors from "./data/hud-targets.json";

export type Pose = [number, number, number, number, number];
export type Shape = {
  id: string; scope: "hud" | "inventory" | "craft"; kind: "rect" | "ellipse";
  width: number; height: number; fill: string; opacity: number; border: number; stroke: string; radius: number;
};
export type HudComment = {
  id: number; screen: "HUD" | "Inventory" | "Crafting" | "Refining";
  targets: string[]; point: [number, number]; text: string; resolved: boolean;
};
export type Layout = {
  [key:string]: number[] | Shape[] | string[][] | string[] | HudComment[] | undefined;
  comments?: HudComment[];
  bagGap?: number[]; shapes?: Shape[]; groups?: string[][]; locked?: string[];
};
export type Target = { id: string; el: HTMLElement; panel: boolean };
export const targets: Target[] = [];
export const removed = (layout: Layout, id: string) => layout[id]?.[5] === 1;
export const visible = (t: Target) => t.el.isConnected && !t.el.inert && !!t.el.offsetWidth &&
  !!t.el.offsetHeight && getComputedStyle(t.el).visibility !== "hidden";
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

/** Wide view has its own anchors. Portrait chooses anchors by camera. */
export type HudVariant = "classic" | "3d" | "landscape";
let activeVariant: HudVariant = "classic";
const variantListeners = new Set<(v: HudVariant) => void>();
export function getHudVariant() { return activeVariant; }
export function onHudVariantChange(fn: (v: HudVariant) => void) { variantListeners.add(fn); }
export function setHudVariant(camera: "classic" | "3d") {
  const v = document.querySelector("main.landscape") ? "landscape" : camera;
  if (v === activeVariant) return;
  activeVariant = v;
  for (const fn of variantListeners) fn(v);
}
const savedFor = (v: HudVariant) => (v === "landscape" ? landscape : v === "3d" ? saved3d : saved) as unknown as Layout;

// Phase 1 layouts omit scale and angle.
export function pose(layout: Layout, id: string): Pose {
  const [x, y = 0, sx = 1, sy = 1, degrees = 0] = (layout[id] as number[] | undefined) ?? [0, 0];
  return [x, y, sx, sy, degrees];
}

export function createLayout(view: HTMLElement, setGap: (px: number) => void, onLayout: () => void) {
  let current = savedFor(activeVariant);
  let variant = activeVariant;
  const lastByVariant: Partial<Record<HudVariant, Layout>> = {};
  variantListeners.add(v => { variant = v; apply(lastByVariant[v] ?? savedFor(v)); });
  const decorations = new Map<string,Target>();
  const hosts = {
    hud:view, inventory:view.querySelector<HTMLElement>(".inv-left-stack")!,
    craft:view.querySelector<HTMLElement>("#craft-pop")!
  };
  function syncShapes(shapes: Shape[]) {
    for (const [id,t] of decorations) if (!shapes.some(s=>s.id===id)) {
      resize.unobserve(t.el);
      t.el.remove();
      decorations.delete(id);
    }
    const controls = targets.filter(t => !t.el.hasAttribute("data-decoration"));
    targets.length = 0;
    for (const s of shapes) {
      let t = decorations.get(s.id);
      if (!t) {
        const el = document.createElement("div");
        el.dataset.decoration = s.id;
        el.setAttribute("aria-hidden","true");
        t = { id:s.id, el, panel:false };
        decorations.set(s.id,t);
        resize.observe(el);
      }
      const el = t.el;
      hosts[s.scope].append(el);
      Object.assign(el.style, {
        position:"absolute", pointerEvents:"none", zIndex:s.scope === "hud" ? "5" : "-1",
        width:s.width+"px", height:s.height+"px", left:"calc(50% - "+s.width/2+"px)",
        top:"calc(50% - "+s.height/2+"px)", backgroundColor:s.fill, opacity:String(s.opacity),
        border:s.border+"px solid "+s.stroke, borderRadius:s.kind==="ellipse" ? "50%" : s.radius+"px"
      });
      targets.push(t);
    }
    targets.push(...controls);
  }
  function apply(layout: Layout) {
    if (layout.shapes !== current.shapes) syncShapes(layout.shapes ?? []);
    setGap(layout.bagGap?.[0] ?? 3);
    const changed = targets.filter(({id}) => current[id] || layout[id]);
    current = layout;
    lastByVariant[variant] = layout;
    if (!changed.length) return onLayout();
    for (const { id, el } of changed) {
      el.inert = removed(layout,id);
      el.toggleAttribute("data-ui-deleted",el.inert);
      el.toggleAttribute("data-ui-adjusted",!!layout[id]);
      el.style.removeProperty("translate");
      el.style.removeProperty("rotate");
      el.style.removeProperty("scale");
    }
    const frame = view.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    // Editor magnification changes screen rectangles, never the saved coordinate system.
    const zoom = frame.width / view.clientWidth;
    const menu = document.getElementById("menu-btn")!.getBoundingClientRect();
    // Ignore the lobby exit transform when fitting HUD controls. On tall screens,
    // clamp a shared downward move as a unit so the action row can't hit the character bar.
    const lower = view.querySelector<HTMLElement>("#hud-lower")!;
    const lowerRect = lower.getBoundingClientRect();
    const lowerStyle = getComputedStyle(lower);
    const safeBottom = Math.max(5, parseFloat(lowerStyle.getPropertyValue("--safe-bottom")) || 0);
    const groupRoom = Math.max(0, parseFloat(lowerStyle.paddingBottom) - safeBottom);
    const barOffset = pose(layout, "character")[1];
    // Panel translations must settle before measuring their children's anchors.
    for (const panel of [true,false]) {
      const batch = changed.filter(t => t.panel === panel);
      const anchors = batch.map(({ el }) => el.getBoundingClientRect());
      for (const [i, {id, el}] of batch.entries()) {
        if (!layout[id]) continue;
        const r = anchors[i];
        if (!r.width || !r.height) continue;
        const [x, y, sx, sy, degrees] = pose(layout, id);
        const radians = degrees * Math.PI / 180;
        const c = Math.abs(Math.cos(radians)), s = Math.abs(Math.sin(radians));
        const w = r.width * sx * c + r.height * sy * s;
        const h = r.width * sx * s + r.height * sy * c;
        const inLower = lower.contains(el);
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2 + (inLower ? frame.bottom - lowerRect.bottom : 0);
        const available = menu.width ? frame.bottom - menu.bottom - 2 * zoom : frame.height;
        const fit = panel ? 1 : Math.min(1, frame.width / w, available / h);
        const hw = w * fit / 2, hh = h * fit / 2;
        const dx = clamp(Math.round(x * view.clientWidth) * zoom, frame.left + hw - cx, frame.right - hw - cx);
        const top = menu.width && cx + dx + hw > menu.left && cx + dx - hw < menu.right
          ? menu.bottom + 2 * zoom : frame.top;
        const offset = Math.round(y * view.clientHeight);
        const limit = variant !== "landscape" && inLower && y === barOffset ? Math.min(offset, groupRoom) : offset;
        const dy = clamp(limit * zoom, top + hh - cy, frame.bottom - hh - cy);
        el.style.translate = dx / zoom + "px " + dy / zoom + "px";
        if (degrees) el.style.rotate = degrees + "deg";
        if (sx * fit !== 1 || sy * fit !== 1) el.style.scale = sx * fit + " " + sy * fit;
      }
    }
    onLayout();
  }
  const resize = new ResizeObserver(() => apply(current));
  resize.observe(view);
  function bind() {
    for (const t of targets) if (!t.el.isConnected) resize.unobserve(t.el);
    const previous = new Map(targets.map(t => [t.el, t]));
    targets.length = 0;
    for (const [id, selector] of Object.entries(selectors)) {
      const el = view.querySelector<HTMLElement>(selector);
      if (!el) continue;
      targets.push(previous.get(el) ?? { id, el, panel:id.endsWith("Window") });
      if (!previous.has(el)) resize.observe(el);
    }
    if (current.shapes?.length) syncShapes(current.shapes);
    apply(current);
  }
  // Equipment buttons are recreated on inventory refresh. Never observe pooled bag cells.
  const slots = new MutationObserver(bind);
  for (const col of view.querySelectorAll(".inv-paperdoll .inv-col")) slots.observe(col,{childList:true});
  bind();
  return { apply, get current() { return current; }, get variant() { return variant; } };
}
