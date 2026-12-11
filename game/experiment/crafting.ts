import { LOOT, getItemIcon } from "./equipment";
import type { Bag } from "./bag";
import { sfx } from "./audio";

/** One timed tap target region on the long workbench sprite (percent of sprite width). */
interface CraftPart {
  key: string;
  x0: number;
  x1: number;
}

/** A tier input picks the fixed output star (e.g. Wood Scraps -> 0★, Stone -> 1★, Metal -> 2★, Bronze -> 3★). */
interface TierInput {
  id: string;
  star: 0 | 1 | 2 | 3;
}

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  /** Output item id for a given star and Masterwork quality. */
  outputId: (star: 0 | 1 | 2 | 3, masterwork?: boolean) => string;
  yield: number;
  fixed: readonly { id: string; qty: number }[];
  tierInputs: readonly TierInput[];
  /** Long horizontal workbench sprite per output star. */
  longSprite: (star: 0 | 1 | 2 | 3) => string;
  parts: readonly CraftPart[];
  /** Per tier-input star (0★..3★): number of marks, ring close time (s), gap between marks (s). */
  marks: readonly [number, number, number, number];
  ring: readonly [number, number, number, number];
  gap: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
}

export const RECIPES: readonly Recipe[] = [
  {
    id: "arrows",
    name: "Arrows",
    icon: "./equipment/icons/ammo-arrow-0.png",
    outputId: (star, masterwork = false) => (masterwork ? `ammo-arrow-mw-${star}` : `ammo-arrow-${star}`),
    yield: 5,
    fixed: [
      { id: "loot-firewood", qty: 1 },
      { id: "loot-feather", qty: 4 },
    ],
    tierInputs: [
      { id: "loot-wood-scraps", star: 0 },
      { id: "loot-stone", star: 1 },
      { id: "loot-metal-scraps", star: 2 },
      { id: "loot-bronze", star: 3 },
    ],
    longSprite: star => `./craft/arrow-long-${star}.png`,
    // Arrow points right: fletching at the tail, shaft in the middle, tip on the right.
    parts: [
      { key: "fletching", x0: 6, x1: 22 },
      { key: "shaft", x0: 32, x1: 70 },
      { key: "tip", x0: 80, x1: 93 },
    ],
    marks: [3, 4, 5, 6],
    ring: [1.68, 1.6, 1.5, 1.42],
    gap: [
      [0.63, 1.24],
      [0.57, 1.09],
      [0.53, 0.97],
      [0.49, 0.9],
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

const PERFECT_FROM = 0.78;
/** 3-2-1 countdown before the first mark appears. */
const COUNTDOWN = 2.1;
const GOOD_FROM = 0.42;
/** Post-alignment reaction grace (p = 1.0 is exact visual ring alignment; 0..0.16s stays Perfect, ..0.26s Good). */
const PERFECT_LATE_SEC = 0.16;
const LATE_GRACE = 0.26;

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
  position:relative;height:104px;border-radius:5px;overflow:hidden;border:1.5px solid #594a38;
  background:#3a2716 url(./craft/workbench.png) center/cover no-repeat;image-rendering:pixelated;
  box-shadow:inset 0 2px 8px #000a;touch-action:manipulation;
}
.craft-long{
  position:absolute;left:4%;top:50%;width:92%;height:auto;transform:translateY(-50%);
  image-rendering:pixelated;pointer-events:none;filter:drop-shadow(0 2px 0 #0008);
}
.craft-mark{
  position:absolute;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;padding:0;
  background:radial-gradient(circle,#fff6c8 0 20%,rgba(255,226,120,.45) 21% 48%,rgba(0,0,0,.25) 49%,transparent 52%);
  border:3px solid #ffe27a;box-shadow:0 0 10px #ffd54acc,0 0 0 2px #000a;cursor:pointer;touch-action:manipulation;
}
.craft-ring{
  position:absolute;inset:-3px;border-radius:50%;border:3.5px solid #fff;pointer-events:none;
  box-shadow:0 0 6px #fff9,0 0 0 1.5px #000a;
}
.craft-pop-txt{
  position:absolute;transform:translate(-50%,-50%);font:900 11px/1 system-ui;letter-spacing:.4px;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000;pointer-events:none;animation:craftTxt .6s ease-out forwards;
}
.craft-flash{
  position:absolute;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;pointer-events:none;
  animation:craftFlash .32s ease-out forwards;
}
.craft-count{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 44px/1 system-ui;color:#ffe27a;
  text-shadow:2px 2px 0 #000,-2px 0 0 #000,0 -2px 0 #000,0 0 14px #ffd54a;pointer-events:none;
}
.craft-count.pop{animation:craftCount .7s ease-out}
@keyframes craftCount{0%{transform:translate(-50%,-50%) scale(1.6);opacity:0}25%{opacity:1}100%{transform:translate(-50%,-50%) scale(1)}}
@keyframes craftTxt{0%{opacity:1;margin-top:0}100%{opacity:0;margin-top:-18px}}
@keyframes craftFlash{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.6)}}
.craft-row{display:flex;flex-direction:column;gap:4px}
.craft-ing-row,.craft-act-row{display:flex;align-items:stretch;gap:4px;width:100%}
.craft-chip{
  position:relative;flex:1 1 0;min-width:38px;height:44px;border-radius:5px;padding:0;
  background:rgba(0,0,0,0.7);border:1.5px solid #594a38;display:flex;align-items:center;justify-content:center;
}
.craft-chip img{width:26px;height:26px;image-rendering:pixelated;object-fit:contain;pointer-events:none}
.craft-chip small{position:absolute;right:2px;bottom:1px;font:800 9px/1 system-ui;color:#fff6de;text-shadow:1px 1px 0 #000,-1px 0 0 #000;pointer-events:none}
.craft-chip.short small{color:#ff8672}
.craft-chip.tier{cursor:pointer}
.craft-chip.tier.sel{border-color:#d8ba72;background:rgba(46,34,12,0.78)}
.craft-chip.tier .craft-star{position:absolute;left:2px;top:2px;font:800 8.5px/1 system-ui;text-shadow:1px 1px 0 #000}
.craft-batch{display:flex;gap:2px;flex:0 0 auto}
.craft-batch button{
  width:32px;height:44px;border-radius:5px;padding:0;background:rgba(0,0,0,0.7);border:1.5px solid #594a38;
  color:#e9dcc0;font:800 10.5px/1 system-ui;text-shadow:1px 1px 0 #000;
}
.craft-batch button.sel{border-color:#d8ba72;background:rgba(46,34,12,0.78);color:#ffe6a8}
.craft-batch button:disabled{opacity:.35}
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
  bag: Bag;
  onOverflowDrop?: (itemId: string, count: number) => void;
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
    <div class="craft-bench"><img class="craft-long" alt=""><span class="craft-count" hidden></span></div>
    <div class="craft-row"></div>`;
  opts.host.appendChild(el);
  const resultEl = el.querySelector<HTMLElement>("#craft-result")!;
  const benchEl = el.querySelector<HTMLElement>(".craft-bench")!;
  const longEl = el.querySelector<HTMLImageElement>(".craft-long")!;
  const rowEl = el.querySelector<HTMLElement>(".craft-row")!;
  const countEl = el.querySelector<HTMLElement>(".craft-count")!;
  let lastCount = "";
  const setCount = (txt: string) => {
    if (txt === lastCount) return;
    lastCount = txt;
    countEl.hidden = !txt;
    countEl.textContent = txt;
    countEl.classList.remove("pop");
    if (txt) {
      void countEl.offsetWidth;
      countEl.classList.add("pop");
      sfx.play("ui_click", txt === "GO!" ? 0.9 : 0.6);
    }
  };
  el.querySelector<HTMLButtonElement>(".cook-close")!.onclick = () => close();

  const recipe = RECIPES[0];
  let tierId: string | null = null;
  let playing = false;
  let t = 0;
  let marks: Mark[] = [];
  let tierStar: 0 | 1 | 2 | 3 = 0;

  const count = (id: string) => bag.count(id);
  const removeN = (id: string, n: number) => {
    bag.removeById(id, n);
  };
  /** Batch size in recipe units: 1 = 5 arrows, 2 = 10, 4 = 20. Bigger batches cost more and add more marks. */
  const BATCHES = [1, 2, 4] as const;
  let batch: number = 1;
  let roundBatch = 1;
  const canAfford = (units: number) =>
    recipe.fixed.every(f => count(f.id) >= f.qty * units) && count(tierId ?? "") >= units;

  function pickDefaultTier() {
    if (tierId && count(tierId) > 0 && canAfford(1)) return;
    // Prefer the highest-star scrap that can actually craft at least 1 batch; otherwise best owned scrap.
    const reversed = [...recipe.tierInputs].reverse();
    const hasFixedForOne = recipe.fixed.every(f => count(f.id) >= f.qty);
    if (hasFixedForOne) {
      const craftable = reversed.find(ti => count(ti.id) >= 1);
      if (craftable) {
        tierId = craftable.id;
        return;
      }
    }
    if (tierId && count(tierId) > 0) return;
    const owned = reversed.find(ti => count(ti.id) > 0);
    tierId = owned?.id ?? recipe.tierInputs[0].id;
  }

  function pickMaxAffordableBatch() {
    for (let i = BATCHES.length - 1; i >= 0; i--) {
      if (canAfford(BATCHES[i])) {
        batch = BATCHES[i];
        return;
      }
    }
    batch = BATCHES[0];
  }

  function currentStar(): 0 | 1 | 2 | 3 {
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
    const ingRow = document.createElement("div");
    ingRow.className = "craft-ing-row";
    for (const f of recipe.fixed) ingRow.appendChild(chip(f.id, f.qty * batch));
    const sep = document.createElement("span");
    sep.className = "craft-sep";
    ingRow.appendChild(sep);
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
        pickMaxAffordableBatch();
        sfx.play("ui_click", 0.5);
        render();
      };
      ingRow.appendChild(b);
    }
    rowEl.appendChild(ingRow);

    const actRow = document.createElement("div");
    actRow.className = "craft-act-row";
    const batchEl = document.createElement("div");
    batchEl.className = "craft-batch";
    for (const units of BATCHES) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = `${recipe.yield * units}×`;
      b.title = `Craft ${recipe.yield * units} base arrows · ${recipe.marks[star] * units} marks`;
      if (units === batch) b.classList.add("sel");
      b.disabled = playing;
      b.onclick = () => {
        if (playing) return;
        batch = units;
        sfx.play("ui_click", 0.5);
        render();
      };
      batchEl.appendChild(b);
    }
    actRow.appendChild(batchEl);
    const act = document.createElement("button");
    act.id = "craft-act";
    act.type = "button";
    const outIcon = getItemIcon(recipe.outputId(star, false)) ?? recipe.icon;
    act.innerHTML = `<img class="camp-ico-md" src="${outIcon}" alt=""><span>${playing ? "TAP THE MARKS!" : `CRAFT ×${recipe.yield * batch}`}</span>`;
    act.disabled = playing || !canAfford(batch);
    act.onclick = () => startRound();
    actRow.appendChild(act);
    rowEl.appendChild(actRow);
    if (!playing && !resultEl.dataset.keep) {
      const tipName = (tierId && LOOT[tierId]?.name) || "Tip";
      resultEl.textContent = act.disabled
        ? `Need ${batch} Firewood, ${batch} ${tipName}, ${4 * batch} Feathers`
        : "0 Miss = +Bonus arrows · All Perfect = Masterwork!";
    }
  }

  function startRound() {
    if (playing || !tierId || !canAfford(batch)) return;
    roundBatch = batch;
    for (const f of recipe.fixed) removeN(f.id, f.qty * roundBatch);
    removeN(tierId, roundBatch);
    opts.onBagChanged();
    tierStar = currentStar();
    playing = true;
    t = 0;
    delete resultEl.dataset.keep;
    resultEl.textContent = "Tap each mark as its ring closes!";
    longEl.src = recipe.longSprite(tierStar);
    const n = recipe.marks[tierStar] * roundBatch;
    const parts = [...recipe.parts].sort(() => Math.random() - 0.5);
    while (parts.length < n) parts.push(recipe.parts[Math.floor(Math.random() * recipe.parts.length)]);
    const [gMin, gMax] = recipe.gap[tierStar];
    let at = COUNTDOWN + 0.25;
    const dur = recipe.ring[tierStar];
    const placed: Mark[] = [];
    // Marks that are on screen at the same time never overlap: keep them well apart for thumb clarity.
    const MIN_DX = 24; // % of bench width (a 54px mark is ~17%)
    const pickX = (part: CraftPart, spawnAt: number): number => {
      const live = placed.filter(o => o.spawnAt + o.dur + LATE_GRACE > spawnAt);
      const toBench = (p: number) => 4 + (p * 92) / 100;
      const clear = (x: number) => live.every(o => Math.abs(o.x - x) >= MIN_DX);
      for (let i = 0; i < 24; i++) {
        const x = toBench(part.x0 + Math.random() * (part.x1 - part.x0));
        if (clear(x)) return x;
      }
      // Part is crowded: fall back to any clear spot along the item.
      for (let i = 0; i < 40; i++) {
        const x = toBench(6 + Math.random() * 87);
        if (clear(x)) return x;
      }
      return toBench(part.x0 + (part.x1 - part.x0) / 2);
    };
    marks = parts.slice(0, n).map(part => {
      const m: Mark = {
        part,
        x: pickX(part, at),
        y: 34 + Math.random() * 32,
        spawnAt: at,
        dur,
        el: null,
        ringEl: null,
        result: null,
      };
      placed.push(m);
      at += gMin + Math.random() * (gMax - gMin);
      return m;
    });
    sfx.preloadCraftSfx();
    sfx.play("craft_wood", 0.72);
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

  function evaluateAndResolveMark(m: Mark) {
    if (m.result) return;
    const p = (t - m.spawnAt) / m.dur;
    if (p < GOOD_FROM) {
      resolveMark(m, "miss", "TOO EARLY");
    } else if (p < PERFECT_FROM || p > 1 + PERFECT_LATE_SEC / m.dur) {
      resolveMark(m, "good");
    } else {
      resolveMark(m, "perfect");
    }
  }

  /**
   * Pick the best active mark near `(clientX, clientY)` on `.craft-bench`, always preferring a ripe closing mark
   * (`p >= GOOD_FROM`) within thumb reach (`<= 52px`) over a newly-spawned unripe mark so multi-mark batches never
   * misfire `"TOO EARLY"` when tapping a neighbouring perfect ring!
   */
  function pickBestMarkAtPointer(clientX: number, clientY: number, fallbackMark?: Mark): Mark | null {
    const rect = benchEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return fallbackMark ?? null;
    let bestRipe: Mark | null = null;
    let bestRipeScore = -Infinity;
    let bestUnripe: Mark | null = null;
    let bestUnripeDist = 46;

    for (const cand of marks) {
      if (cand.result || !cand.el) continue;
      const cx = rect.left + (cand.x / 100) * rect.width;
      const cy = rect.top + (cand.y / 100) * rect.height;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      const p = (t - cand.spawnAt) / cand.dur;
      if (p >= GOOD_FROM && dist <= 52) {
        // Prefer marks closest to exact alignment (p ~ 1.0) and closest to thumb center.
        const alignScore = 100 - Math.abs(1 - p) * 45 - dist * 0.65;
        if (alignScore > bestRipeScore) {
          bestRipeScore = alignScore;
          bestRipe = cand;
        }
      } else if (dist <= bestUnripeDist) {
        bestUnripeDist = dist;
        bestUnripe = cand;
      }
    }
    if (bestRipe) return bestRipe;
    if (fallbackMark && !fallbackMark.result) return fallbackMark;
    return bestUnripe;
  }

  benchEl.addEventListener("pointerdown", e => {
    if (!playing) return;
    const hit = pickBestMarkAtPointer(e.clientX, e.clientY);
    if (!hit) return;
    e.preventDefault();
    e.stopPropagation();
    evaluateAndResolveMark(hit);
  });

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
      const best = pickBestMarkAtPointer(e.clientX, e.clientY, m) ?? m;
      evaluateAndResolveMark(best);
    });
    benchEl.appendChild(b);
    m.el = b;
    m.ringEl = ring;
  }

  function finishRound() {
    playing = false;
    setCount("");
    const totalMarks = marks.length;
    const misses = marks.filter(m => m.result === "miss").length;
    const perfects = marks.filter(m => m.result === "perfect").length;
    const allPerfect = totalMarks > 0 && perfects === totalMarks;
    const baseQty = recipe.yield * roundBatch;
    // 0 Miss grants bonus extra arrows; All Perfect crafts same-star Masterwork arrows (star unchanged).
    const bonusQty =
      misses === 0 ? roundBatch + (perfects >= Math.ceil(totalMarks * 0.6) ? roundBatch : 0) : 0;
    const qty = Math.max(0, baseQty - misses + bonusQty);
    const outStar = tierStar;
    const outId = recipe.outputId(outStar, allPerfect);
    marks = [];
    if (qty <= 0) {
      resultEl.innerHTML = `<span style="color:#ff8672">Ruined! Every arrow snapped.</span>`;
      sfx.playCookOutcome("burn");
    } else {
      const { added, spilled } = bag.addOrSpill(outId, qty, opts.onOverflowDrop);
      const def = LOOT[outId];
      const nameCol = allPerfect ? "#ffd95e" : STAR_COLORS[outStar];
      const bonusTag = bonusQty > 0 ? ` <span style="color:#9ef28d">(+${bonusQty} bonus)</span>` : "";
      resultEl.innerHTML = `<img src="${def.icon}" alt=""><span style="color:${nameCol};font-weight:${allPerfect ? "800" : "700"}">${qty}× ${def.name} (${outStar}★)</span>${bonusTag}${spilled > 0 ? ` <span style="color:#ffb894">(${added} bag, ${spilled} ground)</span>` : ""}`;
      if (spilled > 0) opts.toast(`Bag Full · +${spilled} Ground`, 1.7, def.icon);
      sfx.playCraftFinish(allPerfect);
    }
    resultEl.dataset.keep = "1";
    opts.onBagChanged();
    pickDefaultTier();
    pickMaxAffordableBatch();
    render();
  }

  function tick(dt: number) {
    if (!playing || dt <= 0) return;
    t += dt;
    setCount(t < COUNTDOWN ? String(3 - Math.floor((t / COUNTDOWN) * 3)) : t < COUNTDOWN + 0.45 ? "GO!" : "");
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
    sfx.preloadCraftSfx();
    delete resultEl.dataset.keep;
    pickDefaultTier();
    pickMaxAffordableBatch();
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
    setCount("");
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
