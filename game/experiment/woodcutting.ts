import { sfx } from "./audio";
import { STRINGS } from "./data/strings";
import { getAxeWoodcuttingTier, type EquippedMap } from "./equipment";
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
#chop-status.clean{color:#5bf775;font-weight:800}
#chop-status.good{color:#f5f7fa;font-weight:800}
#chop-status.hold{color:#ffe68a;font-weight:800}
#chop-status.miss{color:#ff554a;font-weight:800}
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
.chop-pip.done{background:#dde3ec;border-color:#ffffff}
.chop-pip.clean{background:#3bd956;border-color:#a8ffba;box-shadow:0 0 6px rgba(62,240,92,0.5)}
.chop-pip.lost{background:#ff3b30;border-color:#ffb3ad;box-shadow:0 0 7px rgba(255,59,48,0.65);transform:scaleY(1.18)}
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
    const st = getAxeWoodcuttingTier(id);
    if (st !== null && (best === null || st > best)) best = st;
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

  const HOLD_DURATION = 0.36; // Hold at end of cut-line (~previous pause duration)
  const FIRST_BEAT_DURATION = 2.25; // Opening beat window when popup appears
  const NEXT_BEAT_DURATION = 1.65; // Timed rhythmic window per alternating chop
  const MAX_SWIPE_TIME = 0.70; // Swipes slower than 0.70s fail the quick-swipe check
  const CLEAN_SWIPE_TIME = 0.42; // Quick accurate swipes <= 0.42s earn Clean (+2)

  interface HoldState {
    anchor: SlashPoint;
    holdCenter: SlashPoint;
    quality: ChopQuality;
    elapsed: number;
    duration: number;
    pts: SlashPoint[];
  }

  let activeNode: HarvestNodeView | null = null;
  let notchSide: 1 | -1 = -1; // -1 = left side of trunk, +1 = right side
  let barsNeeded = 12;
  let barsDone = 0;
  let leftBarsDone = 0;
  let rightBarsDone = 0;
  let boutBars = 0;
  let barsPerBout = 4;
  let switchesDone = 0;
  let maxSwitches = 2;
  let cleanBars = 0;
  let cleanStreak = 0;
  let stepIndex = 0;
  let trunkWidthPx = 88;
  let baseWoodYield = 4;
  let baseScrapYield = 2;
  let barQualities: ChopQuality[] = [];
  let barSides: (1 | -1)[] = [];
  let cutSchedule: CutPathSpec[] = [];
  let animTime = 0;
  let shakeTime = 0;
  let flashAlpha = 0;
  let flashSide: 1 | -1 = -1;
  let nextLinePause = 0;
  let lineAppearAge = 1;
  let beatDuration = FIRST_BEAT_DURATION;
  let beatTimeLeft = FIRST_BEAT_DURATION;
  let lostPipIndex = -1;
  let lostPipTimer = 0;
  let closingAt = 0;
  let swipingId: number | null = null;
  let completedSwipeId: number | null = null;
  let swipeStartTime = 0;
  let holdingAtEnd: HoldState | null = null;
  let trail: SlashPoint[] = [];
  let fadedTrail: { pts: SlashPoint[]; alpha: number; color: string; glow: string } | null = null;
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
    staticBgCtx.fillRect(tx + 6, 0, 16, H);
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
      return { bars: 8, maxSwitches: 1, barsPerBout: 4, trunkW: 74, baseWood: 2, baseScraps: 1 };
    }
    if (effSize >= 224) {
      return { bars: 18, maxSwitches: 3, barsPerBout: 5, trunkW: 108, baseWood: 6, baseScraps: 3 };
    }
    return { bars: 12, maxSwitches: 2, barsPerBout: 4, trunkW: 90, baseWood: 4, baseScraps: 2 };
  }

  function buildCutSchedule(): CutPathSpec[] {
    // Very slight natural axe-angle variation (±2.5°..±3° around 13°); side sign is applied in sampleActiveCutPath.
    return [
      { angleDeg: 13, offsetY: -1 },
      { angleDeg: 15.5, offsetY: 2 },
      { angleDeg: 10.5, offsetY: -2 },
      { angleDeg: 14.5, offsetY: 1 },
      { angleDeg: 11.5, offsetY: 0 },
    ];
  }

  function resolveAxeStar(): number | null {
    return opts.getBestAxeStar ? opts.getBestAxeStar() : getEquippedAxeStar(opts.getEquipped());
  }

  function syncPipsAndPreview() {
    const axeStar = resolveAxeStar();
    axePillEl.hidden = axeStar === null;
    if (axeStar !== null) {
      axePillEl.textContent = axeStar > 0 ? `${axeStar}★ AXE +BONUS` : axeStar === 0 ? "AXE +BONUS" : "HATCHET";
    }
    countEl.textContent = `${Math.min(barsDone, barsNeeded)}/${barsNeeded}`;

    pipsEl.replaceChildren();
    for (let i = 0; i < barsNeeded; i++) {
      const pip = document.createElement("span");
      const q = barQualities[i];
      const isLostFlash = lostPipTimer > 0 && i === lostPipIndex && !q;
      pip.className = `chop-pip${q === "clean" ? " done clean" : q ? " done" : isLostFlash ? " lost" : ""}`;
      pipsEl.appendChild(pip);
    }
  }

  function armNextBeat(duration: number, switchSide: boolean) {
    if (switchSide) {
      notchSide = (notchSide < 0 ? 1 : -1) as 1 | -1;
    }
    beatDuration = duration;
    beatTimeLeft = duration;
    holdingAtEnd = null;
    lineAppearAge = 0;
  }

  function openForTree(node: HarvestNodeView, heroX: number) {
    activeNode = node;
    notchSide = heroX <= node.x ? -1 : 1;
    const tier = getTreeTierSpec(node);
    barsNeeded = tier.bars;
    maxSwitches = tier.maxSwitches;
    barsPerBout = tier.barsPerBout;
    trunkWidthPx = tier.trunkW;
    baseWoodYield = tier.baseWood;
    baseScrapYield = tier.baseScraps;
    barsDone = 0;
    leftBarsDone = 0;
    rightBarsDone = 0;
    boutBars = 0;
    switchesDone = 0;
    cleanBars = 0;
    cleanStreak = 0;
    stepIndex = 0;
    barQualities = [];
    barSides = [];
    cutSchedule = buildCutSchedule();
    animTime = 0;
    shakeTime = 0;
    flashAlpha = 0;
    flashSide = notchSide;
    nextLinePause = 0;
    lineAppearAge = 1;
    beatDuration = FIRST_BEAT_DURATION;
    beatTimeLeft = FIRST_BEAT_DURATION;
    lostPipIndex = -1;
    lostPipTimer = 0;
    closingAt = 0;
    swipingId = null;
    completedSwipeId = null;
    swipeStartTime = 0;
    holdingAtEnd = null;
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
    completedSwipeId = null;
    holdingAtEnd = null;
    trail = [];
    closingAt = 0;
    popTexts.length = 0;
    if (!el.hidden) {
      el.hidden = true;
      opts.onLayout();
    }
  }

  function getNotchCenter(side: 1 | -1 = notchSide): { x: number; y: number; trunkW: number; trunkX: number } {
    const W = canvasEl.width;
    const H = canvasEl.height;
    const trunkW = trunkWidthPx;
    const trunkX = Math.round((W - trunkW) / 2);
    const sideBars = side < 0 ? leftBarsDone : rightBarsDone;
    const halfCap = Math.max(1, barsNeeded * 0.55);
    const sideFrac = Math.min(1, sideBars / halfCap);
    const depthFrac = 0.14 + sideFrac * 0.34;
    const tipInset = Math.round(trunkW * depthFrac);
    const x = side < 0 ? trunkX + tipInset * 0.72 : trunkX + trunkW - tipInset * 0.72;
    const y = Math.round(H * 0.54);
    return { x, y, trunkW, trunkX };
  }

  function sampleActiveCutPath(shakeX = 0): SampledPathPoint[] {
    const notch = getNotchCenter();
    const spec = cutSchedule[stepIndex % Math.max(1, cutSchedule.length)] ?? {
      angleDeg: 13,
      offsetY: 0,
    };
    const rad = (Math.abs(spec.angleDeg) * Math.PI) / 180;
    // Always oriented outer-bark (pathPts[0]) -> inner-notch hold target (pathPts[last])
    const ux = (notchSide < 0 ? 1 : -1) * Math.cos(rad);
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

  function gradeStrokePath(pts: SlashPoint[], pathPts: SampledPathPoint[]): ChopQuality | "miss" {
    if (pts.length < 2) return "miss";
    const { samples, arcLen, chordLen } = resamplePolyline(pts, 4);
    const detourRatio = arcLen / Math.max(1, chordLen);
    if (arcLen < 34 || chordLen < 28 || detourRatio > 1.54 || arcLen > 215 || samples.length < 3) {
      return "miss";
    }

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
      if (bestD <= 10) tightHits++;
      if (bestD <= 18) looseHits++;

      if (bestD <= 20) {
        const i0 = Math.max(0, bestSegIdx - 1);
        const i1 = Math.min(samples.length - 1, bestSegIdx + 1);
        const sdx = samples[i1].x - samples[i0].x;
        const sdy = samples[i1].y - samples[i0].y;
        const slen = Math.hypot(sdx, sdy);
        if (slen > 0.5) {
          const axialCos = Math.min(1, Math.abs((sdx / slen) * qp.tx + (sdy / slen) * qp.ty));
          angleErrSum += (Math.acos(axialCos) * 180) / Math.PI;
          angleSamples++;
        }
      }
    }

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

    if (looseCov < 0.46 || userPerpRms > 17 || avgAngleErr > 30) {
      return "miss";
    }

    const isClean =
      userPerpRms <= 8.6 &&
      targetRms <= 11 &&
      avgAngleErr <= 14.5 &&
      tightCov >= 0.56 &&
      detourRatio <= 1.26;
    return isClean ? "clean" : "good";
  }

  function applyChopMiss(popLabel: string, statusText: string, pts?: SlashPoint[]) {
    if (!activeNode || closingAt > 0) return;
    cleanStreak = 0;
    let lostBar = false;
    if (barsDone > 0) {
      barsDone -= 1;
      const lostQ = barQualities.pop();
      const lostSide = barSides.pop();
      if (lostQ === "clean") cleanBars = Math.max(0, cleanBars - 1);
      if (lostSide !== undefined) {
        if (lostSide < 0) leftBarsDone = Math.max(0, leftBarsDone - 1);
        else rightBarsDone = Math.max(0, rightBarsDone - 1);
        if (lostSide === notchSide) boutBars = Math.max(0, boutBars - 1);
      }
      lostPipIndex = barsDone;
      lostPipTimer = 0.42;
      lostBar = true;
    }

    const displayPts = pts && pts.length >= 2 ? [...pts] : sampleActiveCutPath(0).map(p => ({ x: p.x, y: p.y }));
    fadedTrail = {
      pts: displayPts,
      alpha: 0.98,
      color: "#ff3b30",
      glow: "rgba(255, 59, 48, 0.38)",
    };
    shakeTime = 0.12;
    const mid = displayPts[Math.floor(displayPts.length / 2)];
    spawnPopText(mid.x, mid.y - 5, lostBar ? popLabel : "MISS", "#ff554a");
    sfx.playWoodChop("miss", 0);

    statusEl.className = "miss";
    statusEl.textContent = `${statusText} (${barsDone}/${barsNeeded})`;
    stepIndex++;
    nextLinePause = 0.22;
    armNextBeat(NEXT_BEAT_DURATION, false);
    trail = [];
    syncPipsAndPreview();
  }

  function commitHeldChop(quality: ChopQuality, pts: SlashPoint[]) {
    if (!activeNode || closingAt > 0) return;
    const isClean = quality === "clean";
    const gainedBars = isClean ? 2 : 1;
    if (isClean) {
      sfx.playWoodChop("clean", cleanStreak);
      cleanStreak++;
    } else {
      cleanStreak = 0;
      sfx.playWoodChop("good", 0);
    }

    const pathPts = sampleActiveCutPath(0);
    const midPath = pathPts[Math.floor(pathPts.length / 2)];
    const landedSide = notchSide;
    const actualGain = Math.min(gainedBars, Math.max(0, barsNeeded - barsDone));
    for (let b = 0; b < actualGain; b++) {
      barQualities.push(quality);
      barSides.push(landedSide);
    }
    barsDone += actualGain;
    boutBars += actualGain;
    if (landedSide < 0) leftBarsDone += actualGain;
    else rightBarsDone += actualGain;
    if (isClean) cleanBars += actualGain;
    stepIndex++;

    const dx = pts.length >= 2 ? pts[pts.length - 1].x - pts[0].x : pathPts[pathPts.length - 1].x - pathPts[0].x;
    const dy = pts.length >= 2 ? pts[pts.length - 1].y - pts[0].y : pathPts[pathPts.length - 1].y - pathPts[0].y;
    const len = Math.max(1, Math.hypot(dx, dy));

    shakeTime = isClean ? 0.24 : 0.14;
    flashAlpha = isClean ? 0.9 : 0.45;
    flashSide = landedSide;
    const slashCol = isClean ? "#3ef05c" : "#f5f7fa";
    const slashGlow = isClean ? "rgba(62, 240, 92, 0.38)" : "rgba(255, 255, 255, 0.30)";
    fadedTrail = { pts: [...pts], alpha: 1, color: slashCol, glow: slashGlow };
    spawnWoodChips(midPath.x, midPath.y, dx / len, dy / len, quality);
    spawnPopText(
      midPath.x,
      midPath.y - 8,
      isClean ? `+${gainedBars} CLEAN!` : "+1",
      isClean ? "#5bf775" : "#ffffff"
    );

    holdingAtEnd = null;
    trail = [];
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
      if (axeStar !== null && axeStar >= 0) {
        wood += 1 + (axeStar >= 2 ? 1 : 0);
        scraps += 1 + (axeStar >= 2 ? 1 : 0);
      }

      const felledNode = activeNode;
      const fallDir = dx !== 0 ? (dx > 0 ? 1 : -1) : -landedSide;
      close();
      opts.onFelled(felledNode, fallDir, wood, scraps);
    } else {
      const shouldSwitch = barsDone < barsNeeded && switchesDone < maxSwitches && boutBars >= barsPerBout;
      if (shouldSwitch) {
        switchesDone++;
        boutBars = 0;
      }
      nextLinePause = shouldSwitch ? 0.14 : 0.09;
      armNextBeat(NEXT_BEAT_DURATION, shouldSwitch);
      statusEl.className = isClean ? "clean" : "good";
      statusEl.textContent = isClean
        ? shouldSwitch
          ? `CLEAN +2! Switch side (${barsDone}/${barsNeeded})`
          : `CLEAN CUT! +2 (${barsDone}/${barsNeeded})`
        : shouldSwitch
          ? `Good +1 · Switch side (${barsDone}/${barsNeeded})`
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
    if (!activeNode || closingAt > 0 || nextLinePause > 0.05) return;
    e.preventDefault();
    e.stopPropagation();
    swipingId = e.pointerId;
    completedSwipeId = null;
    holdingAtEnd = null;
    swipeStartTime = animTime;
    cachedCanvasRect = canvasEl.getBoundingClientRect();
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    trail = [toCanvasPt(e)];
  });

  canvasEl.addEventListener("pointermove", e => {
    if (e.pointerId !== swipingId || completedSwipeId === e.pointerId) return;
    e.preventDefault();
    const pt = toCanvasPt(e);

    if (holdingAtEnd) {
      const distCenter = Math.hypot(pt.x - holdingAtEnd.holdCenter.x, pt.y - holdingAtEnd.holdCenter.y);
      const distAnchor = Math.hypot(pt.x - holdingAtEnd.anchor.x, pt.y - holdingAtEnd.anchor.y);
      if (distCenter > 34 && distAnchor > 36) {
        // Drifted out of the hold zone before hold completed
        const heldFrac = holdingAtEnd.elapsed / Math.max(0.01, holdingAtEnd.duration);
        const heldPts = holdingAtEnd.pts;
        completedSwipeId = e.pointerId;
        holdingAtEnd = null;
        if (heldFrac >= 0.75) {
          commitHeldChop("good", heldPts);
        } else {
          applyChopMiss("HOLD END! -1", STRINGS.gather.chopEarly, heldPts);
        }
      }
      return;
    }

    const last = trail[trail.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
      if (trail.length < 96) trail.push(pt);
    }

    if (!activeNode || closingAt > 0 || trail.length < 3) return;
    const pathPts = sampleActiveCutPath(0);
    const startPt = pathPts[0];
    const endPt = pathPts[pathPts.length - 1];
    const firstTouch = trail[0];
    const startedNearEnd =
      Math.hypot(firstTouch.x - endPt.x, firstTouch.y - endPt.y) + 12 <
      Math.hypot(firstTouch.x - startPt.x, firstTouch.y - startPt.y);
    const destPt = startedNearEnd ? startPt : endPt;
    const chordLen = Math.hypot(pt.x - firstTouch.x, pt.y - firstTouch.y);
    const distToDest = Math.hypot(pt.x - destPt.x, pt.y - destPt.y);

    if (chordLen >= 38 && distToDest <= 26) {
      const swipeDur = animTime - swipeStartTime;
      const grade = gradeStrokePath(trail, pathPts);
      if (grade === "miss" || swipeDur > MAX_SWIPE_TIME) {
        completedSwipeId = e.pointerId;
        applyChopMiss(
          swipeDur > MAX_SWIPE_TIME ? "TOO SLOW! -1" : "MISS! -1",
          swipeDur > MAX_SWIPE_TIME ? STRINGS.gather.chopTimeout : STRINGS.gather.chopMiss,
          trail
        );
        return;
      }
      const lockedQuality: ChopQuality = grade === "clean" && swipeDur <= CLEAN_SWIPE_TIME ? "clean" : "good";
      holdingAtEnd = {
        anchor: { x: destPt.x, y: destPt.y },
        holdCenter: { x: pt.x, y: pt.y },
        quality: lockedQuality,
        elapsed: 0,
        duration: HOLD_DURATION,
        pts: [...trail],
      };
      statusEl.className = "hold";
      statusEl.textContent = STRINGS.gather.chopHold;
      sfx.play("ui_click", 0.38);
    }
  });

  const endSwipe = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== swipingId) return;
    const wasAlreadyResolved = completedSwipeId === e.pointerId;
    swipingId = null;
    completedSwipeId = null;
    cachedCanvasRect = null;
    try {
      if (canvasEl.hasPointerCapture(e.pointerId)) canvasEl.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures
    }
    const pts = trail;
    trail = [];
    if (wasAlreadyResolved || cancelled || !activeNode || closingAt > 0) {
      holdingAtEnd = null;
      return;
    }

    if (holdingAtEnd) {
      const heldFrac = holdingAtEnd.elapsed / Math.max(0.01, holdingAtEnd.duration);
      const heldPts = holdingAtEnd.pts;
      holdingAtEnd = null;
      if (heldFrac >= 0.75) {
        commitHeldChop("good", heldPts);
      } else {
        applyChopMiss("HOLD END! -1", STRINGS.gather.chopEarly, heldPts);
      }
      return;
    }

    const { arcLen } = resamplePolyline(pts, 4);
    if (arcLen >= 10) {
      // Swiped and lifted without reaching/holding the end ring
      const grade = gradeStrokePath(pts, sampleActiveCutPath(0));
      applyChopMiss(
        grade === "miss" ? "MISS! -1" : "HOLD END! -1",
        grade === "miss" ? STRINGS.gather.chopMiss : STRINGS.gather.chopEarly,
        pts
      );
    }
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

    // Carve progressive V-notch wedges into BOTH sides of the trunk as each side is chopped
    const ny = notch.y;
    const halfCap = Math.max(1, barsNeeded * 0.55);
    const drawSideNotch = (side: 1 | -1, sideBars: number): number => {
      if (sideBars <= 0 && side !== notchSide) return side < 0 ? tx : tx + tw;
      const sideFrac = Math.min(1, sideBars / halfCap);
      const depthPx = Math.round(tw * (0.06 + sideFrac * 0.41));
      const halfH = Math.round(5 + sideFrac * 18);
      const edgeX = side < 0 ? tx - 3 : tx + tw + 3;
      const tipX = side < 0 ? tx + depthPx : tx + tw - depthPx;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(edgeX, ny - halfH);
      ctx.lineTo(tipX, ny);
      ctx.lineTo(edgeX, ny + halfH);
      ctx.closePath();
      ctx.fillStyle = "#141b13";
      ctx.fill();

      ctx.strokeStyle = "#d99e57";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(edgeX, ny - halfH + 1);
      ctx.lineTo(tipX, ny);
      ctx.lineTo(edgeX, ny + halfH - 1);
      ctx.stroke();

      ctx.strokeStyle = "#915b26";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tipX + (side < 0 ? 3 : -3), ny - 3);
      ctx.lineTo(tipX, ny);
      ctx.lineTo(tipX + (side < 0 ? 3 : -3), ny + 3);
      ctx.stroke();
      ctx.restore();
      return tipX;
    };

    const leftTipX = drawSideNotch(-1, leftBarsDone);
    const rightTipX = drawSideNotch(1, rightBarsDone);

    if (flashAlpha > 0.02) {
      const flashTipX = flashSide < 0 ? leftTipX : rightTipX;
      ctx.fillStyle = `rgba(255, 244, 180, ${flashAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(flashTipX, ny, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing shaped cut path across the V-notch after the brief inter-chop pause
    if (closingAt <= 0 && barsDone < barsNeeded && nextLinePause <= 0) {
      const pathPts = sampleActiveCutPath(shakeX);
      const pulse = (0.65 + 0.35 * Math.sin(animTime * 7.5)) * lineAppearAge;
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
      // Precision sweet-spot corridor (~30px wide for effortless mobile readability)
      ctx.strokeStyle = `rgba(255, 176, 52, ${(0.24 * pulse).toFixed(2)})`;
      ctx.lineWidth = 30;
      traceCurve();
      ctx.stroke();

      // Animated golden centerline path
      ctx.setLineDash([11, 8]);
      ctx.lineDashOffset = -animTime * 36;
      ctx.strokeStyle = `rgba(255, 238, 136, ${(0.94 * pulse).toFixed(2)})`;
      ctx.lineWidth = 5.2;
      traceCurve();
      ctx.stroke();
      ctx.setLineDash([]);

      // Start dot (outer bark) & Hold target ring (inner notch)
      const firstPt = pathPts[0];
      const lastPt = pathPts[pathPts.length - 1];
      ctx.fillStyle = `rgba(255, 236, 130, ${(0.88 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(firstPt.x, firstPt.y, 6, 0, Math.PI * 2);
      ctx.fill();

      // Target Hold Ring at the end of the chop line
      const holdActive = holdingAtEnd !== null;
      const ringCenter = holdingAtEnd ? holdingAtEnd.anchor : lastPt;
      ctx.strokeStyle = holdActive
        ? holdingAtEnd!.quality === "clean"
          ? "#3ef05c"
          : "#f5f7fa"
        : `rgba(255, 236, 130, ${(0.92 * pulse).toFixed(2)})`;
      ctx.lineWidth = holdActive ? 2.5 : 3;
      ctx.beginPath();
      ctx.arc(ringCenter.x, ringCenter.y, holdActive ? 16 : 12.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = holdActive
        ? holdingAtEnd!.quality === "clean"
          ? "rgba(62, 240, 92, 0.35)"
          : "rgba(255, 255, 255, 0.32)"
        : `rgba(255, 236, 130, ${(0.78 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(ringCenter.x, ringCenter.y, 5.2, 0, Math.PI * 2);
      ctx.fill();

      if (holdingAtEnd) {
        const holdFrac = Math.max(0, Math.min(1, holdingAtEnd.elapsed / Math.max(0.01, holdingAtEnd.duration)));
        ctx.strokeStyle = holdingAtEnd.quality === "clean" ? "#3ef05c" : "#ffffff";
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.arc(
          ringCenter.x,
          ringCenter.y,
          16,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * holdFrac
        );
        ctx.stroke();

        ctx.font = "900 9.5px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#0f0d09";
        ctx.strokeText("HOLD!", Math.round(ringCenter.x), Math.round(ringCenter.y - 19));
        ctx.fillStyle = holdingAtEnd.quality === "clean" ? "#6aff83" : "#ffffff";
        ctx.fillText("HOLD!", Math.round(ringCenter.x), Math.round(ringCenter.y - 19));
      } else {
        // Sliding directional chevron guiding outer-bark -> inner Hold Ring
        const u = (animTime * 1.55) % 1;
        const fIdx = u * (pathPts.length - 1);
        const i0 = Math.max(0, Math.min(pathPts.length - 2, Math.floor(fIdx)));
        const frac = fIdx - i0;
        const pA = pathPts[i0];
        const pB = pathPts[i0 + 1];
        const ax = pA.x + (pB.x - pA.x) * frac;
        const ay = pA.y + (pB.y - pA.y) * frac;
        const headAng = Math.atan2(pA.ty, pA.tx);

        ctx.strokeStyle = `rgba(255, 250, 200, ${(0.96 * pulse).toFixed(2)})`;
        ctx.lineWidth = 4.8;
        ctx.beginPath();
        ctx.moveTo(ax - Math.cos(headAng - 0.65) * 11, ay - Math.sin(headAng - 0.65) * 11);
        ctx.lineTo(ax, ay);
        ctx.lineTo(ax - Math.cos(headAng + 0.65) * 11, ay - Math.sin(headAng + 0.65) * 11);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Top beat-timer bar (drains per timed chop; locks bright while holding at end)
    if (closingAt <= 0 && barsDone < barsNeeded) {
      const barX = 10;
      const barY = 6;
      const barW = W - 20;
      const barH = 5;
      ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
      ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
      if (holdingAtEnd) {
        const holdFrac = Math.max(0, Math.min(1, holdingAtEnd.elapsed / Math.max(0.01, holdingAtEnd.duration)));
        ctx.fillStyle = holdingAtEnd.quality === "clean" ? "#3ef05c" : "#f5f7fa";
        ctx.fillRect(barX, barY, Math.round(barW * holdFrac), barH);
      } else if (nextLinePause <= 0) {
        const beatFrac = Math.max(0, Math.min(1, beatTimeLeft / Math.max(0.01, beatDuration)));
        ctx.fillStyle = beatFrac > 0.48 ? "#ffd866" : beatFrac > 0.24 ? "#ff9838" : "#ff3b30";
        ctx.fillRect(barX, barY, Math.round(barW * beatFrac), barH);
      }
    }

    // Fading previous slash trail (Green = clean/+2, White = half-good/+1, Red = miss)
    if (fadedTrail && fadedTrail.alpha > 0.02 && fadedTrail.pts.length >= 2) {
      ctx.save();
      ctx.globalAlpha = fadedTrail.alpha;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(fadedTrail.pts[0].x, fadedTrail.pts[0].y);
      for (let i = 1; i < fadedTrail.pts.length; i++) {
        ctx.lineTo(fadedTrail.pts[i].x, fadedTrail.pts[i].y);
      }
      ctx.strokeStyle = fadedTrail.glow;
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = fadedTrail.color;
      ctx.lineWidth = 6.5;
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
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = "#fff5bd";
      ctx.lineWidth = 6;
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
    if (lostPipTimer > 0) {
      lostPipTimer = Math.max(0, lostPipTimer - dt);
      if (lostPipTimer <= 0) {
        lostPipIndex = -1;
        syncPipsAndPreview();
      }
    }
    if (nextLinePause > 0) {
      nextLinePause = Math.max(0, nextLinePause - dt);
    } else {
      if (lineAppearAge < 1) {
        lineAppearAge = Math.min(1, lineAppearAge + dt / 0.09);
      }
      if (closingAt <= 0 && barsDone < barsNeeded) {
        if (holdingAtEnd) {
          holdingAtEnd.elapsed += dt;
          if (holdingAtEnd.elapsed >= holdingAtEnd.duration) {
            if (swipingId !== null) completedSwipeId = swipingId;
            const doneQ = holdingAtEnd.quality;
            const donePts = holdingAtEnd.pts;
            commitHeldChop(doneQ, donePts);
            if (!activeNode) return;
          }
        } else {
          beatTimeLeft -= dt;
          if (beatTimeLeft <= 0) {
            if (swipingId !== null) completedSwipeId = swipingId;
            const activeTrail = trail.length >= 2 ? [...trail] : undefined;
            applyChopMiss("TIME OUT! -1", STRINGS.gather.chopTimeout, activeTrail);
          }
        }
      }
    }
    if (fadedTrail) {
      fadedTrail.alpha = Math.max(0, fadedTrail.alpha - dt * 1.9);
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
