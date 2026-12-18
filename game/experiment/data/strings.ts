import type { SfxName } from "../audio";

/** Spoken English Goblin Trader greetings paired with subtitle lines. */
export const GOBLIN_QUIPS: readonly { sfx: SfxName; text: string }[] = [
  { sfx: "goblin_quip_1", text: "\"Psst! Looking to trade, traveler?\"" },
  { sfx: "goblin_quip_2", text: "\"Got fine wares... don't ask where I found 'em.\"" },
  { sfx: "goblin_quip_3", text: "\"Coin for gear, gear for coin. Fair deal, mostly.\"" },
  { sfx: "goblin_quip_4", text: "\"Fresh off the road! Care to take a peek?\"" },
  { sfx: "goblin_quip_5", text: "\"Quiet out here... just you, me, and good bargains.\"" },
];

const esc = (s: string | number) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Safe inline semantic color tokens for borderless system toasts (`<output>`). */
export const tm = {
  esc,
  sep: `<span class="tm-sep">·</span>`,
  hp: (v: string | number) => `<span class="tm-hp">${esc(v)}</span>`,
  ep: (v: string | number) => `<span class="tm-ep">${esc(v)}</span>`,
  gold: (v: string | number) => `<span class="tm-gold">${esc(v)}</span>`,
  cost: (v: string | number) => `<span class="tm-cost">${esc(v)}</span>`,
  pwr: (v: string | number) => `<span class="tm-pwr">${esc(v)}</span>`,
  spd: (v: string | number) => `<span class="tm-spd">${esc(v)}</span>`,
  sp: (v: string | number) => `<span class="tm-sp">${esc(v)}</span>`,
  grace: (v: string | number) => `<span class="tm-grace">${esc(v)}</span>`,
} as const;

/** Centralized player-facing UI & gameplay strings (concise, color-coded MMO system callouts). */
export const STRINGS = {
  combat: {
    noTarget: "No Target",
    outOfArrows: "No Arrows",
    outOfGoldShots: `Out of Gold Shots ${tm.sep} OFF`,
    goldShotsOff: "Gold Shots OFF",
    noEnemiesToSmite: "No Foes Nearby",
    dodge: "DODGE",
    parry: "PARRY",
    counter: "COUNTER!",
    stunned: "STUN!",
    miss: "MISS",
    treasureMobSpotted: (name: string) => `${tm.gold("Treasure")} ${tm.sep} ${tm.sp(name)}`,
    needEp: (cost: number) => `Need ${tm.ep(`${cost} EP`)}`,
    needGoldShots: () => `No ${tm.gold("Gold Shots")} in Bag`,
    goldShotsOn: (count: number) => `Gold Shots ${tm.pwr("2× DMG")} ${tm.sep} ${tm.gold(`×${count}`)}`,
    needGoldPotion: (cost: number) => `Need ${tm.gold(`${cost}G`)}`,
    usedGoldenPotion: (cost: number, hp: number, ep: number) =>
      `${tm.hp(`+${hp} HP`)} ${tm.ep(`+${ep} EP`)} ${tm.sep} ${tm.cost(`-${cost}G`)}`,
    usedRescueStrike: (count: number) =>
      count <= 0
        ? `Divine Rescue ${tm.sep} ${tm.grace("-1 Grace")}`
        : `Divine Rescue ${tm.sep} ${tm.pwr(`${count} Slain`)} ${tm.grace("-1 Grace")}`,
    priorityTarget: (name: string) => `Target ${tm.sep} ${tm.pwr(name)}`,
    graceSaved: (left: number) => `Grace Revival ${tm.sep} ${tm.grace(`${left} Left`)}`,
  },
  camp: {
    coldFireCook: "Light Fire to Cook",
    resting: "Resting",
    continuing: "Onward",
    burnedOut: "Fire Out",
    leftCamp: "Left Camp",
    equipAtCamp: "Equip at Camp",
    eatAtCamp: "Eat & Drink at Camp",
    cookPrompt: "Pull off on gold for 3★!",
    noRawMeat: "No Raw Food",
    litFire: (wood: number, _kindling: number, burn: string) =>
      `Fire Lit ${tm.sp(burn)} ${tm.sep} ${tm.cost(`-${wood} Wood`)}`,
    traderQuip: (quip: string) => `${esc(quip)}`,
    autoSold: (units: number, gold: number) => `Sold ×${units} ${tm.sep} ${tm.gold(`+${gold}G`)}`,
    protectedFromSell: "Protected Item",
    eatInterrupted: "Meal Interrupted",
    mealRegen: (hpRate: number, epRate: number, wellFed: boolean) => {
      const regen = `${tm.hp(`+${hpRate} HP/s`)}${epRate > 0 ? ` ${tm.ep(`+${epRate} EP/s`)}` : ""}`;
      return wellFed
        ? `${regen} ${tm.sep} ${tm.sp("Well Fed 10m")}`
        : `${regen} ${tm.sep} 3s`;
    },
  },
  gather: {
    inCombat: "In Combat",
    chopPrompt: "Swipe quick & hold end! (Clean +2 · Miss -1)",
    chopHold: "HOLD END...",
    chopMiss: "Missed beat — -1 chop bar!",
    chopEarly: "Lifted early — hold at end! (-1 bar)",
    chopTimeout: "Too slow — -1 chop bar!",
    minePrompt: "Tap glowing seam at peak shine! (Crit +2 · Bounce -1)",
    mineCrit: "CRIT CRACK! +2",
    mineChip: "CHIP +1",
    mineBounce: "BOUNCE! -1",
    mineCold: "COLD SEAM! -1",
  },
  run: {
    newBot: "New Run",
    playMode: "Play Mode · Auto-Run",
    devMode: "Dev Mode · Free Move",
    bagFull: (used: number, cap: number) => `Bag Full ${tm.cost(`${used}/${cap}`)}`,
    levelUp: (lvl: number, sp: number) => `Level ${lvl} ${tm.sep} ${tm.sp(`+${sp} SP`)}`,
    stretchAdvance: (stretch: number, foes: number, _bears: number) =>
      `Stretch ${stretch} ${tm.sep} ${tm.pwr(`${foes} Foes`)}`,
    runSummary: (meters: number, stretch: number, lvl: number, kills: number) =>
      `Reached ${meters}m (Stretch ${stretch}) · Lv.${lvl} · ${kills} enemies slain`,
  },
} as const;
