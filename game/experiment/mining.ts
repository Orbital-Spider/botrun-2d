import { sfx } from "./audio";
import { STRINGS } from "./data/strings";
import type { HarvestNodeView, OreVeinType } from "./world";

export type MineStrikeQuality = "crit" | "chip" | "bounce";

export interface MineRewardItem {
  readonly id: string;
  readonly qty: number;
}

interface OreSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface MinePopText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface VeinProfile {
  readonly title: string;
  readonly spriteUrl: string;
  readonly pips: number;
  readonly cycleSec: number;
  readonly seamGlow: string;
  readonly sparkCore: string;
  readonly sparkAlt: string;
  readonly bgTop: string;
  readonly bgBot: string;
}

const VEIN_PROFILES: Record<OreVeinType, VeinProfile> = {
  iron: {
    title: "IRON VEIN",
    spriteUrl: "./meadow/woodland/prop-vein-iron.png",
    pips: 6,
    cycleSec: 1.12,
    seamGlow: "#dce8f8",
    sparkCore: "#ffbe6b",
    sparkAlt: "#c6d4e4",
    bgTop: "#1a1f24",
    bgBot: "#0e1114",
  },
  bronze: {
    title: "BRONZE SEAM",
    spriteUrl: "./meadow/woodland/prop-vein-bronze.png",
    pips: 9,
    cycleSec: 1.0,
    seamGlow: "#ffbe66",
    sparkCore: "#ffd782",
    sparkAlt: "#7ce0bc",
    bgTop: "#241b14",
    bgBot: "#120e0b",
  },
  gold: {
    title: "GOLD-QUARTZ",
    spriteUrl: "./meadow/woodland/prop-vein-gold.png",
    pips: 12,
    cycleSec: 0.88,
    seamGlow: "#ffe875",
    sparkCore: "#fff7c2",
    sparkAlt: "#ffbe3b",
    bgTop: "#242012",
    bgBot: "#12100a",
  },
};

const MINE_CSS = `
#mine-pop{
  position:absolute;left:50%;bottom:var(--hud-bottom);transform:translateX(-50%);z-index:24;
  width:min(312px,calc(100% - 12px));background:rgba(0,0,0,0.74);
  border:1.5px solid #6b5a42;border-radius:6px;box-shadow:0 6px 20px #000a;
  padding:5px 6px;display:flex;flex-direction:column;gap:4px;color:#f5efe0;
}
#mine-pop[hidden]{display:none}
.mine-ham-pill{
  display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;
  background:rgba(58,42,10,0.88);border:1px solid #e0b854;color:#ffe68a;
  font:800 8.5px/1.1 system-ui;letter-spacing:.25px;white-space:nowrap;
}
.mine-ham-pill[hidden]{display:none}
#mine-status{
  flex:1;min-width:0;text-align:right;padding-right:3px;
  font:700 10px/1.15 system-ui;color:#dfd0b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
#mine-status.crit{color:#ffe468;font-weight:800}
#mine-status.chip{color:#b7f5a8;font-weight:800}
#mine-status.bounce{color:#ff5e52;font-weight:800}
.mine-stage-wrap{
  position:relative;height:126px;border-radius:5px;overflow:hidden;border:1.5px solid #594a38;
  background:#14171a;box-shadow:inset 0 2px 8px #000b;touch-action:none;
}
.mine-canvas{
  position:relative;display:block;width:100%;height:100%;image-rendering:pixelated;touch-action:none;cursor:crosshair;
}
.mine-foot{
  display:flex;align-items:center;justify-content:space-between;gap:7px;padding:1px 2px 0;
}
.mine-pips{display:flex;flex:1;align-items:center;gap:3px;min-width:0}
.mine-pip{
  flex:1 1 0;height:9px;max-width:24px;border-radius:2.5px;background:rgba(0,0,0,0.72);border:1px solid #594a38;
  transition:background .12s ease,border-color .12s ease,transform .12s ease;
}
.mine-pip.done{background:#d8e3ef;border-color:#ffffff}
.mine-pip.crit{background:#ffcf4a;border-color:#fff5bf;box-shadow:0 0 6px rgba(255,214,74,0.55)}
.mine-pip.lost{background:#ff4238;border-color:#ffb3ad;box-shadow:0 0 7px rgba(255,66,56,0.65);transform:scaleY(1.16)}
.mine-count{
  font:800 10px/1 system-ui;color:#dfd2b5;letter-spacing:.2px;white-space:nowrap;min-width:34px;text-align:right;
}
`;

export interface MiningUI {
  readonly el: HTMLElement;
  openForVein(node: HarvestNodeView): void;
  close(): void;
  isOpen(): boolean;
  activeVeinRef(): { chunkId: number; localNodeIdx: number } | null;
  tick(dt: number): void;
}

const veinSpriteCache = new Map<OreVeinType, HTMLImageElement>();
function ensureVeinSprite(type: OreVeinType): HTMLImageElement {
  let img = veinSpriteCache.get(type);
  if (!img) {
    img = new Image();
    img.src = VEIN_PROFILES[type].spriteUrl;
    veinSpriteCache.set(type, img);
  }
  return img;
}

const SEAM_PRESETS: readonly (readonly [number, number][])[] = [
  [[112, 76], [134, 52], [162, 68], [184, 46]],
  [[116, 48], [142, 68], [166, 46], [182, 78]],
  [[118, 80], [148, 72], [156, 44], [184, 58]],
];

export function createMiningUI(opts: {
  host: HTMLElement;
  getBestHammerStar: () => 0 | 1 | 2 | 3 | null;
  getRareFindMult: () => number;
  isNodeAlive: (ref: { chunkId: number; localNodeIdx: number }) => boolean;
  onLayout: () => void;
  onStrike: (node: HarvestNodeView, quality: MineStrikeQuality) => void;
  onShattered: (node: HarvestNodeView, veinType: OreVeinType, rewards: MineRewardItem[]) => void;
}): MiningUI {
  if (!document.getElementById("mine-styles")) {
    const style = document.createElement("style");
    style.id = "mine-styles";
    style.textContent = MINE_CSS;
    document.head.appendChild(style);
  }

  for (const t of ["iron", "bronze", "gold"] as const) ensureVeinSprite(t);

  const el = document.createElement("div");
  el.id = "mine-pop";
  el.hidden = true;
  el.addEventListener("pointerdown", e => e.stopPropagation());
  el.innerHTML = `
    <div class="cook-head">
      <span class="fire-head-title">
        <img class="camp-ico-md" src="./equipment/icons/weapon-pickaxe.png" alt="">
        <b data-mine-title>IRON VEIN</b>
        <span class="mine-ham-pill" data-ham-pill hidden>HAMMER +1</span>
      </span>
      <div id="mine-status">${STRINGS.gather.minePrompt}</div>
      <button class="cook-close" type="button" aria-label="Close mining">×</button>
    </div>
    <div class="mine-stage-wrap">
      <canvas class="mine-canvas" width="296" height="126"></canvas>
    </div>
    <div class="mine-foot">
      <div class="mine-pips" data-mine-pips></div>
      <div class="mine-count" data-mine-count>0/6</div>
    </div>
  `;
  opts.host.appendChild(el);

  const titleEl = el.querySelector<HTMLElement>("[data-mine-title]")!;
  const hamPillEl = el.querySelector<HTMLElement>("[data-ham-pill]")!;
  const statusEl = el.querySelector<HTMLElement>("#mine-status")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".cook-close")!;
  const canvas = el.querySelector<HTMLCanvasElement>(".mine-canvas")!;
  const ctx = canvas.getContext("2d")!;
  const pipsEl = el.querySelector<HTMLElement>("[data-mine-pips]")!;
  const countEl = el.querySelector<HTMLElement>("[data-mine-count]")!;

  const W = canvas.width;
  const H = canvas.height;
  const HIT_RADIUS = 28;

  let activeNode: HarvestNodeView | null = null;
  let veinType: OreVeinType = "iron";
  let targetPips = 6;
  let progress = 0;
  let seamNodes: readonly [number, number][] = SEAM_PRESETS[0];
  let activeIdx = 0;
  let pulsePhase = 0.25;
  let animTime = 0;
  let shakeTime = 0;
  let shakeAmp = 0;
  let shatterTimer = -1;
  let lastLostIdx = -1;
  let lostFlashUntil = 0;
  let pipQualities: ("chip" | "crit")[] = [];
  const sparks: OreSpark[] = [];
  const popTexts: MinePopText[] = [];

  function setStatus(text: string, cls: "" | "crit" | "chip" | "bounce" = "") {
    statusEl.textContent = text;
    statusEl.className = cls;
  }

  function renderPips() {
    let html = "";
    for (let i = 0; i < targetPips; i++) {
      let cls = "mine-pip";
      if (i < progress) {
        cls += pipQualities[i] === "crit" ? " crit" : " done";
      } else if (i === lastLostIdx && animTime < lostFlashUntil) {
        cls += " lost";
      }
      html += `<span class="${cls}"></span>`;
    }
    pipsEl.innerHTML = html;
    countEl.textContent = `${progress}/${targetPips}`;
  }

  function currentPulse(): number {
    // Smooth peak sine pulse in [0..1] where peak shine sits cleanly at 0.66..1.0
    return 0.5 - 0.5 * Math.cos(pulsePhase * Math.PI * 2);
  }

  function advanceActiveNode(excludeCurrent = true) {
    if (seamNodes.length <= 1) {
      activeIdx = 0;
    } else if (excludeCurrent) {
      activeIdx = (activeIdx + 1 + Math.floor(Math.random() * (seamNodes.length - 1))) % seamNodes.length;
    } else {
      activeIdx = Math.floor(Math.random() * seamNodes.length);
    }
    pulsePhase = 0.08 + Math.random() * 0.14;
  }

  function spawnSparks(x: number, y: number, count: number, colorA: string, colorB: string) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 42 + Math.random() * 115;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: Math.random() < 0.45 ? 3 : 2,
        color: Math.random() < 0.62 ? colorA : colorB,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.22,
      });
    }
  }

  function spawnPopText(x: number, y: number, text: string, color: string) {
    popTexts.push({ x, y, vy: -34, text, color, life: 0, maxLife: 0.68 });
  }

  function buildRewards(): MineRewardItem[] {
    const hamStar = opts.getBestHammerStar();
    const hamBonus = hamStar === null ? 0 : hamStar >= 2 ? 2 : 1;
    const rareMult = Math.max(1, opts.getRareFindMult());
    const out: MineRewardItem[] = [];
    if (veinType === "iron") {
      const ironQty = 1 + (Math.random() < 0.55 ? 1 : 0) + hamBonus;
      const stoneQty = 1 + (Math.random() < 0.5 ? 1 : 0);
      out.push({ id: "loot-iron-ore", qty: ironQty }, { id: "loot-stone", qty: stoneQty });
      if (Math.random() < 0.78) out.push({ id: "loot-coal", qty: 1 + (Math.random() < 0.4 ? 1 : 0) });
    } else if (veinType === "bronze") {
      const bronzeQty = 1 + (Math.random() < 0.5 ? 1 : 0) + (hamBonus >= 1 ? 1 : 0);
      out.push({ id: "loot-bronze", qty: bronzeQty }, { id: "loot-stone", qty: 1 });
      if (hamBonus >= 2) out.push({ id: "loot-iron-ore", qty: 1 });
      if (Math.random() < 0.62) out.push({ id: "loot-coal", qty: 1 + (Math.random() < 0.3 ? 1 : 0) });
    } else {
      const goldQty = 1 + (Math.random() < 0.45 ? 1 : 0) + hamBonus;
      out.push({ id: "loot-gold-ore", qty: goldQty }, { id: "loot-bronze", qty: 1 });
      if (Math.random() < 0.65) out.push({ id: "loot-aether-quartz", qty: 1 + (Math.random() < 0.35 ? 1 : 0) });
      if (Math.random() < Math.min(0.42, 0.1 * rareMult)) {
        out.push({ id: "loot-chaos-gem", qty: 1 });
      }
    }
    return out;
  }

  function openForVein(node: HarvestNodeView) {
    activeNode = node;
    veinType = node.veinType ?? "iron";
    const prof = VEIN_PROFILES[veinType];
    targetPips = prof.pips;
    progress = 0;
    pipQualities = [];
    sparks.length = 0;
    popTexts.length = 0;
    animTime = 0;
    shakeTime = 0;
    shakeAmp = 0;
    shatterTimer = -1;
    lastLostIdx = -1;
    lostFlashUntil = 0;
    seamNodes = SEAM_PRESETS[(node.ref.chunkId * 3 + node.ref.localNodeIdx) % SEAM_PRESETS.length];
    activeIdx = 0;
    pulsePhase = 0.2;

    titleEl.textContent = prof.title;
    const hamStar = opts.getBestHammerStar();
    if (hamStar !== null) {
      hamPillEl.textContent = `HAMMER +${hamStar >= 2 ? 2 : 1}`;
      hamPillEl.hidden = false;
    } else {
      hamPillEl.hidden = true;
    }
    setStatus(STRINGS.gather.minePrompt, "");
    renderPips();
    el.hidden = false;
    opts.onLayout();
    drawStage();
  }

  function close() {
    if (el.hidden && !activeNode) return;
    el.hidden = true;
    activeNode = null;
    shatterTimer = -1;
    sparks.length = 0;
    popTexts.length = 0;
    opts.onLayout();
  }

  function handleCanvasTap(e: PointerEvent) {
    e.stopPropagation();
    if (!activeNode || shatterTimer >= 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const [nx, ny] = seamNodes[activeIdx];
    const dist = Math.hypot(px - nx, py - ny);
    const pulse = currentPulse();
    const prof = VEIN_PROFILES[veinType];

    if (dist <= HIT_RADIUS && pulse >= 0.66) {
      const add = Math.min(2, targetPips - progress);
      for (let k = 0; k < add; k++) pipQualities[progress + k] = "crit";
      progress += add;
      shakeTime = 0.16;
      shakeAmp = 4.2;
      spawnSparks(nx, ny, 16, prof.sparkCore, prof.sparkAlt);
      spawnPopText(nx, ny - 10, "CRIT +2", "#ffe672");
      setStatus(STRINGS.gather.mineCrit, "crit");
      opts.onStrike(activeNode, "crit");
      advanceActiveNode(true);
    } else if (dist <= HIT_RADIUS && pulse >= 0.24) {
      pipQualities[progress] = "chip";
      progress = Math.min(targetPips, progress + 1);
      shakeTime = 0.11;
      shakeAmp = 2.4;
      spawnSparks(nx, ny, 9, prof.sparkAlt, "#e8edf5");
      spawnPopText(nx, ny - 8, "CHIP +1", "#c2f7b5");
      setStatus(STRINGS.gather.mineChip, "chip");
      opts.onStrike(activeNode, "chip");
      advanceActiveNode(true);
    } else {
      if (progress > 0) {
        progress -= 1;
        lastLostIdx = progress;
        lostFlashUntil = animTime + 0.45;
      }
      shakeTime = 0.22;
      shakeAmp = 5.2;
      spawnSparks(px, py, 8, "#ff685c", "#9fa6b0");
      const coldMiss = dist <= HIT_RADIUS;
      spawnPopText(px, py - 8, coldMiss ? "COLD -1" : "BOUNCE -1", "#ff7266");
      setStatus(coldMiss ? STRINGS.gather.mineCold : STRINGS.gather.mineBounce, "bounce");
      opts.onStrike(activeNode, "bounce");
      advanceActiveNode(true);
    }

    renderPips();
    if (progress >= targetPips) {
      shatterTimer = 0.22;
      shakeTime = 0.22;
      shakeAmp = 6.0;
      spawnSparks(W * 0.5, H * 0.52, 26, prof.sparkCore, prof.sparkAlt);
      setStatus("VEIN SHATTERED!", "crit");
    }
    drawStage();
  }

  canvas.addEventListener("pointerdown", handleCanvasTap);
  closeBtn.onclick = e => {
    e.stopPropagation();
    sfx.play("ui_click", 0.6);
    close();
  };

  function drawStage() {
    const prof = VEIN_PROFILES[veinType];
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, prof.bgTop);
    grad.addColorStop(1, prof.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle ground horizon & rocky quarry backdrop
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.fillRect(0, H - 28, W, 28);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H - 18, 66, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    const sx = shakeTime > 0 ? (Math.random() * 2 - 1) * shakeAmp : 0;
    const sy = shakeTime > 0 ? (Math.random() * 2 - 1) * shakeAmp * 0.7 : 0;
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));

    // Crisp 2x pixel-art vein boulder
    const img = ensureVeinSprite(veinType);
    if (img.complete && img.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      const drawSize = 114;
      ctx.drawImage(img, Math.round(W * 0.5 - drawSize * 0.5), Math.round(H * 0.5 - drawSize * 0.5 + 3), drawSize, drawSize);
    }

    // Spreading mineral fracture seam across the boulder face
    const frac = Math.min(1, progress / Math.max(1, targetPips));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Base faint hairline seam guide
    ctx.strokeStyle = "rgba(18, 14, 12, 0.78)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i < seamNodes.length; i++) {
      const [x, y] = seamNodes[i];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Glowing cracked fissure proportional to progress
    if (frac > 0.01) {
      const totalSegs = seamNodes.length - 1;
      const litSegs = frac * totalSegs;
      ctx.strokeStyle = prof.seamGlow;
      ctx.lineWidth = 1.8 + frac * 2.4;
      ctx.beginPath();
      ctx.moveTo(seamNodes[0][0], seamNodes[0][1]);
      for (let i = 0; i < totalSegs; i++) {
        const segT = Math.max(0, Math.min(1, litSegs - i));
        if (segT <= 0) break;
        const [x0, y0] = seamNodes[i];
        const [x1, y1] = seamNodes[i + 1];
        ctx.lineTo(x0 + (x1 - x0) * segT, y0 + (y1 - y0) * segT);
      }
      ctx.stroke();
    }

    // Inactive fracture nodes (subtle dim pins)
    for (let i = 0; i < seamNodes.length; i++) {
      if (i === activeIdx || shatterTimer >= 0) continue;
      const [nx, ny] = seamNodes[i];
      ctx.fillStyle = "rgba(12,10,8,0.75)";
      ctx.beginPath();
      ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(220,210,190,0.32)";
      ctx.beginPath();
      ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active pulsing weak-point target ring + peak-glint star
    if (shatterTimer < 0) {
      const [ax, ay] = seamNodes[activeIdx];
      const pulse = currentPulse();
      const inCrit = pulse >= 0.66;
      const inChip = pulse >= 0.24;

      // Contracting alignment ring
      const ringR = 26 - pulse * 14;
      ctx.strokeStyle = inCrit ? "#ffe875" : inChip ? prof.seamGlow : "rgba(160,165,175,0.45)";
      ctx.lineWidth = inCrit ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.arc(ax, ay, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Inner sweet-spot core
      const coreR = 5 + pulse * 5;
      ctx.fillStyle = inCrit ? "rgba(255, 236, 128, 0.42)" : "rgba(255, 255, 255, 0.14)";
      ctx.beginPath();
      ctx.arc(ax, ay, coreR + 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = inCrit ? "#fff9d2" : inChip ? prof.seamGlow : "#7b828c";
      ctx.beginPath();
      ctx.arc(ax, ay, 3.6 + pulse * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Crisp pixel glint cross at peak shine
      if (inCrit) {
        const arm = 7 + (pulse - 0.66) * 18;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax - arm, ay);
        ctx.lineTo(ax + arm, ay);
        ctx.moveTo(ax, ay - arm);
        ctx.lineTo(ax, ay + arm);
        ctx.stroke();
      }
    } else {
      // Shatter flash
      ctx.fillStyle = `rgba(255, 244, 186, ${Math.min(0.65, shatterTimer * 3.2)})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();

    // Sparks
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const a = Math.max(0, 1 - s.life / s.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;

    // Floating hit quality tags
    ctx.font = "900 11px system-ui,sans-serif";
    ctx.textAlign = "center";
    for (let i = 0; i < popTexts.length; i++) {
      const p = popTexts[i];
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = "#000000";
      ctx.fillText(p.text, Math.round(p.x) + 1, Math.round(p.y) + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
    }
    ctx.globalAlpha = 1;
  }

  function tick(dt: number) {
    if (!activeNode || el.hidden) return;
    if (!opts.isNodeAlive(activeNode.ref)) {
      close();
      return;
    }
    animTime += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    const prof = VEIN_PROFILES[veinType];
    if (shatterTimer >= 0) {
      shatterTimer -= dt;
      if (shatterTimer <= 0) {
        const doneNode = activeNode;
        const doneType = veinType;
        const rewards = buildRewards();
        close();
        opts.onShattered(doneNode, doneType, rewards);
        return;
      }
    } else {
      pulsePhase = (pulsePhase + dt / prof.cycleSec) % 1;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
    }
    for (let i = popTexts.length - 1; i >= 0; i--) {
      const p = popTexts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        popTexts.splice(i, 1);
        continue;
      }
      p.y += p.vy * dt;
    }

    if (lastLostIdx >= 0 && animTime >= lostFlashUntil) {
      lastLostIdx = -1;
      renderPips();
    }
    drawStage();
  }

  return {
    el,
    openForVein,
    close,
    isOpen: () => !el.hidden && activeNode !== null,
    activeVeinRef: () => (activeNode ? activeNode.ref : null),
    tick,
  };
}
