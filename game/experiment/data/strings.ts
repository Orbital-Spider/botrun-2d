import type { SfxName } from "../audio";

/** Spoken English Goblin Trader greetings paired with subtitle lines. */
export const GOBLIN_QUIPS: readonly { sfx: SfxName; text: string }[] = [
  { sfx: "goblin_quip_1", text: "\"Psst! Looking to trade, traveler?\"" },
  { sfx: "goblin_quip_2", text: "\"Got fine wares... don't ask where I found 'em.\"" },
  { sfx: "goblin_quip_3", text: "\"Coin for gear, gear for coin. Fair deal, mostly.\"" },
  { sfx: "goblin_quip_4", text: "\"Fresh off the road! Care to take a peek?\"" },
  { sfx: "goblin_quip_5", text: "\"Quiet out here... just you, me, and good bargains.\"" },
];

/** Centralized player-facing UI & gameplay strings (ready for MMO dialogue expansion & localization). */
export const STRINGS = {
  combat: {
    noTarget: "No target",
    outOfArrows: "Out of arrows · Craft more at Camp",
    outOfGoldShots: "Out of gold · Gold Shots turned OFF",
    goldShotsOff: "Gold Shots OFF",
    noEnemiesToSmite: "No enemies on screen to smite",
    dodge: "DODGE",
    miss: "MISS",
    needEp: (cost: number) => `Need ${cost} EP`,
    needGoldShots: (cost: number) => `Need ${cost}G for Gold Shots`,
    goldShotsOn: (cost: number) => `Gold Shots ON (2× dmg · ${cost}G/hit)`,
    needGoldPotion: (cost: number) => `Need ${cost}G for Golden Potion`,
    usedGoldenPotion: (cost: number, hp: number, ep: number) => `Golden Potion (-${cost}G) · +${hp} HP · +${ep} EP`,
    usedRescueStrike: (count: number) => `RESCUE STRIKE! Wiped ${count} enemies (-1 Grace)`,
    priorityTarget: (name: string) => `Priority target: ${name}`,
    graceSaved: (left: number) => `Grace saved your Bot! (${left} left)`,
  },
  camp: {
    coldFireRest: "Campfire is cold — light it with Firewood & Kindling first!",
    coldFireCook: "Light the campfire first!",
    resting: "Resting at Camp · Equip gear, Cook, or tap to walk around",
    continuing: "Continuing run!",
    burnedOut: "The campfire burned out! Add Firewood & Kindling to relight.",
    fireWentOut: "Campfire went out!",
    leftCamp: "Left camp · Continuing run!",
    equipAtCamp: "Equip gear at Camp.",
    eatAtCamp: "Eat & drink at Camp.",
    cookPrompt: "Tap Cook, then pull off on gold for 3★!",
    noRawMeat: "No raw meat in bag (hunt Pigs, Wolves, or Chickens).",
    litFire: (wood: number, kindling: number, burn: string) =>
      `Lit campfire (${wood}× Wood + ${kindling}× Kindling · ${burn})`,
    traderQuip: (quip: string) => `Goblin Trader: ${quip}`,
  },
  run: {
    newBot: "New Bot begins the run!",
    playMode: "Play mode · Auto-run active (tap to steer)",
    devMode: "Dev mode · Tap anywhere to move",
    bagFull: (used: number, cap: number) => `Bag is full (${used}/${cap})!`,
    levelUp: (lvl: number, sp: number) => `Level Up! Bot reached Lv.${lvl} (+${sp} SP)`,
    stretchAdvance: (stretch: number, foes: number, bears: number) =>
      `Stretch ${stretch} · ${foes} foes ahead (${bears} Bears)!`,
    runSummary: (meters: number, stretch: number, lvl: number, kills: number) =>
      `Reached ${meters}m (Stretch ${stretch}) · Lv.${lvl} · ${kills} enemies slain`,
  },
} as const;
