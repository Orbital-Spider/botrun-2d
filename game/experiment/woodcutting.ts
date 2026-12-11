import { sfx } from "./audio";
import { STRINGS } from "./data/strings";
import { ITEMS, type EquippedMap } from "./equipment";
import type { HarvestNodeView } from "./world";

export type ChopQuality = "clean" | "good";

interface WoodChip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ChopPopText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface SlashPoint {
  x: number;
  y: number;
}

interface CutPathSpec {
  angleDeg: number;
  offsetY: number;
}

interface SampledPathPoint {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

const CHOP_CSS = `
#chop-pop{
  position:absolute;left:50%;bottom:var(--hud-bottom);transform:translateX(-50%);z-index:24;
  width:min(318px,calc(100% - 12px));background:rgba(0,0,0,0.74);
  border:1.5px solid #6b5a42;border-radius:6px;box-shadow:0 6px 20px #000a;
  padding:5px 6px;display:flex;flex-direction:column;gap:4px;color:#f5efe0;
}
#chop-pop[hidden]{display:none}
.chop-axe-pill{
  display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;
  background:rgba(58,42,10,0.88);border:1px solid #e0b854;color:#ffe68a;
  font:800 8.5px/1.1 system-ui;letter-spacing:.25px;white-space:nowrap;
}
.chop-axe-pill[hidden]{display:none}
#chop-status{
  flex:1;min-width:0;text-align:right;padding-right:3px;
  font:700 10px/1.15 system-ui;color:#dfd0b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
#chop-status.clean{color:#ffe46b;font-weight:800}
#chop-status.good{color:#9ef28d;font-weight:800}
#chop-status.miss{color:#f09386;font-weight:700}
.chop-stage-wrap{
  position:relative;height:126px;border-radius:5px;overflow:hidden;border:1.5px solid #594a38;
  background:#141b13;box-shadow:inset 0 2px 8px #000b;touch-action:none;
}
.chop-canvas{
  position:relative;display:block;width:100%;height:100%;image-rendering:pixelated;touch-action:none;cursor:crosshair;
}
.chop-foot{
  display:flex;align-items:center;justify-content:space-between;gap:7px;padding:1px 2px 0;
}
.chop-pips{display:flex;flex:1;align-items:center;gap:3px;min-width:0}
.chop-pip{
  flex:1 1 0;height:9px;max-width:26px;border-radius:2.5px;background:rgba(0,0,0,0.72);border:1px solid #594a38;
  transition:background .12s ease,border-color .12s ease,transform .12s ease;
}
.chop-pip.done{background:#7fd858;border-color:#b8f798}
.chop-pip.clean{background:#f7c948;border-color:#fff0a3;box-shadow:0 0 6px rgba(247,201,72,0.55)}
.chop-count{
  font:800 10px/1 system-ui;color:#dfd2b5;letter-spacing:.2px;white-space:nowrap;min-width:34px;text-align:right;
}
`;

export interface WoodcuttingUI {
  readonly el: HTMLElement;
  openForTree(node: HarvestNodeView, heroX: number): void;
  close(): void;
  isOpen(): boolean;
  isSwiping(): boolean;
  activeTreeRef(): { chunkId: number; localNodeIdx: number } | null;
  tick(dt: number): void;
}

function getEquippedAxeStar(equipped: EquippedMap): number | null {
  let best: number | null = null;
  for (const id of [equipped.weapon1, equipped.weapon2]) {
    if (id && id.startsWith("weapon-axe-") && ITEMS[id]) {
      const st = ITEMS[id].star;
      if (best === null || st > best) best = st;
    }
  }
  return best;
}

export function createWoodcuttingUI(opts: {
  host: HTMLElement;
  getEquipped: () => EquippedMap;
  getBestAxeStar?: () => number | null;
  isNodeAlive: (ref: { chunkId: number; localNodeIdx: number }) => boolean;
  onLayout: () => void;
  onSwing: (node: HarvestNodeView, quality: ChopQuality) => void;
  onFelled: (
    node: HarvestNodeView,
    fallDir: number,
    firewoodQty: number,
    scrapsQty: number
  ) => void;
}): WoodcuttingUI {
  if (!document.getElementById("chop-styles")) {
    const style = document.createElement("style");
    style.id = "chop-styles";
    style.textContent = CHOP_CSS;
    document.head.appendChild(style);
  }

  const el = document.createElement("div");
  el.id = "chop-pop";
  el.hidden = true;
  el.addEventListener("pointerdown", e => e.stopPropagation());
  el.innerHTML = `
    <div class="cook-head">
      <span class="fire-head-title">
        <img class="camp-ico-md" src="./equipment/icons/weapon-axe.png" alt="">
        <b>CHOP</b>
        <span class="chop-axe-pill" data-axe-pill hidden>AXE +BONUS</span>
      </span>
      <div id="chop-status">${STRINGS.gather.chopPrompt}</div>
      <button class="cook-close" type="button" aria-label="Close woodcutting">×</button>
    </div>
    <div class="chop-stage-wrap">
      <canvas class="chop-canvas" width="296" height="126"></canvas>
    </div>
    <div class="chop-foot">
      <div class="chop-pips" data-chop-pips></div>
      <span class="chop-count" data-chop-count>0/12</span>
    </div>
  `;
  opts.host.appendChild(el);

  const axePillEl = el.querySelector<HTMLElement>("[data-axe-pill]")!;
  const statusEl = el.querySelector<HTMLElement>("#chop-status")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".cook-close")!;
  const canvasEl = el.querySelector<HTMLCanvasElement>(".chop-canvas")!;
  const ctx = canvasEl.getContext("2d")!;
  const pipsEl = el.querySelector<HTMLElement>("[data-chop-pips]")!;
  const countEl = el.querySelector<HTMLElement>("[data-chop-count]")!;

  let activeNode: HarvestNodeView | null = null;
  let notchSide: 1 | -1 = -1; // -1 = left side of trunk, +1 = right side
  let barsNeeded = 12;
  let barsDone = 0;
  let cleanBars = 0;
  let cleanStreak = 0;
  let stepIndex = 0;
  let trunkWidthPx = 88;
  let baseWoodYield = 4;
  let baseScrapYield = 2;
  let barQualities: ChopQuality[] = [];
  let cutSchedule: CutPathSpec[] = [];
  let animTime = 0;
  let shakeTime = 0;
  let flashAlpha = 0;
  let closingAt = 0;
  let swipingId: number | null = null;
  let trail: SlashPoint[] = [];
  let fadedTrail: { pts: SlashPoint[]; alpha: number; color: string } | null = null;
  let cachedCanvasRect: DOMRect | null = null;
  const staticBgCanvas = document.createElement("canvas");
  staticBgCanvas.width = canvasEl.width;
  staticBgCanvas.height = canvasEl.height;
  const staticBgCtx = staticBgCanvas.getContext("2d")!;
  const chips: WoodChip[] = [];
  const popTexts: ChopPopText[] = [];

  function bakeStaticBackdrop() {
    const W = staticBgCanvas.width;
    const H = staticBgCanvas.height;
    staticBgCtx.imageSmoothingEnabled = false;
    staticBgCtx.clearRect(0, 0, W, H);
    const bg = staticBgCtx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#111912");
    bg.addColorStop(1, "#1c2618");
    staticBgCtx.fillStyle = bg;
    staticBgCtx.fillRect(0, 0, W, H);
    staticBgCtx.fillStyle = "#172216";
    for (let i = 0; i < 9; i++) {
      const fx = (i * 37) % W;
      const fy = 8 + ((i * 19) % 30);
      staticBgCtx.fillRect(fx, fy, 26, 14);
    }
    if (!activeNode) return;
    const tw = trunkWidthPx;
    const tx = Math.round((W - tw) / 2);
    const shape = activeNode.treeShape;
    const barkDark = shape === "birch" ? "#6d665a" : shape === "pine" ? "#3b2113" : "#3a291a";
    const barkMid = shape === "birch" ? "#c5bdb0" : shape === "pine" ? "#5c3520" : "#5e442c";
    const barkLight = shape === "birch" ? "#e4ddd0" : shape === "pine" ? "#78482d" : "#7c5c3e";
    staticBgCtx.fillStyle = barkDark;
    staticBgCtx.fillRect(tx - 2, 0, tw + 4, H);
    staticBgCtx.fillStyle = barkMid;
    staticBgCtx.fillRect(tx + 2, 0, tw - 4, H);
    staticBgCtx.fillStyle = barkLight;
    const lightX = notchSide < 0 ? tx + 6 : tx + tw - 22;
    staticBgCtx.fillRect(lightX, 0, 16, H);
    if (shape === "birch") {
      staticBgCtx.fillStyle = "#2c2823";
      for (let y = 8; y < H; y += 16) {
        const lx = tx + 6 + ((y * 7) % Math.max(12, tw - 26));
        staticBgCtx.fillRect(lx, y, 14 + (y % 8), 3);
      }
    } else {
      staticBgCtx.fillStyle = barkDark;
      for (let rx = tx + 10; rx < tx + tw - 8; rx += 13) {
        for (let ry = (rx * 3) % 14; ry < H; ry += 22) {
          staticBgCtx.fillRect(rx, ry, 3, 13);
        }
      }
    }
  }

  closeBtn.onclick = () => {
    sfx.play("ui_click", 0.7);
    close();
  };

  function getTreeTierSpec(node: HarvestNodeView) {
    const effSize = node.size * ((node.sx + node.sy) * 0.5);
    if (node.treeShape === "birch" || effSize < 166) {
      return { bars: 8, trunkW: 74, baseWood: 2, baseScraps: 1 };
    }
    if (effSize >= 224) {
      return { bars: 18, trunkW: 108, baseWood: 6, baseScraps: 3 };
    }
    return { bars: 12, trunkW: 90, baseWood: 4, baseScraps: 2 };
  }

  function buildCutSchedule(side: 1 | -1): CutPathSpec[] {
    const s = side < 0 ? 1 : -1;
    return [
      { angleDeg: 26 * s, offsetY: -7 },
      { angleDeg: -18 * s, offsetY: 6 },
      { angleDeg: 5 * s, offsetY: 0 },
      { angleDeg: 32 * s, offsetY: -9 },
      { angleDeg: -25 * s, offsetY: 8 },
      { angleDeg: 16 * s, offsetY: -3 },
      { angleDeg: -12 * s, offsetY: 5 },
      { angleDeg: 22 * s, offsetY: -5 },
    ];
  }

  function resolveAxeStar(): number | null {
    return opts.getBestAxeStar ? opts.getBestAxeStar() : getEquippedAxeStar(opts.getEquipped());
  }

  function syncPipsAndPreview() {
    const axeStar = resolveAxeStar();
    axePillEl.hidden = axeStar === null;
    if (axeStar !== null) {
      axePillEl.textContent = axeStar > 0 ? `${axeStar}★ AXE +BONUS` : "AXE";
    }
    countEl.textContent = `${Math.min(barsDone, barsNeeded)}/${barsNeeded}`;

    pipsEl.replaceChildren();
    for (let i = 0; i < barsNeeded; i++) {
      const pip = document.createElement("span");
      const q = barQualities[i];
      pip.className = `chop-pip${q === "clean" ? " done clean" : q ? " done" : ""}`;
      pipsEl.appendChild(pip);
    }
  }

  function openForTree(node: HarvestNodeView, heroX: number) {
    activeNode = node;
    notchSide = heroX <= node.x ? -1 : 1;
    const tier = getTreeTierSpec(node);
    barsNeeded = tier.bars;
    trunkWidthPx = tier.trunkW;
    baseWoodYield = tier.baseWood;
    baseScrapYield = tier.baseScraps;
    barsDone = 0;
    cleanBars = 0;
    cleanStreak = 0;
    stepIndex = 0;
    barQualities = [];
    cutSchedule = buildCutSchedule(notchSide);
    animTime = 0;
    shakeTime = 0;
    flashAlpha = 0;
    closingAt = 0;
    swipingId = null;
    trail = [];
    fadedTrail = null;
    chips.length = 0;
    popTexts.length = 0;

    statusEl.className = "";
    statusEl.textContent = STRINGS.gather.chopPrompt;
    bakeStaticBackdrop();
    syncPipsAndPreview();
    el.hidden = false;
    opts.onLayout();
    drawStage();
  }

  function close() {
    activeNode = null;
    swipingId = null;
    trail = [];
    closingAt = 0;
    popTexts.length = 0;
    if (!el.hidden) {
      el.hidden = true;
      opts.onLayout();
    }
  }

  function getNotchCenter(): { x: number; y: number; trunkW: number; trunkX: number } {
    const W = canvasEl.width;
    const H = canvasEl.height;
    const trunkW = trunkWidthPx;
    const trunkX = Math.round((W - trunkW) / 2);
    const depthFrac = Math.min(0.76, 0.14 + (barsDone / Math.max(1, barsNeeded)) * 0.6);
    const tipInset = Math.round(trunkW * depthFrac);
    const x = notchSide < 0 ? trunkX + tipInset * 0.65 : trunkX + trunkW - tipInset * 0.65;
    const y = Math.round(H * 0.52);
    return { x, y, trunkW, trunkX };
  }

  function sampleActiveCutPath(shakeX = 0): SampledPathPoint[] {
    const notch = getNotchCenter();
    const spec = cutSchedule[stepIndex % Math.max(1, cutSchedule.length)] ?? {
      angleDeg: 22,
      offsetY: 0,
    };
    const rad = (spec.angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const nx = -uy;
    const ny = ux;
    const cx = notch.x + shakeX;
    const cy = notch.y + spec.offsetY;
    const halfLen = 46;
    const steps = 16;
    const out: SampledPathPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const along = ((i / steps) * 2 - 1) * halfLen;
      out.push({
        x: cx + ux * along,
        y: cy + uy * along,
        tx: ux,
        ty: uy,
        nx,
        ny,
      });
    }
    return out;
  }

  function resamplePolyline(pts: SlashPoint[], stepPx = 4): { samples: SlashPoint[]; arcLen: number; chordLen: number } {
    if (pts.length === 0) return { samples: [], arcLen: 0, chordLen: 0 };
    const samples: SlashPoint[] = [{ x: pts[0].x, y: pts[0].y }];
    let arcLen = 0;
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (seg < 0.5) continue;
      arcLen += seg;
      let d = stepPx - carry;
      while (d <= seg) {
        const u = d / seg;
        samples.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
        d += stepPx;
      }
      carry = seg - (d - stepPx);
    }
    const last = pts[pts.length - 1];
    const tail = samples[samples.length - 1];
    if (Math.hypot(last.x - tail.x, last.y - tail.y) > 0.8) {
      samples.push({ x: last.x, y: last.y });
    }
    const chordLen = Math.hypot(last.x - pts[0].x, last.y - pts[0].y);
    return { samples, arcLen, chordLen };
  }

  function spawnPopText(x: number, y: number, text: string, color: string) {
    popTexts.push({ x, y, vy: -34, text, color, life: 0, maxLife: 0.58 });
  }

  function spawnWoodChips(cx: number, cy: number, dirX: number, dirY: number, quality: ChopQuality) {
    const palette =
      activeNode?.treeShape === "birch"
        ? ["#e8e0cf", "#d9a25f", "#b87e3d", "#ffe380"]
        : ["#c98c49", "#e0ab68", "#754829", "#ffe380"];
    const count = quality === "clean" ? 16 : 10;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.5;
      const spd = 65 + Math.random() * 115;
      chips.push({
        x: cx + (Math.random() - 0.5) * 12,
        y: cy + (Math.random() - 0.5) * 10,
        vx: dirX * spd + Math.cos(spread * Math.PI) * 45,
        vy: dirY * spd * 0.5 - 38 - Math.random() * 55,
        size: quality === "clean" && i % 3 === 0 ? 4 : 3,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 0.34 + Math.random() * 0.22,
      });
    }
  }

  function evaluateSwipe(pts: SlashPoint[]) {
    if (!activeNode || closingAt > 0 || pts.length < 2) return;
    const { samples, arcLen, chordLen } = resamplePolyline(pts, 4);
    const pathPts = sampleActiveCutPath(0);
    const midPath = pathPts[Math.floor(pathPts.length / 2)];
    const detourRatio = arcLen / Math.max(1, chordLen);

    const failSwipe = () => {
      cleanStreak = 0;
      statusEl.className = "miss";
      statusEl.textContent = STRINGS.gather.chopMiss;
      fadedTrail = { pts: [...pts], alpha: 0.78, color: "#c9766b" };
      const mx = pts[Math.floor(pts.length / 2)].x;
      const my = pts[Math.floor(pts.length / 2)].y;
      spawnPopText(mx, my - 4, "MISS", "#f29b90");
      sfx.playWoodChop("miss", 0);
    };

    if (arcLen < 34 || chordLen < 28 || detourRatio > 1.52 || arcLen > 210 || samples.length < 3) {
      failSwipe();
      return;
    }

    // 1) Coverage & target-to-stroke RMS error across the full cut path
    let targetDistSqSum = 0;
    let tightHits = 0;
    let looseHits = 0;
    let angleErrSum = 0;
    let angleSamples = 0;

    for (let j = 0; j < pathPts.length; j++) {
      const qp = pathPts[j];
      let bestD = Infinity;
      let bestSegIdx = 0;
      for (let i = 0; i < samples.length; i++) {
        const d = Math.hypot(samples[i].x - qp.x, samples[i].y - qp.y);
        if (d < bestD) {
          bestD = d;
          bestSegIdx = i;
        }
      }
      targetDistSqSum += bestD * bestD;
      if (bestD <= 9.5) tightHits++;
      if (bestD <= 17.5) looseHits++;

      if (bestD <= 20) {
        const i0 = Math.max(0, bestSegIdx - 1);
        const i1 = Math.min(samples.length - 1, bestSegIdx + 1);
        const sdx = samples[i1].x - samples[i0].x;
        const sdy = samples[i1].y - samples[i0].y;
        const slen = Math.hypot(sdx, sdy);
        if (slen > 0.5) {
          // Axial dot product (|cos theta|) so tracing along the path in either direction scores identically
          const axialCos = Math.min(1, Math.abs((sdx / slen) * qp.tx + (sdy / slen) * qp.ty));
          angleErrSum += (Math.acos(axialCos) * 180) / Math.PI;
          angleSamples++;
        }
      }
    }

    // 2) Lateral perpendicular off-track RMS of the user's stroke (rejects swipes offset elsewhere on trunk while forgiving natural follow-through along the line)
    let perpSqSum = 0;
    for (let i = 0; i < samples.length; i++) {
      const sp = samples[i];
      let bestDist = Infinity;
      let bestPerp = Infinity;
      for (let j = 0; j < pathPts.length; j++) {
        const qp = pathPts[j];
        const d = Math.hypot(sp.x - qp.x, sp.y - qp.y);
        if (d < bestDist) {
          bestDist = d;
          bestPerp = Math.abs((sp.x - qp.x) * qp.nx + (sp.y - qp.y) * qp.ny);
        }
      }
      perpSqSum += bestPerp * bestPerp;
    }

    const targetRms = Math.sqrt(targetDistSqSum / pathPts.length);
    const userPerpRms = Math.sqrt(perpSqSum / samples.length);
    const tightCov = tightHits / pathPts.length;
    const looseCov = looseHits / pathPts.length;
    const avgAngleErr = angleSamples > 0 ? angleErrSum / angleSamples : 90;

    if (looseCov < 0.48 || userPerpRms > 16.5 || avgAngleErr > 29) {
      failSwipe();
      return;
    }

    const isClean =
      userPerpRms <= 8.2 &&
      targetRms <= 10.5 &&
      avgAngleErr <= 13.5 &&
      tightCov >= 0.58 &&
      detourRatio <= 1.24;

    const quality: ChopQuality = isClean ? "clean" : "good";
    const gainedBars = isClean ? 2 : 1;
    if (isClean) {
      sfx.playWoodChop("clean", cleanStreak);
      cleanStreak++;
    } else {
      cleanStreak = 0;
      sfx.playWoodChop("good", 0);
    }

    const actualGain = Math.min(gainedBars, Math.max(0, barsNeeded - barsDone));
    for (let b = 0; b < actualGain; b++) {
      barQualities.push(quality);
    }
    barsDone += actualGain;
    if (isClean) cleanBars += actualGain;
    stepIndex++;

    const dx = pts[pts.length - 1].x - pts[0].x;
    const dy = pts[pts.length - 1].y - pts[0].y;
    const len = Math.max(1, Math.hypot(dx, dy));

    shakeTime = isClean ? 0.24 : 0.14;
    flashAlpha = isClean ? 0.9 : 0.45;
    const slashCol = isClean ? "#ffe678" : "#9ef28d";
    fadedTrail = { pts: [...pts], alpha: 1, color: slashCol };
    spawnWoodChips(midPath.x, midPath.y, dx / len, dy / len, quality);
    spawnPopText(
      midPath.x,
      midPath.y - 8,
      isClean ? `+${gainedBars} CLEAN!` : "+1",
      isClean ? "#ffe875" : "#a8f596"
    );

    opts.onSwing(activeNode, quality);
    syncPipsAndPreview();

    if (barsDone >= barsNeeded) {
      const axeStar = resolveAxeStar();
      const cleanRatio = cleanBars / Math.max(1, barsNeeded);
      let wood = baseWoodYield;
      let scraps = baseScrapYield;
      if (cleanRatio >= 0.5) wood += 1;
      if (cleanRatio >= 0.85) {
        wood += 1;
        scraps += 1;
      }
      if (axeStar !== null) {
        wood += 1 + (axeStar >= 2 ? 1 : 0);
        scraps += 1 + (axeStar >= 2 ? 1 : 0);
      }

      const felledNode = activeNode;
      const fallDir = dx !== 0 ? (dx > 0 ? 1 : -1) : -notchSide;
      close();
      opts.onFelled(felledNode, fallDir, wood, scraps);
    } else {
      statusEl.className = isClean ? "clean" : "good";
      statusEl.textContent = isClean
        ? `CLEAN CUT! +2 (${barsDone}/${barsNeeded})`
        : `Good chop +1 (${barsDone}/${barsNeeded})`;
    }
  }

  function toCanvasPt(ev: PointerEvent): SlashPoint {
    const r = cachedCanvasRect ?? canvasEl.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / Math.max(1, r.width)) * canvasEl.width,
      y: ((ev.clientY - r.top) / Math.max(1, r.height)) * canvasEl.height,
    };
  }

  canvasEl.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!activeNode || closingAt > 0) return;
    e.preventDefault();
    e.stopPropagation();
    swipingId = e.pointerId;
    cachedCanvasRect = canvasEl.getBoundingClientRect();
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    trail = [toCanvasPt(e)];
  });

  canvasEl.addEventListener("pointermove", e => {
    if (e.pointerId !== swipingId) return;
    e.preventDefault();
    const pt = toCanvasPt(e);
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
      if (trail.length < 96) trail.push(pt);
    }
  });

  const endSwipe = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== swipingId) return;
    swipingId = null;
    cachedCanvasRect = null;
    try {
      if (canvasEl.hasPointerCapture(e.pointerId)) canvasEl.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures
    }
    const pts = trail;
    trail = [];
    if (!cancelled) evaluateSwipe(pts);
  };
  canvasEl.addEventListener("pointerup", e => endSwipe(e, false));
  canvasEl.addEventListener("pointercancel", e => endSwipe(e, true));

  function drawStage() {
    const W = canvasEl.width;
    const H = canvasEl.height;
    ctx.imageSmoothingEnabled = false;
    if (!activeNode) {
      ctx.clearRect(0, 0, W, H);
      return;
    }
    const notch = getNotchCenter();
    const shakeX = shakeTime > 0 ? Math.round(Math.sin(animTime * 68) * (shakeTime * 22)) : 0;
    const tx = notch.trunkX + shakeX;
    const tw = notch.trunkW;

    if (shakeX !== 0) {
      ctx.fillStyle = "#151e15";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(staticBgCanvas, shakeX, 0);

    // Carve progressive V-notch wedge into the trunk side
    const cutFrac = barsDone / Math.max(1, barsNeeded);
    const activeNotchDepth = Math.round(tw * (0.1 + cutFrac * 0.76));
    const activeNotchHalfH = Math.round(7 + cutFrac * 21);
    const ny = notch.y;
    const edgeX = notchSide < 0 ? tx - 3 : tx + tw + 3;
    const tipX = notchSide < 0 ? tx + activeNotchDepth : tx + tw - activeNotchDepth;

    // Exposed warm amber heartwood inside the notch, then dark background void at outer mouth
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(edgeX, ny - activeNotchHalfH);
    ctx.lineTo(tipX, ny);
    ctx.lineTo(edgeX, ny + activeNotchHalfH);
    ctx.closePath();
    ctx.fillStyle = "#141b13";
    ctx.fill();

    // Inner heartwood bevel rings
    ctx.strokeStyle = "#d99e57";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(edgeX, ny - activeNotchHalfH + 1);
    ctx.lineTo(tipX, ny);
    ctx.lineTo(edgeX, ny + activeNotchHalfH - 1);
    ctx.stroke();

    ctx.strokeStyle = "#915b26";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tipX + (notchSide < 0 ? 3 : -3), ny - 3);
    ctx.lineTo(tipX, ny);
    ctx.lineTo(tipX + (notchSide < 0 ? 3 : -3), ny + 3);
    ctx.stroke();
    ctx.restore();

    if (flashAlpha > 0.02) {
      ctx.fillStyle = `rgba(255, 244, 180, ${flashAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tipX, ny, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing shaped cut path across the V-notch when more chop bars remain
    if (closingAt <= 0 && barsDone < barsNeeded) {
      const pathPts = sampleActiveCutPath(shakeX);
      const pulse = 0.65 + 0.35 * Math.sin(animTime * 7.5);
      const traceCurve = () => {
        ctx.beginPath();
        ctx.moveTo(pathPts[0].x, pathPts[0].y);
        for (let i = 1; i < pathPts.length; i++) {
          ctx.lineTo(pathPts[i].x, pathPts[i].y);
        }
      };

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // Precision sweet-spot corridor (~16px wide)
      ctx.strokeStyle = `rgba(255, 176, 52, ${(0.24 * pulse).toFixed(2)})`;
      ctx.lineWidth = 15;
      traceCurve();
      ctx.stroke();

      // Animated golden centerline path
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -animTime * 36;
      ctx.strokeStyle = `rgba(255, 238, 136, ${(0.94 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      traceCurve();
      ctx.stroke();
      ctx.setLineDash([]);

      // Start & end anchor dots on the cut line
      const firstPt = pathPts[0];
      const lastPt = pathPts[pathPts.length - 1];
      ctx.fillStyle = `rgba(255, 236, 130, ${(0.82 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(firstPt.x, firstPt.y, 3, 0, Math.PI * 2);
      ctx.arc(lastPt.x, lastPt.y, 3, 0, Math.PI * 2);
      ctx.fill();

      // Sliding directional chevron following the exact curved/angled path
      const rawU = (animTime * 1.35) % 1;
      const u = notchSide < 0 ? rawU : 1 - rawU;
      const fIdx = u * (pathPts.length - 1);
      const i0 = Math.max(0, Math.min(pathPts.length - 2, Math.floor(fIdx)));
      const frac = fIdx - i0;
      const pA = pathPts[i0];
      const pB = pathPts[i0 + 1];
      const ax = pA.x + (pB.x - pA.x) * frac;
      const ay = pA.y + (pB.y - pA.y) * frac;
      const dirSign = notchSide < 0 ? 1 : -1;
      const headAng = Math.atan2(pA.ty * dirSign, pA.tx * dirSign);

      ctx.strokeStyle = `rgba(255, 250, 200, ${(0.96 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ax - Math.cos(headAng - 0.65) * 7.5, ay - Math.sin(headAng - 0.65) * 7.5);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ax - Math.cos(headAng + 0.65) * 7.5, ay - Math.sin(headAng + 0.65) * 7.5);
      ctx.stroke();
      ctx.restore();
    }

    // Fading previous slash trail
    if (fadedTrail && fadedTrail.alpha > 0.02 && fadedTrail.pts.length >= 2) {
      ctx.save();
      ctx.strokeStyle = fadedTrail.color;
      ctx.globalAlpha = fadedTrail.alpha;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(fadedTrail.pts[0].x, fadedTrail.pts[0].y);
      for (let i = 1; i < fadedTrail.pts.length; i++) {
        ctx.lineTo(fadedTrail.pts[i].x, fadedTrail.pts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Live active thumb swipe trail (dual-stroke glow avoids slow CPU Canvas2D shadowBlur)
    if (trail.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.strokeStyle = "rgba(255, 210, 74, 0.34)";
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = "#fff5bd";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    // Flying bark & heartwood chips
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i];
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(Math.round(c.x), Math.round(c.y), c.size, c.size);
    }
    // Floating +2 CLEAN! / +1 / MISS popups right over the notch
    if (popTexts.length > 0) {
      ctx.save();
      ctx.font = "900 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < popTexts.length; i++) {
        const pt = popTexts[i];
        const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#0f0d09";
        ctx.strokeText(pt.text, Math.round(pt.x), Math.round(pt.y));
        ctx.fillStyle = pt.color;
        ctx.fillText(pt.text, Math.round(pt.x), Math.round(pt.y));
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function tick(dt: number) {
    if (el.hidden || !activeNode) return;
    if (closingAt <= 0 && !opts.isNodeAlive(activeNode.ref)) {
      close();
      return;
    }
    animTime += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 3.4);
    if (fadedTrail) {
      fadedTrail.alpha = Math.max(0, fadedTrail.alpha - dt * 2.8);
      if (fadedTrail.alpha <= 0.02) fadedTrail = null;
    }
    for (let i = chips.length - 1; i >= 0; i--) {
      const c = chips[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        chips.splice(i, 1);
      } else {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 260 * dt;
      }
    }
    for (let i = popTexts.length - 1; i >= 0; i--) {
      const pt = popTexts[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        popTexts.splice(i, 1);
      } else {
        pt.y += pt.vy * dt;
        pt.vy *= 0.94;
      }
    }
    if (closingAt > 0 && animTime >= closingAt) {
      close();
      return;
    }
    drawStage();
  }

  return {
    el,
    openForTree,
    close,
    isOpen: () => !el.hidden,
    isSwiping: () => swipingId !== null,
    activeTreeRef: () => (activeNode ? activeNode.ref : null),
    tick,
  };
}
