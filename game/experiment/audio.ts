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
  | "player_death"
  | "grace_revive"
  | "weapon_swoosh"
  | "hit_club"
  | "hit_blade"
  | "hit_punch"
  | "bow_shot"
  | "special_slam"
  | "slime_splat"
  | "wolf_bite"
  | "wolf_death"
  | "coin_pickup"
  | "chest_open"
  | "equip_gear"
  | "combine_upgrade"
  | "ui_click"
  | "footstep";

const SFX_FILES: Record<SfxName, { url: string; volume: number; jitter?: number; bassBoost?: number; lowpassHz?: number }> = {
  goldshot_charge: { url: "./audio/goldshot-charge.wav", volume: 0.72, jitter: 0.03, bassBoost: 4.5 },
  goldshot_hit: { url: "./audio/goldshot-hit.wav", volume: 0.78, jitter: 0.05, bassBoost: 4.5 },
  golden_potion: { url: "./audio/golden-potion.wav", volume: 0.72, jitter: 0.03 },
  rescue_strike: { url: "./audio/rescue-strike.wav", volume: 0.9, jitter: 0.01 },
  level_up: { url: "./audio/level-up.wav", volume: 0.72, jitter: 0.01, bassBoost: 3.5 },
  level_holy: { url: "./audio/level-holy.wav", volume: 0.07, jitter: 0.02, bassBoost: 1 },
  level_choir: { url: "./audio/level-choir.wav", volume: 0.52, jitter: 0.01 },
  level_thunder: { url: "./audio/level-thunder.wav", volume: 0.78, jitter: 0.05, bassBoost: 4, lowpassHz: 480 },
  player_death: { url: "./audio/player-death.wav", volume: 0.85, jitter: 0.01 },
  grace_revive: { url: "./audio/grace-revive.wav", volume: 0.85, jitter: 0.01 },
  weapon_swoosh: { url: "./audio/weapon-swoosh.wav", volume: 0.42, jitter: 0.1 },
  hit_club: { url: "./audio/hit-club.wav", volume: 0.55, jitter: 0.08 },
  hit_blade: { url: "./audio/hit-blade.wav", volume: 0.55, jitter: 0.08 },
  hit_punch: { url: "./audio/hit-punch.wav", volume: 0.52, jitter: 0.08 },
  bow_shot: { url: "./audio/bow-shot.wav", volume: 0.58, jitter: 0.06 },
  special_slam: { url: "./audio/special-slam.wav", volume: 0.72, jitter: 0.05 },
  slime_splat: { url: "./audio/slime-splat.wav", volume: 0.58, jitter: 0.08 },
  wolf_bite: { url: "./audio/wolf-bite.wav", volume: 0.55, jitter: 0.08 },
  wolf_death: { url: "./audio/wolf-death.wav", volume: 0.58, jitter: 0.06 },
  coin_pickup: { url: "./audio/coin-pickup.wav", volume: 0.45, jitter: 0.08 },
  chest_open: { url: "./audio/chest-open.wav", volume: 0.68, jitter: 0.03 },
  equip_gear: { url: "./audio/equip-gear.wav", volume: 0.52, jitter: 0.06 },
  combine_upgrade: { url: "./audio/combine-upgrade.wav", volume: 0.74, jitter: 0.02 },
  ui_click: { url: "./audio/ui-click.wav", volume: 0.38, jitter: 0.05 },
  footstep: { url: "./audio/footstep.wav", volume: 0.22, jitter: 0.1 },
};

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
  private unlocked = false;

  // Ambience looping channels
  private ambGains: Partial<Record<keyof typeof AMBIENCE_FILES, GainNode>> = {};
  private ambStarted = false;

  // Occasional music state
  private musicEl: HTMLAudioElement | null = null;
  private musicTrackIdx = 0;
  private musicPlaying = false;
  private nextMusicAt = 32; // start with ~32s of pure meadow ambience before first cue
  private elapsed = 0;
  private stepTimer = 0;

  constructor() {
    const unlock = () => {
      this.unlock();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    if (!this.unlocked) {
      this.unlocked = true;
      void this.startAmbience();
      // Preload core SFX lazily in background
      for (const name of Object.keys(SFX_FILES) as SfxName[]) {
        void this.loadBuffer(SFX_FILES[name].url);
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
    }
    if (this.musicEl) {
      this.musicEl.muted = muted;
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return Promise.resolve(cached);
    const inflight = this.loading.get(url);
    if (inflight) return inflight;
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const p = fetch(url)
      .then(res => (res.ok ? res.arrayBuffer() : null))
      .then(arr => (arr ? ctx.decodeAudioData(arr) : null))
      .then(buf => {
        if (buf) this.buffers.set(url, buf);
        return buf;
      })
      .catch(() => null);
    this.loading.set(url, p);
    return p;
  }

  play(name: SfxName, volumeScale = 1) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state === "suspended") void ctx.resume();

    const spec = SFX_FILES[name];
    const cached = this.buffers.get(spec.url);
    if (!cached) {
      void this.loadBuffer(spec.url).then(buf => {
        if (buf && !this.muted) {
          this.fireBuffer(buf, spec.volume * volumeScale, spec.jitter ?? 0, spec.bassBoost ?? 0, spec.lowpassHz);
        }
      });
      return;
    }
    this.fireBuffer(cached, spec.volume * volumeScale, spec.jitter ?? 0, spec.bassBoost ?? 0, spec.lowpassHz);
  }

  private fireBuffer(buf: AudioBuffer, volume: number, jitter: number, bassBoost = 0, lowpassHz?: number) {
    if (!this.ctx || !this.master) return;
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
    src.start();
  }

  private async startAmbience() {
    if (this.ambStarted) return;
    this.ambStarted = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    for (const [key, url] of Object.entries(AMBIENCE_FILES) as [keyof typeof AMBIENCE_FILES, string][]) {
      const buf = await this.loadBuffer(url);
      if (!buf || !this.ctx || !this.master) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = key === "day" ? 0.24 : 0;
      src.connect(gain);
      gain.connect(this.master);
      src.start();
      this.ambGains[key] = gain;
    }
  }

  private triggerMusicCue() {
    if (this.musicPlaying || this.muted) return;
    const url = MUSIC_TRACKS[this.musicTrackIdx % MUSIC_TRACKS.length];
    this.musicTrackIdx++;
    const el = new Audio(url);
    el.volume = 0;
    el.muted = this.muted;
    this.musicEl = el;
    this.musicPlaying = true;
    el.onended = () => {
      this.musicPlaying = false;
      this.musicEl = null;
      // Rest in pure meadow ambience for 75-125s before next occasional music cue.
      this.nextMusicAt = this.elapsed + 75 + Math.random() * 50;
    };
    el.onerror = () => {
      this.musicPlaying = false;
      this.musicEl = null;
      this.nextMusicAt = this.elapsed + 90;
    };
    void el.play().catch(() => {
      this.musicPlaying = false;
      this.musicEl = null;
      this.nextMusicAt = this.elapsed + 30;
    });
  }

  /** Call once per frame from the render loop to smoothly crossfade ambience, footsteps, and occasional music. */
  update(options: { dt: number; isNight: boolean; campfireDist: number; running: boolean }) {
    this.elapsed += options.dt;
    if (!this.unlocked) return;

    // Crossfade Day / Night meadow ambience + proximity campfire crackle
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const dayGain = this.ambGains.day;
      const nightGain = this.ambGains.night;
      const fireGain = this.ambGains.campfire;
      if (dayGain) dayGain.gain.setTargetAtTime(options.isNight ? 0.02 : 0.24, now, 0.6);
      if (nightGain) nightGain.gain.setTargetAtTime(options.isNight ? 0.24 : 0, now, 0.6);
      if (fireGain) {
        const proximity = Math.max(0, 1 - options.campfireDist / 165);
        fireGain.gain.setTargetAtTime(proximity * proximity * 0.42, now, 0.25);
      }
    }

    // Soft rhythmic footsteps while running
    if (options.running) {
      this.stepTimer -= options.dt;
      if (this.stepTimer <= 0) {
        this.play("footstep", 0.9);
        this.stepTimer = 0.27;
      }
    } else {
      this.stepTimer = 0.08;
    }

    // Occasional gentle travel music cue with soft fade-in
    if (this.musicPlaying && this.musicEl) {
      const targetVol = this.muted ? 0 : 0.22;
      if (this.musicEl.volume < targetVol) {
        this.musicEl.volume = Math.min(targetVol, this.musicEl.volume + options.dt * 0.08);
      }
    } else if (!this.muted && this.elapsed >= this.nextMusicAt) {
      this.triggerMusicCue();
    }
  }
}

export const sfx = new AudioEngine();
