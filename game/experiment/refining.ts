import { type Quality, qualityFromMarks } from "./quality";
import { sfx } from "./audio";
import type { Bag } from "./bag";
import { CLOTH_RAG_IDS, FISH_SPECIES_GRADES, LOOT } from "./data/loot";

export type RefineVerb = "whittle" | "knap" | "bellows";

export interface RefineInputOption {
  id?: string;
  anyPool?: readonly string[];
  label: string;
  icon: string;
  qty: number;
}

export interface RefineInput {
  options: readonly RefineInputOption[];
}

export interface RefineRecipe {
  id: string;
  name: string;
  shortName: string;
  outputId: string;
  yield: number;
  verb: RefineVerb;
  verbLabel: string;
  requiresLitFire?: boolean;
  requiresForge?: boolean;
  inputs: readonly RefineInput[];
}

const opt = (id: string, qty: number): RefineInputOption => ({
  id,
  label: LOOT[id]?.name ?? id,
  icon: LOOT[id]?.icon ?? "",
  qty,
});

const ragOpt = (qty: number): RefineInputOption => ({
  anyPool: CLOTH_RAG_IDS,
  label: "Cloth Rag",
  icon: LOOT["loot-scraps"]?.icon ?? "./equipment/icons/loot-scraps.png",
  qty,
});

const fishPoolOpt = (baseFishId: string, qty: number): RefineInputOption => {
  const pool = FISH_SPECIES_GRADES[baseFishId] ?? [baseFishId];
  const repId = pool[1] ?? pool[0] ?? baseFishId;
  return {
    id: baseFishId,
    anyPool: pool,
    label: LOOT[repId]?.name ?? baseFishId,
    icon: LOOT[repId]?.icon ?? "",
    qty,
  };
};

export const REFINE_RECIPES: readonly RefineRecipe[] = [
  {
    id: "ref-shafts",
    name: "Arrow Shafts",
    shortName: "Shafts",
    outputId: "loot-arrow-shafts",
    yield: 3,
    verb: "whittle",
    verbLabel: "Whittle",
    inputs: [{ options: [opt("loot-firewood", 1)] }],
  },
  {
    id: "ref-tips",
    name: "Knapped Stone Tips",
    shortName: "Stone Tips",
    outputId: "loot-stone-tips",
    yield: 2,
    verb: "knap",
    verbLabel: "Knap",
    inputs: [{ options: [opt("loot-stone", 1)] }],
  },
  {
    id: "ref-cloth-bolt",
    name: "Cloth Bolt",
    shortName: "Cloth Bolt",
    outputId: "loot-cloth-bolt",
    yield: 1,
    verb: "whittle",
    verbLabel: "Loom",
    inputs: [{ options: [ragOpt(2)] }],
  },
  {
    id: "ref-thread",
    name: "Coarse Thread",
    shortName: "Thread",
    outputId: "loot-coarse-thread",
    yield: 2,
    verb: "whittle",
    verbLabel: "Spin",
    inputs: [{ options: [opt("loot-dry-grass", 4), opt("loot-seaweed", 3), ragOpt(1)] }],
  },
  {
    id: "ref-silk-cord",
    name: "Spun Silk Cord",
    shortName: "Silk Cord",
    outputId: "loot-silk-cord",
    yield: 2,
    verb: "whittle",
    verbLabel: "Spin",
    inputs: [{ options: [opt("loot-spider-silk", 1)] }],
  },
  {
    id: "ref-cured-leather",
    name: "Cured Leather",
    shortName: "Leather",
    outputId: "loot-cured-leather",
    yield: 1,
    verb: "whittle",
    verbLabel: "Scrape",
    inputs: [
      { options: [opt("loot-raw-hide", 1), opt("loot-leather-scraps", 3)] },
      { options: [opt("loot-lard", 1)] },
    ],
  },
  {
    id: "ref-straps",
    name: "Leather Straps",
    shortName: "Straps",
    outputId: "loot-leather-straps",
    yield: 2,
    verb: "whittle",
    verbLabel: "Slice",
    inputs: [{ options: [opt("loot-cured-leather", 1), opt("loot-leather-scraps", 2)] }],
  },
  {
    id: "ref-coal",
    name: "Char Coal",
    shortName: "Coal",
    outputId: "loot-coal",
    yield: 2,
    verb: "bellows",
    verbLabel: "Char",
    requiresLitFire: true,
    inputs: [{ options: [fishPoolOpt("loot-fish-cinder-eel", 1), opt("loot-firewood", 2)] }],
  },
  {
    id: "ref-iron-ingot",
    name: "Iron Ingot",
    shortName: "Iron Ingot",
    outputId: "loot-iron-ingot",
    yield: 1,
    verb: "bellows",
    verbLabel: "Smelt",
    requiresForge: true,
    inputs: [
      { options: [opt("loot-iron-ore", 6), fishPoolOpt("loot-fish-ironsnout", 2), opt("loot-metal-scraps", 9)] },
      { options: [opt("loot-coal", 1)] },
    ],
  },
  {
    id: "ref-gold-dust",
    name: "Gold Dust",
    shortName: "Gold Dust",
    outputId: "loot-gold-dust",
    yield: 2,
    verb: "knap",
    verbLabel: "Crush",
    inputs: [{ options: [opt("loot-gold-ore", 1)] }],
  },
  {
    id: "ref-sacred-essence",
    name: "Sacred Essence",
    shortName: "Essence",
    outputId: "loot-sacred-essence",
    yield: 2,
    verb: "knap",
    verbLabel: "Crush",
    inputs: [{ options: [opt("loot-aether-quartz", 1), fishPoolOpt("loot-fish-quartzfin", 1)] }],
  },
  {
    id: "ref-pill-shells",
    name: "Brittle Pill Shells",
    shortName: "Pill Shells",
    outputId: "loot-brittle-shells",
    yield: 2,
    verb: "bellows",
    verbLabel: "Bake",
    inputs: [{ options: [opt("loot-slime-gel", 1)] }],
  },
  {
    id: "ref-extract-iron",
    name: "Iron Ore (Ironsnout)",
    shortName: "Fish Iron",
    outputId: "loot-iron-ore",
    yield: 2,
    verb: "knap",
    verbLabel: "Descale",
    inputs: [{ options: [fishPoolOpt("loot-fish-ironsnout", 1)] }],
  },
  {
    id: "ref-extract-bronze",
    name: "Bronze (Bronzeback)",
    shortName: "Fish Bronze",
    outputId: "loot-bronze",
    yield: 2,
    verb: "knap",
    verbLabel: "Descale",
    inputs: [{ options: [fishPoolOpt("loot-fish-bronzeback", 1)] }],
  },
  {
    id: "ref-extract-quartz",
    name: "Aether Quartz (Sturgeon)",
    shortName: "Fish Quartz",
    outputId: "loot-aether-quartz",
    yield: 2,
    verb: "knap",
    verbLabel: "Extract",
    inputs: [{ options: [fishPoolOpt("loot-fish-quartzfin", 1)] }],
  },
];

export function countOptionInBag(bag: Bag, o: RefineInputOption): number {
  if (o.anyPool) {
    let sum = 0;
    for (let i = 0; i < o.anyPool.length; i++) sum += bag.count(o.anyPool[i]);
    return sum;
  }
  return o.id ? bag.count(o.id) : 0;
}

export function resolveRefineOption(
  bag: Bag,
  inp: RefineInput,
  batch = 1
): { opt: RefineInputOption; have: number; need: number; ok: boolean } {
  for (let i = 0; i < inp.options.length; i++) {
    const o = inp.options[i];
    const have = countOptionInBag(bag, o);
    const need = o.qty * batch;
    if (have >= need) return { opt: o, have, need, ok: true };
  }
  const primary = inp.options[0];
  return {
    opt: primary,
    have: countOptionInBag(bag, primary),
    need: primary.qty * batch,
    ok: false,
  };
}

export function canAffordRefine(bag: Bag, r: RefineRecipe, batch = 1): boolean {
  for (let i = 0; i < r.inputs.length; i++) {
    if (!resolveRefineOption(bag, r.inputs[i], batch).ok) return false;
  }
  return true;
}

export function maxAffordableRefineBatch(bag: Bag, r: RefineRecipe, cap = 5): number {
  let maxB = cap;
  for (let i = 0; i < r.inputs.length; i++) {
    let bestForInp = 0;
    for (let j = 0; j < r.inputs[i].options.length; j++) {
      const o = r.inputs[i].options[j];
      const b = Math.floor(countOptionInBag(bag, o) / Math.max(1, o.qty));
      if (b > bestForInp) bestForInp = b;
    }
    if (bestForInp < maxB) maxB = bestForInp;
  }
  return Math.max(0, maxB);
}

export interface ConsumeRefineResult {
  ok: boolean;
  /** Sum of consumed fish star-units (`(star + 1)` -> 1/2/3/4 per fish) across the batch. */
  fishGradeUnits: number;
  fishCount: number;
}

export function consumeRefineInputsWithGrade(bag: Bag, r: RefineRecipe, batch = 1): ConsumeRefineResult {
  if (!canAffordRefine(bag, r, batch)) {
    return { ok: false, fishGradeUnits: 0, fishCount: 0 };
  }
  let fishGradeUnits = 0;
  let fishCount = 0;
  for (let i = 0; i < r.inputs.length; i++) {
    const res = resolveRefineOption(bag, r.inputs[i], batch);
    const o = res.opt;
    let rem = res.need;
    if (o.anyPool) {
      for (let k = 0; k < o.anyPool.length && rem > 0; k++) {
        const pid = o.anyPool[k];
        const take = Math.min(rem, bag.count(pid));
        if (take > 0) {
          const removed = bag.removeById(pid, take);
          rem -= removed;
          const ld = LOOT[pid];
          if (ld?.isFish) {
            const units = (ld.star ?? 0) + 1;
            fishGradeUnits += units * removed;
            fishCount += removed;
          }
        }
      }
    } else if (o.id) {
      bag.removeById(o.id, rem);
    }
  }
  return { ok: true, fishGradeUnits, fishCount };
}

export function consumeRefineInputs(bag: Bag, r: RefineRecipe, batch = 1): boolean {
  return consumeRefineInputsWithGrade(bag, r, batch).ok;
}

export function findRefineRecipeForOutput(outputId: string): RefineRecipe | undefined {
  return REFINE_RECIPES.find(r => r.outputId === outputId);
}

export interface RefineFinishResult {
  recipe: RefineRecipe;
  batch: number;
  perfect: boolean;
  quality: Quality;
  bonusQty: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  col: string;
  size: number;
}

export interface RefineMinigameController {
  start(recipe: RefineRecipe, batch: number): void;
  cancel(): void;
  isBusy(): boolean;
  tick(dt: number): void;
}

const W = 312;
const H = 132;

/** Confirmed Per-Material Refining Mini-Game (`whittle` 3 swipes, `knap` 3 rhythm taps, `bellows` hold-heat). */
export function createRefineMinigame(
  canvas: HTMLCanvasElement,
  onFinish: (res: RefineFinishResult) => void
): RefineMinigameController {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  let active = false;
  let recipe: RefineRecipe = REFINE_RECIPES[0];
  let batch = 1;
  let elapsed = 0;
  let swipeMistakes = 0;
  let knapMisses = 0;

  let pointerDown = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let swipeTracked = false;
  let flashText = "";
  let flashCol = "#ffe26b";
  let flashTimer = 0;
  const sparks: Spark[] = [];

  // Whittle: 3 quick directional grain swipes
  let swipeDone = 0;
  const SWIPE_TOTAL = 3;
  let swipeDir: 1 | -1 = 1;

  // Knap: 3 rhythmic shrinking-ring strikes
  let knapDone = 0;
  const KNAP_TOTAL = 3;
  let knapPerfects = 0;
  let knapPhase = 0;
  let knapRingDur = 1.05;
  let knapWait = 0;

  // Bellows: press & hold heat needle inside glowing orange melt zone
  let heat = 0.25;
  let bellowsProg = 0;
  let bellowsSlips = 0;
  let bellowsInZone = false;

  const iconCache = new Map<string, HTMLImageElement>();
  function getIconImg(url: string): HTMLImageElement | null {
    if (!url) return null;
    let img = iconCache.get(url);
    if (!img) {
      img = new Image();
      img.src = url;
      iconCache.set(url, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  function spawnSparks(x: number, y: number, col: string, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 38 + Math.random() * 92;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.24,
        col,
        size: 2 + Math.floor(Math.random() * 2.5),
      });
    }
  }

  function showFlash(txt: string, col: string) {
    flashText = txt;
    flashCol = col;
    flashTimer = 0.55;
  }

  function toCanvasCoords(e: PointerEvent): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return { x: W * 0.5, y: H * 0.5 };
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }

  function complete(perfect: boolean) {
    active = false;
    pointerDown = false;

    const quality: Quality = recipe.verb === "knap" ? qualityFromMarks(KNAP_TOTAL, knapPerfects, knapMisses) : recipe.verb === "whittle" ? (swipeMistakes === 0 && elapsed <= 4.4 ? 4 : swipeMistakes <= 1 && elapsed <= 5.5 ? 3 : swipeMistakes <= 2 && elapsed <= 7 ? 2 : 1) : bellowsSlips === 0 && elapsed <= 4.8 ? 4 : bellowsSlips < 0.35 && elapsed <= 5.5 ? 3 : bellowsSlips < 1 ? 2 : 1;
    const bonusQty = quality === 4 ? Math.max(1, batch) : 0;
    onFinish({ recipe, batch, perfect: quality === 4, quality, bonusQty });
  }

  function handleKnapTap() {
    if (knapWait > 0) return;
    const p = knapPhase;
    if (p >= 0.72 && p <= 1.12) {
      knapPerfects++;
      sfx.playCraftTap("perfect", "tip");
      showFlash("CRISP!", "#ffe26b");
      spawnSparks(W * 0.5, H * 0.52, "#ffe680", 16);
    } else if (p >= 0.45 && p <= 1.24) {
      sfx.playCraftTap("good", "tip");
      showFlash("GOOD", "#a6e887");
      spawnSparks(W * 0.5, H * 0.52, "#b8f29e", 10);
    } else {
      knapMisses++;
      sfx.playCraftTap("miss", "tip");
      showFlash("OFF-BEAT", "#ff9b78");
      spawnSparks(W * 0.5, H * 0.52, "#d88a68", 6);
    }
    knapDone++;
    if (knapDone >= KNAP_TOTAL) {
      complete(knapPerfects >= 2);
    } else {
      knapPhase = 0;
      knapWait = 0.16;
      knapRingDur = Math.max(0.84, 1.02 - knapDone * 0.08);
    }
  }

  canvas.addEventListener("pointerdown", e => {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = toCanvasCoords(e);
    pointerDown = true;
    dragStartX = pt.x;
    dragStartY = pt.y;
    swipeTracked = true;

    if (recipe.verb === "knap") {
      handleKnapTap();
    }
  });

  canvas.addEventListener("pointermove", e => {
    if (!active || !pointerDown || !swipeTracked) return;
    e.preventDefault();
    const pt = toCanvasCoords(e);
    const dx = pt.x - dragStartX;
    const dy = pt.y - dragStartY;

    if (recipe.verb === "whittle") {
      if (dx * swipeDir >= 54 && Math.abs(dy) < 68) {
        swipeTracked = false;
        swipeDone++;
        swipeDir = swipeDir === 1 ? -1 : 1;
        sfx.playCraftTap("perfect", "shaft");
        showFlash(swipeDone >= SWIPE_TOTAL ? "CLEAN!" : `${swipeDone} / ${SWIPE_TOTAL}`, "#ffe26b");
        spawnSparks(pt.x, pt.y, "#e6be78", 14);
        if (swipeDone >= SWIPE_TOTAL) {
          complete(elapsed <= 4.4);
        }
      }
    }
  });

  const endPtr = () => {
    if (active && recipe.verb === "whittle" && pointerDown && swipeTracked) swipeMistakes++;
    pointerDown = false;
    swipeTracked = false;
  };
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("pointerleave", endPtr);

  function drawBackdrop(tint: string) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 18; y < H; y += 26) ctx.fillRect(0, y, W, 2);
    ctx.strokeStyle = "#6b5a42";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  function drawSparksAndFlash() {
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      ctx.globalAlpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.fillStyle = s.col;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;
    if (flashTimer > 0 && flashText) {
      ctx.save();
      ctx.font = "900 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#000";
      ctx.fillText(flashText, W * 0.5 + 1, 25);
      ctx.fillStyle = flashCol;
      ctx.fillText(flashText, W * 0.5, 24);
      ctx.restore();
    }
  }

  function drawActive() {
    const outDef = LOOT[recipe.outputId];
    const iconImg = getIconImg(outDef?.icon ?? "");

    if (recipe.verb === "whittle") {
      drawBackdrop("#2a1e13");
      ctx.fillStyle = "#5c3f25";
      ctx.fillRect(42, 46, W - 84, 38);
      ctx.fillStyle = "#7a5432";
      ctx.fillRect(44, 49, W - 88, 8);
      ctx.strokeStyle = "#c49a5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 46, W - 84, 38);
      if (iconImg) ctx.drawImage(iconImg, 10, 49, 28, 28);

      const tAnim = (elapsed * 1.6) % 1;
      const ax = swipeDir === 1 ? 62 + tAnim * (W - 134) : W - 62 - tAnim * (W - 134);
      ctx.fillStyle = "rgba(255,228,122,0.28)";
      ctx.fillRect(Math.round(ax) - 18, 56, 36, 18);
      ctx.fillStyle = "#ffe88a";
      ctx.font = "900 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(swipeDir === 1 ? "SWIPE  ➔" : "⬅  SWIPE", W * 0.5, 71);

      for (let i = 0; i < SWIPE_TOTAL; i++) {
        ctx.fillStyle = i < swipeDone ? "#9ef28d" : "#3b2c1d";
        ctx.fillRect(W * 0.5 - 40 + i * 28, 98, 22, 10);
        ctx.strokeStyle = "#a88754";
        ctx.lineWidth = 1;
        ctx.strokeRect(W * 0.5 - 40 + i * 28 + 0.5, 98.5, 21, 9);
      }
      ctx.fillStyle = "#f0dfb9";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.fillText(`${recipe.verbLabel.toUpperCase()}  (${swipeDone}/${SWIPE_TOTAL})`, W * 0.5, 26);
    } else if (recipe.verb === "knap") {
      drawBackdrop("#22212a");
      const cx = W * 0.5;
      const cy = 66;
      ctx.fillStyle = "#3f3e48";
      ctx.fillRect(cx - 56, cy + 12, 112, 18);
      ctx.fillStyle = "#5b5968";
      ctx.fillRect(cx - 46, cy + 8, 92, 9);
      if (iconImg) ctx.drawImage(iconImg, cx - 18, cy - 18, 36, 36);

      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.strokeStyle = "#ffe26b";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      if (knapWait <= 0) {
        const sc = Math.max(0.75, 2.25 - knapPhase * 1.25);
        ctx.beginPath();
        ctx.arc(cx, cy, 26 * sc, 0, Math.PI * 2);
        ctx.strokeStyle = knapPhase >= 0.72 ? "#9ef28d" : "#ffffff";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (let i = 0; i < KNAP_TOTAL; i++) {
        ctx.fillStyle = i < knapDone ? "#ffe26b" : "#3a3844";
        ctx.fillRect(W * 0.5 - 40 + i * 28, 108, 22, 9);
      }
      ctx.fillStyle = "#f2e5c6";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`TAP ON GOLD RING  (${knapDone}/${KNAP_TOTAL})`, cx, 20);
    } else {
      drawBackdrop("#261510");
      if (iconImg) ctx.drawImage(iconImg, 14, 46, 36, 36);
      const bx = 64;
      const by = 36;
      const bw = 224;
      const bh = 28;
      ctx.fillStyle = "#140b08";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = "rgba(255,148,48,0.44)";
      ctx.fillRect(bx + Math.round(bw * 0.5), by + 1, Math.round(bw * 0.32), bh - 2);
      ctx.strokeStyle = "#ffae42";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + Math.round(bw * 0.5) + 0.5, by + 1.5, Math.round(bw * 0.32) - 1, bh - 3);
      const fillW = Math.round(bw * Math.max(0, Math.min(1, heat)));
      ctx.fillStyle = bellowsInZone ? "#ffcf54" : heat > 0.82 ? "#ff5b3a" : "#c7672e";
      ctx.fillRect(bx + 2, by + 6, Math.max(2, fillW - 4), bh - 12);
      const nx = bx + Math.round(bw * heat);
      ctx.fillStyle = "#fff";
      ctx.fillRect(nx - 2, by - 4, 4, bh + 8);
      ctx.strokeStyle = "#7a533c";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

      ctx.fillStyle = "#18100d";
      ctx.fillRect(bx, 78, bw, 16);
      ctx.fillStyle = "#84e874";
      ctx.fillRect(bx + 2, 80, Math.round((bw - 4) * Math.min(1, bellowsProg)), 12);
      ctx.strokeStyle = "#5c4a38";
      ctx.strokeRect(bx + 0.5, 78.5, bw - 1, 15);

      ctx.fillStyle = "#ffdfb0";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        pointerDown ? "KEEP HEAT IN ORANGE ZONE" : "HOLD ANYWHERE TO PUMP BELLOWS",
        W * 0.5 + 14,
        116
      );
    }

    drawSparksAndFlash();
  }

  return {
    start(r: RefineRecipe, b: number) {
      recipe = r;
      batch = Math.max(1, b);
      active = true;
      elapsed = 0;
      swipeMistakes = 0; knapMisses = 0;
      pointerDown = false;
      swipeTracked = false;
      flashTimer = 0;
      flashText = "";
      sparks.length = 0;

      swipeDone = 0;
      swipeDir = 1;

      knapDone = 0;
      knapPerfects = 0;
      knapPhase = 0.08;
      knapRingDur = 1.05;
      knapWait = 0;

      heat = 0.25;
      bellowsProg = 0;
      bellowsSlips = 0;
      bellowsInZone = false;
      drawActive();
    },

    cancel() {
      active = false;
      pointerDown = false;
      sparks.length = 0;
    },

    isBusy() {
      return active;
    },

    tick(dt: number) {
      if (!active || dt <= 0) return;
      elapsed += dt;
      if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 170 * dt;
      }

      if (recipe.verb === "knap") {
        if (knapWait > 0) {
          knapWait = Math.max(0, knapWait - dt);
        } else {
          knapPhase += dt / knapRingDur;
          if (knapPhase > 1.26) {
            knapMisses++;
            sfx.playCraftTap("miss", "tip");
            showFlash("TOO LATE", "#ff9b78");
            knapDone++;
            if (knapDone >= KNAP_TOTAL) {
              complete(knapPerfects >= 2);
              return;
            }
            knapPhase = 0;
            knapWait = 0.16;
          }
        }
      } else if (recipe.verb === "bellows") {
        const accel = pointerDown ? 0.62 : -0.46;
        heat = Math.max(0.04, Math.min(0.98, heat + accel * dt));
        bellowsInZone = heat >= 0.5 && heat <= 0.82;
        if (bellowsInZone) {
          bellowsProg += dt / 1.55;
          if (Math.random() < dt * 20) spawnSparks(64 + 224 * heat, 48, "#ffcf54", 2);
        } else if (heat > 0.86) {
          bellowsSlips += dt;
        }
        if (bellowsProg >= 1) {
          sfx.playCraftTap("perfect", "tip");
          complete(bellowsSlips < 0.35 && elapsed <= 4.8);
          return;
        }
      }

      drawActive();
    },
  };
}
