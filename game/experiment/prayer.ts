import { sfx } from "./audio";
import type { HarvestNodeView } from "./world";

interface Pt {
  x: number;
  y: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface PopText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface HolyStrokeDef {
  pts: readonly Pt[];
  closed?: boolean;
  straight?: boolean;
}

interface HolySignDef {
  id: string;
  name: string;
  strokes: readonly HolyStrokeDef[];
}

export type PrayerFailReason = "missed" | "broken";

export interface PrayerUI {
  readonly el: HTMLElement;
  openForAltar(node: HarvestNodeView, activeBuffCount?: number): void;
  close(): void;
  isOpen(): boolean;
  isDrawing(): boolean;
  activeAltarRef(): { chunkId: number; localNodeIdx: number } | null;
  tick(dt: number): void;
}

const PRAY_CSS = `
#pray-pop{
  position:absolute;left:50%;bottom:calc(var(--hud-bottom) + 6px);transform:translateX(-50%);z-index:24;
  width:min(258px,calc(100% - 16px));background:rgba(12,10,8,0.92);
  border:2px solid #a8874a;border-radius:7px;box-shadow:0 6px 20px #000c;
  padding:6px 7px;display:flex;flex-direction:column;gap:5px;color:#f5efe0;
  contain:layout style paint;box-sizing:border-box;
}
#pray-pop[hidden]{display:none}
#pray-pop .cook-head{gap:5px}
#pray-pop .fire-head-title{font-size:11px;gap:4px}
#pray-pop .camp-ico-md{width:18px;height:18px}
#pray-pop .cook-close{width:22px;height:22px;font-size:14px}
.pray-timer-pill{
  display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;
  background:rgba(66,50,16,0.94);border:1px solid #e6c15c;color:#ffea94;
  font:800 9.5px/1.1 system-ui;letter-spacing:.25px;white-space:nowrap;font-variant-numeric:tabular-nums;
}
.pray-timer-pill.urgent{background:rgba(104,24,18,0.94);border-color:#ff786b;color:#ffd0c9}
.pray-tier-pill{
  display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;
  font:800 8.5px/1.1 system-ui;letter-spacing:.3px;white-space:nowrap;
}
.pray-tier-pill[hidden]{display:none}
.pray-tier-pill.t1{background:rgba(98,52,10,0.92);border:1px solid #f5a638;color:#ffd98a}
.pray-tier-pill.t2{background:rgba(104,20,24,0.94);border:1px solid #ff6b5e;color:#ffd2cc}
#pray-status{
  flex:1;min-width:0;text-align:right;padding-right:3px;
  font:700 10px/1.15 system-ui;color:#ead9b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
#pray-status.blessed{color:#ffe678;font-weight:800}
#pray-status.fail{color:#ff5b4f;font-weight:800}
.pray-stage-wrap{
  position:relative;width:100%;height:196px;
  border-radius:5px;overflow:hidden;border:1.5px solid #75603e;
  background:#15120e;touch-action:none;contain:layout style paint;
}
.pray-canvas{
  position:relative;display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;
}
.pray-foot{
  display:flex;align-items:center;gap:7px;padding:1px 2px 0;
}
.pray-bar-wrap{
  position:relative;flex:1;height:10px;border-radius:5px;overflow:hidden;
  background:rgba(0,0,0,0.8);border:1px solid #6e5a3b;
}
.pray-bar-fill{
  position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:left center;transform:scaleX(0);
  background:linear-gradient(90deg,#c98b26,#ffe270,#fff6c7);will-change:transform;
}
.pray-bar-fill.fail{
  background:linear-gradient(90deg,#992018,#ff4b3e);
}
.pray-bar-tick{
  position:absolute;top:0;bottom:0;width:1.5px;background:rgba(255,244,210,0.38);pointer-events:none;
}
.pray-pips{display:flex;align-items:center;gap:5px}
.pray-pip{
  width:11px;height:11px;border-radius:50%;background:rgba(0,0,0,0.75);
  border:1.5px solid #756142;transition:background .12s ease,border-color .12s ease,transform .12s ease;
}
.pray-pip.active{border-color:#ffe375}
.pray-pip.done{background:#ffd95e;border-color:#fff8d6;transform:scale(1.1)}
.pray-pip.fail{background:#ff3b30;border-color:#ffb8b2}
`;

function sampleLine(a: Pt, b: Pt, steps = 20): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

function sampleCircle(cx: number, cy: number, r: number, steps = 32): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

function buildHolySigns(W: number, H: number): readonly HolySignDef[] {
  const cx = Math.round(W * 0.5);
  const cy = Math.round(H * 0.54);
  const r = Math.round(Math.min(W, H) * 0.34); // ~67px on 240x196 compact tablet with bold thick strokes
  return [
    {
      id: "cross",
      name: "Holy Cross",
      strokes: [
        { pts: sampleLine({ x: cx, y: cy - r }, { x: cx, y: cy + r }, 20), straight: true },
        { pts: sampleLine({ x: cx - r * 0.84, y: cy - r * 0.16 }, { x: cx + r * 0.84, y: cy - r * 0.16 }, 18), straight: true },
      ],
    },
    {
      id: "arch",
      name: "Sacred Arch",
      strokes: [
        {
          pts: [
            ...sampleLine({ x: cx - r * 0.9, y: cy + r * 0.82 }, { x: cx, y: cy - r * 0.88 }, 14),
            ...sampleLine({ x: cx, y: cy - r * 0.88 }, { x: cx + r * 0.9, y: cy + r * 0.82 }, 14).slice(1),
          ],
        },
      ],
    },
    {
      id: "chalice",
      name: "Sacred Chalice",
      strokes: [
        {
          pts: [
            ...sampleLine({ x: cx - r * 0.9, y: cy - r * 0.82 }, { x: cx, y: cy + r * 0.88 }, 14),
            ...sampleLine({ x: cx, y: cy + r * 0.88 }, { x: cx + r * 0.9, y: cy - r * 0.82 }, 14).slice(1),
          ],
        },
      ],
    },
    {
      id: "halo",
      name: "Sun Halo",
      strokes: [{ pts: sampleCircle(cx, cy, r * 0.88, 32), closed: true }],
    },
    {
      id: "saltire",
      name: "Saint's Cross",
      strokes: [
        { pts: sampleLine({ x: cx - r * 0.82, y: cy - r * 0.82 }, { x: cx + r * 0.82, y: cy + r * 0.82 }, 20), straight: true },
        { pts: sampleLine({ x: cx + r * 0.82, y: cy - r * 0.82 }, { x: cx - r * 0.82, y: cy + r * 0.82 }, 20), straight: true },
      ],
    },
    {
      id: "diamond",
      name: "Sacred Seal",
      strokes: [
        {
          pts: [
            ...sampleLine({ x: cx - r * 0.86, y: cy }, { x: cx, y: cy - r * 0.92 }, 12),
            ...sampleLine({ x: cx, y: cy - r * 0.92 }, { x: cx + r * 0.86, y: cy }, 12).slice(1),
          ],
        },
        {
          pts: [
            ...sampleLine({ x: cx - r * 0.86, y: cy }, { x: cx, y: cy + r * 0.92 }, 12),
            ...sampleLine({ x: cx, y: cy + r * 0.92 }, { x: cx + r * 0.86, y: cy }, 12).slice(1),
          ],
        },
      ],
    },
    {
      id: "highcross",
      name: "High Cross",
      strokes: [
        { pts: sampleLine({ x: cx, y: cy - r }, { x: cx, y: cy + r }, 20), straight: true },
        { pts: sampleLine({ x: cx - r * 0.62, y: cy - r * 0.44 }, { x: cx + r * 0.62, y: cy - r * 0.44 }, 14), straight: true },
        { pts: sampleLine({ x: cx - r * 0.86, y: cy + r * 0.04 }, { x: cx + r * 0.86, y: cy + r * 0.04 }, 18), straight: true },
      ],
    },
  ];
}

interface PrayerTierSpec {
  signCount: number;
  signWindow: number;
  covHit: number;
  meanCov: number;
  precHit: number;
  precRms: number;
  covRatio: number;
  precRatio: number;
  minSectors: number;
  badgeText: string;
  badgeCls: string;
}

const PRAYER_TIERS: readonly PrayerTierSpec[] = [
  {
    signCount: 3,
    signWindow: 3.0,
    covHit: 34,
    meanCov: 30,
    precHit: 38,
    precRms: 34,
    covRatio: 0.6,
    precRatio: 0.64,
    minSectors: 9,
    badgeText: "",
    badgeCls: "",
  },
  {
    signCount: 4,
    signWindow: 2.35,
    covHit: 28,
    meanCov: 25,
    precHit: 32,
    precRms: 28,
    covRatio: 0.66,
    precRatio: 0.69,
    minSectors: 10,
    badgeText: "HARD",
    badgeCls: "t1",
  },
  {
    signCount: 5,
    signWindow: 1.85,
    covHit: 23,
    meanCov: 20,
    precHit: 26,
    precRms: 23,
    covRatio: 0.72,
    precRatio: 0.74,
    minSectors: 10,
    badgeText: "TRIAL",
    badgeCls: "t2",
  },
];

function polylineLength(pts: readonly Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return total;
}

function resamplePolyline(pts: readonly Pt[], stepPx = 8): { samples: Pt[]; arcLen: number; chordLen: number } {
  if (pts.length === 0) return { samples: [], arcLen: 0, chordLen: 0 };
  const samples: Pt[] = [{ x: pts[0].x, y: pts[0].y }];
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
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > 1.5) {
    samples.push({ x: last.x, y: last.y });
  }
  const chordLen = Math.hypot(last.x - pts[0].x, last.y - pts[0].y);
  return { samples, arcLen, chordLen };
}

function gradeHolyStroke(rawPts: readonly Pt[], stroke: HolyStrokeDef, spec: PrayerTierSpec): "pass" | "fail" {
  if (rawPts.length < 2) return "fail";
  const target = stroke.pts;
  const targetLen = polylineLength(target);
  const { samples, arcLen, chordLen } = resamplePolyline(rawPts, 6);
  if (samples.length < 3) return "fail";
  if (arcLen < Math.max(34, targetLen * 0.46) || arcLen > targetLen * 2.45) return "fail";

  if (stroke.straight && chordLen < targetLen * 0.48) return "fail";

  // 1) Coverage: how well did the user's stroke cover the holy guide?
  let covHits = 0;
  let covDistSum = 0;
  for (let j = 0; j < target.length; j++) {
    const tp = target[j];
    let bestD = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const d = Math.hypot(samples[i].x - tp.x, samples[i].y - tp.y);
      if (d < bestD) bestD = d;
    }
    covDistSum += bestD;
    if (bestD <= spec.covHit) covHits++;
  }
  const covRatio = covHits / Math.max(1, target.length);
  const meanCovDist = covDistSum / Math.max(1, target.length);

  // 2) Precision: did the user's stroke stay close to the holy guide instead of scribbling?
  let precHits = 0;
  let precSqSum = 0;
  for (let i = 0; i < samples.length; i++) {
    const sp = samples[i];
    let bestD = Infinity;
    for (let j = 0; j < target.length; j++) {
      const d = Math.hypot(sp.x - target[j].x, sp.y - target[j].y);
      if (d < bestD) bestD = d;
    }
    precSqSum += bestD * bestD;
    if (bestD <= spec.precHit) precHits++;
  }
  const precRatio = precHits / Math.max(1, samples.length);
  const precRms = Math.sqrt(precSqSum / Math.max(1, samples.length));

  if (covRatio < spec.covRatio || meanCovDist > spec.meanCov || precRatio < spec.precRatio || precRms > spec.precRms) {
    return "fail";
  }

  // 3) For Sun Halo (closed circle), verify angular coverage around the circle center
  if (stroke.closed) {
    let cx = 0;
    let cy = 0;
    for (let j = 0; j < target.length; j++) {
      cx += target[j].x;
      cy += target[j].y;
    }
    cx /= target.length;
    cy /= target.length;
    const SECTORS = 12;
    const hitSectors = new Uint8Array(SECTORS);
    for (let i = 0; i < samples.length; i++) {
      const ang = Math.atan2(samples[i].y - cy, samples[i].x - cx);
      const sec = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * SECTORS) % SECTORS;
      hitSectors[sec] = 1;
    }
    let count = 0;
    for (let s = 0; s < SECTORS; s++) count += hitSectors[s];
    if (count < spec.minSectors) return "fail";
  }

  return "pass";
}

function bakeGlowSprite(innerRgba: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(48, 48, 4, 48, 48, 48);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  return c;
}

export function createPrayerUI(opts: {
  host: HTMLElement;
  isNodeAlive: (ref: { chunkId: number; localNodeIdx: number }) => boolean;
  onLayout: () => void;
  onSignComplete: (node: HarvestNodeView, signIdx: number) => void;
  onSuccess: (node: HarvestNodeView) => void;
  onFail: (node: HarvestNodeView, reason: PrayerFailReason) => void;
}): PrayerUI {
  if (!document.getElementById("pray-styles")) {
    const style = document.createElement("style");
    style.id = "pray-styles";
    style.textContent = PRAY_CSS;
    document.head.appendChild(style);
  }

  const el = document.createElement("div");
  el.id = "pray-pop";
  el.hidden = true;
  el.addEventListener("pointerdown", e => e.stopPropagation());
  el.innerHTML = `
    <div class="cook-head">
      <span class="fire-head-title">
        <img class="camp-ico-md" src="./hud/gather-pray.png" alt="">
        <b>PRAY</b>
        <span class="pray-timer-pill" data-pray-timer>9.0s</span>
        <span class="pray-tier-pill" data-pray-tier hidden></span>
      </span>
      <div id="pray-status">Draw the Holy Cross</div>
      <button class="cook-close" type="button" aria-label="Cancel prayer">×</button>
    </div>
    <div class="pray-stage-wrap">
      <canvas class="pray-canvas" width="240" height="196"></canvas>
    </div>
    <div class="pray-foot">
      <div class="pray-bar-wrap" data-pray-bar>
        <div class="pray-bar-fill" data-pray-fill></div>
      </div>
      <div class="pray-pips" data-pray-pips></div>
    </div>
  `;
  opts.host.appendChild(el);

  const timerPillEl = el.querySelector<HTMLElement>("[data-pray-timer]")!;
  const tierPillEl = el.querySelector<HTMLElement>("[data-pray-tier]")!;
  const statusEl = el.querySelector<HTMLElement>("#pray-status")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".cook-close")!;
  const canvasEl = el.querySelector<HTMLCanvasElement>(".pray-canvas")!;
  // Opaque 2D context skips full-canvas alpha compositing over WebGL each frame
  const ctx = canvasEl.getContext("2d", { alpha: false })!;
  const barWrapEl = el.querySelector<HTMLElement>("[data-pray-bar]")!;
  const fillEl = el.querySelector<HTMLElement>("[data-pray-fill]")!;
  const pipsEl = el.querySelector<HTMLElement>("[data-pray-pips]")!;

  const SIGN_BLESS_HOLD = 0.52; // Brief golden glow beat before advancing to next sign
  const ALL_SIGNS = buildHolySigns(canvasEl.width, canvasEl.height);
  let activeSpec: PrayerTierSpec = PRAYER_TIERS[0];
  let channelDuration = activeSpec.signCount * activeSpec.signWindow;

  // Pre-bake carved stone altar tablet backdrop and 3 glow sprites once (zero per-frame gradient allocs!)
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = canvasEl.width;
  bgCanvas.height = canvasEl.height;
  const bgCtx = bgCanvas.getContext("2d")!;
  {
    const W = bgCanvas.width;
    const H = bgCanvas.height;
    const grad = bgCtx.createRadialGradient(W * 0.5, H * 0.52, 16, W * 0.5, H * 0.52, W * 0.68);
    grad.addColorStop(0, "#2c241a");
    grad.addColorStop(0.65, "#1b1611");
    grad.addColorStop(1, "#100d0a");
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, W, H);

    // Subtle carved stone grain
    for (let i = 0; i < 95; i++) {
      const gx = (i * 67 + 19) % W;
      const gy = (i * 43 + 13) % H;
      bgCtx.fillStyle = i % 2 === 0 ? "rgba(255,240,200,0.035)" : "rgba(0,0,0,0.18)";
      bgCtx.fillRect(gx, gy, 5 + (i % 6), 3);
    }

    // Carved stone altar frame + sanctuary corner brackets
    bgCtx.strokeStyle = "rgba(218,180,96,0.24)";
    bgCtx.lineWidth = 2;
    bgCtx.strokeRect(12, 12, W - 24, H - 24);
    bgCtx.strokeStyle = "rgba(255,222,125,0.42)";
    bgCtx.lineWidth = 2.5;
    const c = 22;
    const corners: readonly [number, number, number, number][] = [
      [12, 12, 1, 1],
      [W - 12, 12, -1, 1],
      [12, H - 12, 1, -1],
      [W - 12, H - 12, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      bgCtx.beginPath();
      bgCtx.moveTo(x + sx * c, y);
      bgCtx.lineTo(x, y);
      bgCtx.lineTo(x, y + sy * c);
      bgCtx.stroke();
    }
  }
  const glowGold = bakeGlowSprite("rgba(255,214,96,0.34)");
  const glowBlessed = bakeGlowSprite("rgba(255,232,124,0.52)");
  const glowFail = bakeGlowSprite("rgba(255,62,48,0.42)");

  let activeNode: HarvestNodeView | null = null;
  let schedule: HolySignDef[] = [];
  let signStates: ("pending" | "done" | "fail")[] = ["pending", "pending", "pending"];
  let currentSignIdx = 0;
  let strokeIdx = 0;
  let elapsed = 0;
  let displayBarFrac = 0;
  let signAppearAt = 0;
  let signDoneAt = -1;
  let animTime = 0;
  let shakeTime = 0;
  let flashAlpha = 0;
  let flashColor = "#ffe880";
  let failPending: { reason: PrayerFailReason; closeAt: number; node: HarvestNodeView } | null = null;
  let drawingId: number | null = null;
  let trail: Pt[] = [];
  let fadedTrail: { pts: Pt[]; alpha: number; color: string } | null = null;
  let cachedRect: DOMRect | null = null;
  let lastTimerText = "";
  let lastUrgent = false;
  let lastFailBar = false;
  const sparks: Spark[] = [];
  const pops: PopText[] = [];

  closeBtn.onclick = () => {
    sfx.play("ui_click", 0.65);
    close();
  };

  function pickSchedule(tier: number, count: number): HolySignDef[] {
    const cross = ALL_SIGNS[0];
    // Tier 0: basic 5 signs (index 0..4); Tier 1: adds Sacred Seal (index 5); Tier 2: adds High Cross (index 6)
    const maxPool = tier >= 2 ? ALL_SIGNS.length : tier === 1 ? 6 : 5;
    const pool = ALL_SIGNS.slice(1, maxPool);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const picked: HolySignDef[] = [tier >= 2 ? ALL_SIGNS[6] : cross];
    for (let i = 0; i < count - 1; i++) {
      picked.push(pool[i % pool.length]);
    }
    return picked;
  }

  function syncBarTicks() {
    barWrapEl.querySelectorAll(".pray-bar-tick").forEach(t => t.remove());
    const n = activeSpec.signCount;
    for (let i = 1; i < n; i++) {
      const tick = document.createElement("span");
      tick.className = "pray-bar-tick";
      tick.style.left = `${((i / n) * 100).toFixed(2)}%`;
      barWrapEl.appendChild(tick);
    }
  }

  function syncPips() {
    pipsEl.replaceChildren();
    for (let i = 0; i < activeSpec.signCount; i++) {
      const pip = document.createElement("span");
      const st = signStates[i];
      const isAct = st === "pending" && i === currentSignIdx && !failPending;
      pip.className = `pray-pip${st === "done" ? " done" : st === "fail" ? " fail" : isAct ? " active" : ""}`;
      pipsEl.appendChild(pip);
    }
  }

  function syncHeader(remainingSec: number, force = false) {
    const clamped = Math.max(0, remainingSec);
    const txt = `${clamped.toFixed(1)}s`;
    if (force || txt !== lastTimerText) {
      lastTimerText = txt;
      timerPillEl.textContent = txt;
    }
    const signDeadline = (currentSignIdx + 1) * activeSpec.signWindow;
    const signLeft = signDeadline - elapsed;
    const isUrgent = !failPending && signStates[currentSignIdx] === "pending" && signLeft <= 0.85;
    const urgentFlag = isUrgent || Boolean(failPending);
    if (force || urgentFlag !== lastUrgent) {
      lastUrgent = urgentFlag;
      timerPillEl.classList.toggle("urgent", urgentFlag);
    }
    const failBar = Boolean(failPending);
    if (force || failBar !== lastFailBar) {
      lastFailBar = failBar;
      fillEl.classList.toggle("fail", failBar);
    }
    // GPU-only scaleX transform with smooth eased bar progress (zero snaps or layout reflow)
    const targetFrac = Math.max(0, Math.min(1, elapsed / Math.max(0.01, channelDuration)));
    if (force) displayBarFrac = targetFrac;
    else displayBarFrac += (targetFrac - displayBarFrac) * 0.22;
    fillEl.style.transform = `scaleX(${displayBarFrac.toFixed(4)})`;
  }

  function spawnSparks(cx: number, cy: number, color: string, count = 12) {
    const room = Math.max(0, 28 - sparks.length);
    const n = Math.min(count, room);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 130;
      sparks.push({
        x: cx + (Math.random() - 0.5) * 34,
        y: cy + (Math.random() - 0.5) * 28,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        size: i % 3 === 0 ? 7 : 5,
        color,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.24,
      });
    }
  }

  function spawnPop(x: number, y: number, text: string, color: string) {
    pops.push({ x, y, vy: -48, text, color, life: 0, maxLife: 0.65 });
  }

  function triggerFail(reason: PrayerFailReason, badPts?: Pt[]) {
    if (!activeNode || failPending) return;
    const node = activeNode;
    signStates[currentSignIdx] = "fail";
    failPending = { reason, closeAt: animTime + 0.44, node };
    drawingId = null;
    trail = [];
    if (badPts && badPts.length >= 2) {
      fadedTrail = { pts: [...badPts], alpha: 1, color: "#ff4438" };
    }
    shakeTime = 0.24;
    flashAlpha = 0.52;
    flashColor = "#ff3b30";
    spawnSparks(canvasEl.width * 0.5, canvasEl.height * 0.52, "#ff5c4d", 14);
    const label = reason === "missed" ? "TIME UP!" : "SIGN BROKEN!";
    spawnPop(canvasEl.width * 0.5, canvasEl.height * 0.46, label, "#ff685c");
    sfx.play("craft_miss", 0.72);
    statusEl.className = "fail";
    statusEl.textContent = reason === "missed" ? "Missed sign — blessing lost!" : "Sign broken — blessing lost!";
    syncPips();
    syncHeader(channelDuration - elapsed, true);
  }

  function openForAltar(node: HarvestNodeView, activeBuffCount = 0) {
    const tier = Math.max(0, Math.min(PRAYER_TIERS.length - 1, Math.floor(activeBuffCount)));
    activeSpec = PRAYER_TIERS[tier];
    channelDuration = activeSpec.signCount * activeSpec.signWindow;
    activeNode = node;
    schedule = pickSchedule(tier, activeSpec.signCount);
    signStates = new Array<"pending" | "done" | "fail">(activeSpec.signCount).fill("pending");
    currentSignIdx = 0;
    strokeIdx = 0;
    elapsed = 0;
    displayBarFrac = 0;
    signAppearAt = 0;
    signDoneAt = -1;
    animTime = 0;
    shakeTime = 0;
    flashAlpha = 0.26;
    flashColor = "#ffe880";
    failPending = null;
    drawingId = null;
    trail = [];
    fadedTrail = null;
    cachedRect = null;
    lastTimerText = "";
    sparks.length = 0;
    pops.length = 0;

    tierPillEl.hidden = !activeSpec.badgeText;
    tierPillEl.className = `pray-tier-pill ${activeSpec.badgeCls}`;
    tierPillEl.textContent = activeSpec.badgeText;
    statusEl.className = "";
    statusEl.textContent = `Draw: ${schedule[0].name} (1/${activeSpec.signCount})`;
    syncBarTicks();
    syncPips();
    syncHeader(channelDuration, true);
    el.hidden = false;
    opts.onLayout();
    drawStage();
  }

  function close() {
    activeNode = null;
    failPending = null;
    drawingId = null;
    trail = [];
    fadedTrail = null;
    cachedRect = null;
    sparks.length = 0;
    pops.length = 0;
    if (!el.hidden) {
      el.hidden = true;
      opts.onLayout();
    }
  }

  function clientToCanvas(clientX: number, clientY: number): Pt {
    const r = cachedRect ?? canvasEl.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * canvasEl.width,
      y: ((clientY - r.top) / Math.max(1, r.height)) * canvasEl.height,
    };
  }

  canvasEl.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!activeNode || failPending || signStates[currentSignIdx] !== "pending") return;
    e.preventDefault();
    e.stopPropagation();
    drawingId = e.pointerId;
    cachedRect = canvasEl.getBoundingClientRect();
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    trail = [clientToCanvas(e.clientX, e.clientY)];
  });

  canvasEl.addEventListener("pointermove", e => {
    if (e.pointerId !== drawingId || !activeNode || failPending) return;
    e.preventDefault();
    const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
    for (let k = 0; k < events.length; k++) {
      const ev = events[k];
      const pt = clientToCanvas(ev.clientX, ev.clientY);
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.5) {
        if (trail.length < 180) trail.push(pt);
        if (sparks.length < 24 && Math.random() < 0.22) {
          sparks.push({
            x: pt.x,
            y: pt.y,
            vx: (Math.random() - 0.5) * 32,
            vy: -18 - Math.random() * 28,
            size: 3.5,
            color: "#ffe98a",
            life: 0,
            maxLife: 0.26,
          });
        }
      }
    }
  });

  const finishStroke = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== drawingId) return;
    drawingId = null;
    cachedRect = null;
    try {
      if (canvasEl.hasPointerCapture(e.pointerId)) canvasEl.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures
    }
    const pts = trail;
    trail = [];
    if (cancelled || !activeNode || failPending || signStates[currentSignIdx] !== "pending") return;

    const len = polylineLength(pts);
    // Ignore tiny accidental tap jitter (< 16px on 240x196 canvas)
    if (len < 16) {
      statusEl.className = "";
      statusEl.textContent = `Trace the ${schedule[currentSignIdx].name}!`;
      return;
    }

    const sign = schedule[currentSignIdx];
    const targetStroke = sign.strokes[strokeIdx];
    const verdict = gradeHolyStroke(pts, targetStroke, activeSpec);

    if (verdict === "fail") {
      triggerFail("broken", pts);
      return;
    }

    fadedTrail = { pts: [...pts], alpha: 0.95, color: "#fff5b8" };
    const mid = targetStroke.pts[Math.floor(targetStroke.pts.length / 2)];
    spawnSparks(mid.x, mid.y, "#ffe575", 10);
    strokeIdx++;

    if (strokeIdx >= sign.strokes.length) {
      signStates[currentSignIdx] = "done";
      signDoneAt = animTime;
      flashAlpha = 0.38;
      flashColor = "#ffe87a";
      spawnSparks(canvasEl.width * 0.5, canvasEl.height * 0.52, "#fff3a8", 18);
      spawnPop(
        canvasEl.width * 0.5,
        canvasEl.height * 0.44,
        currentSignIdx === activeSpec.signCount - 1 ? "SANCTIFIED!" : "BLESSED!",
        "#ffe878"
      );
      sfx.play("prayer_sign", 0.92);
      statusEl.className = "blessed";
      statusEl.textContent =
        currentSignIdx === activeSpec.signCount - 1
          ? "Sanctified! Receiving blessing..."
          : `Blessed! (${currentSignIdx + 1}/${activeSpec.signCount}) Hold faith...`;
      syncPips();
      opts.onSignComplete(activeNode, currentSignIdx);
    } else {
      sfx.play("ui_click", 0.55);
      statusEl.className = "";
      statusEl.textContent = `Finish ${sign.name} (${strokeIdx + 1}/${sign.strokes.length})`;
    }
  };

  canvasEl.addEventListener("pointerup", e => finishStroke(e, false));
  canvasEl.addEventListener("pointercancel", e => finishStroke(e, true));

  const DASH_PATTERN = [13, 10];
  const SOLID_PATTERN: number[] = [];

  /** Smooth sub-pixel interpolation along a sampled polyline at normalized t in [0..1]. */
  function samplePolylineAt(pts: readonly Pt[], t: number): Pt {
    const n = pts.length;
    if (n === 0) return { x: 0, y: 0 };
    if (n === 1 || t <= 0) return pts[0];
    if (t >= 1) return pts[n - 1];
    const scaled = t * (n - 1);
    const i0 = Math.floor(scaled);
    const i1 = Math.min(n - 1, i0 + 1);
    const f = scaled - i0;
    return {
      x: pts[i0].x + (pts[i1].x - pts[i0].x) * f,
      y: pts[i0].y + (pts[i1].y - pts[i0].y) * f,
    };
  }

  /** Draw a continuous sub-pixel slice [t0..t1] of a polyline for silky traveling light sweeps. */
  function drawStrokeSlice(pts: readonly Pt[], t0: number, t1: number, strokeStyle: string, lineWidth: number) {
    if (pts.length < 2 || t1 <= t0) return;
    const a = Math.max(0, Math.min(1, t0));
    const b = Math.max(0, Math.min(1, t1));
    if (b - a < 0.004) return;
    const n = pts.length - 1;
    const pStart = samplePolylineAt(pts, a);
    const pEnd = samplePolylineAt(pts, b);
    const iStart = Math.floor(a * n) + 1;
    const iEnd = Math.floor(b * n);
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(SOLID_PATTERN);
    ctx.beginPath();
    ctx.moveTo(pStart.x, pStart.y);
    for (let i = iStart; i <= iEnd && i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.lineTo(pEnd.x, pEnd.y);
    ctx.stroke();
  }

  function drawStrokePolyline(
    pts: readonly Pt[],
    strokeStyle: string,
    lineWidth: number,
    dashed = false,
    dashOffset = 0
  ) {
    if (pts.length < 2) return;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(dashed ? DASH_PATTERN : SOLID_PATTERN);
    if (dashed) ctx.lineDashOffset = dashOffset;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  /** Quadratic-Bezier midpoint smoothing for user-drawn golden calligraphy trails. */
  function drawSmoothCurve(pts: readonly Pt[], strokeStyle: string, lineWidth: number) {
    if (pts.length < 2) return;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(SOLID_PATTERN);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) * 0.5;
        const my = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
  }

  function drawStage() {
    const W = canvasEl.width;
    const H = canvasEl.height;
    const sx = shakeTime > 0 ? Math.round((Math.random() - 0.5) * 10) : 0;
    const sy = shakeTime > 0 ? Math.round((Math.random() - 0.5) * 8) : 0;
    if (sx !== 0 || sy !== 0) {
      ctx.fillStyle = "#100d0a";
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(sx, sy);
    }
    ctx.drawImage(bgCanvas, 0, 0);

    const sign = schedule[currentSignIdx];
    const signState = signStates[currentSignIdx];

    if (sign) {
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 6.2);
      // Fast pre-baked radial glow stamp (zero per-frame createRadialGradient!)
      const glowImg = signState === "fail" ? glowFail : signState === "done" ? glowBlessed : glowGold;
      ctx.globalAlpha = signState === "done" ? 0.65 + pulse * 0.35 : 0.48 + pulse * 0.28;
      ctx.drawImage(glowImg, W * 0.5 - 92, H * 0.54 - 92, 184, 184);
      ctx.globalAlpha = 1;

      // Sign window countdown ring in top-right corner while pending
      if (signState === "pending" && !failPending) {
        const winLeft = Math.max(0, (currentSignIdx + 1) * activeSpec.signWindow - elapsed);
        const frac = Math.max(0, Math.min(1, winLeft / activeSpec.signWindow));
        const rx = W - 26;
        const ry = 25;
        const rr = 12;
        ctx.setLineDash(SOLID_PATTERN);
        ctx.beginPath();
        ctx.arc(rx, ry, rr, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,230,150,0.2)";
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx, ry, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.strokeStyle = frac < 0.35 ? "#ff5c4d" : "#ffe06e";
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }

      // Sign name carved softly at top-left
      ctx.font = "800 11px system-ui";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = signState === "fail" ? "rgba(255,120,108,0.9)" : "rgba(240,218,162,0.82)";
      ctx.fillText(sign.name.toUpperCase(), 16, 15);

      // Draw each stroke of the current holy sign — thick, bold, and silky-smooth!
      const enterAlpha = Math.min(1, Math.max(0.15, (animTime - signAppearAt) / 0.16));
      ctx.globalAlpha = enterAlpha;
      const rawOrb = (animTime * 0.78) % 1;
      // Smooth sine-eased glide along the entire stroke with zero discrete vertex stepping
      const orbU = 0.5 - 0.5 * Math.cos(rawOrb * Math.PI);
      const orbFade = rawOrb < 0.12 ? rawOrb / 0.12 : rawOrb > 0.88 ? (1 - rawOrb) / 0.12 : 1;

      for (let s = 0; s < sign.strokes.length; s++) {
        const st = sign.strokes[s];
        const isCompleted = signState === "done" || s < strokeIdx;
        const isActive = signState === "pending" && s === strokeIdx;
        if (signState === "fail") {
          drawStrokePolyline(st.pts, "rgba(255,74,62,0.7)", 10, false);
        } else if (isCompleted) {
          drawStrokePolyline(st.pts, "rgba(255,222,94,0.36)", 24, false);
          drawStrokePolyline(st.pts, "#fff6c2", 10, false);
        } else if (isActive) {
          // Soft outer sanctuary corridor + solid thick golden base line (zero jagged marching dashes)
          drawStrokePolyline(st.pts, "rgba(255,214,96,0.16)", 34, false);
          drawStrokePolyline(st.pts, `rgba(255,216,96,${(0.46 + pulse * 0.16).toFixed(2)})`, 9, false);

          // Silky sub-pixel traveling luminous ribbon gliding smoothly along the active line
          drawStrokeSlice(st.pts, orbU - 0.34, orbU, `rgba(255,232,128,${(0.52 * orbFade).toFixed(2)})`, 14);
          drawStrokeSlice(st.pts, orbU - 0.18, orbU, `rgba(255,250,210,${(0.88 * orbFade).toFixed(2)})`, 8.5);

          // Pulsing start beacon
          const p0 = st.pts[0];
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 10 + pulse * 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,230,115,0.28)";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(p0.x, p0.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff8cf";
          ctx.fill();

          // Smooth sub-pixel gliding orb head
          const op = samplePolylineAt(st.pts, orbU);
          ctx.beginPath();
          ctx.arc(op.x, op.y, 11.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,232,126,${(0.35 * orbFade).toFixed(2)})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(op.x, op.y, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,252,224,${(0.96 * orbFade).toFixed(2)})`;
          ctx.fill();
        } else {
          drawStrokePolyline(st.pts, "rgba(225,190,110,0.3)", 6.5, true, 0);
        }
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash(SOLID_PATTERN);
    }

    if (fadedTrail && fadedTrail.alpha > 0.02) {
      ctx.globalAlpha = fadedTrail.alpha;
      drawSmoothCurve(fadedTrail.pts, fadedTrail.color, 10);
      ctx.globalAlpha = 1;
    }

    if (trail.length >= 2) {
      drawSmoothCurve(trail, "rgba(255,216,84,0.36)", 22);
      drawSmoothCurve(trail, "#fff7c8", 9.5);
    }

    // Smooth sub-pixel sparks (no Math.round jitter)
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const a = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pop texts
    if (pops.length > 0) {
      ctx.font = "900 17px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < pops.length; i++) {
        const p = pops[i];
        const a = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = a;
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.lineWidth = 4;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
    }

    if (flashAlpha > 0.01) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = flashAlpha * 0.34;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    if (sx !== 0 || sy !== 0) {
      ctx.restore();
    }
  }

  function tick(dt: number) {
    if (!activeNode) return;
    if (!opts.isNodeAlive(activeNode.ref)) {
      close();
      return;
    }

    animTime += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.8);
    if (fadedTrail) {
      fadedTrail.alpha = Math.max(0, fadedTrail.alpha - dt * 2.4);
      if (fadedTrail.alpha <= 0.02) fadedTrail = null;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sparks.splice(i, 1);
      } else {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 90 * dt;
      }
    }

    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.life += dt;
      if (p.life >= p.maxLife) pops.splice(i, 1);
      else p.y += p.vy * dt;
    }

    if (failPending) {
      drawStage();
      if (animTime >= failPending.closeAt) {
        const { node, reason } = failPending;
        close();
        opts.onFail(node, reason);
      }
      return;
    }

    elapsed += dt;

    // Check if the player missed the current sign before its window expired
    if (elapsed >= (currentSignIdx + 1) * activeSpec.signWindow && signStates[currentSignIdx] !== "done") {
      triggerFail("missed");
      drawStage();
      return;
    }

    // Once the current sign is blessed, hold a brief 0.52s golden glow then cleanly advance to the next sign
    if (signStates[currentSignIdx] === "done" && signDoneAt >= 0 && animTime - signDoneAt >= SIGN_BLESS_HOLD) {
      if (currentSignIdx < activeSpec.signCount - 1) {
        currentSignIdx++;
        elapsed = currentSignIdx * activeSpec.signWindow;
        signAppearAt = animTime;
        signDoneAt = -1;
        strokeIdx = 0;
        drawingId = null;
        trail = [];
        statusEl.className = "";
        statusEl.textContent = `Draw: ${schedule[currentSignIdx].name} (${currentSignIdx + 1}/${activeSpec.signCount})`;
        sfx.play("ui_click", 0.42);
        syncPips();
      } else {
        const blessedNode = activeNode;
        close();
        opts.onSuccess(blessedNode);
        return;
      }
    }

    syncHeader(channelDuration - elapsed);
    drawStage();

    if (elapsed >= channelDuration && signStates.every(s => s === "done")) {
      const blessedNode = activeNode;
      close();
      opts.onSuccess(blessedNode);
    }
  }

  return {
    el,
    openForAltar,
    close,
    isOpen: () => !el.hidden && activeNode !== null,
    isDrawing: () => drawingId !== null,
    activeAltarRef: () => (activeNode ? activeNode.ref : null),
    tick,
  };
}
