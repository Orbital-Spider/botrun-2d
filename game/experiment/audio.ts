/**
 * Botrun 2D Audio Engine (Web Audio API).
 * - Medieval RPG SFX with slight pitch variation so repeated hits/steps feel organic.
 * - Continuous crossfaded daytime / nighttime meadow ambience + proximity campfire crackle.
 * - Occasional medieval travel music cues separated by long ambient stretches.
 */

export type SfxName =
  | "goldshot_charge"
  | "goldshot_hit"
  | "golden_potion"
  | "rescue_strike"
  | "level_up"
  | "level_holy"
  | "level_choir"
  | "level_thunder"
  | "shrine_ward"
  | "shrine_fortune"
  | "shrine_zeal"
  | "prayer_sign"
  | "player_death"
  | "human_death"
  | "grace_revive"
  | "wood_chop"
  | "tree_fall"
  | "mine_pick"
  | "vein_shatter"
  | "fish_cast"
  | "fish_plop"
  | "fish_bite"
  | "fish_reel"
  | "fish_splash"
  | "fish_catch"
  | "weapon_swoosh"
  | "unarmed_swing"
  | "hit_club"
  | "hit_blade"
  | "hit_punch"
  | "hit_unarmed"
  | "bow_shot"
  | "arrow_hit"
  | "special_slam"
  | "slime_splat"
  | "wolf_bite"
  | "wolf_death"
  | "beast_fowl_atk"
  | "beast_fowl_hurt"
  | "beast_hoof_atk"
  | "beast_hoof_hurt"
  | "beast_predator_atk"
  | "beast_predator_hurt"
  | "beast_spider_atk"
  | "beast_spider_hurt"
  | "beast_slime_atk"
  | "beast_slime_hurt"
  | "skeleton_atk"
  | "skeleton_hurt"
  | "skeleton_death"
  | "parry_clang"
  | "parry_counter"
  | "npc_telegraph"
  | "treasure_mob"
  | "cc_stun"
  | "status_bleed"
  | "status_frost"
  | "craft_wood"
  | "craft_fletch"
  | "craft_tip"
  | "craft_finish"
  | "craft_miss"
  | "eat_bite"
  | "reveal_warlord"
  | "reveal_haven"
  | "reveal_mystery"
  | "coin_pickup"
  | "chest_open"
  | "equip_gear"
  | "combine_upgrade"
  | "ui_click"
  | "footstep"
  | "goblin_quip_1"
  | "goblin_quip_2"
  | "goblin_quip_3"
  | "goblin_quip_4"
  | "goblin_quip_5";

import { GOBLIN_QUIPS } from "./data/strings";

export { GOBLIN_QUIPS };

interface SfxSpec {
  urls: readonly string[];
  volume: number;
  jitter?: number;
  bassBoost?: number;
  lowpassHz?: number;
  combatBus?: boolean;
  combatPriority?: boolean;
}

const SFX_FILES: Record<SfxName, SfxSpec> = {
  goldshot_charge: { urls: ["./audio/goldshot-charge.wav"], volume: 0.46, jitter: 0.03, bassBoost: 4.5 },
  goldshot_hit: {
    urls: ["./audio/goldshot-hit.wav"],
    volume: 0.50,
    jitter: 0.05,
    bassBoost: 4.5,
    combatBus: true,
    combatPriority: true,
  },
  golden_potion: { urls: ["./audio/golden-potion.wav"], volume: 0.72, jitter: 0.03 },
  rescue_strike: { urls: ["./audio/rescue-strike.wav"], volume: 0.58, jitter: 0.01 },
  level_up: { urls: ["./audio/level-up.wav"], volume: 0.72, jitter: 0.01, bassBoost: 3.5 },
  level_holy: { urls: ["./audio/level-holy.wav"], volume: 0.07, jitter: 0.02, bassBoost: 1 },
  level_choir: { urls: ["./audio/level-choir.wav"], volume: 0.52, jitter: 0.01 },
  level_thunder: { urls: ["./audio/level-thunder.wav"], volume: 0.78, jitter: 0.05, bassBoost: 4, lowpassHz: 480 },
  shrine_ward: { urls: ["./audio/shrine-ward.wav"], volume: 0.84, jitter: 0.01 },
  shrine_fortune: { urls: ["./audio/shrine-fortune.wav"], volume: 0.84, jitter: 0.01 },
  shrine_zeal: { urls: ["./audio/shrine-zeal.wav"], volume: 0.84, jitter: 0.01 },
  prayer_sign: { urls: ["./audio/prayer-sign.wav"], volume: 0.62, jitter: 0.04 },
  player_death: { urls: ["./audio/player-death.wav"], volume: 0.85, jitter: 0.01 },
  human_death: {
    urls: ["./audio/human-death-1.wav", "./audio/human-death-2.wav", "./audio/human-death-3.wav"],
    volume: 0.56,
    jitter: 0.05,
    combatBus: true,
  },
  skeleton_atk: {
    urls: ["./audio/skeleton-atk-1.wav", "./audio/skeleton-atk-2.wav", "./audio/skeleton-atk-3.wav"],
    volume: 0.44,
    jitter: 0.07,
    combatBus: true,
  },
  skeleton_hurt: {
    urls: ["./audio/skeleton-hurt-1.wav", "./audio/skeleton-hurt-2.wav", "./audio/skeleton-hurt-3.wav"],
    volume: 0.48,
    jitter: 0.07,
    combatBus: true,
  },
  skeleton_death: {
    urls: ["./audio/skeleton-death-1.wav", "./audio/skeleton-death-2.wav", "./audio/skeleton-death-3.wav"],
    volume: 0.56,
    jitter: 0.06,
    combatBus: true,
  },
  grace_revive: { urls: ["./audio/grace-revive.wav"], volume: 0.85, jitter: 0.01 },
  wood_chop: {
    urls: ["./audio/wood-chop-1.wav", "./audio/wood-chop-2.wav", "./audio/wood-chop-3.wav"],
    volume: 0.74,
    jitter: 0.08,
  },
  tree_fall: {
    urls: ["./audio/tree-fall-1.wav", "./audio/tree-fall-2.wav"],
    volume: 0.78,
    jitter: 0.05,
    bassBoost: 3.0,
  },
  mine_pick: {
    urls: ["./audio/mine-pick-1.wav", "./audio/mine-pick-2.wav", "./audio/mine-pick-3.wav"],
    volume: 0.62,
    jitter: 0.08,
  },
  vein_shatter: {
    urls: ["./audio/vein-shatter-1.wav", "./audio/vein-shatter-2.wav"],
    volume: 0.68,
    jitter: 0.06,
    bassBoost: 2.5,
  },
  fish_cast: {
    urls: ["./audio/fish-cast-1.wav", "./audio/fish-cast-2.wav"],
    volume: 0.56,
    jitter: 0.07,
  },
  fish_plop: {
    urls: ["./audio/fish-plop-1.wav", "./audio/fish-plop-2.wav", "./audio/fish-plop-3.wav"],
    volume: 0.64,
    jitter: 0.08,
  },
  fish_bite: {
    urls: ["./audio/fish-bite-1.wav", "./audio/fish-bite-2.wav"],
    volume: 0.78,
    jitter: 0.04,
  },
  fish_reel: {
    urls: ["./audio/fish-reel-1.wav", "./audio/fish-reel-2.wav"],
    volume: 0.44,
    jitter: 0.09,
  },
  fish_splash: {
    urls: ["./audio/fish-splash-1.wav", "./audio/fish-splash-2.wav", "./audio/fish-splash-3.wav"],
    volume: 0.58,
    jitter: 0.09,
  },
  fish_catch: {
    urls: ["./audio/fish-catch-1.wav", "./audio/fish-catch-2.wav"],
    volume: 0.76,
    jitter: 0.03,
  },
  weapon_swoosh: {
    urls: ["./audio/weapon-swoosh.wav", "./audio/weapon-swoosh-2.wav", "./audio/weapon-swoosh-3.wav"],
    volume: 0.27,
    jitter: 0.1,
    combatBus: true,
  },
  unarmed_swing: {
    urls: ["./audio/unarmed-swing-1.wav", "./audio/unarmed-swing-2.wav", "./audio/unarmed-swing-3.wav"],
    volume: 0.25,
    jitter: 0.08,
    combatBus: true,
  },
  hit_club: {
    urls: ["./audio/hit-club.wav", "./audio/hit-club-2.wav", "./audio/hit-club-3.wav"],
    volume: 0.35,
    jitter: 0.08,
    combatBus: true,
  },
  hit_blade: {
    urls: ["./audio/hit-blade.wav", "./audio/hit-blade-2.wav", "./audio/hit-blade-3.wav"],
    volume: 0.35,
    jitter: 0.08,
    combatBus: true,
  },
  hit_punch: {
    urls: ["./audio/hit-unarmed-1.wav", "./audio/hit-unarmed-2.wav", "./audio/hit-unarmed-3.wav"],
    volume: 0.34,
    jitter: 0.08,
    combatBus: true,
  },
  hit_unarmed: {
    urls: ["./audio/hit-unarmed-1.wav", "./audio/hit-unarmed-2.wav", "./audio/hit-unarmed-3.wav"],
    volume: 0.34,
    jitter: 0.08,
    combatBus: true,
  },
  bow_shot: {
    urls: ["./audio/bow-shot.wav", "./audio/bow-shot-2.wav", "./audio/bow-shot-3.wav"],
    volume: 0.37,
    jitter: 0.06,
    combatBus: true,
  },
  arrow_hit: {
    urls: ["./audio/arrow-hit-1.wav", "./audio/arrow-hit-2.wav", "./audio/arrow-hit-3.wav"],
    volume: 0.36,
    jitter: 0.06,
    combatBus: true,
  },
  special_slam: {
    urls: ["./audio/special-slam.wav"],
    volume: 0.46,
    jitter: 0.05,
    combatBus: true,
    combatPriority: true,
  },
  slime_splat: {
    urls: ["./audio/slime-splat.wav", "./audio/beast-slime-atk-1.wav", "./audio/beast-slime-hurt-1.wav"],
    volume: 0.37,
    jitter: 0.08,
    combatBus: true,
  },
  wolf_bite: {
    urls: ["./audio/beast-predator-atk-1.wav", "./audio/beast-predator-atk-2.wav", "./audio/beast-predator-atk-3.wav"],
    volume: 0.35,
    jitter: 0.08,
    combatBus: true,
  },
  wolf_death: { urls: ["./audio/wolf-death.wav"], volume: 0.37, jitter: 0.06, combatBus: true },
  beast_fowl_atk: {
    urls: ["./audio/beast-fowl-atk-1.wav", "./audio/beast-fowl-atk-2.wav", "./audio/beast-fowl-atk-3.wav"],
    volume: 0.32,
    jitter: 0.08,
    combatBus: true,
  },
  beast_fowl_hurt: {
    urls: ["./audio/beast-fowl-hurt-1.wav", "./audio/beast-fowl-hurt-2.wav", "./audio/beast-fowl-hurt-3.wav"],
    volume: 0.30,
    jitter: 0.08,
    combatBus: true,
  },
  beast_hoof_atk: {
    urls: ["./audio/beast-hoof-atk-1.wav", "./audio/beast-hoof-atk-2.wav", "./audio/beast-hoof-atk-3.wav"],
    volume: 0.36,
    jitter: 0.07,
    combatBus: true,
  },
  beast_hoof_hurt: {
    urls: ["./audio/beast-hoof-hurt-1.wav", "./audio/beast-hoof-hurt-2.wav", "./audio/beast-hoof-hurt-3.wav"],
    volume: 0.32,
    jitter: 0.07,
    combatBus: true,
  },
  beast_predator_atk: {
    urls: ["./audio/beast-predator-atk-1.wav", "./audio/beast-predator-atk-2.wav", "./audio/beast-predator-atk-3.wav"],
    volume: 0.36,
    jitter: 0.07,
    combatBus: true,
  },
  beast_predator_hurt: {
    urls: ["./audio/beast-predator-hurt-1.wav", "./audio/beast-predator-hurt-2.wav", "./audio/beast-predator-hurt-3.wav"],
    volume: 0.32,
    jitter: 0.07,
    combatBus: true,
  },
  beast_spider_atk: {
    urls: ["./audio/beast-spider-atk-1.wav", "./audio/beast-spider-atk-2.wav", "./audio/beast-spider-atk-3.wav"],
    volume: 0.34,
    jitter: 0.08,
    combatBus: true,
  },
  beast_spider_hurt: {
    urls: ["./audio/beast-spider-hurt-1.wav", "./audio/beast-spider-hurt-2.wav", "./audio/beast-spider-hurt-3.wav"],
    volume: 0.31,
    jitter: 0.08,
    combatBus: true,
  },
  beast_slime_atk: {
    urls: ["./audio/beast-slime-atk-1.wav", "./audio/beast-slime-atk-2.wav", "./audio/beast-slime-atk-3.wav"],
    volume: 0.35,
    jitter: 0.08,
    combatBus: true,
  },
  beast_slime_hurt: {
    urls: ["./audio/beast-slime-hurt-1.wav", "./audio/beast-slime-hurt-2.wav", "./audio/beast-slime-hurt-3.wav"],
    volume: 0.32,
    jitter: 0.08,
    combatBus: true,
  },
  parry_clang: {
    urls: ["./audio/parry-clang-1.wav", "./audio/parry-clang-2.wav", "./audio/parry-clang-3.wav"],
    volume: 0.58,
    jitter: 0.05,
    combatBus: true,
    combatPriority: true,
  },
  parry_counter: {
    urls: ["./audio/parry-counter-1.wav", "./audio/parry-counter-2.wav"],
    volume: 0.68,
    jitter: 0.04,
    bassBoost: 3.5,
    combatBus: true,
    combatPriority: true,
  },
  npc_telegraph: {
    urls: ["./audio/npc-telegraph-1.wav", "./audio/npc-telegraph-2.wav"],
    volume: 0.50,
    jitter: 0.05,
    combatBus: true,
    combatPriority: true,
  },
  treasure_mob: {
    urls: ["./audio/treasure-mob-1.wav"],
    volume: 0.66,
    jitter: 0.03,
  },
  cc_stun: {
    urls: ["./audio/cc-stun-1.wav", "./audio/cc-stun-2.wav"],
    volume: 0.48,
    jitter: 0.06,
    bassBoost: 2.5,
    combatBus: true,
  },
  status_bleed: {
    urls: ["./audio/status-bleed-1.wav"],
    volume: 0.38,
    jitter: 0.07,
    combatBus: true,
  },
  status_frost: {
    urls: ["./audio/status-frost-1.wav"],
    volume: 0.40,
    jitter: 0.07,
    combatBus: true,
  },
  craft_wood: {
    urls: ["./audio/craft-wood-1.wav", "./audio/craft-wood-2.wav"],
    volume: 0.72,
    jitter: 0.04,
  },
  craft_fletch: {
    urls: ["./audio/craft-fletch-1.wav", "./audio/craft-fletch-2.wav"],
    volume: 0.74,
    jitter: 0.04,
  },
  craft_tip: {
    urls: ["./audio/craft-tip-1.wav", "./audio/craft-tip-2.wav"],
    volume: 0.74,
    jitter: 0.04,
  },
  craft_finish: {
    urls: ["./audio/craft-finish-1.wav", "./audio/craft-finish-2.wav"],
    volume: 0.80,
    jitter: 0.03,
  },
  craft_miss: {
    urls: ["./audio/craft-miss-1.wav"],
    volume: 0.68,
    jitter: 0.04,
  },
  eat_bite: {
    urls: ["./audio/eat-bite-1.wav", "./audio/eat-bite-2.wav"],
    volume: 0.56,
    jitter: 0.06,
  },
  reveal_warlord: { urls: ["./audio/reveal-warlord.wav"], volume: 0.80, jitter: 0.01 },
  reveal_haven: { urls: ["./audio/reveal-haven.wav"], volume: 0.74, jitter: 0.01 },
  reveal_mystery: { urls: ["./audio/reveal-mystery.wav"], volume: 0.76, jitter: 0.01 },
  coin_pickup: { urls: ["./audio/coin-pickup.wav"], volume: 0.45, jitter: 0.08 },
  chest_open: { urls: ["./audio/chest-open.wav", "./audio/chest-open-2.wav"], volume: 0.68, jitter: 0.03 },
  equip_gear: { urls: ["./audio/equip-gear.wav"], volume: 0.52, jitter: 0.06 },
  combine_upgrade: { urls: ["./audio/combine-upgrade.wav"], volume: 0.74, jitter: 0.02 },
  ui_click: { urls: ["./audio/ui-click.wav"], volume: 0.38, jitter: 0.05 },
  footstep: {
    urls: ["./audio/footstep.wav", "./audio/footstep-2.wav", "./audio/footstep-3.wav"],
    volume: 0.22,
    jitter: 0.1,
  },
  goblin_quip_1: { urls: ["./audio/goblin-quip-1.wav"], volume: 0.78, jitter: 0.02 },
  goblin_quip_2: { urls: ["./audio/goblin-quip-2.wav"], volume: 0.78, jitter: 0.02 },
  goblin_quip_3: { urls: ["./audio/goblin-quip-3.wav"], volume: 0.78, jitter: 0.02 },
  goblin_quip_4: { urls: ["./audio/goblin-quip-4.wav"], volume: 0.78, jitter: 0.02 },
  goblin_quip_5: { urls: ["./audio/goblin-quip-5.wav"], volume: 0.78, jitter: 0.02 },
};

const SFX_NAMES = Object.keys(SFX_FILES) as SfxName[];
const SFX_ID_MAP = new Map<SfxName, number>(SFX_NAMES.map((name, idx) => [name, idx]));

// Zero-GC combat SFX voice limiter: <= 3 total combat voices per 45 ms, <= 2 per SfxName.
const COMBAT_WINDOW_MS = 45;
const MAX_COMBAT_VOICES_WINDOW = 3;
const MAX_COMBAT_PER_SFX_WINDOW = 2;

const AMBIENCE_FILES = {
  day: "./audio/ambience-day.wav",
  night: "./audio/ambience-night.wav",
  campfire: "./audio/ambience-campfire.wav",
} as const;

const MUSIC_TRACKS = ["./audio/music-travel-1.mp3", "./audio/music-travel-2.mp3"];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private muted = false;
  private paused = false;
  private unlocked = false;
  private backgrounded = false;

  // Ambience looping channels
  private ambGains: Partial<Record<keyof typeof AMBIENCE_FILES, GainNode>> = {};
  private ambSources: AudioBufferSourceNode[] = [];
  private ambStarted = false;
  // Synthesized cozy weather ambience channels (drizzle/light rain, heavy downpour, storm wind)
  private rainLightGain: GainNode | null = null;
  private rainHeavyGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private glideGain: GainNode | null = null;
  private glideOsc: OscillatorNode | null = null;
  private glideNoiseSrc: AudioBufferSourceNode | null = null;
  private wingFlapBuffers: AudioBuffer[] | null = null;
  private lastWingFlapIdx = -1;
  private lastWingFlapAt = 0;

  // Active campfire cooking sizzle loop
  private sizzleSrc: AudioBufferSourceNode | null = null;
  private sizzleGain: GainNode | null = null;

  // Stardew-style reactive fishing reel-in / reel-out loop & cached click/noise buffers
  private fishReelSpoolSrc: AudioBufferSourceNode | null = null;
  private fishReelSpoolFilter: BiquadFilterNode | null = null;
  private fishReelSpoolGain: GainNode | null = null;
  private fishClickBuf: AudioBuffer | null = null;
  private fishLostNoiseBuf: AudioBuffer | null = null;
  private fishReelClickTimer = 0;

  // Cached pre-synthesized stereo thunder buffers (built once per AudioContext to avoid mid-frame storm hitches)
  private thunderBuffers: AudioBuffer[] | null = null;
  private thunderCrackBuf: AudioBuffer | null = null;

  // Occasional music state (Web Audio API so mobile browsers never hold an OS media session or block autoplay)
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTrackIdx = 0;
  private musicPlaying = false;
  private musicLoading = false;
  private musicToken = 0;
  private nextMusicAt = 16; // start with ~16s of meadow ambience before first cue
  private elapsed = 0;
  private stepTimer = 0;
  private lastGoblinQuip = -1;
  private preloadTimer: number | null = null;
  private unlockGen = 0;

  // Multi-variant SfxPool round-robin + anti-repeat state (indexed by SFX_ID_MAP, zero-GC)
  private readonly sfxCursor = new Int16Array(SFX_NAMES.length).fill(-1);
  private readonly sfxLastIdx = new Int16Array(SFX_NAMES.length).fill(-1);
  private lastSelectedUrl = "";

  // Zero-GC fixed ring buffer for combat SFX voice limiter (<= 3 total / 45 ms, <= 2 per SfxName)
  private readonly combatVoiceTimes = new Float64Array(MAX_COMBAT_VOICES_WINDOW).fill(-1e9);
  private readonly combatVoiceIds = new Int16Array(MAX_COMBAT_VOICES_WINDOW).fill(-1);
  private readonly combatVoicePriority = new Uint8Array(MAX_COMBAT_VOICES_WINDOW);
  private readonly combatVoiceSrcs: (AudioBufferSourceNode | null)[] = new Array(MAX_COMBAT_VOICES_WINDOW).fill(null);
  private readonly combatVoiceGains: (GainNode | null)[] = new Array(MAX_COMBAT_VOICES_WINDOW).fill(null);

  constructor() {
    const unlock = () => {
      if (document.hidden) return;
      this.backgrounded = false;
      this.unlock();
      this.resumeFromBackground();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    // Suspend audio immediately whenever the app is backgrounded, alt-tabbed, screen dims/locks, or closed.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden || document.visibilityState !== "visible") {
        this.suspendForBackground();
      } else {
        this.resumeFromBackground();
      }
    });
    window.addEventListener("blur", () => {
      this.suspendForBackground();
    });
    window.addEventListener("focus", () => {
      if (!document.hidden) this.resumeFromBackground();
    });
    window.addEventListener("pagehide", (e) => {
      this.suspendForBackground();
      if (!e.persisted) this.teardown();
    });
    window.addEventListener("pageshow", () => {
      if (!document.hidden) this.resumeFromBackground();
    });
    document.addEventListener("freeze", () => {
      this.suspendForBackground();
    });
    document.addEventListener("resume", () => {
      if (!document.hidden) this.resumeFromBackground();
    });
    window.addEventListener("beforeunload", () => {
      this.teardown();
    });
  }

  private targetMasterGain(): number {
    if (this.muted || this.backgrounded) return 0;
    return this.paused ? 0.15 : 1;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.targetMasterGain();
    this.master.connect(this.ctx.destination);
    this.ctx.onstatechange = () => {
      if (!this.ctx) return;
      if ((this.backgrounded || document.hidden) && this.ctx.state === "running") {
        void this.ctx.suspend().catch(() => {});
      }
    };
    return this.ctx;
  }

  private suspendForBackground() {
    this.backgrounded = true;
    this.stopFishingReel();
    if (this.master && this.ctx) {
      try {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch {
        // ignore if context is already closed
      }
    }
    if (this.ctx && this.ctx.state === "running") {
      void this.ctx.suspend().catch(() => {});
    }
  }

  private resumeFromBackground() {
    if (document.hidden || document.visibilityState !== "visible") return;
    this.backgrounded = false;
    if (!this.ctx || !this.master) return;
    try {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.targetMasterGain(), now, 0.04);
    } catch {
      // ignore
    }
    if (this.ctx.state !== "running" && this.ctx.state !== "closed") {
      void this.ctx.resume().catch(() => {});
    }
  }

  private teardown() {
    this.suspendForBackground();
    this.stopCookSizzle();
    this.stopFishingReel();
    this.stopMusic(0);
    for (const src of this.ambSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.ambSources = [];
    this.ambGains = {};
    this.rainLightGain = null;
    this.rainHeavyGain = null;
    this.windGain = null;
    if (this.glideOsc) {
      try { this.glideOsc.stop(); } catch { /* ignore */ }
      this.glideOsc = null;
    }
    if (this.glideNoiseSrc) {
      try { this.glideNoiseSrc.stop(); } catch { /* ignore */ }
      this.glideNoiseSrc = null;
    }
    this.glideGain = null;
    this.ambStarted = false;
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.master = null;
    this.unlocked = false;
    this.unlockGen++;
    if (this.preloadTimer !== null) {
      window.clearTimeout(this.preloadTimer);
      this.preloadTimer = null;
    }
    this.resetCombatVoiceLimiter();
    this.buffers.clear();
    this.loading.clear();
    this.thunderBuffers = null;
    this.thunderCrackBuf = null;
    this.wingFlapBuffers = null;
    this.lastWingFlapIdx = -1;
    this.lastWingFlapAt = 0;
  }

  private resetCombatVoiceLimiter() {
    this.combatVoiceTimes.fill(-1e9);
    this.combatVoiceIds.fill(-1);
    this.combatVoicePriority.fill(0);
    for (let i = 0; i < MAX_COMBAT_VOICES_WINDOW; i++) {
      this.combatVoiceSrcs[i] = null;
      this.combatVoiceGains[i] = null;
    }
  }

  /**
   * Zero-GC combat voice gate:
   * - Allows at most MAX_COMBAT_VOICES_WINDOW (3) combat triggers within COMBAT_WINDOW_MS (45 ms),
   *   and at most MAX_COMBAT_PER_SFX_WINDOW (2) of the same SfxName within 45 ms.
   * - Priority triggers (special_slam / goldshot_hit) may cleanly duck-replace the oldest active
   *   non-priority combat voice so total voices never exceed 3 in 45 ms.
   */
  private tryAcquireCombatVoice(name: SfxName, isPriority: boolean, nowMs: number): number {
    const id = SFX_ID_MAP.get(name) ?? -1;
    let activeTotal = 0;
    let activeSame = 0;
    let expiredSlot = -1;
    let expiredOldest = Infinity;
    let nonPrioSlot = -1;
    let nonPrioOldest = Infinity;

    for (let i = 0; i < MAX_COMBAT_VOICES_WINDOW; i++) {
      const ts = this.combatVoiceTimes[i];
      if (nowMs - ts < COMBAT_WINDOW_MS) {
        activeTotal++;
        if (this.combatVoiceIds[i] === id) activeSame++;
        if (this.combatVoicePriority[i] === 0 && ts < nonPrioOldest) {
          nonPrioOldest = ts;
          nonPrioSlot = i;
        }
      } else if (ts < expiredOldest) {
        expiredOldest = ts;
        expiredSlot = i;
      }
    }

    if (activeSame >= MAX_COMBAT_PER_SFX_WINDOW) return -1;

    let slot = -1;
    if (activeTotal < MAX_COMBAT_VOICES_WINDOW && expiredSlot !== -1) {
      slot = expiredSlot;
    } else if (isPriority && nonPrioSlot !== -1) {
      // Smoothly duck & stop the oldest non-priority combat voice so total stays <= 3 in 45 ms
      const prevSrc = this.combatVoiceSrcs[nonPrioSlot];
      const prevGain = this.combatVoiceGains[nonPrioSlot];
      if (prevSrc && this.ctx && this.ctx.state === "running") {
        try {
          const t = this.ctx.currentTime;
          if (prevGain) {
            prevGain.gain.cancelScheduledValues(t);
            prevGain.gain.setValueAtTime(prevGain.gain.value, t);
            prevGain.gain.linearRampToValueAtTime(0.0001, t + 0.005);
          }
          prevSrc.stop(t + 0.006);
        } catch {
          // ignore if already stopped
        }
      }
      slot = nonPrioSlot;
    } else {
      return -1;
    }

    this.combatVoiceTimes[slot] = nowMs;
    this.combatVoiceIds[slot] = id;
    this.combatVoicePriority[slot] = isPriority ? 1 : 0;
    this.combatVoiceSrcs[slot] = null;
    this.combatVoiceGains[slot] = null;
    return slot;
  }

  /** Read-only check to short-circuit dropped combat triggers with zero work/cursor churn. */
  private canAcceptCombatVoice(name: SfxName, isPriority: boolean, nowMs: number): boolean {
    const id = SFX_ID_MAP.get(name) ?? -1;
    let activeTotal = 0;
    let activeSame = 0;
    let hasNonPrio = false;
    for (let i = 0; i < MAX_COMBAT_VOICES_WINDOW; i++) {
      const ts = this.combatVoiceTimes[i];
      if (nowMs - ts < COMBAT_WINDOW_MS) {
        activeTotal++;
        if (this.combatVoiceIds[i] === id) activeSame++;
        if (this.combatVoicePriority[i] === 0) hasNonPrio = true;
      }
    }
    if (activeSame >= MAX_COMBAT_PER_SFX_WINDOW) return false;
    if (activeTotal < MAX_COMBAT_VOICES_WINDOW) return true;
    return isPriority && hasNonPrio;
  }

  /** Round-robin + anti-repeat variant selector for multi-sample SfxPool entries (zero-GC: sets this.lastSelectedUrl). */
  private selectVariantBuffer(name: SfxName): AudioBuffer | null {
    const urls = SFX_FILES[name].urls;
    const n = urls.length;
    if (n <= 1) {
      const url = urls[0];
      this.lastSelectedUrl = url;
      return this.buffers.get(url) ?? null;
    }

    const sfxId = SFX_ID_MAP.get(name) ?? 0;
    const prevCursor = this.sfxCursor[sfxId];
    const lastIdx = this.sfxLastIdx[sfxId];

    let idx: number;
    if (n === 2) {
      idx = lastIdx === 0 ? 1 : 0;
    } else {
      // Round-robin with slight randomization when >= 3 variants, guaranteed non-repeating consecutively
      const step = prevCursor < 0 ? 0 : Math.random() < 0.35 ? 2 : 1;
      idx = ((prevCursor < 0 ? 0 : prevCursor) + step) % n;
      if (idx === lastIdx) idx = (idx + 1) % n;
    }
    this.sfxCursor[sfxId] = idx;

    const chosenUrl = urls[idx];
    const chosenBuf = this.buffers.get(chosenUrl);
    if (chosenBuf) {
      this.sfxLastIdx[sfxId] = idx;
      this.lastSelectedUrl = chosenUrl;
      return chosenBuf;
    }

    // Selected variant is still preloading: kick off its decode and play any already-cached variant (prefer non-repeat)
    void this.loadBuffer(chosenUrl);
    for (let offset = 1; offset < n; offset++) {
      const altIdx = (idx + offset) % n;
      if (altIdx === lastIdx) continue;
      const altBuf = this.buffers.get(urls[altIdx]);
      if (altBuf) {
        this.sfxLastIdx[sfxId] = altIdx;
        this.lastSelectedUrl = urls[altIdx];
        return altBuf;
      }
    }
    if (lastIdx >= 0 && lastIdx < n) {
      const lastBuf = this.buffers.get(urls[lastIdx]);
      if (lastBuf) {
        this.lastSelectedUrl = urls[lastIdx];
        return lastBuf;
      }
    }

    // No variant cached yet — load primary [0] first
    this.sfxLastIdx[sfxId] = 0;
    this.lastSelectedUrl = urls[0];
    return null;
  }

  unlock() {
    if (document.hidden || this.backgrounded) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state !== "running" && ctx.state !== "closed") {
      void ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      const gen = ++this.unlockGen;
      void this.startAmbience();
      // Phase 1: Immediately decode core primary [0] WAVs (including starter unarmed swings/hits).
      const priority: SfxName[] = [
        "ui_click",
        "footstep",
        "unarmed_swing",
        "hit_unarmed",
        "weapon_swoosh",
        "hit_club",
        "hit_blade",
        "coin_pickup",
        "level_thunder",
      ];
      const queuedUrls = new Set<string>();
      for (const name of priority) {
        const u = SFX_FILES[name].urls[0];
        queuedUrls.add(u);
        void this.loadBuffer(u);
      }

      // Phase 2: Stagger remaining primary [0] URLs first (meadow beasts, bows, eating), then variant [1..N] URLs by tier.
      const queued: string[] = [];
      const enqueueUrl = (u: string | undefined) => {
        if (!u || queuedUrls.has(u)) return;
        queuedUrls.add(u);
        queued.push(u);
      };
      const earlyRest: SfxName[] = [
        "beast_fowl_atk",
        "beast_fowl_hurt",
        "beast_hoof_atk",
        "beast_hoof_hurt",
        "eat_bite",
        "bow_shot",
        "arrow_hit",
        "beast_slime_atk",
        "beast_slime_hurt",
        "beast_predator_atk",
        "beast_predator_hurt",
        "beast_spider_atk",
        "beast_spider_hurt",
        "slime_splat",
        "wolf_death",
        "human_death",
        "wood_chop",
        "tree_fall",
        "prayer_sign",
        "special_slam",
        "goldshot_hit",
        "chest_open",
      ];
      for (const name of earlyRest) enqueueUrl(SFX_FILES[name].urls[0]);
      for (const name of SFX_NAMES) enqueueUrl(SFX_FILES[name].urls[0]);
      let maxVariants = 1;
      for (const name of SFX_NAMES) {
        if (SFX_FILES[name].urls.length > maxVariants) maxVariants = SFX_FILES[name].urls.length;
      }
      for (let v = 1; v < maxVariants; v++) {
        for (const name of SFX_NAMES) enqueueUrl(SFX_FILES[name].urls[v]);
      }

      let idx = 0;
      const loadNextBatch = () => {
        this.preloadTimer = null;
        if (gen !== this.unlockGen || !this.unlocked || !this.ctx) return;
        if (this.backgrounded) {
          if (idx < queued.length) this.preloadTimer = window.setTimeout(loadNextBatch, 400);
          return;
        }
        const end = Math.min(queued.length, idx + 3);
        for (; idx < end; idx++) void this.loadBuffer(queued[idx]);
        if (idx < queued.length) this.preloadTimer = window.setTimeout(loadNextBatch, 140);
      };
      this.preloadTimer = window.setTimeout(loadNextBatch, 220);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx && !this.backgrounded) {
      this.master.gain.setTargetAtTime(this.targetMasterGain(), this.ctx.currentTime, 0.05);
    }
  }

  /** Duck all sound to 15% while paused (0% if muted). */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (this.master && this.ctx && !this.backgrounded) {
      this.master.gain.setTargetAtTime(this.targetMasterGain(), this.ctx.currentTime, 0.06);
    }
  }

  /** Start continuous meat-on-fire sizzle & crackle while the cooking gauge is running. */
  startCookSizzle() {
    this.stopCookSizzle();
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    // 1.5s looping organic sizzle buffer (fine hiss + random fat-crackle pops)
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      const crackle = Math.random() < 0.0022 ? (Math.random() * 2 - 1) * 2.8 : 0;
      last = last * 0.35 + white * 0.65;
      data[i] = Math.max(-1, Math.min(1, last * 0.45 + crackle));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1750;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3400;
    bp.Q.value = 0.7;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.08);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);
    src.start(now);

    this.sizzleSrc = src;
    this.sizzleGain = gain;
  }

  /** Smoothly stop the active cooking sizzle loop. */
  stopCookSizzle() {
    const src = this.sizzleSrc;
    const gain = this.sizzleGain;
    this.sizzleSrc = null;
    this.sizzleGain = null;
    if (!src) return;
    try {
      if (gain && this.ctx && this.ctx.state === "running") {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        src.stop(now + 0.1);
      } else {
        src.stop();
        src.disconnect();
      }
    } catch {
      // ignore
    }
  }

  /** Play a random spoken English Goblin Trader greeting/quip and return its subtitle text. */
  playGoblinQuip(): string {
    let idx = Math.floor(Math.random() * GOBLIN_QUIPS.length);
    if (GOBLIN_QUIPS.length > 1 && idx === this.lastGoblinQuip) {
      idx = (idx + 1) % GOBLIN_QUIPS.length;
    }
    this.lastGoblinQuip = idx;
    const line = GOBLIN_QUIPS[idx];
    this.play(line.sfx, 1);
    return line.text;
  }

  /** Continuous Minecraft-style crisp crunch/munch bite fired rapidly during the 3s eating channel. */
  playEatMunch(step = 0) {
    if (this.muted || this.backgrounded || document.hidden) return;
    if (step % 2 === 0) {
      this.play("eat_bite", 0.62);
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const dur = 0.11;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Double-transient crispy chew envelope
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env1 = Math.exp(-Math.pow((t - 0.18) / 0.14, 2));
      const env2 = 0.72 * Math.exp(-Math.pow((t - 0.62) / 0.16, 2));
      const grit = Math.random() * 2 - 1;
      data[i] = grit * (env1 + env2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    const pitchJitter = 0.86 + ((step * 37) % 11) * 0.032 + (Math.random() - 0.5) * 0.08;
    bp.frequency.setValueAtTime(1150 * pitchJitter, now);
    bp.frequency.exponentialRampToValueAtTime(620 * pitchJitter, now + dur);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Cozy swallow pop when finishing a channeled meal. */
  playEatFinish() {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Warm whoosh + crackle burst when lighting or stoking a campfire. */
  playFireLight() {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const dur = 0.55;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const env = Math.sin(Math.min(1, k / 0.16) * (Math.PI / 2)) * Math.pow(1 - k, 1.5);
      const w = Math.random() * 2 - 1;
      lp = lp * 0.72 + w * 0.28;
      const pop = Math.random() < 0.004 ? (Math.random() * 2 - 1) * 2.4 : 0;
      d[i] = Math.max(-1, Math.min(1, (lp * 0.8 + pop * 0.45) * env));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 0.85;
    const gain = ctx.createGain();
    gain.gain.value = 0.78;
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);
    src.start(now);
  }

  /** Juicy forge-chime + ascending crystalline sparkle arpeggio when combining 3 matching items. */
  playCombine(targetStar = 1) {
    this.play("combine_upgrade", 0.9);
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    // Warm anvil punch + ascending harmonic chord scaled by target star tier (1★ -> 2★ -> 3★)
    const rootFreq = targetStar >= 3 ? 659.25 : targetStar === 2 ? 587.33 : 523.25;
    const notes = targetStar >= 3 ? [1, 1.25, 1.5, 2.0] : [1, 1.25, 1.5];

    // Subtle tactile forge impact thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(72, now + 0.14);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.18);

    // Shimmering ascending bell tones
    notes.forEach((mult, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      over.type = "triangle";
      osc.frequency.setValueAtTime(rootFreq * mult, t0);
      over.frequency.setValueAtTime(rootFreq * mult * 2, t0);
      const peak = idx === notes.length - 1 ? 0.22 : 0.14;
      const tail = idx === notes.length - 1 ? 0.44 : 0.24;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + tail);
      osc.connect(g);
      over.connect(g);
      g.connect(this.master!);
      osc.start(t0);
      over.start(t0);
      osc.stop(t0 + tail + 0.02);
      over.stop(t0 + tail + 0.02);
    });
  }

  /** Ascending crystalline forge chime + arcane harmonic shimmer when a Chaos Gem enchant succeeds (+1..+3). */
  playEnchantSuccess(tier: 1 | 2 | 3) {
    this.play("combine_upgrade", tier >= 3 ? 0.95 : 0.78);
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const base = tier === 3 ? 783.99 : tier === 2 ? 659.25 : 523.25;
    const ratios = tier === 3 ? [1, 1.25, 1.5, 2.0, 2.5] : tier === 2 ? [1, 1.25, 1.5, 2.0] : [1, 1.25, 1.5];

    // Resonant arcane forge impact
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(220 + tier * 28, now);
    sub.frequency.exponentialRampToValueAtTime(84, now + 0.18);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.24, now + 0.012);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
    sub.connect(subG);
    subG.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.22);

    ratios.forEach((r, idx) => {
      const t0 = now + idx * 0.048;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      over.type = "triangle";
      osc.frequency.setValueAtTime(base * r, t0);
      over.frequency.setValueAtTime(base * r * 2, t0);
      const peak = idx === ratios.length - 1 ? 0.22 : 0.14;
      const tail = idx === ratios.length - 1 ? 0.56 : 0.28;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + tail);
      osc.connect(g);
      over.connect(g);
      g.connect(this.master!);
      osc.start(t0);
      over.start(t0);
      osc.stop(t0 + tail + 0.02);
      over.stop(t0 + tail + 0.02);
    });
  }

  /** Crystalline fracture + descending anvil thud when a Chaos Gem enchant fails (heavier shatter when resetting +1/+2 -> +0). */
  playEnchantFail(wasReset: boolean) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    // 1) Crisp crystalline crackle/shatter noise burst
    const dur = wasReset ? 0.34 : 0.18;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const env = Math.pow(1 - k, wasReset ? 1.8 : 2.4);
      const shard = Math.random() < (wasReset ? 0.06 : 0.025) ? 1.8 : 0.55;
      d[i] = (Math.random() * 2 - 1) * env * shard;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(wasReset ? 1850 : 1400, now);
    const ng = ctx.createGain();
    ng.gain.value = wasReset ? 0.36 : 0.20;
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.master);
    src.start(now);

    // 2) Descending dissonant glass / anvil drop
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wasReset ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(wasReset ? 320 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(wasReset ? 68 : 132, now + (wasReset ? 0.36 : 0.18));
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(wasReset ? 920 : 680, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(wasReset ? 0.24 : 0.15, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (wasReset ? 0.38 : 0.20));
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + (wasReset ? 0.40 : 0.22));
  }

  /** Bright airy rising harp chime when the stat choice or full stats UI opens. */
  playStatUiOpen() {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0]; // D5 -> F#5 -> A5
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.042;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      over.type = "triangle";
      osc.frequency.setValueAtTime(freq, t0);
      over.frequency.setValueAtTime(freq * 2, t0);
      const peak = i === 2 ? 0.16 : 0.11;
      const dur = i === 2 ? 0.34 : 0.18;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      over.connect(g);
      g.connect(this.master!);
      osc.start(t0);
      over.start(t0);
      osc.stop(t0 + dur + 0.02);
      over.stop(t0 + dur + 0.02);
    });
  }

  /** Juicy tactile power-up burst + crystalline chord when choosing a level-up stat. */
  playStatChoose(stat: "power" | "speed" | "energy" | "luck") {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    // Warm tactile impact thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "triangle";
    const subStart = stat === "power" ? 155 : stat === "speed" ? 240 : stat === "energy" ? 185 : 215;
    sub.frequency.setValueAtTime(subStart, now);
    sub.frequency.exponentialRampToValueAtTime(64, now + 0.16);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.2);

    // Distinct harmonic chord tailored to each core stat color/identity
    const chord =
      stat === "power"
        ? [440, 554.37, 659.25, 880] // Bold A major
        : stat === "speed"
          ? [587.33, 739.99, 880, 1174.66] // Swift D major
          : stat === "energy"
            ? [493.88, 622.25, 739.99, 987.77] // Lush B major
            : [523.25, 659.25, 783.99, 1046.5, 1318.5]; // Sparkling C maj9 luck shimmer
    chord.forEach((freq, i) => {
      const t0 = now + i * 0.036;
      const osc = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      shimmer.type = "triangle";
      osc.frequency.setValueAtTime(freq, t0);
      shimmer.frequency.setValueAtTime(freq * 2, t0);
      const isLast = i === chord.length - 1;
      const peak = isLast ? 0.22 : 0.13;
      const dur = isLast ? 0.52 : 0.26;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      shimmer.connect(g);
      g.connect(this.master!);
      osc.start(t0);
      shimmer.start(t0);
      osc.stop(t0 + dur + 0.02);
      shimmer.stop(t0 + dur + 0.02);
    });
  }

  /** Soft descending close tone when dismissing the stat choice or full stats UI. */
  playStatUiClose() {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const notes = [440, 329.63]; // A4 -> E4 soft settle
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t0 + 0.12);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.1 : 0.08, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /** Distinct escalating RPG SFX for each campfire cooking outcome: burned, 0★, 1★, 2★, 3★. */
  /** Arrow impact: plays multi-variant PixelLab arrow_hit WAV when decoded, falling back to crisp synth thunk while loading. */
  playArrowHit() {
    if (this.muted || this.backgrounded || document.hidden) return;
    const arrowUrls = SFX_FILES.arrow_hit.urls;
    for (let i = 0; i < arrowUrls.length; i++) {
      if (this.buffers.has(arrowUrls[i])) {
        this.play("arrow_hit");
        return;
      }
    }
    // Kick off primary WAV decode for subsequent hits while using instant synth fallback right now
    void this.loadBuffer(arrowUrls[0]);
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (this.tryAcquireCombatVoice("arrow_hit", false, performance.now()) < 0) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.32, now + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.14);
    const len = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    bp.Q.value = 3;
    const ng = ctx.createGain();
    ng.gain.value = 0.14;
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(now);
  }

  /** Bow draw: rising string creak + low wooden limb groan over the draw time. */
  playBowDraw(dur: number) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const d = Math.max(0.12, Math.min(1.2, dur));
    // String tension: filtered noise sweeping upward
    const len = Math.floor(ctx.sampleRate * d);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * (i / len));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(700, now);
    bp.frequency.exponentialRampToValueAtTime(2300, now + d);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.11, now + d * 0.6);
    ng.gain.linearRampToValueAtTime(0.0001, now + d);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(now);
    // Wooden limb creak: low sawtooth with a wobbling pitch
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(70, now);
    osc.frequency.linearRampToValueAtTime(105, now + d);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 22;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 9;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 600;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.07, now + d * 0.3);
    og.gain.linearRampToValueAtTime(0.0001, now + d);
    osc.connect(lp);
    lp.connect(og);
    og.connect(this.master);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + d + 0.02);
    lfo.stop(now + d + 0.02);
  }

  /** Pre-decode all workbench physical crafting WAVs when `#craft-pop` opens so rhythm taps fire with 0ms lag. */
  preloadCraftSfx() {
    if (this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const craftNames: readonly SfxName[] = ["craft_wood", "craft_fletch", "craft_tip", "craft_finish", "craft_miss"];
    for (const name of craftNames) {
      for (const url of SFX_FILES[name].urls) {
        void this.loadBuffer(url);
      }
    }
  }

  /**
   * Workbench crafting tap — exactly ONE consistent, recognizable sound per tap quality level:
   * - `miss`: single dull slip (`craft-miss-1.wav`)
   * - `good`: single steady solid timber knock (`craft-wood-1.wav`, fixed rate)
   * - `perfect` (top tier): single crisp forged-strike (`craft-tip-1.wav`) layered with an exciting ascending golden harmonic shimmer
   */
  playCraftTap(quality: "perfect" | "good" | "miss", _part: string) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const url =
      quality === "miss"
        ? SFX_FILES.craft_miss.urls[0]
        : quality === "good"
          ? SFX_FILES.craft_wood.urls[0]
          : SFX_FILES.craft_tip.urls[0];
    const rate = quality === "perfect" ? 1.14 : 1.0;
    const vol = quality === "perfect" ? 0.64 : quality === "good" ? 0.52 : 0.48;
    const cached = this.buffers.get(url);

    if (cached) {
      const src = ctx.createBufferSource();
      src.buffer = cached;
      src.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = vol;
      src.connect(gain);
      gain.connect(this.master);
      src.start();
    } else {
      void this.loadBuffer(url).then(buf => {
        if (!buf || this.muted || this.backgrounded || document.hidden || !this.master) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const gain = ctx.createGain();
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(this.master);
        src.start();
      });
    }

    // Exciting top-tier Perfect signature: crisp forged impact punch + ascending golden harmonic chime shimmer.
    if (quality === "perfect") {
      const now = ctx.currentTime;
      // 1) Tactile low-mid anvil/workbench punch
      const punch = ctx.createOscillator();
      const punchG = ctx.createGain();
      punch.type = "triangle";
      punch.frequency.setValueAtTime(190, now);
      punch.frequency.exponentialRampToValueAtTime(92, now + 0.065);
      punchG.gain.setValueAtTime(0.0001, now);
      punchG.gain.linearRampToValueAtTime(0.16, now + 0.004);
      punchG.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      punch.connect(punchG);
      punchG.connect(this.master);
      punch.start(now);
      punch.stop(now + 0.085);

      // 2) Bright ascending golden fifth + octave sparkle (D5 -> A5 + A6 harmonic)
      const notes: readonly [number, number, number, number][] = [
        [587.33, 0.0, 0.14, 0.13],
        [880.0, 0.042, 0.19, 0.14],
        [1760.0, 0.055, 0.16, 0.06],
      ];
      for (const [freq, delay, dur, peak] of notes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = freq > 1000 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(peak, now + delay + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.015);
      }
    }
  }

  /** Finished workbench arrow batch: leather strap cinch + bundled wooden arrows settling onto the bench. */
  playCraftFinish(masterwork = false) {
    if (this.muted || this.backgrounded || document.hidden) return;
    this.play("craft_finish", masterwork ? 1.06 : 0.95);
    if (masterwork) {
      window.setTimeout(() => {
        if (!this.muted && !this.backgrounded && !document.hidden) {
          this.play("craft_tip", 0.72);
        }
      }, 95);
    }
  }

  private lastLootDropAt = 0;

  /** Inviting golden sparkle bell + landing thud when a Chest or Loot Bag drops onto the meadow. */
  playLootDrop(star: 0 | 1 | 2 | 3 = 0) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    if (now - this.lastLootDropAt < 0.045) return;
    this.lastLootDropAt = now;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const tone = (freq: number, endFreq: number, dur: number, delay: number, type: OscillatorType, vol: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    // Soft pouch / chest landing thump
    tone(196, 104, 0.085, 0, "triangle", 0.14);
    // Golden sparkle bell arpeggio scaled by container star tier
    if (star === 0) {
      tone(659.25, 659.25, 0.14, 0.015, "triangle", 0.14);
      tone(880.0, 880.0, 0.22, 0.065, "sine", 0.15);
    } else if (star === 1) {
      tone(659.25, 659.25, 0.13, 0.015, "triangle", 0.15);
      tone(880.0, 880.0, 0.16, 0.06, "triangle", 0.16);
      tone(1046.5, 1046.5, 0.24, 0.11, "sine", 0.14);
    } else if (star === 2) {
      tone(659.25, 659.25, 0.13, 0.01, "triangle", 0.17);
      tone(987.77, 987.77, 0.17, 0.055, "triangle", 0.18);
      tone(1318.5, 1318.5, 0.28, 0.105, "sine", 0.17);
    } else {
      tone(783.99, 783.99, 0.13, 0.01, "triangle", 0.18);
      tone(1046.5, 1046.5, 0.16, 0.055, "triangle", 0.18);
      tone(1318.5, 1318.5, 0.2, 0.1, "sine", 0.17);
      tone(1567.98, 1567.98, 0.32, 0.15, "sine", 0.15);
    }
  }

  /** Woodcutting chop feedback: dull bark glance on miss, woody thump on +1 chop, resonant split + rising bell chime on +2 precision cut. */
  playWoodChop(quality: "clean" | "good" | "miss", streak = 0) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const tone = (freq: number, endFreq: number, dur: number, delay: number, type: OscillatorType, vol: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };
    if (quality === "miss") {
      tone(155, 92, 0.13, 0, "sawtooth", 0.11);
      tone(112, 76, 0.15, 0.02, "triangle", 0.12);
      return;
    }
    if (quality === "clean") {
      // Escalating harmonic precision reward chime layered cleanly over the recorded axe wood_chop sample
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const root = notes[Math.min(notes.length - 1, Math.max(0, streak))];
      tone(root, root, 0.16, 0.02, "triangle", 0.18);
      tone(root * 1.5, root * 1.5, 0.24, 0.07, "sine", 0.15);
      tone(root * 2, root * 2, 0.28, 0.11, "sine", 0.09);
    }
  }

  playCookOutcome(tier: "burn" | 0 | 1 | 2 | 3) {
    this.stopCookSizzle();
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const tone = (freq: number, endFreq: number, dur: number, delay: number, type: OscillatorType, vol: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    const sizzleBurst = (dur: number, startHz: number, endHz: number, vol: number) => {
      const bufSize = Math.floor(ctx.sampleRate * dur);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.42));
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(startHz, now);
      bp.frequency.exponentialRampToValueAtTime(Math.max(120, endHz), now + dur);
      const ng = ctx.createGain();
      ng.gain.value = vol;
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(this.master!);
      nSrc.start(now);
    };

    if (tier === "burn") {
      // Sad sizzle-down hiss + descending womp-womp
      sizzleBurst(0.48, 2800, 420, 0.34);
      tone(246.94, 196.0, 0.22, 0.03, "sawtooth", 0.16);
      tone(196.0, 123.47, 0.36, 0.16, "sawtooth", 0.18);
      tone(130.81, 73.42, 0.42, 0.2, "triangle", 0.24);
    } else if (tier === 0) {
      // 0★: dull, lukewarm thud + faint dry fizz
      sizzleBurst(0.14, 1800, 1100, 0.14);
      tone(246.94, 220, 0.14, 0, "triangle", 0.22);
      tone(196.0, 185, 0.2, 0.09, "sine", 0.2);
    } else if (tier === 1) {
      // 1★: quick savory sizzle + pleasant two-note campfire chime
      sizzleBurst(0.16, 2600, 1800, 0.16);
      tone(392.0, 392.0, 0.15, 0, "triangle", 0.24);
      tone(523.25, 523.25, 0.26, 0.09, "triangle", 0.28);
      tone(783.99, 783.99, 0.2, 0.1, "sine", 0.1);
    } else if (tier === 2) {
      // 2★: crisp sizzle + bright rising major triad with warm harmonic glow
      sizzleBurst(0.18, 3200, 2200, 0.16);
      tone(440.0, 440.0, 0.14, 0, "triangle", 0.24);
      tone(554.37, 554.37, 0.16, 0.07, "triangle", 0.26);
      tone(659.25, 659.25, 0.22, 0.14, "triangle", 0.28);
      tone(880.0, 880.0, 0.34, 0.21, "sine", 0.3);
      tone(1318.5, 1318.5, 0.26, 0.22, "sine", 0.12);
    } else {
      // 3★: quick, punchy RPG achievement fanfare + golden bell sparkle!
      sizzleBurst(0.16, 3800, 2600, 0.15);
      // Warm foundational chord + crisp ascending fanfare
      tone(261.63, 261.63, 0.45, 0, "triangle", 0.22);
      tone(523.25, 523.25, 0.14, 0, "triangle", 0.26);
      tone(659.25, 659.25, 0.16, 0.055, "triangle", 0.28);
      tone(783.99, 783.99, 0.2, 0.11, "triangle", 0.3);
      tone(1046.5, 1046.5, 0.52, 0.165, "triangle", 0.34);
      // Shimmering achievement bell overtones
      tone(1318.51, 1318.51, 0.42, 0.18, "sine", 0.18);
      tone(1567.98, 1567.98, 0.46, 0.21, "sine", 0.16);
      tone(2093.0, 2093.0, 0.5, 0.24, "sine", 0.12);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private loadBuffer(url: string, cache = true): Promise<AudioBuffer | null> {
    if (cache) {
      const cached = this.buffers.get(url);
      if (cached) return Promise.resolve(cached);
      const inflight = this.loading.get(url);
      if (inflight) return inflight;
    }
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const p = fetch(url)
      .then(res => (res.ok ? res.arrayBuffer() : null))
      .then(arr => (arr && this.ctx === ctx ? ctx.decodeAudioData(arr) : null))
      .then(buf => {
        if (cache) this.loading.delete(url);
        if (buf && this.ctx === ctx) {
          if (cache) this.buffers.set(url, buf);
          return buf;
        }
        return null;
      })
      .catch(() => {
        if (cache) this.loading.delete(url);
        return null;
      });
    if (cache) this.loading.set(url, p);
    return p;
  }

  play(name: SfxName, volumeScale = 1) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const spec = SFX_FILES[name];
    const nowMs = spec.combatBus ? performance.now() : 0;
    if (spec.combatBus && !this.canAcceptCombatVoice(name, Boolean(spec.combatPriority), nowMs)) {
      return;
    }
    const cached = this.selectVariantBuffer(name);
    if (!cached) {
      const url = this.lastSelectedUrl;
      const requestedAt = spec.combatBus ? nowMs : performance.now();
      void this.loadBuffer(url).then(buf => {
        const doneMs = performance.now();
        if (
          buf &&
          doneMs - requestedAt <= 140 &&
          !this.muted &&
          !this.backgrounded &&
          !document.hidden
        ) {
          let voiceSlot = -1;
          if (spec.combatBus) {
            voiceSlot = this.tryAcquireCombatVoice(name, Boolean(spec.combatPriority), doneMs);
            if (voiceSlot < 0) return;
          }
          this.fireBuffer(buf, spec.volume * volumeScale, spec.jitter ?? 0, spec.bassBoost ?? 0, spec.lowpassHz, voiceSlot);
        }
      });
      return;
    }

    let voiceSlot = -1;
    if (spec.combatBus) {
      voiceSlot = this.tryAcquireCombatVoice(name, Boolean(spec.combatPriority), nowMs);
      if (voiceSlot < 0) return;
    }
    this.fireBuffer(cached, spec.volume * volumeScale, spec.jitter ?? 0, spec.bassBoost ?? 0, spec.lowpassHz, voiceSlot);
  }

  private fireBuffer(
    buf: AudioBuffer,
    volume: number,
    jitter: number,
    bassBoost = 0,
    lowpassHz?: number,
    combatVoiceSlot = -1
  ) {
    if (!this.ctx || !this.master || this.backgrounded || document.hidden) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (jitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    }
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    let tail: AudioNode = src;
    if (lowpassHz) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lowpassHz;
      tail.connect(lp);
      tail = lp;
    }
    if (bassBoost > 0) {
      const shelf = this.ctx.createBiquadFilter();
      shelf.type = "lowshelf";
      shelf.frequency.value = 135;
      shelf.gain.value = bassBoost;
      tail.connect(shelf);
      tail = shelf;
    }
    tail.connect(gain);
    gain.connect(this.master);
    if (combatVoiceSlot >= 0) {
      this.combatVoiceSrcs[combatVoiceSlot] = src;
      this.combatVoiceGains[combatVoiceSlot] = gain;
      src.onended = () => {
        if (this.combatVoiceSrcs[combatVoiceSlot] === src) {
          this.combatVoiceSrcs[combatVoiceSlot] = null;
          this.combatVoiceGains[combatVoiceSlot] = null;
        }
      };
    }
    src.start();
  }

  private ensureThunderBuffers(ctx: AudioContext): { rumbles: AudioBuffer[]; crack: AudioBuffer } {
    if (this.thunderBuffers && this.thunderCrackBuf) {
      return { rumbles: this.thunderBuffers, crack: this.thunderCrackBuf };
    }
    const sr = ctx.sampleRate;
    // Synthesize 2 distinct stereo canyon-thunder variations once using 256-point envelope tables (zero per-sample Math.exp/pow)
    const variants: readonly { dur: number; echoes: readonly [number, number, number] }[] = [
      { dur: 4.5, echoes: [0.25, 0.52, 0.75] },
      { dur: 5.3, echoes: [0.31, 0.58, 0.79] },
    ];
    const ENV_STEPS = 256;
    this.thunderBuffers = variants.map(({ dur, echoes }) => {
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const chShift = ch === 0 ? 0 : 0.036;
        const envLut = new Float32Array(ENV_STEPS + 1);
        for (let s = 0; s <= ENV_STEPS; s++) {
          const k = s / ENV_STEPS;
          const attack = Math.min(1, k / 0.05);
          const mainEnv = attack * Math.pow(1 - k, 1.65);
          const swell1 = Math.exp(-Math.pow((k - (echoes[0] + chShift)) / 0.1, 2)) * 0.62;
          const swell2 = Math.exp(-Math.pow((k - (echoes[1] - chShift * 0.7)) / 0.14, 2)) * 0.4;
          const swell3 = Math.exp(-Math.pow((k - (echoes[2] + chShift * 0.5)) / 0.15, 2)) * 0.22;
          const env = Math.min(1.25, mainEnv + swell1 * (1 - k * 0.45) + swell2 * (1 - k * 0.3) + swell3);
          const tailFade = k > 0.88 ? (1 - k) / 0.12 : 1;
          envLut[s] = env * tailFade * 2.3;
        }
        const out = buf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0;
        const invLen = ENV_STEPS / len;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.994 * b0 + w * 0.06;
          b1 = 0.965 * b1 + w * 0.14;
          b2 = 0.84 * b2 + w * 0.22;
          const rumble = b0 * 1.35 + b1 * 0.95 + b2 * 0.45;
          const pos = i * invLen;
          const idx = pos | 0;
          const frac = pos - idx;
          const gainEnv = envLut[idx] + (envLut[idx + 1] - envLut[idx]) * frac;
          const v = rumble * gainEnv;
          out[i] = v < -1 ? -1 : v > 1 ? 1 : v;
        }
      }
      return buf;
    });

    const cDur = 0.42;
    const cLen = Math.floor(sr * cDur);
    const cBuf = ctx.createBuffer(2, cLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = cBuf.getChannelData(ch);
      let lpVal = 0;
      for (let i = 0; i < cLen; i++) {
        const k = i / cLen;
        const oneMinus = 1 - k;
        lpVal = lpVal * 0.55 + (Math.random() * 2 - 1) * 0.45;
        const env = Math.sin(Math.min(1, k / 0.06) * (Math.PI / 2)) * (oneMinus * oneMinus);
        d[i] = lpVal * env * 1.5;
      }
    }
    this.thunderCrackBuf = cBuf;
    return { rumbles: this.thunderBuffers, crack: this.thunderCrackBuf };
  }

  /** Cozy stereo rolling thunderclap scaled by storm strike proximity/power (0.3..1.0), zero per-strike synthesis hitch. */
  playThunder(power = 0.7) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const p = Math.max(0.28, Math.min(1, power));
    const now = ctx.currentTime;

    // Layer 1: Pitched-down natural thunder sample (if decoded) for organic thunder crack & rumble on small speakers
    const thunderUrl = SFX_FILES.level_thunder.urls[0];
    const thunderBuf = this.buffers.get(thunderUrl);
    if (thunderBuf) {
      const sampleSrc = ctx.createBufferSource();
      sampleSrc.buffer = thunderBuf;
      sampleSrc.playbackRate.value = 0.62 + p * 0.22 + (Math.random() - 0.5) * 0.06;
      const sampleLp = ctx.createBiquadFilter();
      sampleLp.type = "lowpass";
      sampleLp.frequency.setValueAtTime(520 + p * 480, now);
      sampleLp.frequency.exponentialRampToValueAtTime(180, now + 2.4);
      const sampleGain = ctx.createGain();
      sampleGain.gain.setValueAtTime(0.0001, now);
      sampleGain.gain.linearRampToValueAtTime(0.28 + p * 0.34, now + 0.05);
      sampleGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      sampleSrc.connect(sampleLp);
      sampleLp.connect(sampleGain);
      sampleGain.connect(this.master);
      sampleSrc.start(now);
    } else {
      void this.loadBuffer(thunderUrl);
    }

    // Layer 2: Cached stereo rolling canyon thunder rumble pitched & filtered dynamically per strike
    const { rumbles, crack } = this.ensureThunderBuffers(ctx);
    const rumbleBuf = rumbles[Math.floor(Math.random() * rumbles.length)];
    const rate = 0.84 + p * 0.26 + (Math.random() - 0.5) * 0.08;
    const dur = rumbleBuf.duration / rate;

    const src = ctx.createBufferSource();
    src.buffer = rumbleBuf;
    src.playbackRate.value = rate;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(420 + p * 280, now);
    lp.frequency.exponentialRampToValueAtTime(145, now + dur * 0.88);
    lp.Q.value = 0.9;

    const bodyShelf = ctx.createBiquadFilter();
    bodyShelf.type = "lowshelf";
    bodyShelf.frequency.value = 180;
    bodyShelf.gain.value = 4 + p * 3.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.38 + p * 0.42, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(lp);
    lp.connect(bodyShelf);
    bodyShelf.connect(gain);
    gain.connect(this.master);
    src.start(now);

    // Layer 3: Cached crisp sky-crack snap ahead of main rumble
    const cDur = 0.42;
    const cSrc = ctx.createBufferSource();
    cSrc.buffer = crack;
    cSrc.playbackRate.value = 0.92 + Math.random() * 0.18;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(920 + p * 520, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + cDur);
    bp.Q.value = 0.65;
    const cg = ctx.createGain();
    cg.gain.value = 0.16 + p * 0.42;
    cSrc.connect(bp);
    bp.connect(cg);
    cg.connect(this.master);
    cSrc.start(now);
  }

  private buildWeatherBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate;
    const dur = 6.0;
    const len = Math.floor(sr * dur);
    const fadeLen = Math.floor(sr * 0.45);

    const makeSeamless = (buf: AudioBuffer) => {
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < fadeLen; i++) {
          const k = i / fadeLen;
          const a = Math.sin(k * (Math.PI / 2));
          const b = Math.cos(k * (Math.PI / 2));
          const head = d[i];
          const tail = d[len - fadeLen + i];
          d[i] = head * a + tail * b;
          d[len - fadeLen + i] = tail * a + head * b;
        }
      }
      return buf;
    };

    // 1) Cozy drizzle & light rain on meadow leaves (soft pink bed + gentle organic droplets)
    const lightBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = lightBuf.getChannelData(ch);
      let p0 = 0, p1 = 0, p2 = 0;
      let dropEnv = 0;
      let dropPhase = 0;
      let dropFreq = 1800;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        p0 = 0.992 * p0 + w * 0.06;
        p1 = 0.960 * p1 + w * 0.14;
        p2 = 0.760 * p2 + w * 0.24;
        if (Math.random() < 0.0011) {
          dropEnv = 0.28 + Math.random() * 0.36;
          dropFreq = 1100 + Math.random() * 1650;
          dropPhase = 0;
        }
        let droplet = 0;
        if (dropEnv > 0.002) {
          dropPhase += (Math.PI * 2 * dropFreq) / sr;
          droplet = Math.sin(dropPhase) * dropEnv * (0.45 + 0.55 * w);
          dropEnv *= 0.986;
        }
        d[i] = Math.max(-1, Math.min(1, (p0 * 0.7 + p1 * 0.65 + p2 * 0.42 + droplet) * 0.78));
      }
    }

    // 2) Warm plush steady downpour wash (deep cozy rain without harsh hiss)
    const heavyBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = heavyBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.04;
        b1 = 0.978 * b1 + w * 0.10;
        b2 = 0.880 * b2 + w * 0.16;
        const swell = 0.92 + 0.08 * Math.sin((i / len) * Math.PI * 2 + ch * 1.4);
        d[i] = Math.max(-1, Math.min(1, (b0 * 1.15 + b1 * 0.85 + b2 * 0.45) * swell * 0.95));
      }
    }

    // 3) Soft hollow storm breeze (gentle rolling gusts)
    const windBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = windBuf.getChannelData(ch);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.035;
        b1 = 0.988 * b1 + w * 0.075;
        const gust = 0.55 + 0.45 * Math.sin((i / len) * Math.PI * 2 * (ch === 0 ? 1 : 2) + ch * 1.8);
        d[i] = Math.max(-1, Math.min(1, (b0 * 1.45 + b1 * 0.85) * gust * 1.25));
      }
    }

    return {
      light: makeSeamless(lightBuf),
      heavy: makeSeamless(heavyBuf),
      wind: makeSeamless(windBuf),
    };
  }

  private async startAmbience() {
    if (this.ambStarted) return;
    this.ambStarted = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    // Synthesize cozy stereo weather ambience loops immediately (zero network/decode wait)
    const wb = this.buildWeatherBuffers(ctx);
    const startLoop = (
      buf: AudioBuffer,
      configure: (src: AudioBufferSourceNode, gain: GainNode) => void
    ): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      configure(src, gain);
      gain.connect(this.master!);
      src.start();
      this.ambSources.push(src);
      return gain;
    };

    this.rainLightGain = startLoop(wb.light, (src, gain) => {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1650;
      bp.Q.value = 0.42;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 3700;
      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
    });

    this.rainHeavyGain = startLoop(wb.heavy, (src, gain) => {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 920;
      src.connect(lp);
      lp.connect(gain);
    });

    this.windGain = startLoop(wb.wind, (src, gain) => {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 310;
      bp.Q.value = 1.35;
      src.connect(bp);
      bp.connect(gain);
    });

    for (const [key, url] of Object.entries(AMBIENCE_FILES) as [keyof typeof AMBIENCE_FILES, string][]) {
      const buf = await this.loadBuffer(url);
      if (!buf || !this.ctx || this.ctx !== ctx || !this.master) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = key === "day" ? 0.24 : 0;
      src.connect(gain);
      gain.connect(this.master);
      src.start();
      this.ambGains[key] = gain;
      this.ambSources.push(src);
    }
  }

  private stopMusic(fadeSeconds = 0.8) {
    this.musicToken++;
    this.musicLoading = false;
    this.musicPlaying = false;
    const src = this.musicSource;
    const gain = this.musicGain;
    this.musicSource = null;
    this.musicGain = null;
    if (!src) return;
    try {
      if (gain && this.ctx && fadeSeconds > 0 && this.ctx.state === "running") {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fadeSeconds);
        src.stop(now + fadeSeconds + 0.05);
      } else {
        src.stop();
        src.disconnect();
      }
    } catch {
      // ignore if already stopped
    }
  }

  /** Fade out travel music when the Bot dies permanently. */
  onPlayerDeath() {
    this.stopMusic(1.2);
  }

  /** Reset music cadence when starting a new Bot run so travel music plays shortly after setting out. */
  onNewRun() {
    this.unlock();
    this.stopMusic(0.4);
    this.nextMusicAt = this.elapsed + 8;
  }

  /** Play Dark Souls-style location discovery stinger and clear space for upcoming location music. */
  playLocationReveal(kind: "main" | "safe" | "elite" | "mystery") {
    this.stopMusic(2.0);
    this.nextMusicAt = Math.max(this.nextMusicAt, this.elapsed + 30);
    const sfxKey: SfxName =
      kind === "elite"
        ? "reveal_warlord"
        : kind === "mystery"
          ? "reveal_mystery"
          : "reveal_haven";
    this.play(sfxKey, 1.0);
  }

  /** Crossfade into a chosen Crossroad destination's unique thematic chill medieval music track. */
  playLocationMusic(kind: "main" | "safe" | "elite" | "mystery") {
    if (this.muted || this.backgrounded || document.hidden) return;
    const url =
      kind === "elite"
        ? "./audio/music-warlord.mp3"
        : kind === "safe"
          ? "./audio/music-haven.mp3"
          : kind === "mystery"
            ? "./audio/music-mystery.mp3"
            : MUSIC_TRACKS[this.musicTrackIdx++ % MUSIC_TRACKS.length];
    this.playSpecificMusicUrl(url, kind === "elite" ? 0.26 : 0.23);
  }

  private playSpecificMusicUrl(url: string, targetGain = 0.22) {
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (this.musicPlaying || this.musicLoading) {
      this.stopMusic(1.5);
    }
    this.musicLoading = true;
    const token = ++this.musicToken;

    // Decode long music cues transiently (cache=false) so at most 1 active music PCM AudioBuffer lives in RAM across MMO zones.
    void this.loadBuffer(url, false).then(buf => {
      if (token !== this.musicToken) return;
      this.musicLoading = false;
      if (!buf || !this.ctx || this.ctx !== ctx || !this.master || this.muted || this.backgrounded || document.hidden) {
        this.nextMusicAt = this.elapsed + 15;
        return;
      }
      if (ctx.state !== "running" && ctx.state !== "closed") {
        void ctx.resume().catch(() => {});
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(targetGain, now + 3.2);
      src.connect(gain);
      gain.connect(this.master);
      this.musicSource = src;
      this.musicGain = gain;
      this.musicPlaying = true;
      src.onended = () => {
        if (this.musicSource !== src) return;
        this.musicSource = null;
        this.musicGain = null;
        this.musicPlaying = false;
        this.nextMusicAt = this.elapsed + 45 + Math.random() * 35;
      };
      try {
        src.start();
      } catch {
        this.musicSource = null;
        this.musicGain = null;
        this.musicPlaying = false;
        this.nextMusicAt = this.elapsed + 15;
      }
    });
  }

  private triggerMusicCue() {
    if (this.musicPlaying || this.musicLoading || this.muted || this.backgrounded || document.hidden) return;
    const url = MUSIC_TRACKS[this.musicTrackIdx % MUSIC_TRACKS.length];
    this.musicTrackIdx++;
    this.playSpecificMusicUrl(url, 0.22);
  }

  private ensureGlideNodes() {
    if (this.glideGain || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(this.master);

    // Subtle airy wind-cushion shimmer (bandpass pink noise)
    const len = Math.floor(ctx.sampleRate * 2.0);
    const nBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + w * 0.04;
      b1 = 0.96 * b1 + w * 0.07;
      b2 = 0.85 * b2 + w * 0.14;
      ch[i] = (b0 + b1 + b2) * 0.5;
    }
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    nSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 430;
    bp.Q.value = 2.1;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.82;
    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(bus);
    nSrc.start();

    // Very quiet warm ethereal hum under the air shimmer
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 196;
    const oGain = ctx.createGain();
    oGain.gain.value = 0.12;
    osc.connect(oGain);
    oGain.connect(bus);
    osc.start();

    this.glideNoiseSrc = nSrc;
    this.glideOsc = osc;
    this.glideGain = bus;
  }

  private ensureWingFlapBuffers(): AudioBuffer[] | null {
    if (this.wingFlapBuffers) return this.wingFlapBuffers;
    const ctx = this.ctx;
    if (!ctx) return null;
    const sr = ctx.sampleRate;
    const bufs: AudioBuffer[] = [];
    for (let v = 0; v < 3; v++) {
      const dur = 0.30 + v * 0.02;
      const swellSec = 0.095;
      const len = Math.max(1, Math.floor(sr * dur));
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      // 3-stage cascaded one-pole velvet air filter (removes all crisp slap/clap highs) + ultra-low DC block
      const alpha = 0.14 - v * 0.015;
      let s1 = 0;
      let s2 = 0;
      let s3 = 0;
      let dc = 0;
      for (let i = 0; i < len; i++) {
        const tSec = i / sr;
        const white = Math.random() * 2 - 1;
        s1 += (white - s1) * alpha;
        s2 += (s1 - s2) * alpha;
        s3 += (s2 - s3) * alpha;
        dc += (s3 - dc) * 0.012;
        const air = s3 - dc;

        // Zero-transient raised-cosine swell (95ms) into silky breathy decay (~215ms)
        let env: number;
        if (tSec < swellSec) {
          env = 0.5 - 0.5 * Math.cos(Math.PI * (tSec / swellSec));
        } else {
          const tailU = Math.min(1, (tSec - swellSec) / Math.max(0.01, dur - swellSec));
          env = Math.pow(1 - tailU, 1.6);
        }
        data[i] = Math.max(-1, Math.min(1, air * env * 2.8));
      }
      bufs.push(buf);
    }
    this.wingFlapBuffers = bufs;
    return bufs;
  }

  /** Play a gentle, subtle airy wing-whoosh SFX in sync with 3D wing downstrokes (zero percussive slap). */
  playWingFlap(speed01 = 0.5, wingStar: 0 | 1 | 2 | 3 = 2) {
    if (this.muted || this.backgrounded || document.hidden || !this.unlocked) return;
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (now - this.lastWingFlapAt < 0.22) return;
    this.lastWingFlapAt = now;

    const bufs = this.ensureWingFlapBuffers();
    if (!bufs || bufs.length === 0) return;

    let idx = Math.floor(Math.random() * bufs.length);
    if (bufs.length > 1 && idx === this.lastWingFlapIdx) {
      idx = (idx + 1) % bufs.length;
    }
    this.lastWingFlapIdx = idx;

    const clampedSpd = Math.max(0, Math.min(1, speed01));
    const src = ctx.createBufferSource();
    src.buffer = bufs[idx];
    src.playbackRate.value = 0.86 + clampedSpd * 0.20 + (Math.random() - 0.5) * 0.06;

    // Gentle aerodynamic bandpass formant sweep into warm lowpass cushion
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.72;
    bp.frequency.setValueAtTime(210 + clampedSpd * 50, now);
    bp.frequency.exponentialRampToValueAtTime(330 + clampedSpd * 80, now + 0.10);
    bp.frequency.exponentialRampToValueAtTime(185, now + 0.30);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 720 + clampedSpd * 200;
    lp.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = (wingStar >= 2 ? 0.052 : 0.038) + clampedSpd * 0.034;

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(this.master);
    src.start(now);
  }

  private ensureFishingReelNodes(): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return false;
    if (!this.fishClickBuf) {
      const sr = ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.036));
      const buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      // Crisp wooden-and-brass mechanical Stardew ratchet tooth click
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 145);
        const body = Math.sin(2 * Math.PI * (820 + Math.exp(-t * 240) * 620) * t);
        const noise = (Math.random() * 2 - 1) * 0.55;
        lp += (noise - lp) * 0.42;
        d[i] = Math.max(-1, Math.min(1, (body * 0.68 + lp * 0.55) * env));
      }
      this.fishClickBuf = buf;
    }
    if (!this.fishReelSpoolGain) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * 1.4);
      const nBuf = ctx.createBuffer(1, len, sr);
      const d = nBuf.getChannelData(0);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + w * 0.09;
        b1 = 0.80 * b1 + w * 0.22;
        d[i] = (b0 + b1) * 0.55;
      }
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 680;
      bp.Q.value = 1.9;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start();
      this.fishReelSpoolSrc = src;
      this.fishReelSpoolFilter = bp;
      this.fishReelSpoolGain = g;
    }
    return true;
  }

  /**
   * Continuous Stardew-style fishing reel synthesizer:
   * - `holding = true` (Reel-In): fast, crisp ascending wooden/brass ratchet winding clicks + taut line hum.
   * - `holding = false` (Reel-Out): slower, lower-pitched free-spool unspooling ticks + soft line-slip whir.
   */
  updateFishingReel(opts: {
    active: boolean;
    holding: boolean;
    overlapping: boolean;
    catchGauge: number;
    dt: number;
  }) {
    if (!opts.active || this.muted || this.backgrounded || document.hidden || this.paused) {
      this.stopFishingReel();
      return;
    }
    if (!this.ensureFishingReelNodes() || !this.ctx || !this.master || !this.fishClickBuf) return;
    const ctx = this.ctx;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
    if (ctx.state !== "running") return;

    const now = ctx.currentTime;
    const g01 = Math.max(0, Math.min(1, opts.catchGauge));
    if (this.fishReelSpoolFilter && this.fishReelSpoolGain) {
      if (opts.holding) {
        this.fishReelSpoolFilter.frequency.setTargetAtTime(920 + g01 * 320, now, 0.035);
        this.fishReelSpoolFilter.Q.setTargetAtTime(2.4, now, 0.04);
        this.fishReelSpoolGain.gain.setTargetAtTime(0.032, now, 0.025);
      } else {
        this.fishReelSpoolFilter.frequency.setTargetAtTime(420, now, 0.04);
        this.fishReelSpoolFilter.Q.setTargetAtTime(1.4, now, 0.04);
        this.fishReelSpoolGain.gain.setTargetAtTime(0.026, now, 0.03);
      }
    }

    this.fishReelClickTimer -= Math.max(0, opts.dt);
    if (this.fishReelClickTimer > 0) return;

    const src = ctx.createBufferSource();
    src.buffer = this.fishClickBuf;
    const gain = ctx.createGain();
    if (opts.holding) {
      this.fishReelClickTimer = 0.052;
      src.playbackRate.value = 1.05 + g01 * 0.35 + (opts.overlapping ? 0.10 : 0) + (Math.random() - 0.5) * 0.04;
      gain.gain.value = opts.overlapping ? 0.16 : 0.13;
      src.connect(gain);
      gain.connect(this.master);
    } else {
      this.fishReelClickTimer = 0.096;
      src.playbackRate.value = 0.62 - (1 - g01) * 0.08 + (Math.random() - 0.5) * 0.03;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 680;
      gain.gain.value = 0.095;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.master);
    }
    src.start(now);
  }

  stopFishingReel() {
    this.fishReelClickTimer = 0;
    if (this.fishReelSpoolGain && this.ctx) {
      try {
        this.fishReelSpoolGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      } catch {
        // ignore
      }
    }
  }

  /** Simple, happy, congratulatory ascending wooden-marimba + chime fish caught jingle layered with water haul. */
  playFishCaught(isRare = false) {
    this.stopFishingReel();
    if (this.muted || this.backgrounded || document.hidden) return;
    this.play("fish_catch", 0.42);
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const notes = isRare
      ? [
          { freq: 523.25, t: 0.0, dur: 0.24, vol: 0.17 },
          { freq: 659.25, t: 0.068, dur: 0.24, vol: 0.18 },
          { freq: 783.99, t: 0.136, dur: 0.26, vol: 0.19 },
          { freq: 1046.5, t: 0.215, dur: 0.44, vol: 0.21 },
          { freq: 1318.5, t: 0.265, dur: 0.46, vol: 0.14 },
        ]
      : [
          { freq: 523.25, t: 0.0, dur: 0.22, vol: 0.17 },
          { freq: 659.25, t: 0.068, dur: 0.22, vol: 0.18 },
          { freq: 783.99, t: 0.136, dur: 0.25, vol: 0.19 },
          { freq: 1046.5, t: 0.215, dur: 0.42, vol: 0.20 },
        ];

    for (const n of notes) {
      const t0 = now + n.t;
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(n.freq, t0);

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(n.freq * 2, t0);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, t0);
      g1.gain.linearRampToValueAtTime(n.vol, t0 + 0.007);
      g1.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.linearRampToValueAtTime(n.vol * 0.26, t0 + 0.005);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur * 0.55);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(this.master);
      g2.connect(this.master);
      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + n.dur + 0.02);
      osc2.stop(t0 + n.dur + 0.02);
    }
  }

  /** Distinct aerated watery "pshhh" + slack-line drop when a hooked fish slips away or a bite is missed. */
  playFishLost() {
    this.stopFishingReel();
    if (this.muted || this.backgrounded || document.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    if (!this.fishLostNoiseBuf) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * 0.52);
      const buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let p0 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        p0 = 0.72 * p0 + w * 0.45;
        d[i] = Math.max(-1, Math.min(1, p0 + w * 0.35));
      }
      this.fishLostNoiseBuf = buf;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.fishLostNoiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.85;
    bp.frequency.setValueAtTime(1850, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.46);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(3200, now);
    lp.frequency.exponentialRampToValueAtTime(700, now + 0.48);

    const gNoise = ctx.createGain();
    gNoise.gain.setValueAtTime(0.0001, now);
    gNoise.gain.linearRampToValueAtTime(0.26, now + 0.015);
    gNoise.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gNoise);
    gNoise.connect(this.master);
    src.start(now);

    // Subtle descending slack-line droop at the start of the "pshhh"
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(108, now + 0.16);
    const gOsc = ctx.createGain();
    gOsc.gain.setValueAtTime(0.0001, now);
    gOsc.gain.linearRampToValueAtTime(0.10, now + 0.008);
    gOsc.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(gOsc);
    gOsc.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** Call once per frame from the render loop to smoothly crossfade ambience, weather, footsteps/gliding, and occasional music. */
  update(options: {
    dt: number;
    isNight: boolean;
    nightFactor?: number;
    campfireDist: number;
    campfireLit?: boolean;
    running: boolean;
    sprint?: boolean;
    floating?: boolean;
    alive?: boolean;
    rainIntensity?: number;
    stormIntensity?: number;
  }) {
    if (document.hidden || this.backgrounded) return;
    if (!this.unlocked) return;
    this.elapsed += options.dt;

    // Crossfade Day / Night meadow ambience + cozy rain/storm ambience + proximity campfire crackle
    if (this.ctx && this.ctx.state === "running") {
      const now = this.ctx.currentTime;
      const dayGain = this.ambGains.day;
      const nightGain = this.ambGains.night;
      const fireGain = this.ambGains.campfire;
      const nf = options.nightFactor ?? (options.isNight ? 1 : 0);
      const rain = Math.max(0, Math.min(1, options.rainIntensity ?? 0));
      const storm = Math.max(0, Math.min(1, options.stormIntensity ?? 0));
      if (dayGain) dayGain.gain.setTargetAtTime((0.02 + (1 - nf) * 0.22) * (1 - rain * 0.65), now, 0.6);
      if (nightGain) nightGain.gain.setTargetAtTime(nf * 0.24 * (1 - rain * 0.45), now, 0.6);
      if (this.rainLightGain) {
        const targetLight = rain > 0.01 ? 0.07 + rain * 0.21 : 0;
        this.rainLightGain.gain.setTargetAtTime(targetLight, now, 0.55);
      }
      if (this.rainHeavyGain) {
        const targetHeavy = Math.max(0, rain - 0.22) * 0.40;
        this.rainHeavyGain.gain.setTargetAtTime(targetHeavy, now, 0.65);
      }
      if (this.windGain) {
        const targetWind = storm * 0.24;
        this.windGain.gain.setTargetAtTime(targetWind, now, 0.75);
      }
      if (fireGain) {
        const lit = options.campfireLit ?? true;
        const proximity = lit ? Math.max(0, 1 - options.campfireDist / 240) : 0;
        const targetFire = proximity > 0 ? Math.pow(proximity, 1.35) * 0.85 : 0;
        fireGain.gain.setTargetAtTime(targetFire, now, 0.22);
      }
    }

    // Soft rhythmic footsteps on ground OR subtle airy gliding cushion when floating on late-game (2★–3★) Wings
    const isFloating = Boolean(options.floating);
    if (isFloating && options.running) {
      this.ensureGlideNodes();
      if (this.glideGain && this.ctx && this.ctx.state === "running") {
        const isSprint = Boolean(options.sprint);
        this.glideGain.gain.setTargetAtTime(isSprint ? 0.044 : 0.028, this.ctx.currentTime, 0.18);
      }
      this.stepTimer = 0.12;
    } else {
      if (this.glideGain && this.ctx && this.ctx.state === "running") {
        const idleHoverGain = isFloating && (options.alive ?? true) ? 0.012 : 0;
        this.glideGain.gain.setTargetAtTime(idleHoverGain, this.ctx.currentTime, 0.24);
      }
      if (options.running) {
        this.stepTimer -= options.dt;
        if (this.stepTimer <= 0) {
          const isSprint = Boolean(options.sprint);
          this.play("footstep", isSprint ? 0.92 : 0.75);
          this.stepTimer = isSprint ? 0.25 : 0.36;
        }
      } else {
        this.stepTimer = 0.08;
      }
    }

    // Occasional gentle travel music cue (only while alive and unmuted)
    const alive = options.alive ?? true;
    if (alive && !this.muted && !this.musicPlaying && !this.musicLoading && this.elapsed >= this.nextMusicAt) {
      this.triggerMusicCue();
    }
  }
}

export const sfx = new AudioEngine();
