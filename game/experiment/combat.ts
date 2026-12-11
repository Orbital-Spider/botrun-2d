import { Color4 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { sfx } from "./audio";
import { type Action, CREATURES } from "./data/creatures";
import { STRINGS } from "./data/strings";
import {
  ARROW_DMG_BONUS,
  LOOT,
  getBowTiming,
  hasBasicAttackAoe,
  isBow,
} from "./equipment";
import type { ProjectileSystem } from "./projectile";
import type { SpawnerSystem } from "./spawner";
import {
  type Actor,
  type BowShotState,
  type RunState,
  applyBuff,
  cancelEatingFood,
  distTo,
  face,
  getEatingProgress,
  getLiveHeroStats,
  goldShotCost,
  goldenPotionCost,
  goldenPotionRestore,
  handAbility,
  hasBuff,
  recalcHeroCaps,
  resetHeroCombatTransientState,
} from "./state";
import {
  SP_PER_LEVEL,
  effectiveEpCost,
  getNextLevelExp,
  rollBasicAttackDamage,
} from "./stats";
import type { VfxSystem } from "./vfx";
import { camera, height, scene } from "./world";

export interface CombatInventoryAdapter {
  isOpen: () => boolean;
  refresh: () => void;
  setLevel: (level: number) => void;
}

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
  const lastBeastHurtAt = new WeakMap<Actor, number>();

  function awardXp(amount: number) {
    if (amount <= 0) return;
    state.xp += amount;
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
      if (inventory.isOpen()) inventory.refresh();
    }
  }

  function applyDamage(
    attacker: Actor | null,
    target: Actor,
    rawDamage: number,
    t: number,
    empowered = false,
    isCrit = false
  ) {
    const { hero } = state;
    if (target.hp <= 0) return;
    if (target === hero && hasBuff(state, "invuln")) return;
    if (attacker === hero || target === hero) state.lastCombat = t;

    let finalDamage = rawDamage;
    let blocked = false;
    if (target === hero && rawDamage > 0 && rawDamage < 5000) {
      const st = getLiveHeroStats(state);
      if (Math.random() < st.dodgeChance) {
        vfx.spawnFloatingText(hero.x, 44, hero.z, STRINGS.combat.dodge, "normal", hero);
        return;
      }
      if (Math.random() < st.blockChance) {
        blocked = true;
        finalDamage = Math.max(1, Math.round(rawDamage * (1 - st.blockDmgRdct)));
      }
    }

    if (target === hero) {
      cancelEatingFood(state);
    }
    target.hitFlashUntil = t + (isCrit ? 0.14 : 0.09);
    if (attacker === hero && target !== hero) target.provokedUntil = t + 8;
    target.hp = Math.max(0, target.hp - finalDamage);

    if (target !== hero) {
      if (finalDamage < 5000) {
        if (target.kind !== "human" && target.hp > 0) {
          const hurtSfx = CREATURES[target.kind].combat.hurtSfx;
          if (hurtSfx) {
            const prevHurt = lastBeastHurtAt.get(target) ?? -10;
            if (t < prevHurt || t - prevHurt >= 0.22) {
              lastBeastHurtAt.set(target, t);
              sfx.play(hurtSfx, CREATURES[target.kind].combat.hurtSfxVol);
            }
          }
        }
        vfx.spawnSplatter(
          target.x,
          target.z,
          CREATURES[target.kind].combat.splatter,
          isCrit ? 16 : empowered ? 12 : 7,
          isCrit ? 1.0 : 0.75
        );
        if (isCrit) {
          vfx.spawnBurst(target.x, target.z, new Color4(1, 0.72, 0.18, 1), 18, 15, new Color4(1, 1, 0.92, 1));
          state.shakeMag = Math.max(state.shakeMag, 2.5);
        } else if (attacker === hero) {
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
      if (t < lastHeroHurtSplatterAt || t - lastHeroHurtSplatterAt >= 0.16) {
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
      state.shakeMag = Math.max(state.shakeMag, blocked ? 0.55 : 1.1);
    }

    if (target.hp <= 0) {
      if (target !== hero) {
        spawner.handleEnemyDeath(target, t, awardXp);
      } else if (state.grace > 0) {
        state.grace--;
        hero.hp = Math.round(hero.maxHp * 0.7);
        state.ep = Math.round(state.maxEp * 0.5);
        applyBuff(state, "invuln", 2.8);
        sfx.play("grace_revive");
        vfx.triggerGraceReviveVfx();
        opts.showToast(STRINGS.combat.graceSaved(state.grace), 2.8, "./hud/grace-feather.png");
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
  }

  function playWeaponHitSfx(weaponId?: string, vol?: number) {
    if (!weaponId) sfx.play("hit_unarmed", vol);
    else if (weaponId.startsWith("weapon-bow")) sfx.play("bow_shot", vol);
    else if (
      weaponId.startsWith("weapon-club") ||
      weaponId.startsWith("weapon-hammer") ||
      weaponId.startsWith("weapon-mace")
    ) {
      sfx.play("hit_club", vol);
    } else {
      sfx.play("hit_blade", vol);
    }
  }

  function strike(a: Actor, b: Actor, damage: number, t: number, bow?: { bonus: number }) {
    const { hero } = state;
    if ((!bow && t < a.next) || a.hp <= 0 || b.hp <= 0) return;
    if (a === hero) cancelEatingFood(state);
    a.dir = face(b.x - a.x, b.z - a.z);
    const heroBowBash = a === hero && !bow && isBow(a.equipped.weapon1);
    const armedWeaponId = a.equipped.weapon1 || a.equipped.weapon2;
    const hasWeapon = Boolean(armedWeaponId);
    const attack: Action = a.kind === "human" && !hasWeapon && Math.random() < 0.5 ? "attack2" : "attack1";
    const st = a === hero ? getLiveHeroStats(state) : null;
    const mobCombat = CREATURES[a.kind].combat;
    const baseCd = st
      ? 1 / st.attackSpeed
      : attack === "attack2" && mobCombat.attack2Cd
        ? mobCombat.attack2Cd
        : mobCombat.attackCd;
    if (!bow) {
      a.action = attack;
      a.start = t;
      a.next = t + baseCd;
    }
    let totalDamage = st ? rollBasicAttackDamage(st) : damage + a.equipStats.power;
    if (bow) totalDamage += bow.bonus;
    if (heroBowBash) totalDamage = Math.max(1, Math.round(totalDamage * 0.5));

    const targets: Actor[] = [b];
    // Basic attacks are single-target by default (unarmed, 1H weapons, and 2H Bows); only 2H melee weapons cleave in an AoE.
    const cleaveBasic = a === hero && !bow && !heroBowBash && hasBasicAttackAoe(a.equipped.weapon1);
    if (cleaveBasic) {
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
      const atkEpCost = effectiveEpCost(st.attackEpCost, st);
      if (state.ep >= atkEpCost) {
        state.ep = Math.max(0, state.ep - atkEpCost);
      } else {
        state.ep = 0;
        totalDamage = Math.max(1, Math.round(totalDamage * 0.78));
      }
      const isMelee = !bow;
      const isDual = Boolean(a.equipped.weapon1 && a.equipped.weapon2);
      if (isMelee) {
        if (hasWeapon) {
          vfx.spawnWeaponSwoosh(hero.x, hero.z, b.x, b.z, isDual, cleaveBasic ? 42 : 30);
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
        const cost = goldShotCost(state);
        if (state.gold >= cost) {
          opts.setGold(state.gold - cost);
          totalDamage *= 2;
          empowered = true;
          for (const tgt of targets) vfx.spawnGoldShotImpactVfx(tgt.x, tgt.z);
          sfx.play("goldshot_hit");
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
    } else if (a.kind === "human") {
      if (hasWeapon) playWeaponHitSfx(armedWeaponId, mobCombat.attackSfxVol);
      else sfx.play("hit_unarmed", mobCombat.attackSfxVol);
    } else {
      sfx.play(mobCombat.attackSfx, mobCombat.attackSfxVol);
    }

    for (const tgt of targets) {
      applyDamage(a, tgt, totalDamage, t, empowered, isCrit);
    }
  }

  function isEnemyOnScreen(en: Actor): boolean {
    if (en.hp <= 0) return false;
    const dx = Math.abs(en.x - state.lastCamX);
    const dz = Math.abs(en.z - state.lastCamZ) * Math.SQRT1_2;
    return dx <= (camera.orthoRight ?? 200) + 18 && dz <= (camera.orthoTop ?? 340) + 24;
  }

  function bowCycleScale(): number {
    return Math.min(1.6, Math.max(0.45, 1.12 / Math.max(0.3, getLiveHeroStats(state).attackSpeed)));
  }

  function takeBestArrow(): number | null {
    const id = state.bag.snapshot().bestArrowId;
    if (!id) return null;
    if (state.bag.removeById(id, 1) <= 0) return null;
    opts.updateBagLabel();
    if (inventory.isOpen()) inventory.refresh();
    const def = LOOT[id];
    return def.arrowBonusDmg ?? ARROW_DMG_BONUS[def.arrowStar ?? 0];
  }

  function spawnArrowProjectile(target: Actor, bonus: number) {
    const hx = state.hero.x;
    const hz = state.hero.z;
    const dx = target.x - hx;
    const dz = target.z - hz;
    const len = Math.max(1, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    const goldReady = state.goldShotsOn && state.gold >= goldShotCost(state);
    projectiles.spawn({
      visual: goldReady ? "arrow_gold" : "arrow",
      team: "hero",
      x: hx + nx * 7,
      y: height(hx, hz) + 17,
      z: hz + nz * 7,
      speed: goldReady ? 470 : 440,
      ttl: 1.4,
      radius: 7.5,
      arrowBonus: bonus,
      empowered: goldReady,
      homingTarget: target,
      homingTurnRate: 26,
    });
  }

  projectiles.setCallbacks({
    onHeroProjectileHit: info => {
      const { hero, time } = state;
      if (hero.hp <= 0 || info.target.hp <= 0) return;
      if (info.isStressWave) {
        sfx.playArrowHit();
        applyDamage(hero, info.target, Math.max(1, info.damage), time, info.empowered, info.isCrit);
        return;
      }
      if (info.isSpecial) {
        if (info.empowered) {
          vfx.spawnGoldShotImpactVfx(info.target.x, info.target.z);
        } else {
          sfx.playArrowHit();
          vfx.spawnBurst(info.target.x, info.target.z, new Color4(0.52, 0.94, 1, 1), 10, 12);
        }
        applyDamage(hero, info.target, Math.max(1, info.damage), time, true, info.isCrit);
        return;
      }
      strike(hero, info.target, hero.baseDmg, time, { bonus: info.arrowBonus });
    },
    onEnemyProjectileHit: info => {
      const { hero, time } = state;
      if (hero.hp <= 0) return;
      if (info.visual === "venom") {
        sfx.play("slime_splat", 0.72);
      } else {
        sfx.playArrowHit();
      }
      applyDamage(info.attacker, hero, Math.max(1, info.damage), time, false, false);
    },
  });

  function nearestBowThreat(within: number): Actor | null {
    let threat = null as Actor | null;
    let threatD = within;
    spawner.forEachEnemyNearZ(state.hero.z, within * Math.SQRT2 + 32, en => {
      if (en.hp <= 0 || en.friendly) return;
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
    if (!isBow(hero.equipped.weapon1) || target.hp <= 0) return false;
    if (state.bag.snapshot().arrowCount <= 0) return false;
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
    const shot = state.bowShot;
    const timing = getBowTiming(hero.equipped.weapon1);
    if (
      shot.target.hp <= 0 ||
      hero.hp <= 0 ||
      !isBow(hero.equipped.weapon1) ||
      state.atCamp ||
      state.bag.snapshot().arrowCount <= 0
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
      hero.action = "attack1";
      hero.start = time;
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
    if (hero.hp <= 0 || state.paused || opts.isRunOver()) return;
    const ab = handAbility(state, hand);
    if (!ab) return;
    cancelEatingFood(state);
    if ((ab.kind === "shot" || ab.kind === "volley") && state.bag.snapshot().arrowCount <= 0) {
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
        spawner.forEachEnemyNearZ(state.lastCamZ, ((camera.orthoTop ?? 340) + 48) * Math.SQRT2, en => {
          if (en.hp <= 0 || !isEnemyOnScreen(en)) return;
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
      if (state.atCamp) opts.onLeaveCampForCombat();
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
    if (hand === "w1") state.w1ReadyAt = time + ab.cooldown;
    else state.w2ReadyAt = time + ab.cooldown;
    state.lastCastHand = hand;
    state.lastCastTotal = ab.cooldown;

    hero.dir = face(mainTarget.x - hero.x, mainTarget.z - hero.z);
    hero.action = "attack1";
    hero.start = time;
    hero.next = Math.max(hero.next, time + 0.55);

    let dmg = Math.round((rollBasicAttackDamage(st) + arrowBonus) * ab.damageMult);
    const isCrit = Math.random() < st.critChance;
    if (isCrit) dmg = Math.round(dmg * st.critDmgMult);
    let gsTriggered = false;
    if (state.goldShotsOn) {
      const cost = goldShotCost(state);
      if (state.gold >= cost) {
        opts.setGold(state.gold - cost);
        dmg *= 2;
        gsTriggered = true;
      } else {
        state.goldShotsOn = false;
        opts.showToast(STRINGS.combat.outOfGoldShots, 1.5, "./hud/gold-shot.png");
      }
    }

    if (ab.kind !== "volley") {
      sfx.play("weapon_swoosh", 0.95);
    }
    if (ab.aoeRadius) {
      const hitList: Actor[] = [];
      spawner.forEachEnemyNearZ(hero.z, ab.aoeRadius * Math.SQRT2 + 32, en => {
        if (en.hp > 0 && distTo(hero, en) <= ab.aoeRadius!) hitList.push(en);
      });
      sfx.play(gsTriggered ? "goldshot_hit" : "special_slam");
      vfx.spawnWeaponSpecialVfx(ab, mainTarget, hitList, gsTriggered);
      for (const en of hitList) {
        applyDamage(hero, en, dmg, time, true, isCrit);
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
        radius: 14,
        pierce: 48,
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
      applyDamage(hero, mainTarget, dmg, time, true, isCrit);
      if (ab.kind === "flurry") applyBuff(state, "haste", 3);
    }
    opts.updateRunHud();
  }

  // Action button handlers
  goldShotBtn.onclick = () => {
    if (!state.unlockedAbilities.goldShots || state.hero.hp <= 0 || state.paused) return;
    if (!state.goldShotsOn) {
      const cost = goldShotCost(state);
      if (state.gold < cost) {
        opts.showToast(STRINGS.combat.needGoldShots(cost), 1.4, "./hud/gold-shot.png");
        return;
      }
      state.goldShotsOn = true;
      sfx.play("goldshot_charge");
      vfx.spawnGoldShotChargeVfx(state.hero.x, state.hero.z);
      opts.showToast(STRINGS.combat.goldShotsOn(cost), 1.6, "./hud/gold-shot.png");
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
      if (en.hp <= 0 || en.friendly) return;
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
      applyDamage(state.hero, en, en.hp + 9999, state.time, true);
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
