import { getQuality, arrowQualityBonus } from "./quality";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { sfx } from "./audio";
import { type Action, CREATURES, baseSpecies } from "./data/creatures";
import { STRINGS } from "./data/strings";
import {
  ARROW_DMG_BONUS,
  ITEMS,
  LOOT,
  getBowTiming,
  getWeaponAbility,
  hasBasicAttackAoe,
  isBow,
  isCombatWeapon,
  isGatheringTool,
} from "./equipment";
import type { ProjectileSystem } from "./projectile";
import type { SpawnerSystem } from "./spawner";
import {
  type Actor,
  type BowShotState,
  type NpcSpecialCast,
  PARRY_QTE_HORDE_CD_SEC,
  PARRY_QTE_WINDOW_SEC,
  PRAYER_FORTUNE_XP_GOLD_MULT,
  type RunState,
  type StatusDotKind,
  applyBuff,
  cancelEatingFood,
  clearActorStatuses,
  consumeGoldShot,
  distTo,
  face,
  getEatingProgress,
  getLiveHeroStats,
  getTotalArrowCount,
  goldShotCount,
  goldenPotionCost,
  goldenPotionRestore,
  handAbility,
  hasBuff,
  recalcHeroCaps,
  resetHeroCombatTransientState,
} from "./state";
import {
  type ComputedStats,
  SP_PER_LEVEL,
  effectiveCooldown,
  effectiveEpCost,
  getNextLevelExp,
  rollBasicAttackDamage,
} from "./stats";
import type { VfxSystem } from "./vfx";
import { actorViewTop, camera, height, isDevPerspActive, projectArtPointToViewport, scene } from "./world";

export interface CombatInventoryAdapter {
  isOpen: () => boolean;
  refresh: () => void;
  setLevel: (level: number) => void;
}

export interface DamageApplyOpts {
  isMelee?: boolean;
  skipDefense?: boolean;
  isDoT?: boolean;
}

const MAX_CONCURRENT_NPC_CASTS = 3;
const DOT_TICK_INTERVAL = 0.75;

export function createCombatSystem(opts: {
  state: RunState;
  vfx: VfxSystem;
  spawner: SpawnerSystem;
  projectiles: ProjectileSystem;
  inventory: CombatInventoryAdapter;
  setGold: (val: number) => void;
  updateBagLabel: () => void;
  updateRunHud: () => void;
  showToast: (text: string, duration?: number, iconUrl?: string) => void;
  openSpChoiceUI: (fromLevelUp?: boolean) => void;
  onLeaveCampForCombat: () => void;
  onPermadeath: () => void;
  onCheckpoint?: (immediate?: boolean) => void;
  isRunOver: () => boolean;
}) {
  const { state, vfx, spawner, projectiles, inventory } = opts;

  const goldShotBtn = document.querySelector<HTMLButtonElement>("#btn-goldshot")!;
  const potionBtn = document.querySelector<HTMLButtonElement>("#btn-potion")!;
  const rescueBtn = document.querySelector<HTMLButtonElement>("#btn-rescue")!;
  const w1Btn = document.querySelector<HTMLButtonElement>("#btn-w1")!;
  const w2Btn = document.querySelector<HTMLButtonElement>("#btn-w2")!;

  // Thin brown 3D shot bar under the Bot (aim + draw) + emerald 3D eating progress bar at Camp.
  const shotBarBg = MeshBuilder.CreatePlane("Player shot bar", { width: 26, height: 3 }, scene);
  const shotBarFill = MeshBuilder.CreatePlane("Player shot fill", { width: 24, height: 1.6 }, scene);
  const eatBarFill = MeshBuilder.CreatePlane("Player eat fill", { width: 24, height: 1.6 }, scene);
  shotBarBg.material = spawner.getHpBarMat("#141611");
  shotBarFill.material = spawner.getHpBarMat("#a86a2e");
  eatBarFill.material = spawner.getHpBarMat("#76e86b");
  for (const m of [shotBarBg, shotBarFill, eatBarFill]) {
    m.isPickable = false;
    m.setEnabled(false);
  }

  function updateShotBar() {
    const { bowShot, hero, time } = state;
    const showShot = Boolean(bowShot && bowShot.phase !== "recover" && hero.hp > 0);
    const eatProg = !showShot && hero.hp > 0 ? getEatingProgress(state) : null;
    const showEat = eatProg !== null;
    const showBg = showShot || showEat;
    if (shotBarBg.isEnabled() !== showBg) shotBarBg.setEnabled(showBg);
    if (shotBarFill.isEnabled() !== showShot) shotBarFill.setEnabled(showShot);
    if (eatBarFill.isEnabled() !== showEat) eatBarFill.setEnabled(showEat);
    if (!showBg) return;
    const y = height(hero.x, hero.z);
    shotBarBg.position.set(hero.x, y + 2.2, hero.z - 9);
    if (showShot && bowShot) {
      const p = Math.max(0, Math.min(1, (time - bowShot.start) / Math.max(0.05, bowShot.total)));
      shotBarFill.position.set(hero.x - 12 * (1 - p), y + 2.2, hero.z - 9.1);
      shotBarFill.scaling.x = Math.max(0.001, p);
    } else if (showEat && eatProg !== null) {
      eatBarFill.position.set(hero.x - 12 * (1 - eatProg), y + 2.2, hero.z - 9.1);
      eatBarFill.scaling.x = Math.max(0.001, eatProg);
    }
  }

  let lastHeroLevelToastAt = -10;
  let lastHeroHurtSplatterAt = -10;
  let lastTreasureToastAt = -10;
  const lastBeastHurtAt = new WeakMap<Actor, number>();

  function resolveActorStats(a: Actor): ComputedStats | undefined {
    return a === state.hero ? getLiveHeroStats(state) : a.actorStats;
  }

  function applyStun(source: Actor | null, target: Actor, rawDuration: number, t: number) {
    if (target.hp <= 0) return;
    if (target === state.hero && hasBuff(state, "invuln")) return;
    const targetStats = resolveActorStats(target);
    const ccBreak = targetStats?.ccBreak ?? 0;
    const effDur = rawDuration * (1 - ccBreak);
    if (effDur < 0.18) return;
    if (source === state.hero && target !== state.hero) target.provokedUntil = Math.max(target.provokedUntil, t + 8);
    const wasStunned = t < target.stunUntil;
    target.stunUntil = Math.max(target.stunUntil, t + effDur);
    // Interrupt active ~0.6s NPC weapon special telegraph or Hero bow/eat channels!
    target.specialCast = null;
    if (target === state.hero) {
      state.bowShot = null;
      cancelEatingFood(state);
    }
    if (!wasStunned) {
      sfx.play("cc_stun", 0.82);
      vfx.spawnFloatingText(target.x, 45, target.z, STRINGS.combat.stunned, "gold", target);
      vfx.spawnBurst(target.x, target.z, new Color4(1, 0.94, 0.48, 1), 10, 12, new Color4(1, 1, 1, 1));
    }
  }

  function applySlow(target: Actor, duration: number, factor: number, t: number) {
    if (target.hp <= 0) return;
    if (target === state.hero && hasBuff(state, "invuln")) return;
    const wasSlowed = t < target.slowUntil;
    target.slowFactor = wasSlowed ? Math.min(target.slowFactor, factor) : factor;
    target.slowUntil = Math.max(target.slowUntil, t + duration);
    if (!wasSlowed) {
      sfx.play("status_frost", 0.72);
      vfx.spawnBurst(target.x, target.z, new Color4(0.45, 0.88, 1, 0.95), 8, 11, new Color4(0.85, 0.98, 1, 1));
    }
  }

  function applyDot(
    source: Actor | null,
    target: Actor,
    kind: StatusDotKind,
    dps: number,
    duration: number,
    t: number
  ) {
    if (target.hp <= 0 || dps <= 0) return;
    if (target === state.hero && hasBuff(state, "invuln")) return;
    const wasActive = t < target.dotUntil && target.dotKind === kind;
    target.dotKind = kind;
    target.dotDps = wasActive ? Math.max(target.dotDps, dps) : dps;
    target.dotUntil = Math.max(target.dotUntil, t + duration);
    target.dotSource = source;
    if (target.dotNextTickAt <= t || target.dotNextTickAt > t + DOT_TICK_INTERVAL + 0.1) {
      target.dotNextTickAt = t + DOT_TICK_INTERVAL;
    }
    if (!wasActive) {
      if (kind === "bleed") sfx.play("status_bleed", 0.72);
      else sfx.play("slime_splat", 0.55);
    }
  }

  function tryProcAttackStatuses(
    attacker: Actor,
    target: Actor,
    hitDamage: number,
    weaponId: string | undefined,
    t: number,
    isSpecial = false
  ) {
    if (target.hp <= 0 || hitDamage <= 0) return;
    const st = resolveActorStats(attacker);
    if (!st) return;

    const atkFam = baseSpecies(attacker.kind);
    const isBlunt =
      Boolean(
        weaponId &&
          (weaponId.startsWith("weapon-club") ||
            weaponId.startsWith("weapon-hammer") ||
            weaponId.startsWith("weapon-mace"))
      ) ||
      atkFam === "bear" ||
      atkFam === "boar" ||
      attacker.kind === "pasture_bull";

    const isBlade =
      Boolean(
        weaponId &&
          (weaponId.startsWith("weapon-shank") ||
            weaponId.startsWith("weapon-axe") ||
            weaponId.startsWith("weapon-sword") ||
            weaponId.startsWith("weapon-spear"))
      ) ||
      attacker.mutation?.kind === "rabid" ||
      atkFam === "wolf";

    if (isBlunt) {
      const stunOdds = st.ccChance * (isSpecial ? 1.85 : attacker === state.hero ? 0.45 : 0.25);
      if (Math.random() < Math.min(0.65, stunOdds)) {
        applyStun(attacker, target, st.ccDuration, t);
      }
    }

    if (isBlade) {
      const bleedOdds = st.efctChance * (isSpecial ? 1.45 : attacker === state.hero ? 0.55 : 0.32);
      if (Math.random() < Math.min(0.75, bleedOdds)) {
        applyDot(attacker, target, "bleed", Math.max(2, hitDamage * 0.22), st.efctDuration, t);
      }
    } else if (atkFam === "slime") {
      const slowBoost = attacker.kind === "bog_slime" ? 1.1 : 0.85;
      if (Math.random() < Math.min(0.72, st.efctChance * slowBoost)) {
        applySlow(target, Math.min(3.5, st.efctDuration), attacker.kind === "bog_slime" ? 0.6 : 0.68, t);
      }
    } else if (atkFam === "spider" || atkFam === "shroom" || attacker.mutation?.kind === "spitter") {
      if (attacker.kind === "boneback_spider" && Math.random() < Math.min(0.6, st.efctChance * 0.85)) {
        applySlow(target, Math.min(3.0, st.efctDuration), 0.64, t);
      }
      const venomMult = attacker.kind === "blightcap_shroom" || attacker.kind === "nightfang_widow" ? 0.26 : 0.2;
      if (Math.random() < Math.min(0.74, st.efctChance * 0.88)) {
        applyDot(attacker, target, "venom", Math.max(2, hitDamage * venomMult), st.efctDuration, t);
      }
    }
  }

  function tickActorStatuses(a: Actor, dt: number, t: number) {
    if (a.hp <= 0 || dt <= 0) return;
    if (a !== state.hero) {
      const epRegen = a.actorStats?.epRegen ?? 2.8;
      a.ep = Math.min(a.maxEp, a.ep + epRegen * dt);
      if (a.isTestDummy && a.hp < a.maxHp && t >= a.hitFlashUntil + 0.75) {
        a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.6 * dt);
      }
    }
    if (a.slowUntil > 0 && t >= a.slowUntil) {
      a.slowUntil = 0;
      a.slowFactor = 1;
    }
    if (a.dotUntil > 0) {
      while (a.hp > 0 && t < a.dotUntil && t >= a.dotNextTickAt) {
        const tickDmg = Math.max(1, Math.round(a.dotDps * DOT_TICK_INTERVAL));
        a.dotNextTickAt += DOT_TICK_INTERVAL;
        applyDamage(a.dotSource, a, tickDmg, t, false, false, {
          isMelee: false,
          skipDefense: true,
          isDoT: true,
        });
      }
      if (t >= a.dotUntil) {
        a.dotUntil = 0;
        a.dotDps = 0;
        a.dotKind = null;
        a.dotSource = null;
      }
    }
  }

  function awardXp(amount: number) {
    if (amount <= 0) return;
    const gain = hasBuff(state, "prayer_fortune")
      ? Math.max(1, Math.round(amount * (1 + PRAYER_FORTUNE_XP_GOLD_MULT)))
      : amount;
    state.xp += gain;
    let xpNeed = getNextLevelExp(state.level);
    let levelsGained = 0;
    while (state.xp >= xpNeed) {
      state.xp -= xpNeed;
      state.level++;
      state.unspentSP += SP_PER_LEVEL;
      state.spPulseUntil = state.time + 15;
      levelsGained++;
      xpNeed = getNextLevelExp(state.level);
    }
    if (levelsGained > 0) {
      inventory.setLevel(state.level);
      recalcHeroCaps(state, true);
      const healFrac = Math.min(1, 0.3 * levelsGained);
      state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + state.hero.maxHp * healFrac);
      state.ep = Math.min(state.maxEp, state.ep + state.maxEp * healFrac);
      vfx.triggerLevelUpVfx(levelsGained);
      const fastBurst = state.time - lastHeroLevelToastAt < 1.2;
      lastHeroLevelToastAt = state.time;
      if (!fastBurst || levelsGained > 1) {
        opts.showToast(STRINGS.run.levelUp(state.level, SP_PER_LEVEL * levelsGained), fastBurst ? 1.4 : 2.2);
      }
      // Keep the 28-element animated `#sp-choice-ui` medallion overlay off the screen during dense horde combat;
      // the golden `#lvl-box` `+SP` indicator still tracks unspent SP cleanly for on-demand tapping.
      if (!inventory.isOpen() && state.hero.hp > 0 && vfx.getCrowdCount() <= 18) {
        opts.openSpChoiceUI(true);
      }
      opts.onCheckpoint?.(false);
    }
  }

  function applyDamage(
    attacker: Actor | null,
    target: Actor,
    rawDamage: number,
    t: number,
    empowered = false,
    isCrit = false,
    dmgOpts?: DamageApplyOpts
  ): number {
    const { hero } = state;
    if (target.hp <= 0) return 0;
    if (target === hero && hasBuff(state, "invuln")) return 0;
    if (attacker === hero || target === hero) state.lastCombat = t;

    let finalDamage = rawDamage;
    let blocked = false;
    const isMelee = dmgOpts?.isMelee !== false;
    const canDefend = !target.isTestDummy && !dmgOpts?.skipDefense && !dmgOpts?.isDoT && rawDamage > 0 && rawDamage < 5000;

    if (canDefend) {
      const st = resolveActorStats(target);
      if (st) {
        // Guardrail #7 Roll Order: Dodge (0 dmg, no QTE) -> Parry (0-dmg weapon deflect + COUNTER! QTE) -> Block (% dmg reduction, no QTE)
        const effDodge = target === hero ? st.dodgeChance : Math.min(0.22, st.dodgeChance * 0.65);
        if (Math.random() < effDodge) {
          vfx.spawnFloatingText(target.x, 44, target.z, STRINGS.combat.dodge, "normal", target);
          return 0;
        }
        const effParry = isMelee
          ? target === hero
            ? st.parryChance
            : Math.min(0.14, st.parryChance * 0.55)
          : 0;
        if (effParry > 0 && Math.random() < effParry) {
          sfx.play("parry_clang");
          vfx.spawnParryDeflectVfx(target.x, target.z, attacker?.x ?? target.x, attacker?.z ?? target.z);
          vfx.spawnFloatingText(target.x, 45, target.z, STRINGS.combat.parry, "gold", target);
          if (target === hero && t >= state.parryQteCooldownUntil && attacker && attacker.hp > 0 && !attacker.friendly) {
            state.parryQte = {
              target: attacker,
              startedAt: t,
              until: t + PARRY_QTE_WINDOW_SEC,
              duration: PARRY_QTE_WINDOW_SEC,
            };
            state.parryQteCooldownUntil = t + PARRY_QTE_HORDE_CD_SEC;
            opts.updateRunHud();
          }
          return 0;
        }
        const effBlock = target === hero ? st.blockChance : Math.min(0.38, st.blockChance);
        if (Math.random() < effBlock) {
          blocked = true;
          finalDamage = Math.max(1, Math.round(rawDamage * (1 - st.blockDmgRdct)));
        }
      }
    }

    if (target === hero && !dmgOpts?.isDoT) {
      cancelEatingFood(state);
    }
    if (!dmgOpts?.isDoT) {
      target.hitFlashUntil = t + (isCrit ? 0.14 : 0.09);
    }
    if (attacker === hero && target !== hero && !target.isTestDummy) target.provokedUntil = t + 8;
    if (target.isTestDummy) {
      target.hp = Math.max(Math.round(target.maxHp * 0.25), target.hp - finalDamage);
    } else {
      target.hp = Math.max(0, target.hp - finalDamage);
    }

    if (target !== hero) {
      if (finalDamage < 5000) {
        if (!dmgOpts?.isDoT && target.kind !== "human" && target.hp > 0) {
          const hurtSfx = CREATURES[target.kind].combat.hurtSfx;
          if (hurtSfx) {
            const prevHurt = lastBeastHurtAt.get(target) ?? -10;
            if (t < prevHurt || t - prevHurt >= 0.22) {
              lastBeastHurtAt.set(target, t);
              sfx.play(hurtSfx, CREATURES[target.kind].combat.hurtSfxVol);
            }
          }
        }
        if (!dmgOpts?.isDoT) {
          vfx.spawnSplatter(
            target.x,
            target.z,
            CREATURES[target.kind].combat.splatter,
            isCrit ? 16 : empowered ? 12 : 7,
            isCrit ? 1.0 : 0.75
          );
        }
        if (isCrit) {
          vfx.spawnBurst(target.x, target.z, new Color4(1, 0.72, 0.18, 1), 18, 15, new Color4(1, 1, 0.92, 1));
          state.shakeMag = Math.max(state.shakeMag, 2.5);
        } else if (attacker === hero && !dmgOpts?.isDoT) {
          vfx.spawnBurst(target.x, target.z, new Color4(1, 0.96, 0.85, 0.9), 6, 9, new Color4(1, 0.85, 0.55, 0.85));
          state.shakeMag = Math.max(state.shakeMag, empowered ? 2.2 : 0.85);
        }
        if (isCrit) {
          vfx.spawnFloatingText(target.x, 42, target.z, `${finalDamage}!`, "crit", target, finalDamage);
        } else if (empowered) {
          vfx.spawnFloatingText(target.x, 38, target.z, `${finalDamage}!`, "gold", target, finalDamage);
        } else {
          vfx.spawnFloatingText(target.x, 38, target.z, `-${finalDamage}`, "normal", target, finalDamage);
        }
      }
    } else {
      if (!dmgOpts?.isDoT && (t < lastHeroHurtSplatterAt || t - lastHeroHurtSplatterAt >= 0.16)) {
        lastHeroHurtSplatterAt = t;
        vfx.spawnSplatter(hero.x, hero.z, "blood", blocked ? 3 : 6, blocked ? 0.45 : 0.6);
      }
      vfx.spawnFloatingText(
        hero.x,
        42,
        hero.z,
        blocked ? `BLK -${finalDamage}` : `-${finalDamage}`,
        "hurt",
        hero,
        finalDamage
      );
      if (!dmgOpts?.isDoT) {
        state.shakeMag = Math.max(state.shakeMag, blocked ? 0.55 : 1.1);
      }
    }

    if (target.hp <= 0) {
      clearActorStatuses(target);
      if (target !== hero) {
        if (state.parryQte?.target === target) {
          state.parryQte = null;
          opts.updateRunHud();
        }
        const heroParticipated = attacker === hero || (target.provokedUntil > 0 && t < target.provokedUntil + 6);
        spawner.handleEnemyDeath(
          target,
          t,
          heroParticipated ? awardXp : () => {},
          () =>
            opts.showToast(
              "Bandit Camp Liberated!",
              2.4,
              "./meadow/woodland/846b006e-c814-4aeb-8f68-7455509a826b.png"
            ),
          () => {
            const quip = sfx.playGoblinQuip();
            opts.showToast(`Trader Rescued! "${quip}"`, 2.8, "./hud/goblin-trader.png");
          }
        );
      } else if (state.grace > 0) {
        state.grace--;
        state.parryQte = null;
        hero.hp = Math.round(hero.maxHp * 0.7);
        state.ep = Math.round(state.maxEp * 0.5);
        applyBuff(state, "invuln", 2.8);
        sfx.play("grace_revive");
        vfx.triggerGraceReviveVfx();
        opts.showToast(STRINGS.combat.graceSaved(state.grace), 2.8, "./hud/grace-feather.png");
        opts.onCheckpoint?.(true);
      } else {
        resetHeroCombatTransientState(state);
        state.goldShotsOn = false;
        sfx.onPlayerDeath();
        sfx.play("player_death");
        vfx.spawnSplatter(hero.x, hero.z, "blood", 32, 1.2);
        spawner.pose(hero, "death", t);
        opts.onPermadeath();
      }
    }
    return finalDamage;
  }

  /** Free (`0 EP`, off-GCD) instant `100%` Critical Riposte triggered by `#parry-qte-btn` or `KeyC`. */
  function triggerParryCounter(): boolean {
    const { hero, time, parryQte } = state;
    if (
      !parryQte ||
      time >= parryQte.until ||
      hero.hp <= 0 ||
      state.paused ||
      opts.isRunOver() ||
      (parryQte.target && (parryQte.target.hp <= 0 || parryQte.target.friendly))
    ) {
      if (parryQte && parryQte.target && (parryQte.target.hp <= 0 || parryQte.target.friendly)) {
        state.parryQte = null;
        opts.updateRunHud();
      }
      return false;
    }
    state.parryQte = null;
    cancelEatingFood(state);

    let mainTarget: Actor | null =
      parryQte.target && parryQte.target.hp > 0 && !parryQte.target.friendly && distTo(hero, parryQte.target) <= 78
        ? parryQte.target
        : null;

    if (!mainTarget) {
      let bestD = 115;
      spawner.forEachEnemyNearZ(hero.z, 130 * Math.SQRT2, en => {
        if (en.hp <= 0 || en.friendly) return;
        const d = distTo(hero, en);
        if (d <= bestD) {
          bestD = d;
          mainTarget = en;
        }
      });
    }
    if (!mainTarget) {
      opts.updateRunHud();
      return false;
    }

    const st = getLiveHeroStats(state);
    let dmg = Math.max(4, Math.round(rollBasicAttackDamage(st) * 2.25 * st.critDmgMult));
    let gsTriggered = false;
    if (state.goldShotsOn) {
      const shotMult = consumeGoldShot(state);
      if (shotMult) {
        dmg *= 2 * shotMult;
        gsTriggered = true;
        if (goldShotCount(state) <= 0) {
          state.goldShotsOn = false;
          opts.showToast(STRINGS.combat.outOfGoldShots, 1.4, "./hud/gold-shot.png");
        }
      } else {
        state.goldShotsOn = false;
        opts.showToast(STRINGS.combat.outOfGoldShots, 1.4, "./hud/gold-shot.png");
      }
    }

    cancelEatingFood(state);
    hero.dir = face(mainTarget.x - hero.x, mainTarget.z - hero.z);
    const heroArmed = Boolean(hero.equipped.weapon1 || hero.equipped.weapon2);
    if (!heroArmed) {
      hero.action = "attack1";
      hero.start = time;
    } else if (hero.action === "attack1" || hero.action === "attack2") {
      hero.action = "idle";
    }
    hero.lastSwing = {
      hand: hero.equipped.weapon1 ? "w1" : "w2",
      kind: "counter",
      startedAt: time,
      duration: 0.42,
    };

    sfx.play("parry_counter");
    if (gsTriggered) vfx.spawnGoldShotImpactVfx(mainTarget.x, mainTarget.z);
    vfx.spawnParryCounterVfx(hero.x, hero.z, mainTarget.x, mainTarget.z);
    vfx.spawnFloatingText(hero.x, 48, hero.z, STRINGS.combat.counter, "crit", hero);
    state.shakeMag = Math.max(state.shakeMag, 3.6);

    const dealt = applyDamage(hero, mainTarget, dmg, time, true, true, { isMelee: true, skipDefense: true });
    if (dealt > 0 && mainTarget.hp > 0) {
      applyStun(hero, mainTarget, Math.max(0.75, st.ccDuration), time);
      tryProcAttackStatuses(hero, mainTarget, dealt, hero.equipped.weapon1 || hero.equipped.weapon2, time, true);
    }

    // Dual-wield or 2H melee Counter Riposte also cleaves up to 2 adjacent attackers in tight crowds!
    const canCleaveSplash =
      Boolean(hero.equipped.weapon1 && hero.equipped.weapon2) || hasBasicAttackAoe(hero.equipped.weapon1);
    if (canCleaveSplash) {
      const splashTargets: Actor[] = [];
      spawner.forEachEnemyNearZ(hero.z, 64, en => {
        if (splashTargets.length >= 2 || en === mainTarget || en.hp <= 0 || en.friendly) return;
        if (distTo(hero, en) <= 40 || distTo(mainTarget!, en) <= 32) {
          splashTargets.push(en);
        }
      });
      const splashDmg = Math.max(2, Math.round(dmg * 0.72));
      for (const sp of splashTargets) {
        applyDamage(hero, sp, splashDmg, time, true, true, { isMelee: true, skipDefense: true });
      }
    }

    opts.updateRunHud();
    return true;
  }

  state.onTriggerParryCounter = () => {
    triggerParryCounter();
  };

  function playWeaponHitSfx(weaponId?: string, vol?: number) {
    if (!weaponId) sfx.play("hit_unarmed", vol);
    else if (ITEMS[weaponId]?.isFishingRod) sfx.play("hit_club", vol !== undefined ? vol * 0.48 : 0.42);
    else if (weaponId.startsWith("weapon-bow")) sfx.play("bow_shot", vol);
    else if (
      weaponId.startsWith("weapon-club") ||
      weaponId.startsWith("weapon-hammer") ||
      weaponId.startsWith("weapon-mace") ||
      weaponId === "weapon-pickaxe"
    ) {
      sfx.play("hit_club", vol);
    } else {
      sfx.play("hit_blade", vol);
    }
  }

  function strike(a: Actor, b: Actor, damage: number, t: number, bow?: { bonus: number; pierced?: boolean }) {
    const { hero } = state;
    if ((!bow && t < a.next) || a.hp <= 0 || b.hp <= 0 || t < a.stunUntil) return;
    if (a === hero) cancelEatingFood(state);
    if (!bow?.pierced) {
      a.dir = face(b.x - a.x, b.z - a.z);
    }
    const heroBowBash = a === hero && !bow && isBow(a.equipped.weapon1);
    const hasCombatW1 = isCombatWeapon(a.equipped.weapon1);
    const hasCombatW2 = isCombatWeapon(a.equipped.weapon2);
    const isDualCombat = Boolean(hasCombatW1 && hasCombatW2 && !ITEMS[a.equipped.weapon1!]?.twoHanded);
    const swingHand: "w1" | "w2" = isDualCombat
      ? (a.lastSwing?.hand === "w1" ? "w2" : "w1")
      : hasCombatW1
        ? "w1"
        : hasCombatW2
          ? "w2"
          : a.equipped.weapon1
            ? "w1"
            : "w2";
    const armedWeaponId = (swingHand === "w1" ? a.equipped.weapon1 : a.equipped.weapon2) || a.equipped.weapon1 || a.equipped.weapon2;
    const hasWeapon = Boolean(armedWeaponId);
    const holdingOnlyTool = !hasCombatW1 && !hasCombatW2 && isGatheringTool(armedWeaponId);
    const attack: Action = "attack1";
    const st = resolveActorStats(a);
    const slowMult = t < a.slowUntil ? a.slowFactor : 1;
    const mobCombat = CREATURES[a.kind].combat;
    const rawAtkSpd = st
      ? st.attackSpeed * slowMult
      : (1 / mobCombat.attackCd) * slowMult;
    const baseCd = 1 / Math.max(0.28, rawAtkSpd);
    if (!bow) {
      const suppressBodyAttack = a.kind === "human" && hasWeapon;
      if (!suppressBodyAttack) {
        a.action = attack;
        a.start = t;
      } else if (a.action === "attack1" || a.action === "attack2") {
        a.action = "idle";
      }
      a.next = t + baseCd;
      if (hasWeapon && armedWeaponId) {
        const nextAlt: 0 | 1 = a.lastSwing?.alt === 0 ? 1 : 0;
        const isBlunt1H =
          armedWeaponId.startsWith("weapon-club") ||
          armedWeaponId.startsWith("weapon-hammer") ||
          armedWeaponId.startsWith("weapon-mace");
        const is2HMelee = Boolean(ITEMS[armedWeaponId]?.twoHanded && !isBow(armedWeaponId));
        const swingKind =
          heroBowBash || (!bow && isBow(armedWeaponId))
            ? "bowbash"
            : is2HMelee
              ? (nextAlt === 0 ? "sweep2h" : "lunge2h")
              : armedWeaponId.startsWith("weapon-shank")
                ? "thrust"
                : isBlunt1H && nextAlt === 1
                  ? "smash1h"
                  : "slash";
        a.lastSwing = {
          hand: swingHand,
          kind: swingKind,
          startedAt: t,
          duration:
            swingKind === "bowbash"
              ? 0.34
              : is2HMelee
                ? Math.min(0.50, Math.max(0.38, baseCd * 0.78))
                : Math.min(0.52, Math.max(0.34, baseCd * 0.78)),
          alt: nextAlt,
        };
      }
    }
    let totalDamage = st ? rollBasicAttackDamage(st) : damage + a.equipStats.power;
    if (!bow && holdingOnlyTool && armedWeaponId) {
      const pwr = a.equipStats.power ?? 0;
      totalDamage = ITEMS[armedWeaponId]?.isFishingRod
        ? 1 + Math.floor(Math.random() * 2) + Math.floor(pwr * 0.12)
        : 2 + Math.floor(Math.random() * 3) + Math.floor(pwr * 0.22);
    }
    if (bow) totalDamage += bow.bonus;
    if (bow?.pierced) totalDamage = Math.max(1, Math.round(totalDamage * 0.85));
    if (heroBowBash) totalDamage = Math.max(1, Math.round(totalDamage * 0.5));

    const targets: Actor[] = [b];
    // Basic attacks are single-target by default (unarmed, 1H weapons, and 2H Bows); only 2H melee weapons cleave in an AoE.
    const cleaveBasic = !bow && !heroBowBash && hasBasicAttackAoe(a.equipped.weapon1);
    if (cleaveBasic && a === hero) {
      spawner.forEachEnemyNearZ(hero.z, 120, en => {
        if (targets.length >= 4 || en === b || en.hp <= 0 || en.friendly) return;
        const dHero = distTo(hero, en);
        const dPrimary = distTo(b, en);
        if (dHero <= 42 || dPrimary <= 32) {
          targets.push(en);
        }
      });
    }

    let empowered = false;
    let isCrit = false;
    if (a === hero && st) {
      if (!bow?.pierced) {
        const atkEpCost = effectiveEpCost(st.attackEpCost, st);
        if (state.ep >= atkEpCost) {
          state.ep = Math.max(0, state.ep - atkEpCost);
        } else {
          state.ep = 0;
          totalDamage = Math.max(1, Math.round(totalDamage * 0.78));
        }
      }
      const isMelee = !bow;
      if (isMelee) {
        if (hasWeapon) {
          sfx.play("weapon_swoosh", 0.85);
        } else {
          vfx.spawnWeaponSwoosh(hero.x, hero.z, b.x, b.z, false, 20);
          sfx.play("unarmed_swing", 0.85);
        }
      }
      if (Math.random() > st.accuracy) {
        vfx.spawnFloatingText(b.x, 40, b.z, STRINGS.combat.miss, "normal", b);
        return;
      }
      if (Math.random() < st.critChance) {
        isCrit = true;
        totalDamage = Math.round(totalDamage * st.critDmgMult);
      }
      if (state.goldShotsOn) {
        if (bow?.pierced) {
          totalDamage *= 2;
          empowered = true;
          vfx.spawnGoldShotImpactVfx(b.x, b.z);
        } else if (goldShotCount(state) > 0) {
          totalDamage *= 2 * consumeGoldShot(state);
          empowered = true;
          for (const tgt of targets) vfx.spawnGoldShotImpactVfx(tgt.x, tgt.z);
          sfx.play("goldshot_hit");
          if (goldShotCount(state) <= 0) {
            state.goldShotsOn = false;
            opts.showToast(STRINGS.combat.outOfGoldShots, 1.5, "./hud/gold-shot.png");
          }
        } else {
          state.goldShotsOn = false;
          opts.showToast(STRINGS.combat.outOfGoldShots, 1.6, "./hud/gold-shot.png");
        }
      }
      if (!empowered) {
        if (bow) sfx.playArrowHit();
        else playWeaponHitSfx(heroBowBash ? "weapon-club-0" : armedWeaponId);
        if (bow) {
          vfx.spawnBurst(b.x, b.z, new Color4(1, 0.95, 0.65, 1), 8, 8);
        } else if (targets.length > 1) {
          for (const tgt of targets) vfx.spawnBurst(tgt.x, tgt.z, new Color4(1, 0.92, 0.72, 0.9), 7, 10);
        }
      }
    } else {
      // NPC / Wildlife Accuracy & Crit from shared 4-stat sheet!
      if (st && Math.random() > st.accuracy) {
        vfx.spawnFloatingText(b.x, 42, b.z, STRINGS.combat.miss, "normal", b);
        return;
      }
      if (st && Math.random() < Math.min(0.35, st.critChance * 0.75)) {
        isCrit = true;
        totalDamage = Math.round(totalDamage * Math.min(1.55, st.critDmgMult));
      }
      if (a.kind === "human") {
        if (hasWeapon) playWeaponHitSfx(armedWeaponId, mobCombat.attackSfxVol);
        else sfx.play("hit_unarmed", mobCombat.attackSfxVol);
      } else {
        sfx.play(mobCombat.attackSfx, mobCombat.attackSfxVol);
      }
    }

    for (const tgt of targets) {
      const dealt = applyDamage(a, tgt, totalDamage, t, empowered, isCrit, { isMelee: !bow });
      if (dealt > 0 && tgt.hp > 0) {
        tryProcAttackStatuses(a, tgt, dealt, armedWeaponId, t, false);
      }
    }
  }

  function isEnemyOnScreen(en: Actor): boolean {
    if (en.hp <= 0 || en.friendly) return false;
    if (isDevPerspActive()) {
      const p = projectArtPointToViewport(en.x, 18, en.z, 1, 1);
      if (!p) return false;
      return p.x >= -0.04 && p.x <= 1.04 && p.y >= -0.04 && p.y <= 1.04 && distTo(state.hero, en) <= actorViewTop();
    }
    const dx = Math.abs(en.x - state.lastCamX);
    const dz = Math.abs(en.z - state.lastCamZ) * Math.SQRT1_2;
    return dx <= (camera.orthoRight ?? 200) + 18 && dz <= (camera.orthoTop ?? 340) + 24;
  }

  function bowCycleScale(): number {
    const st = getLiveHeroStats(state);
    const slowMult = state.time < state.hero.slowUntil ? state.hero.slowFactor : 1;
    const effSpeed = st.attackSpeed * (0.45 + 0.55 * st.castSpeed) * slowMult;
    return Math.min(1.75, Math.max(0.38, 1.12 / Math.max(0.28, effSpeed)));
  }

  function takeBestArrow(): number | null {
    const arrowDmg = (id: string) => LOOT[id].arrowBonusDmg ?? ARROW_DMG_BONUS[LOOT[id].arrowStar ?? 0];
    const bagArrow = state.bag.slots.filter(s => LOOT[s.id]?.arrowStar !== undefined).sort((a,b) => arrowDmg(b.id) + arrowQualityBonus(getQuality(b.meta)) - arrowDmg(a.id) - arrowQualityBonus(getQuality(a.meta)))[0];
    const bagId = bagArrow?.id;
    const backDef = state.hero.equipped.back ? ITEMS[state.hero.equipped.back] : undefined;
    const hasQuiver = backDef?.backKind === "quiver" && (backDef.quiverCapacity ?? 0) > 0;
    const qId = hasQuiver && state.quiverArrows > 0 && LOOT[state.quiverArrowId] ? state.quiverArrowId : null;
    if (!bagId && !qId) return null;

    const bagBonus = bagId ? arrowDmg(bagId) + arrowQualityBonus(getQuality(bagArrow.meta)) : -1;
    const qBonus = qId ? arrowDmg(qId) + arrowQualityBonus(state.quiverQuality) : -1;
    const useQuiver = Boolean(qId && qBonus >= bagBonus);
    const chosenId = (useQuiver ? qId : bagId)!;
    const chosenBonus = useQuiver ? qBonus : bagBonus;

    // Magical Quiver Arrow Saver passive: chance to fire without consuming an arrow!
    const saveChance = hasQuiver ? (backDef?.arrowSaveChance ?? 0) : 0;
    const saved = saveChance > 0 && Math.random() < saveChance;
    if (!saved) {
      if (useQuiver) {
        state.quiverArrows = Math.max(0, state.quiverArrows - 1);
      } else if (!bagArrow || state.bag.removeByUid(bagArrow.uid, 1) <= 0) {
        return null;
      }
      opts.updateBagLabel();
      if (inventory.isOpen()) inventory.refresh();
    }
    return chosenBonus;
  }

  function spawnArrowProjectile(target: Actor, bonus: number) {
    const hx = state.hero.x;
    const hz = state.hero.z;
    const dx = target.x - hx;
    const dz = target.z - hz;
    const len = Math.max(1, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    const st = getLiveHeroStats(state);
    const pierce = st.pierceCount;
    const goldReady = state.goldShotsOn && goldShotCount(state) > 0;
    projectiles.spawn({
      visual: goldReady ? "arrow_gold" : "arrow",
      team: "hero",
      x: hx + nx * 7,
      y: height(hx, hz) + 17,
      z: hz + nz * 7,
      targetX: target.x,
      targetZ: target.z,
      speed: goldReady ? 470 : 445,
      maxRange: pierce > 0 ? 190 : 0,
      ttl: 1.4,
      radius: pierce > 0 ? 9 : 7.5,
      pierce,
      arrowBonus: bonus,
      empowered: goldReady,
      homingTarget: pierce > 0 ? null : target,
      homingTurnRate: 26,
    });
  }

  projectiles.setCallbacks({
    onHeroProjectileHit: info => {
      const { hero, time } = state;
      if (hero.hp <= 0 || info.target.hp <= 0) return;
      if (info.isStressWave) {
        sfx.playArrowHit();
        applyDamage(hero, info.target, Math.max(1, info.damage), time, info.empowered, info.isCrit, { isMelee: false });
        return;
      }
      if (info.isSpecial) {
        if (info.empowered) {
          vfx.spawnGoldShotImpactVfx(info.target.x, info.target.z);
        } else {
          sfx.playArrowHit();
          vfx.spawnBurst(info.target.x, info.target.z, new Color4(0.52, 0.94, 1, 1), 10, 12);
        }
        applyDamage(hero, info.target, Math.max(1, info.damage), time, true, info.isCrit, { isMelee: false });
        return;
      }
      strike(hero, info.target, hero.baseDmg, time, {
        bonus: info.arrowBonus,
        pierced: info.hitIndex > 0,
      });
    },
    onEnemyProjectileHit: info => {
      const { hero, time } = state;
      if (hero.hp <= 0) return;
      if (info.visual === "venom") {
        sfx.play("slime_splat", 0.72);
      } else {
        sfx.playArrowHit();
      }
      const dealt = applyDamage(info.attacker, hero, Math.max(1, info.damage), time, false, false, { isMelee: false });
      if (dealt > 0 && hero.hp > 0) {
        if (info.visual === "venom") {
          const atkStats = info.attacker?.actorStats;
          applyDot(
            info.attacker ?? null,
            hero,
            "venom",
            Math.max(2, dealt * 0.28),
            atkStats?.efctDuration ?? 2.6,
            time
          );
        } else if (info.visual === "orb_frost") {
          applySlow(hero, 2.4, 0.68, time);
        } else if (info.visual === "orb_fire") {
          applyDot(info.attacker ?? null, hero, "burn", Math.max(3, dealt * 0.3), 2.8, time);
        }
      }
    },
  });

  function resolveNpcSpecialCast(en: Actor, cast: NpcSpecialCast, t: number) {
    const { hero } = state;
    const enStats = en.actorStats;
    en.ep = Math.max(0, en.ep - cast.epCost);
    const cdScale = enStats ? Math.max(0.4, enStats.abilityRegen) : 1;
    en.specialReadyAt = t + (cast.ability.cooldown * 1.45) / cdScale;
    en.dir = face(cast.aimX - en.x, cast.aimZ - en.z);
    const enArmed = en.kind === "human" && Boolean(en.equipped.weapon1 || en.equipped.weapon2);
    if (!enArmed) {
      en.action = "attack1";
      en.start = t;
    } else if (en.action === "attack1" || en.action === "attack2") {
      en.action = "idle";
    }
    if (cast.ability.kind === "volley") en.lastBowShotAt = t;
    en.next = t + 0.65;

    const rawBase = enStats ? rollBasicAttackDamage(enStats) : en.baseDmg + en.equipStats.power;
    const specialDmg = Math.max(3, Math.round(rawBase * cast.ability.damageMult * 0.86));

    if (cast.ability.kind === "volley") {
      const dx = cast.aimX - cast.originX;
      const dz = (cast.aimZ - cast.originZ) * Math.SQRT1_2;
      const dl = Math.max(1, Math.hypot(dx, dz));
      const ux = dx / dl;
      const uz = dz / dl;
      const boltSpeed = 520;
      sfx.play("bow_shot", 0.92);
      vfx.spawnWeaponSpecialVfx(cast.ability, hero, [], false, en);
      projectiles.spawn({
        visual: "bolt_pierce",
        team: "enemy",
        attacker: en,
        x: cast.originX,
        y: height(cast.originX, cast.originZ) + 17,
        z: cast.originZ,
        vx: ux * boltSpeed,
        vz: (uz * boltSpeed) / Math.SQRT1_2,
        speed: boltSpeed,
        maxRange: cast.lineLength + 18,
        ttl: 0.85,
        radius: Math.max(9, cast.lineHalfWidth * 0.72),
        damage: specialDmg,
        isSpecial: true,
        tintR: 1.0,
        tintG: 0.42,
        tintB: 0.34,
      });
      return;
    }

    sfx.play("special_slam", 0.86);
    if (en.kind === "human") {
      en.lastSwing = {
        hand: en.equipped.weapon1 ? "w1" : "w2",
        kind:
          cast.ability.kind === "flurry"
            ? "thrust"
            : cast.ability.kind === "slam"
              ? "slam"
              : cast.ability.kind === "cleave"
                ? "cleave"
                : "slash",
        startedAt: t,
        duration: cast.ability.kind === "cleave" ? 0.46 : 0.40,
      };
    }
    const heroInZone =
      hero.hp > 0 &&
      distTo(hero, { x: cast.originX, z: cast.originZ }) <= cast.radius;
    const hitList = heroInZone ? [hero] : [];
    vfx.spawnWeaponSpecialVfx(cast.ability, hero, hitList, false, en);
    if (heroInZone) {
      const dealt = applyDamage(en, hero, specialDmg, t, true, false, { isMelee: true });
      if (dealt > 0 && hero.hp > 0) {
        tryProcAttackStatuses(en, hero, dealt, en.equipped.weapon1 || en.equipped.weapon2, t, true);
      }
    }
  }

  /**
   * Per-enemy Slice 5 combat tick (`O(viewport)`):
   * - Ticks enemy EP regen + Bleed/Burn/Venom DoT + Slow expiry
   * - Announces Lucky Treasure Mobs with golden chime + burst on screen entry
   * - Enforces Stun lockouts (interrupting active ~0.6s weapon special wind-ups!)
   * - Runs ~0.6s-telegraphed higher-EP NPC weapon specials (`<= 3` concurrent horde cast cap)
   * - Fires ranged projectiles for Bow-armed Bandits & Venomous/Spitter mutated beasts
   */
  function tickEnemyCombat(
    en: Actor,
    dHero: number,
    canAggro: boolean,
    inAggro: boolean,
    dt: number,
    activeTelegraphs: { caster: Actor; cast: NpcSpecialCast }[]
  ): { blocksMove: boolean; blocksMelee: boolean } {
    const t = state.time;
    tickActorStatuses(en, dt, t);
    if (en.isTestDummy) {
      en.specialCast = null;
      return { blocksMove: true, blocksMelee: true };
    }
    if (en.hp <= 0) {
      en.specialCast = null;
      return { blocksMove: false, blocksMelee: true };
    }

    if (en.isTreasureMob && !en.treasureAnnounced) {
      const inInnerView =
        Math.abs(en.x - state.lastCamX) <= (camera.orthoRight ?? 180) - 6 &&
        Math.abs(en.z - state.lastCamZ) * Math.SQRT1_2 <= (camera.orthoTop ?? 340) - 12;
      if (inInnerView) {
        en.treasureAnnounced = true;
        sfx.play("treasure_mob");
        vfx.spawnBurst(en.x, en.z, new Color4(1, 0.88, 0.28, 1), 22, 16, new Color4(1, 1, 0.86, 1), true);
        if (t < lastTreasureToastAt || t - lastTreasureToastAt >= 4.0) {
          lastTreasureToastAt = t;
          opts.showToast(
            STRINGS.combat.treasureMobSpotted(en.name),
            2.2,
            "./meadow/woodland/73ebaa4f-d3db-4452-b3fe-d9ce727fa243-0.png"
          );
        }
      }
    }

    if (t < en.stunUntil) {
      en.specialCast = null;
      return { blocksMove: true, blocksMelee: true };
    }

    if (!canAggro) {
      en.specialCast = null;
      return { blocksMove: false, blocksMelee: true };
    }

    // 1) Continue or resolve an active ~0.6s NPC weapon special wind-up
    if (en.specialCast) {
      const cast = en.specialCast;
      if (t >= cast.fireAt) {
        en.specialCast = null;
        resolveNpcSpecialCast(en, cast, t);
        return { blocksMove: true, blocksMelee: true };
      }
      en.dir = face(cast.aimX - en.x, cast.aimZ - en.z);
      spawner.pose(en, "idle", t);
      if (activeTelegraphs.length < MAX_CONCURRENT_NPC_CASTS) {
        activeTelegraphs.push({ caster: en, cast });
      }
      return { blocksMove: true, blocksMelee: true };
    }

    if (!inAggro) {
      // Weird Event Deck (`bandit_vs_bear`): opposing brawl factions fight each other until the Bot steps in!
      if (en.brawlFaction && !state.paused && dt > 0) {
        let bestRival: Actor | null = null;
        let bestD = 165;
        spawner.forEachEnemyNearZ(en.z, 175 * Math.SQRT2, other => {
          if (other === en || other.hp <= 0 || !other.brawlFaction || other.brawlFaction === en.brawlFaction) return;
          const dr = distTo(en, other);
          if (dr < bestD) {
            bestD = dr;
            bestRival = other;
          }
        });
        if (bestRival) {
          const rival: Actor = bestRival;
          const dr = distTo(en, rival);
          const mobSlow = t < en.slowUntil ? en.slowFactor : 1;
          const spd = (en.actorStats ? en.actorStats.moveSpeed : en.baseSpeed) * 0.88 * mobSlow;
          if (dr > 24) {
            en.sprinting = true;
            const moved = spawner.move(en, rival.x, rival.z, spd, dt);
            spawner.pose(en, moved ? "move" : "idle", t);
          } else {
            en.sprinting = false;
            strike(en, rival, Math.max(2, Math.round(en.baseDmg * 0.75)), t);
          }
          return { blocksMove: true, blocksMelee: true };
        }
      }
      return { blocksMove: false, blocksMelee: false };
    }

    const enStats = en.actorStats;
    const slowMult = t < en.slowUntil ? en.slowFactor : 1;

    // 2) Try starting a ~0.6s-telegraphed higher-EP NPC weapon special (`1.85x` EP cost, `<= 3` concurrent horde cap)
    if (en.kind === "human") {
      const ab = getWeaponAbility(en.equipped.weapon1) ?? getWeaponAbility(en.equipped.weapon2);
      const capForUnit = en.isLeader || en.isTreasureMob ? MAX_CONCURRENT_NPC_CASTS : MAX_CONCURRENT_NPC_CASTS - 1;
      if (ab && t >= en.specialReadyAt && activeTelegraphs.length < capForUnit && dHero <= ab.range + 10) {
        const baseCost = enStats ? effectiveEpCost(ab.epCost, enStats) : ab.epCost;
        const npcEpCost = Math.round(baseCost * 1.85);
        if (en.maxEp >= npcEpCost && en.ep >= npcEpCost) {
          const castSpd = (enStats?.castSpeed ?? 1) * slowMult;
          const dur = Math.max(0.46, Math.min(0.78, 0.6 / Math.max(0.45, castSpd)));
          const isLine = ab.kind === "volley";
          const originX = ab.aoeRadius ? en.x : state.hero.x;
          const originZ = ab.aoeRadius ? en.z : state.hero.z;
          const cast: NpcSpecialCast = {
            ability: ab,
            epCost: npcEpCost,
            startedAt: t,
            fireAt: t + dur,
            duration: dur,
            shape: isLine ? "line" : "circle",
            aimX: state.hero.x,
            aimZ: state.hero.z,
            originX: isLine ? en.x : originX,
            originZ: isLine ? en.z : originZ,
            radius: ab.aoeRadius ? ab.aoeRadius + 2 : 28,
            lineLength: ab.range + 30,
            lineHalfWidth: ab.aoeWidth ?? 15,
          };
          en.specialCast = cast;
          en.dir = face(cast.aimX - en.x, cast.aimZ - en.z);
          spawner.pose(en, "idle", t);
          sfx.play("npc_telegraph");
          activeTelegraphs.push({ caster: en, cast });
          return { blocksMove: true, blocksMelee: true };
        }
      }
    }

    // 3) Ranged regular attacks for Bow-armed Bandits & Venomous/Spitter mutated beasts
    const enemyBow = en.kind === "human" && isBow(en.equipped.weapon1);
    const enemySpitter = en.mutation?.kind === "spitter" || en.kind === "amber_ooze";
    if ((enemyBow || enemySpitter) && dHero <= 128) {
      const holdStandDist = enemyBow ? 96 : 88;
      if (t >= en.rangedReadyAt && t >= en.next) {
        const atkSpd = Math.max(0.45, (enStats?.attackSpeed ?? 1) * slowMult);
        const cd = (enemyBow ? 1.45 : 1.65) / atkSpd;
        en.rangedReadyAt = t + cd;
        en.next = t + cd * 0.6;
        en.dir = face(state.hero.x - en.x, state.hero.z - en.z);
        if (enemyBow) {
          en.lastBowShotAt = t;
          if (en.action === "attack1" || en.action === "attack2") en.action = "idle";
        } else {
          en.action = "attack1";
          en.start = t;
        }
        const projDmg = Math.max(
          2,
          Math.round((enStats ? rollBasicAttackDamage(enStats) : en.baseDmg) * (enemySpitter ? 0.85 : 0.92))
        );
        if (enemyBow) {
          sfx.play("bow_shot", 0.72);
          projectiles.spawn({
            visual: "arrow_enemy",
            team: "enemy",
            attacker: en,
            x: en.x,
            y: height(en.x, en.z) + 17,
            z: en.z,
            targetX: state.hero.x,
            targetZ: state.hero.z,
            speed: 325,
            maxRange: 175,
            ttl: 1.2,
            radius: 7,
            damage: projDmg,
          });
        } else {
          sfx.play("beast_slime_atk", 0.75);
          projectiles.spawn({
            visual: "venom",
            team: "enemy",
            attacker: en,
            x: en.x,
            y: height(en.x, en.z) + 14,
            z: en.z,
            targetX: state.hero.x,
            targetZ: state.hero.z,
            speed: 270,
            maxRange: 165,
            ttl: 1.25,
            radius: 7.5,
            damage: projDmg,
          });
        }
      }
      return { blocksMove: dHero <= holdStandDist, blocksMelee: true };
    }

    return { blocksMove: false, blocksMelee: false };
  }

  function nearestBowThreat(within: number): Actor | null {
    let threat = null as Actor | null;
    let threatD = within;
    spawner.forEachEnemyNearZ(state.hero.z, within * Math.SQRT2 + 32, en => {
      if (en.hp <= 0 || en.friendly || en.isTestDummy) return;
      const dd = distTo(state.hero, en);
      const hostile = dd <= en.aggro || state.time < en.provokedUntil;
      if (hostile && dd < threatD) {
        threatD = dd;
        threat = en;
      }
    });
    return threat;
  }

  function startBowShot(target: Actor, special?: "w1" | "w2", manual = false): boolean {
    const { hero, time } = state;
    if (!isBow(hero.equipped.weapon1) || target.hp <= 0 || time < hero.stunUntil) return false;
    if (getTotalArrowCount(state) <= 0) return false;
    cancelEatingFood(state);
    if (manual && state.bowKite) {
      state.bowKite = null;
      state.bowReadyAt = Math.min(state.bowReadyAt, time);
    }
    if (state.bowShot && state.bowShot.phase !== "recover") {
      state.bowShot.target = target;
      if (special) {
        if (!state.bowShot.special && state.bowShot.phase === "draw") {
          const minRem = getBowTiming(hero.equipped.weapon1).draw * bowCycleScale() * 0.55;
          state.bowShot.until = Math.max(state.bowShot.until, time + minRem);
        }
        state.bowShot.special = special;
      }
      return true;
    }
    if (state.bowShot || time < state.bowReadyAt) {
      state.priorityTarget = target;
      if (special) state.pendingBowSpecial.hand = special;
      else if (manual) state.pendingSpecial = { hand: "w2", target };
      return true;
    }
    if (!special && state.pendingBowSpecial.hand) {
      special = state.pendingBowSpecial.hand;
    }
    state.pendingBowSpecial.hand = null;
    const timing = getBowTiming(hero.equipped.weapon1);
    const scale = bowCycleScale();
    state.bowShot = {
      target,
      phase: "aim",
      until: time + timing.aim * scale,
      start: time,
      total: (timing.aim + timing.draw) * scale,
      special,
    };
    hero.dir = face(target.x - hero.x, target.z - hero.z);
    spawner.pose(hero, "idle", time);
    return true;
  }

  function bowShotRange(shot: BowShotState): number {
    const base = getBowTiming(state.hero.equipped.weapon1).range;
    return shot.special ? Math.max(base, handAbility(state, shot.special)?.range ?? base) : base;
  }

  function tickBowShot() {
    const { hero, time } = state;
    if (state.flyingArrows.length > 0) state.flyingArrows.length = 0;
    if (!state.bowShot) return;
    if (time < hero.stunUntil) {
      state.bowShot = null;
      return;
    }
    const shot = state.bowShot;
    const timing = getBowTiming(hero.equipped.weapon1);
    if (
      shot.target.hp <= 0 ||
      hero.hp <= 0 ||
      !isBow(hero.equipped.weapon1) ||
      state.atCamp ||
      getTotalArrowCount(state) <= 0
    ) {
      state.bowShot = null;
      return;
    }
    const d = distTo(hero, shot.target);
    if (shot.phase !== "recover") hero.dir = face(shot.target.x - hero.x, shot.target.z - hero.z);
    if (time < shot.until) return;
    const scale = bowCycleScale();
    if (shot.phase === "aim") {
      shot.phase = "draw";
      shot.until = time + timing.draw * scale;
      sfx.playBowDraw(timing.draw * scale);
      return;
    }
    if (shot.phase === "draw") {
      const shotRange = bowShotRange(shot);
      if (d > shotRange + 8) {
        if (d > shotRange * 1.8) state.bowShot = null;
        return;
      }
      if (shot.special) {
        const hand = shot.special;
        shot.special = undefined;
        const before = hand === "w1" ? state.w1ReadyAt : state.w2ReadyAt;
        state.priorityTarget = shot.target;
        triggerWeaponSpecial(hand, true);
        if ((hand === "w1" ? state.w1ReadyAt : state.w2ReadyAt) !== before) {
          state.bowShotCount++;
          shot.phase = "recover";
          shot.until = time + timing.recover * scale;
        } else {
          state.bowShot = null;
        }
        return;
      }
      const bonus = takeBestArrow();
      if (bonus === null) {
        state.bowShot = null;
        return;
      }
      spawnArrowProjectile(shot.target, bonus);
      state.bowShotCount++;
      sfx.play("bow_shot", 0.8);
      if (hero.action === "attack1" || hero.action === "attack2") hero.action = "idle";
      shot.phase = "recover";
      shot.until = time + timing.recover * scale;
      return;
    }
    state.bowShot = null;
    state.bowReadyAt = time + 0.75 * bowCycleScale();
    hero.next = state.bowReadyAt;
  }

  function triggerWeaponSpecial(hand: "w1" | "w2", fromRelease = false) {
    const { hero, time } = state;
    if (hero.hp <= 0 || state.paused || opts.isRunOver() || time < hero.stunUntil) return;
    const ab = handAbility(state, hand);
    if (!ab) return;
    cancelEatingFood(state);
    if ((ab.kind === "shot" || ab.kind === "volley") && getTotalArrowCount(state) <= 0) {
      opts.showToast(STRINGS.combat.outOfArrows, 1.6, "./equipment/icons/ammo-arrow-0.png");
      return;
    }
    const st = getLiveHeroStats(state);
    const abCost = effectiveEpCost(ab.epCost, st);
    const readyAt = hand === "w1" ? state.w1ReadyAt : state.w2ReadyAt;
    if (time < readyAt - 0.05) return;
    if (state.ep < abCost) {
      if (state.pendingSpecial || fromRelease) {
        state.pendingSpecial = null;
        opts.showToast(STRINGS.combat.needEp(abCost), 1.2, ab.icon);
      }
      return;
    }

    const castRange = fromRelease ? ab.range + 8 : ab.range;
    let mainTarget: Actor | null =
      state.priorityTarget && state.priorityTarget.hp > 0 && distTo(hero, state.priorityTarget) <= castRange
        ? state.priorityTarget
        : null;
    if (!mainTarget) {
      let bestD = castRange;
      spawner.forEachEnemyNearZ(hero.z, castRange * Math.SQRT2 + 32, en => {
        if (en.hp <= 0) return;
        const d = distTo(hero, en);
        if (d <= bestD) {
          bestD = d;
          mainTarget = en;
        }
      });
    }
    if (!mainTarget) {
      let seekTarget = (
        state.priorityTarget && isEnemyOnScreen(state.priorityTarget) ? state.priorityTarget : null
      ) as Actor | null;
      if (!seekTarget) {
        let bestD = Infinity;
        const persp = isDevPerspActive();
        const searchZ = (persp ? actorViewTop() + 48 : (camera.orthoTop ?? 340) + 48) * Math.SQRT2;
        spawner.forEachEnemyNearZ(persp ? hero.z : state.lastCamZ, searchZ, en => {
          if (en.hp <= 0 || en.friendly || !isEnemyOnScreen(en)) return;
          const d = distTo(hero, en);
          if (d < bestD) {
            bestD = d;
            seekTarget = en;
          }
        });
      }
      if (!seekTarget) {
        state.pendingSpecial = null;
        opts.showToast(STRINGS.combat.noTarget, 1.2, ab.icon);
        return;
      }
      state.pendingSpecial = { hand, target: seekTarget };
      state.priorityTarget = seekTarget;
      state.steerTarget = null;
      state.devTarget = null;
      if (state.atCamp || state.atPond) opts.onLeaveCampForCombat();
      sfx.play("ui_click", 0.55);
      return;
    }

    state.pendingSpecial = null;
    if (ab.kind === "shot" || (ab.kind === "volley" && !fromRelease)) {
      state.priorityTarget = mainTarget;
      startBowShot(mainTarget, ab.kind === "volley" ? hand : undefined, true);
      opts.updateRunHud();
      return;
    }
    let arrowBonus = 0;
    if (ab.kind === "volley") {
      const taken = takeBestArrow();
      if (taken === null) {
        opts.showToast(STRINGS.combat.outOfArrows, 1.6, "./equipment/icons/ammo-arrow-0.png");
        return;
      }
      arrowBonus = taken;
    }
    state.ep = Math.max(0, state.ep - abCost);
    const cdSec = effectiveCooldown(ab.cooldown, st);
    if (hand === "w1") state.w1ReadyAt = time + cdSec;
    else state.w2ReadyAt = time + cdSec;
    state.lastCastHand = hand;
    state.lastCastTotal = cdSec;

    hero.dir = face(mainTarget.x - hero.x, mainTarget.z - hero.z);
    if (!hero.equipped.weapon1 && !hero.equipped.weapon2) {
      hero.action = "attack1";
      hero.start = time;
    } else if (hero.action === "attack1" || hero.action === "attack2") {
      hero.action = "idle";
    }
    hero.next = Math.max(hero.next, time + 0.55 / Math.max(0.5, st.castSpeed));

    let dmg = Math.round((rollBasicAttackDamage(st) + arrowBonus) * ab.damageMult);
    const isCrit = Math.random() < st.critChance;
    if (isCrit) dmg = Math.round(dmg * st.critDmgMult);
    let gsTriggered = false;
    if (state.goldShotsOn) {
      const shotMult = consumeGoldShot(state);
      if (shotMult) {
        dmg *= 2 * shotMult;
        gsTriggered = true;
        if (goldShotCount(state) <= 0) {
          state.goldShotsOn = false;
          opts.showToast(STRINGS.combat.outOfGoldShots, 1.5, "./hud/gold-shot.png");
        }
      } else {
        state.goldShotsOn = false;
        opts.showToast(STRINGS.combat.outOfGoldShots, 1.5, "./hud/gold-shot.png");
      }
    }

    const usedWeaponId = hand === "w1" ? hero.equipped.weapon1 : hero.equipped.weapon2;
    if (ab.kind !== "volley") {
      sfx.play("weapon_swoosh", 0.95);
      hero.lastSwing = {
        hand,
        kind:
          ab.kind === "flurry"
            ? "thrust"
            : ab.kind === "slam"
              ? "slam"
              : ab.kind === "cleave"
                ? "cleave"
                : "slash",
        startedAt: time,
        duration: ab.kind === "cleave" ? 0.52 : 0.46,
      };
    }
    if (ab.aoeRadius) {
      const hitList: Actor[] = [];
      spawner.forEachEnemyNearZ(hero.z, ab.aoeRadius * Math.SQRT2 + 32, en => {
        if (en.hp > 0 && distTo(hero, en) <= ab.aoeRadius!) hitList.push(en);
      });
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      vfx.spawnWeaponSpecialVfx(ab, mainTarget, hitList, gsTriggered);
      for (const en of hitList) {
        const dealt = applyDamage(hero, en, dmg, time, true, isCrit, { isMelee: true });
        if (dealt > 0 && en.hp > 0) {
          tryProcAttackStatuses(hero, en, dealt, usedWeaponId, time, true);
        }
      }
    } else if (ab.kind === "volley") {
      const targetRef = mainTarget;
      const ux0 = targetRef.x - hero.x;
      const uz0 = (targetRef.z - hero.z) * Math.SQRT1_2;
      const ul = Math.max(1, Math.hypot(ux0, uz0));
      const ux = ux0 / ul;
      const uz = uz0 / ul;
      const boltSpeed = 620;
      sfx.play(gsTriggered ? "goldshot_hit" : "bow_shot");
      vfx.spawnWeaponSpecialVfx(ab, targetRef, [], gsTriggered);
      projectiles.spawn({
        visual: "bolt_pierce",
        team: "hero",
        x: hero.x,
        y: height(hero.x, hero.z) + 17,
        z: hero.z,
        vx: ux * boltSpeed,
        vz: (uz * boltSpeed) / Math.SQRT1_2,
        speed: boltSpeed,
        maxRange: ab.range + 42,
        ttl: 0.9,
        radius: ab.aoeWidth ?? 14,
        pierce: 48 + st.pierceCount,
        damage: dmg,
        arrowBonus,
        empowered: gsTriggered,
        isCrit,
        isSpecial: true,
        tintR: gsTriggered ? 1.0 : 0.75,
        tintG: gsTriggered ? 0.92 : 0.98,
        tintB: gsTriggered ? 0.42 : 1.0,
      });
    } else {
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      vfx.spawnWeaponSpecialVfx(ab, mainTarget, [mainTarget], gsTriggered);
      const dealt = applyDamage(hero, mainTarget, dmg, time, true, isCrit, { isMelee: true });
      if (dealt > 0 && mainTarget.hp > 0) {
        tryProcAttackStatuses(hero, mainTarget, dealt, usedWeaponId, time, true);
      }
      if (ab.kind === "flurry") applyBuff(state, "haste", 3);
    }
    opts.updateRunHud();
  }

  // Action button handlers
  goldShotBtn.onclick = () => {
    if (state.hero.hp <= 0 || state.paused) return;
    if (!state.goldShotsOn) {
      const qty = goldShotCount(state);
      if (qty <= 0) {
        opts.showToast(STRINGS.combat.needGoldShots(), 1.4, "./hud/gold-shot.png");
        return;
      }
      state.goldShotsOn = true;
      sfx.play("goldshot_charge");
      vfx.spawnGoldShotChargeVfx(state.hero.x, state.hero.z);
      opts.showToast(STRINGS.combat.goldShotsOn(qty), 1.6, "./hud/gold-shot.png");
    } else {
      state.goldShotsOn = false;
      sfx.play("ui_click");
      opts.showToast(STRINGS.combat.goldShotsOff, 1.2, "./hud/gold-shot.png");
    }
    opts.updateRunHud();
  };

  potionBtn.onclick = () => {
    if (!state.unlockedAbilities.goldenPotion || state.hero.hp <= 0 || state.paused || state.time < state.potionReadyAt) {
      return;
    }
    const cost = goldenPotionCost(state);
    if (state.gold < cost) {
      opts.showToast(STRINGS.combat.needGoldPotion(cost), 1.4, "./hud/golden-potion.png");
      return;
    }
    opts.setGold(state.gold - cost);
    const restore = goldenPotionRestore(state);
    const prevHp = state.hero.hp;
    const prevEp = state.ep;
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + restore.hp);
    state.ep = Math.min(state.maxEp, state.ep + restore.ep);
    const healedHp = Math.round(state.hero.hp - prevHp);
    const healedEp = Math.round(state.ep - prevEp);
    state.potionReadyAt = state.time + 8;
    sfx.play("golden_potion");
    vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(0.35, 1, 0.72, 1), 26, 18, new Color4(1, 0.9, 0.4, 1));
    if (healedHp > 0) {
      vfx.spawnFloatingText(state.hero.x, 42, state.hero.z, `+${healedHp} HP`, "heal");
    } else if (healedEp > 0) {
      vfx.spawnFloatingText(state.hero.x, 42, state.hero.z, `+${healedEp} EP`, "gold");
    }
    opts.showToast(STRINGS.combat.usedGoldenPotion(cost, restore.hp, restore.ep), 1.8, "./hud/golden-potion.png");
    opts.updateRunHud();
  };

  rescueBtn.onclick = () => {
    if (
      !state.unlockedAbilities.rescueStrike ||
      state.hero.hp <= 0 ||
      state.paused ||
      state.grace < 1
    ) {
      return;
    }
    const camFocusZ = camera.position.z + 800;
    const onScreen: Actor[] = [];
    spawner.forEachEnemyNearZ(camFocusZ, (camera.orthoTop! + 80) * Math.SQRT2, en => {
      if (en.hp <= 0 || en.friendly || en.isTestDummy) return;
      const dx = Math.abs(en.x - camera.position.x);
      const dz = Math.abs(en.z - camFocusZ) * Math.SQRT1_2;
      if (dx <= camera.orthoRight! + 40 && dz <= camera.orthoTop! + 50) {
        onScreen.push(en);
      }
    });
    state.grace--;
    sfx.play("rescue_strike");
    vfx.triggerSmiteScreenFlash();
    vfx.spawnBurst(state.hero.x, state.hero.z, new Color4(1, 0.9, 0.35, 1), 26, 22, new Color4(1, 1, 1, 1));

    state.shakeMag = 5.5;
    const maxVfxTargets = 24;
    for (let i = 0; i < onScreen.length; i++) {
      const en = onScreen[i];
      if (i < maxVfxTargets) {
        vfx.spawnFlashCard(en.x, height(en.x, en.z) + 26, en.z, 38, 0.4, "#ffffff", 1.35, 0, 2.5);
        vfx.spawnFlashCard(en.x, height(en.x, en.z) + 26, en.z + 0.1, 48, 0.48, "#ffd54a", 1.4, Math.PI / 4, -1.8);
        vfx.spawnBurst(en.x, en.z, new Color4(1, 0.9, 0.35, 1), 26, 22, new Color4(1, 1, 1, 1));
      }
      applyDamage(state.hero, en, en.hp + 9999, state.time, true, false, { skipDefense: true });
    }
    opts.showToast(STRINGS.combat.usedRescueStrike(onScreen.length), 2.5, "./hud/rescue-strike.png");
    opts.updateRunHud();
  };

  w1Btn.onclick = () => triggerWeaponSpecial("w1");
  w2Btn.onclick = () => triggerWeaponSpecial("w2");

  return {
    updateShotBar,
    awardXp,
    applyDamage,
    applyStun,
    applySlow,
    applyDot,
    tickActorStatuses,
    tickEnemyCombat,
    triggerParryCounter,
    strike,
    isEnemyOnScreen,
    bowCycleScale,
    nearestBowThreat,
    startBowShot,
    bowShotRange,
    tickBowShot,
    triggerWeaponSpecial,
  };
}

export type CombatSystem = ReturnType<typeof createCombatSystem>;
