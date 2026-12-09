import { LOOT, canAddToBag, getItemIcon } from "./equipment";
import { sfx } from "./audio";

/** One timed tap target region on the long workbench sprite (percent of sprite width). */
interface CraftPart {
  key: string;
  x0: number;
  x1: number;
}

/** A tier input picks the output star (e.g. the arrow-tip scrap). */
interface TierInput {
  id: string;
  star: 0 | 1 | 2;
}

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  /** Output item id for a given star. */
  outputId: (star: 0 | 1 | 2 | 3) => string;
  yield: number;
  fixed: readonly { id: string; qty: number }[];
  tierInputs: readonly TierInput[];
  /** Long horizontal workbench sprite per output star. */
  longSprite: (star: 0 | 1 | 2 | 3) => string;
  parts: readonly CraftPart[];
  /** Per tier-input star: number of marks, ring close time (s), gap between marks (s). */
  marks: readonly number[];
  ring: readonly number[];
  gap: readonly (readonly [number, number])[];
}

export const RECIPES: readonly Recipe[] = [
  {
    id: "arrows",
    name: "Arrows",
    icon: "./equipment/icons/ammo-arrow-0.png",
    outputId: star => `ammo-arrow-${star}`,
    yield: 5,
    fixed: [
      { id: "loot-firewood", qty: 1 },
      { id: "loot-feather", qty: 4 },
    ],
    tierInputs: [
      { id: "loot-wood-scraps", star: 0 },
      { id: "loot-rusty-scraps", star: 1 },
      { id: "loot-metal-scraps", star: 2 },
    ],
    longSprite: star => `./craft/arrow-long-${star}.png`,
    // Arrow points right: fletching at the tail, shaft in the middle, tip on the right.
    parts: [
      { key: "fletching", x0: 6, x1: 22 },
      { key: "shaft", x0: 32, x1: 70 },
      { key: "tip", x0: 80, x1: 93 },
    ],
    marks: [3, 4, 5],
    ring: [0.95, 0.85, 0.75],
    gap: [
      [0.35, 0.7],
      [0.28, 0.6],
      [0.15, 0.45],
    ],
  },
];

type TapQuality = "perfect" | "good" | "miss";

interface Mark {
  part: CraftPart;
  x: number;
  y: number;
  spawnAt: number;
  dur: number;
  el: HTMLButtonElement | null;
  ringEl: HTMLElement | null;
  result: TapQuality | null;
}

const PERFECT_FROM = 0.8;
const GOOD_FROM = 0.45;
const LATE_GRACE = 0.08;

const CSS = `
#craft-pop{
  position:absolute;left:50%;bottom:var(--hud-bottom);transform:translateX(-50%);z-index:24;
  width:min(324px,calc(100% - 12px));background:rgba(0,0,0,0.74);
  border:1.5px solid #6b5a42;border-radius:6px;box-shadow:0 6px 20px #000a;
  padding:5px 6px;display:flex;flex-direction:column;gap:4px;color:#f5efe0;
}
#craft-pop[hidden]{display:none}
#craft-result{flex:1;min-width:0;display:inline-flex;align-items:center;gap:4px;font:600 10px/1.15 system-ui;color:#d6c6a5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#craft-result img{width:18px;height:18px;image-rendering:pixelated;object-fit:contain;flex-shrink:0}
.craft-bench{
  position:relative;height:86px;border-radius:5px;overflow:hidden;border:1.5px solid #594a38;
  background:#3a2716 url(./craft/workbench.png) center/cover no-repeat;image-rendering:pixelated;
  box-shadow:inset 0 2px 8px #000a;touch-action:manipulation;
}
.craft-long{
  position:absolute;left:4%;top:50%;width:92%;height:auto;transform:translateY(-50%);
  image-rendering:pixelated;pointer-events:none;filter:drop-shadow(0 2px 0 #0008);
}
.craft-mark{
  position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;padding:0;
  background:radial-gradient(circle,#fff6c8 0 22%,rgba(255,226,120,.35) 23% 46%,transparent 47%);
  border:2px solid #ffe27a;box-shadow:0 0 8px #ffd54a99;cursor:pointer;
}
.craft-ring{
  position:absolute;inset:-2px;border-radius:50%;border:2.5px solid #fff;pointer-events:none;
  box-shadow:0 0 6px #fff9;
}
.craft-pop-txt{
  position:absolute;transform:translate(-50%,-50%);font:900 11px/1 system-ui;letter-spacing:.4px;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000;pointer-events:none;animation:craftTxt .6s ease-out forwards;
}
.craft-flash{
  position:absolute;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;pointer-events:none;
  animation:craftFlash .32s ease-out forwards;
}
@keyframes craftTxt{0%{opacity:1;margin-top:0}100%{opacity:0;margin-top:-18px}}
@keyframes craftFlash{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.6)}}
.craft-row{display:flex;flex-wrap:wrap;align-items:stretch;gap:4px}
.craft-chip{
  position:relative;width:40px;height:44px;border-radius:5px;flex:0 0 auto;padding:0;
  background:rgba(0,0,0,0.7);border:1.5px solid #594a38;display:flex;align-items:center;justify-content:center;
}
.craft-chip img{width:26px;height:26px;image-rendering:pixelated;object-fit:contain;pointer-events:none}
.craft-chip small{position:absolute;right:2px;bottom:1px;font:800 9px/1 system-ui;color:#fff6de;text-shadow:1px 1px 0 #000,-1px 0 0 #000;pointer-events:none}
.craft-chip.short small{color:#ff8672}
.craft-chip.tier{cursor:pointer}
.craft-chip.tier.sel{border-color:#d8ba72;background:rgba(46,34,12,0.78)}
.craft-chip.tier .craft-star{position:absolute;left:2px;top:2px;font:800 8.5px/1 system-ui;text-shadow:1px 1px 0 #000}
.craft-sep{width:1px;background:#594a38;margin:2px 1px}
#craft-act{
  flex:1 1 84px;min-width:84px;height:44px;padding:0 8px;border-radius:5px;font:900 12px/1.1 system-ui;letter-spacing:.3px;
  background:#f7c948;border:1.5px solid #161510;color:#14120c;white-space:nowrap;box-shadow:0 2px 0 #161510;
  display:inline-flex;align-items:center;justify-content:center;gap:5px;
}
#craft-act:disabled{opacity:.38;cursor:default}
`;

const STAR_COLORS = ["#d8ccb2", "#8fd16a", "#6cb8ff", "#ffd54a"];

export interface CraftingUI {
  readonly el: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** Whether a mini-game round is running (materials already spent). */
  isBusy(): boolean;
  tick(dt: number): void;
}

export function createCraftingUI(opts: {
  host: HTMLElement;
  bag: string[];
  getBagCapacity: () => number;
  onBagChanged: () => void;
  onLayout: () => void;
  toast: (text: string, sec?: number, icon?: string) => void;
}): CraftingUI {
  const { bag } = opts;
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = document.createElement("div");
  el.id = "craft-pop";
  el.hidden = true;
  el.innerHTML = `
    <div class="cook-head">
      <span class="fire-head-title"><img class="camp-ico-md" src="./hud/craft.png" alt=""><b>CRAFT</b></span>
      <div id="craft-result"></div>
      <button class="cook-close" type="button" aria-label="Close crafting">×</button>
    </div>
    <div class="craft-bench"><img class="craft-long" alt=""></div>
    <div class="craft-row"></div>`;
  opts.host.appendChild(el);
  const resultEl = el.querySelector<HTMLElement>("#craft-result")!;
  const benchEl = el.querySelector<HTMLElement>(".craft-bench")!;
  const longEl = el.querySelector<HTMLImageElement>(".craft-long")!;
  const rowEl = el.querySelector<HTMLElement>(".craft-row")!;
  el.querySelector<HTMLButtonElement>(".cook-close")!.onclick = () => close();

  const recipe = RECIPES[0];
  let tierId: string | null = null;
  let playing = false;
  let t = 0;
  let marks: Mark[] = [];
  let tierStar: 0 | 1 | 2 = 0;

  const count = (id: string) => bag.reduce((n, b) => n + (b === id ? 1 : 0), 0);
  const removeN = (id: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const idx = bag.indexOf(id);
      if (idx >= 0) bag.splice(idx, 1);
    }
  };
  const hasFixed = () => recipe.fixed.every(f => count(f.id) >= f.qty);

  function pickDefaultTier() {
    if (tierId && count(tierId) > 0) return;
    // Default to the best scrap the player owns.
    const owned = [...recipe.tierInputs].reverse().find(ti => count(ti.id) > 0);
    tierId = owned?.id ?? recipe.tierInputs[0].id;
  }

  function currentStar(): 0 | 1 | 2 {
    return recipe.tierInputs.find(ti => ti.id === tierId)?.star ?? 0;
  }

  function chip(id: string, need: number | null, extraClass = ""): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `craft-chip ${extraClass}`;
    const have = count(id);
    if (need !== null && have < need) b.classList.add("short");
    const img = document.createElement("img");
    img.src = getItemIcon(id) ?? "";
    img.alt = "";
    b.appendChild(img);
    const s = document.createElement("small");
    s.textContent = need !== null ? `${have}/${need}` : `×${have}`;
    b.appendChild(s);
    b.title = `${LOOT[id]?.name ?? id}${need !== null ? ` · need ${need}` : ""}`;
    return b;
  }

  function render() {
    pickDefaultTier();
    const star = currentStar();
    if (!playing) longEl.src = recipe.longSprite(star);
    rowEl.replaceChildren();
    for (const f of recipe.fixed) rowEl.appendChild(chip(f.id, f.qty));
    const sep = document.createElement("span");
    sep.className = "craft-sep";
    rowEl.appendChild(sep);
    for (const ti of recipe.tierInputs) {
      const b = chip(ti.id, null, `tier${ti.id === tierId ? " sel" : ""}`);
      if (count(ti.id) <= 0) b.classList.add("short");
      const st = document.createElement("span");
      st.className = "craft-star";
      st.style.color = STAR_COLORS[ti.star];
      st.textContent = `${ti.star}★`;
      b.appendChild(st);
      b.onclick = () => {
        if (playing) return;
        tierId = ti.id;
        sfx.play("ui_click", 0.5);
        render();
      };
      rowEl.appendChild(b);
    }
    const act = document.createElement("button");
    act.id = "craft-act";
    act.type = "button";
    const outIcon = getItemIcon(recipe.outputId(star)) ?? recipe.icon;
    act.innerHTML = `<img class="camp-ico-md" src="${outIcon}" alt=""><span>${playing ? "TAP THE MARKS!" : `CRAFT ×${recipe.yield}`}</span>`;
    act.disabled = playing || !hasFixed() || count(tierId ?? "") <= 0;
    act.onclick = () => startRound();
    rowEl.appendChild(act);
    if (!playing && !resultEl.dataset.keep) {
      resultEl.textContent = act.disabled ? "Need 1 Firewood, 1 scrap, 4 Feathers" : `Scrap sets the star · all Perfect = +1★`;
    }
  }

  function startRound() {
    if (playing || !tierId || !hasFixed() || count(tierId) <= 0) return;
    for (const f of recipe.fixed) removeN(f.id, f.qty);
    removeN(tierId, 1);
    opts.onBagChanged();
    tierStar = currentStar();
    playing = true;
    t = 0;
    delete resultEl.dataset.keep;
    resultEl.textContent = "Tap each mark as its ring closes!";
    longEl.src = recipe.longSprite(tierStar);
    const n = recipe.marks[tierStar];
    const parts = [...recipe.parts].sort(() => Math.random() - 0.5);
    while (parts.length < n) parts.push(recipe.parts[Math.floor(Math.random() * recipe.parts.length)]);
    const [gMin, gMax] = recipe.gap[tierStar];
    let at = 0.45;
    marks = parts.slice(0, n).map(part => {
      const m: Mark = {
        part,
        x: 4 + ((part.x0 + Math.random() * (part.x1 - part.x0)) * 92) / 100,
        y: 34 + Math.random() * 32,
        spawnAt: at,
        dur: recipe.ring[tierStar],
        el: null,
        ringEl: null,
        result: null,
      };
      at += gMin + Math.random() * (gMax - gMin);
      return m;
    });
    sfx.play("ui_click", 0.7);
    render();
  }

  function floatText(x: number, y: number, text: string, color: string) {
    const s = document.createElement("span");
    s.className = "craft-pop-txt";
    s.style.left = `${x}%`;
    s.style.top = `${y}%`;
    s.style.color = color;
    s.textContent = text;
    benchEl.appendChild(s);
    window.setTimeout(() => s.remove(), 650);
  }

  function flash(x: number, y: number, color: string) {
    const f = document.createElement("span");
    f.className = "craft-flash";
    f.style.left = `${x}%`;
    f.style.top = `${y}%`;
    f.style.background = `radial-gradient(circle,${color} 0 30%,transparent 70%)`;
    benchEl.appendChild(f);
    window.setTimeout(() => f.remove(), 360);
  }

  function resolveMark(m: Mark, q: TapQuality, label?: string) {
    if (m.result) return;
    m.result = q;
    m.el?.remove();
    m.el = null;
    const color = q === "perfect" ? "#ffe26b" : q === "good" ? "#9fe07a" : "#ff8672";
    floatText(m.x, m.y - 4, label ?? q.toUpperCase(), color);
    if (q !== "miss") flash(m.x, m.y, q === "perfect" ? "#fff6c8" : "#d9f5c0");
    sfx.playCraftTap(q, m.part.key);
  }

  function spawnMark(m: Mark) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "craft-mark";
    b.style.left = `${m.x}%`;
    b.style.top = `${m.y}%`;
    const ring = document.createElement("span");
    ring.className = "craft-ring";
    b.appendChild(ring);
    b.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      const p = (t - m.spawnAt) / m.dur;
      if (p < GOOD_FROM) resolveMark(m, "miss", "TOO EARLY");
      else if (p < PERFECT_FROM) resolveMark(m, "good");
      else resolveMark(m, "perfect");
    });
    benchEl.appendChild(b);
    m.el = b;
    m.ringEl = ring;
  }

  function finishRound() {
    playing = false;
    const misses = marks.filter(m => m.result === "miss").length;
    const allPerfect = marks.every(m => m.result === "perfect");
    const qty = Math.max(0, recipe.yield - misses);
    const outStar = Math.min(3, tierStar + (allPerfect ? 1 : 0)) as 0 | 1 | 2 | 3;
    const outId = recipe.outputId(outStar);
    marks = [];
    if (qty <= 0) {
      resultEl.innerHTML = `<span style="color:#ff8672">Ruined! Every arrow snapped.</span>`;
      sfx.playCookOutcome("burn");
    } else {
      let added = 0;
      for (let i = 0; i < qty; i++) {
        if (!canAddToBag(bag, outId, opts.getBagCapacity())) break;
        bag.push(outId);
        added++;
      }
      const def = LOOT[outId];
      resultEl.innerHTML = `<img src="${def.icon}" alt=""><span style="color:${STAR_COLORS[outStar]}">${added}× ${def.name} ${outStar}★</span>${
        allPerfect ? ` <span style="color:#ffe26b">PERFECT!</span>` : ""
      }`;
      if (added < qty) opts.toast("Bag is full!", 1.6);
      sfx.playCombine(Math.max(1, outStar));
    }
    resultEl.dataset.keep = "1";
    opts.onBagChanged();
    render();
  }

  function tick(dt: number) {
    if (!playing || dt <= 0) return;
    t += dt;
    for (const m of marks) {
      if (m.result) continue;
      if (!m.el && t >= m.spawnAt) spawnMark(m);
      if (!m.el || !m.ringEl) continue;
      const p = (t - m.spawnAt) / m.dur;
      if (p > 1 + LATE_GRACE / m.dur) {
        resolveMark(m, "miss");
        continue;
      }
      const sc = 1 + Math.max(0, 1 - p) * 1.4;
      m.ringEl.style.transform = `scale(${sc.toFixed(3)})`;
      m.ringEl.style.borderColor = p >= PERFECT_FROM ? "#ffe26b" : p >= GOOD_FROM ? "#bff09a" : "#ffffff";
    }
    if (marks.length && marks.every(m => m.result)) finishRound();
  }

  function open() {
    el.hidden = false;
    delete resultEl.dataset.keep;
    render();
    opts.onLayout();
  }

  function close() {
    // Closing mid-round finishes it with the remaining marks missed (materials are already spent).
    if (playing) {
      for (const m of marks) if (!m.result) resolveMark(m, "miss");
      finishRound();
    }
    el.hidden = true;
    for (const node of Array.from(benchEl.querySelectorAll(".craft-mark,.craft-pop-txt,.craft-flash"))) node.remove();
    opts.onLayout();
  }

  return {
    el,
    open,
    close,
    isOpen: () => !el.hidden,
    isBusy: () => playing,
    tick,
  };
}
