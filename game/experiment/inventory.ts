import { applyEnchantIcon } from "./enchant-icon";
import { type Quality, getQuality, withQuality, qualityName, qualityMult, QUALITY_COLORS, arrowQualityBonus } from "./quality";
import { sfx } from "./audio";
import type { Bag, BagSlot, ContainerParcel } from "./bag";
import { STRINGS } from "./data/strings";
import {
  FLASK_COST_TIERS,
  FLASK_POTENCY_TIERS,
  FOOD_EAT_DURATION_SEC,
  FOOD_REGEN_DURATION_SEC,
  GOLDEN_POTION_MIN_COST,
  LANTERN_BASE_BURN_SEC,
  LANTERN_EFF_TIERS,
  LANTERN_RADIUS_TIERS,
  WELL_FED_MAX_HP_MULT,
} from "./state";
import { type ComputedStats, type CoreStatKey, effectiveEpCost } from "./stats";
import {
  ActorSheet,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  DiscoveryCtx,
  type EnchantLevel,
  EquipSlot,
  type EquippedEnchantsMap,
  type EquippedQualityMap,
  EquippedMap,
  ITEMS,
  type ItemDef,
  LEFT_SLOTS,
  LOOT,
  MAX_ENCHANT_LEVEL,
  RIGHT_SLOTS,
  ShopCategory,
  combineThree,
  drawPrototypeIcon,
  findCombinableGroups,
  getEnchantSuccessChance,
  getEnchantedItemStats,
  getItemPrice,
  getSellPrice,
  getSlotEnchant,
  getWeaponAbility,
  isArrow,
  isCampKindling,
  isChest,
  isFishingCrate,
  isLoot,
  isMaterialPack,
  isProtectedFromAutoSell,
  openChest,
  rollChaosEnchant,
  rollShopStock,
  sumEquipmentStats,
  withEnchantMeta,
} from "./equipment";

const STAR_COLOR = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
const REFRESH_COST = 10;
type BagTab = "all" | "armor" | "weapons" | "misc";
type ShopViewTab = ShopCategory | "flask";
const COIN_FRAMES = Array.from(
  { length: 9 },
  (_, i) => `./meadow/woodland/73ebaa4f-d3db-4452-b3fe-d9ce727fa243-${i}.png`
);

const STYLES = `
#inv-overlay{
  position:absolute;inset:0;z-index:20;display:flex;align-items:flex-start;gap:4px;
  background:transparent;color:#f5efe0;font:12px/1.2 system-ui,sans-serif;
  padding:max(4px,env(safe-area-inset-top)) 4px 162px;
  user-select:none;-webkit-user-select:none;overflow:hidden;
}
@media (pointer: coarse){
  #inv-overlay{padding-bottom:max(232px,calc(env(safe-area-inset-bottom) + 220px))}
}
#inv-overlay[hidden]{display:none}
#inv-overlay.modal-front,#inv-overlay:has(.ench-backdrop:not([hidden]),.inv-card-backdrop:not([hidden])){z-index:45}
.inv-left-stack{
  width:min(304px,calc(100% - 76px));flex:0 0 auto;height:auto;max-height:100%;
  display:flex;flex-direction:column;gap:3px;box-sizing:border-box;
}
.inv-head{
  width:100%;display:flex;align-items:center;justify-content:center;padding:2px 6px;min-height:20px;
  background:rgba(0,0,0,0.7);border:1px solid #6b563c;border-radius:4px;
}
.inv-title{display:flex;align-items:baseline;justify-content:center;gap:6px;flex:1}
.inv-title b{font-size:12.5px;letter-spacing:.2px;color:#fff4d8;text-shadow:1px 1px 0 #000}
.inv-title small{color:#d8c49c;font-size:10.5px;text-shadow:1px 1px 0 #000}
.inv-paperdoll{
  position:relative;overflow:visible;
  display:grid;grid-template-columns:42px 1fr 42px;
  gap:4px;align-items:start;flex:0 0 auto;width:100%;
}
.inv-paperdoll.compact{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin}
.inv-paperdoll.compact .inv-slot{touch-action:pan-y}
.inv-col{position:relative;z-index:2;display:flex;flex-direction:column;gap:3px;align-items:center}
.inv-col:has([data-ui-adjusted]){z-index:4}
.inv-col [data-ui-adjusted]{z-index:5}
.inv-hero-col{
  position:relative;z-index:3;
  display:flex;flex-direction:column;align-items:center;gap:0;width:100%;min-width:0;
  background:radial-gradient(circle at 50% 48%,#221d16 0%,#120f0b 78%);
  border:1.5px solid #7d6644;border-radius:5px;
  box-shadow:inset 0 0 12px #000a,0 3px 10px #0008;
  overflow:visible;
}
.inv-hero-col .inv-head{
  position:relative;z-index:2;
  background:transparent;border:none;border-radius:0;padding:4px 6px 0;min-height:18px;
}
.inv-preview-stage{
  position:relative;width:152px;height:152px;flex:0 0 152px;overflow:visible;pointer-events:none;z-index:6;
}
.inv-preview{
  position:absolute;left:50%;top:calc(50% - 20px);transform:translate(-50%,-50%);
  width:448px;height:352px;pointer-events:none;
  background:transparent;border:none;border-radius:0;box-shadow:none;
}
.inv-side-col{
  display:flex;flex-direction:column;gap:5px;padding-top:144px;width:70px;flex:0 0 70px;
}
.inv-stats{
  display:grid;grid-template-columns:repeat(2,76px);justify-content:center;gap:3px 6px;width:100%;
  background:transparent;padding:0 5px 5px;border:none;border-radius:0;
  box-shadow:none;box-sizing:border-box;
}
.inv-paperdoll.equip-locked{border-color:#564b3a}
.inv-paperdoll.equip-locked .inv-slot.filled{opacity:.92}
.inv-substats{display:none}
.inv-substat-item{display:flex;flex-direction:column;align-items:center;gap:1px;text-align:center}
.inv-substat-item small{font:700 8px/1 system-ui;letter-spacing:.35px;color:#b8ad94;text-transform:uppercase}
.inv-substat-item b{font:800 10.5px/1.1 system-ui;color:#fff4d8;text-shadow:1px 1px 0 #000}
.inv-stat-row{
  display:flex;align-items:center;justify-content:space-between;gap:5px;
  font:800 10px/1.15 system-ui;font-variant-numeric:tabular-nums;text-shadow:1px 1px 0 #000;
  padding:2px 6px;border-radius:3px;background:#100d0a;cursor:pointer;box-sizing:border-box;
}
.inv-stat-row span{min-width:4ch;text-align:right}
.inv-stat-row.st-pwr{color:#ff6b61}
.inv-stat-row.st-spd{color:#63b3ff}
.inv-stat-row.st-enr{color:#69e878}
.inv-stat-row.st-lck{color:#ffe055}
.inv-stat-row small{opacity:.92;font-size:9.5px;letter-spacing:.15px;white-space:nowrap}
.inv-stat-ico,.inv-vitals{display:none}
.inv-slot{
  position:relative;width:42px;height:42px;flex:0 0 auto;aspect-ratio:1 / 1;padding:0;border-radius:4px;
  background:rgba(0,0,0,0.7);border:1.5px solid #4e4539;color:#b8aa8f;
  display:flex;align-items:center;justify-content:center;
  font:600 8.5px/1 system-ui;text-shadow:1px 1px 0 #000;cursor:pointer;touch-action:none;
  overflow:visible;box-sizing:border-box;
}
.inv-slot.filled{background:rgba(0,0,0,0.7);border-color:#5e5344}
/* Regular gear (0★–3★) uses clean neutral slots; colored outlines are reserved for artifacts, enchanted items, chests & combinables */
.inv-slot.eq-q0,.inv-slot.eq-q1,.inv-slot.eq-q2,.inv-slot.eq-q3{background:rgba(0,0,0,0.7);border-color:#5e5344;box-shadow:none}
.inv-paperdoll .inv-slot,
.inv-paperdoll .inv-slot.filled,
.inv-paperdoll .inv-slot.eq-q0,
.inv-paperdoll .inv-slot.eq-q1,
.inv-paperdoll .inv-slot.eq-q2,
.inv-paperdoll .inv-slot.eq-q3{background:#15120e}
/* Consumable slots: neutral #5e5344 border only; ~3x brighter soft interior gradients by type */
.inv-slot.cons-slot{
  border-radius:10px;
  background:rgba(0,0,0,0.7);
  border-color:#5e5344;
  box-shadow:none;
}
.inv-slot.cons-hp{
  background:radial-gradient(circle at 50% 44%,rgba(42,128,64,0.8) 0%,rgba(16,52,26,0.76) 72%,rgba(8,24,12,0.78) 100%);
  border-color:#5e5344;box-shadow:inset 0 0 10px rgba(74,214,106,0.24);
}
.inv-slot.cons-ep{
  background:radial-gradient(circle at 50% 44%,rgba(36,112,168,0.8) 0%,rgba(14,46,76,0.76) 72%,rgba(6,20,34,0.78) 100%);
  border-color:#5e5344;box-shadow:inset 0 0 10px rgba(78,186,255,0.25);
}
.inv-slot.cons-buff{
  background:radial-gradient(circle at 50% 44%,rgba(116,48,152,0.8) 0%,rgba(48,18,68,0.76) 72%,rgba(20,8,30,0.78) 100%);
  border-color:#5e5344;box-shadow:inset 0 0 10px rgba(188,102,245,0.25);
}
.inv-slot.cons-raw{
  background:radial-gradient(circle at 50% 44%,rgba(142,62,34,0.8) 0%,rgba(62,24,14,0.76) 72%,rgba(26,10,6,0.78) 100%);
  border-color:#5e5344;box-shadow:inset 0 0 10px rgba(235,116,66,0.24);
}
.inv-slot.cons-q0,.inv-slot.cons-q1,.inv-slot.cons-q2,.inv-slot.cons-q3{border-color:#5e5344}
.inv-cons-tag{
  position:absolute;top:1px;right:1px;padding:1px 3px;border-radius:3px;
  font:800 7px/1 system-ui;letter-spacing:.2px;color:#fff;background:rgba(0,0,0,0.7);
  pointer-events:none;z-index:2;
}
.inv-cons-tag.hp{color:#9effb0}
.inv-cons-tag.ep{color:#a3dfff}
.inv-cons-tag.buff{color:#e6b8ff}
.inv-cons-tag.raw{color:#ffc29e}
.inv-cons-tag.fuel{color:#d9ccb8}
.inv-cons-tag.kindling{color:#d9ccb8}
.inv-cons-tag.relic{color:#ffe678;border:1px solid #f7c948aa;background:rgba(42,28,4,0.85)}
.inv-cons-tag.grace{color:#ff9b8f;border:1px solid #e64d45aa;background:rgba(44,10,10,0.85)}
.inv-cons-tag.mw{color:#ffe478;border:1px solid #f7c94899;background:rgba(44,30,6,0.88)}
.inv-cons-tag.prize{color:#ffe990;border:1px solid #f0be4caa;background:rgba(20,44,40,0.9)}
.inv-cons-tag.charm{color:#9ff8c8;border:1px solid #52c88baa;background:rgba(12,42,28,0.9)}
.inv-cons-tag.refine{color:#b6e4ff;border:1px solid #6faad4aa;background:rgba(14,32,46,0.9)}
.inv-val-tag{
  position:absolute;top:1px;left:1px;padding:1px 3px;border-radius:3px;
  font:800 7.2px/1 system-ui;letter-spacing:.15px;color:#ffd970;
  background:rgba(0,0,0,0.74);text-shadow:1px 1px 0 #000;pointer-events:none;z-index:2;
}
.inv-slot.marked-sell .inv-val-tag{display:none}
.inv-slot.prize-slot{
  background:radial-gradient(circle at 50% 44%,rgba(34,114,96,0.82) 0%,rgba(22,64,54,0.78) 68%,rgba(14,30,26,0.82) 100%);
  border-color:#e8be52;box-shadow:inset 0 0 11px rgba(248,208,88,0.34);
}
.inv-slot.charm-slot{
  background:radial-gradient(circle at 50% 44%,rgba(26,112,72,0.80) 0%,rgba(14,52,36,0.78) 70%,rgba(8,24,18,0.82) 100%);
  border-color:#62d49a;box-shadow:inset 0 0 10px rgba(98,224,154,0.28);
}
.inv-slot.mat-fish-slot{
  background:radial-gradient(circle at 50% 44%,rgba(44,86,118,0.80) 0%,rgba(20,42,60,0.78) 70%,rgba(10,20,30,0.82) 100%);
  border-color:#74a8cc;box-shadow:inset 0 0 10px rgba(126,192,238,0.24);
}
.inv-slot.val-t0{border-color:#666055}
.inv-slot.val-t1{border-color:#7ea6a0;box-shadow:inset 0 0 7px rgba(138,196,184,0.16)}
.inv-slot.val-t2{border-color:#68b4e8;box-shadow:inset 0 0 9px rgba(102,188,245,0.24)}
.inv-slot.val-t3{border-color:#f0c44e;box-shadow:inset 0 0 11px rgba(248,202,78,0.32),0 0 5px rgba(240,196,78,0.22)}
.inv-slot.val-t0 .inv-val-tag{color:#c4baa6}
.inv-slot.val-t1 .inv-val-tag{color:#cde8e0}
.inv-slot.val-t2 .inv-val-tag{color:#9ce0ff}
.inv-slot.val-t3 .inv-val-tag{color:#ffe178}
.inv-card-name.mw-name{color:#ffd95e;text-shadow:0 0 8px rgba(255,210,72,0.42)}
.inv-slot.relic-slot{
  border-color:#ffd44d;border-radius:8px;
  background:radial-gradient(circle at 50% 50%,rgba(92,66,12,0.78),rgba(14,10,4,0.75));
  box-shadow:inset 0 0 8px #ffd44d44;
}
.inv-slot.grace-slot{
  border-color:#ef5d54;border-radius:8px;
  background:radial-gradient(circle at 50% 50%,rgba(92,22,20,0.78),rgba(14,6,6,0.75));
  box-shadow:inset 0 0 10px #ff4d4544,0 0 6px #ef5d5444;
}
.shop-card.relic-card{border-color:#ffd44d;box-shadow:inset 0 0 10px #ffd44d33}
.shop-card.grace-card{border-color:#ef5d54;box-shadow:inset 0 0 10px #ff4d4533}
#inv-overlay.bag-only .inv-paperdoll{display:none}
#inv-overlay.bag-only .inv-left-stack{align-self:flex-end}
#inv-overlay.no-trade .inv-sell-wrap{display:none}
#inv-overlay.no-trade .shop-drawer{display:none}
.shop-head-title{display:inline-flex;align-items:center;gap:5px}
.shop-trader-ico{width:20px;height:20px;image-rendering:pixelated;object-fit:contain;pointer-events:none}
.inv-bag-body{
  display:flex;flex-direction:column;flex:1 1 auto;min-height:0;gap:0;
}
.inv-bag-tabs{
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;
  gap:0;flex:0 0 auto;position:relative;
}
.inv-bag-tab{
  position:relative;height:38px;margin-top:4px;padding:0 3px;
  display:flex;align-items:center;justify-content:center;
  border:1px solid #493c2b;border-bottom:1px solid #6b563c;border-radius:6px 6px 0 0;
  background:rgba(0,0,0,0.84);color:#9e9178;font:800 10.5px/1.1 system-ui;letter-spacing:.25px;
  box-shadow:inset 0 -9px 11px -4px rgba(0,0,0,0.9),inset 0 1px 0 rgba(255,255,255,0.05);
  cursor:pointer;text-shadow:1px 1px 0 #000;white-space:nowrap;z-index:1;box-sizing:border-box;
}
.inv-bag-tab + .inv-bag-tab{margin-left:-1px}
.inv-bag-tab.active{
  height:42px;margin-top:0;z-index:3;
  background:rgba(0,0,0,0.7);color:#fff6dc;
  border:1px solid #6b563c;border-bottom:none;
  box-shadow:inset 0 2px 0 #e0b854;
}
.inv-tab-dot{
  position:absolute;top:5px;right:5px;width:5px;height:5px;border-radius:50%;
  background:#5ce03c;box-shadow:0 0 5px #5ce03c;pointer-events:none;
}
.inv-bag-tab.active .inv-tab-dot{background:#6ef250;box-shadow:0 0 6px #5ce03c}
/* Loot Chest & Animal Material Pack shimmer + single-canvas particle VFX (zero per-slot CSS repaint loops) */
.inv-slot.chest-slot{
  border-color:#f7c948;
  background:radial-gradient(circle at 50% 55%,rgba(84,58,14,0.7),rgba(10,8,4,0.7));
  box-shadow:inset 0 0 8px #ffd44d44;
}
.inv-slot.chest-iron{
  border-color:#b8cde0;
  background:radial-gradient(circle at 50% 55%,rgba(44,58,74,0.74),rgba(10,12,16,0.74));
  box-shadow:inset 0 0 8px rgba(176,208,238,0.28);
}
.inv-slot.chest-red{
  border-color:#ff7b4a;
  background:radial-gradient(circle at 50% 55%,rgba(96,26,14,0.7),rgba(14,6,4,0.7));
  box-shadow:inset 0 0 8px rgba(255,123,74,0.34);
}
.inv-slot.chest-prism{
  border-color:#9be8ff;
  background:radial-gradient(circle at 50% 55%,rgba(56,34,94,0.7),rgba(10,14,26,0.7));
  box-shadow:inset 0 0 10px #6ef0ff55;
}
.inv-slot.pack-slot{
  border-radius:7px;
  border-color:#b99867;
  background:radial-gradient(circle at 50% 52%,rgba(74,54,30,0.74),rgba(12,10,6,0.74));
  box-shadow:inset 0 0 8px rgba(214,174,112,0.22);
  animation:none;
}
.inv-slot.pack-q1{
  border-color:#8eb6c4;
  background:radial-gradient(circle at 50% 52%,rgba(36,64,74,0.76),rgba(8,14,18,0.76));
  box-shadow:inset 0 0 9px rgba(138,196,214,0.26);
}
.inv-slot.pack-q2{
  border-color:#e67a52;
  background:radial-gradient(circle at 50% 52%,rgba(92,28,24,0.76),rgba(16,8,6,0.76));
  box-shadow:inset 0 0 10px rgba(242,142,84,0.28);
}
.inv-slot.pack-q3{
  border-color:#d89eff;
  background:radial-gradient(circle at 50% 52%,rgba(68,30,104,0.78),rgba(14,8,24,0.78));
  box-shadow:inset 0 0 10px rgba(216,158,255,0.34);
}
.inv-cons-tag.pack{color:#ffe6b0;border:1px solid #b9986788;background:rgba(28,20,10,0.84)}
.inv-slot.lantern-slot,.shop-card-art.lantern-slot,.inv-card-icon.lantern-slot,.flask-upg-ico.lantern-slot{
  border-color:#e2b24b;
  background:radial-gradient(circle at 50% 48%,rgba(255,216,104,0.48) 0%,rgba(208,142,36,0.24) 52%,rgba(26,18,6,0.82) 100%);
  box-shadow:inset 0 0 11px rgba(255,204,88,0.36),0 0 6px rgba(242,184,68,0.22);
}
.inv-slot.lantern-off{
  border-color:#786c58;
  background:radial-gradient(circle at 50% 48%,rgba(86,78,64,0.34) 0%,rgba(34,30,24,0.62) 60%,rgba(14,12,10,0.86) 100%);
  box-shadow:inset 0 0 6px rgba(140,126,104,0.16);
}
.inv-cons-tag.lantern{color:#ffe89c;border:1px solid #e2b24b99;background:rgba(44,30,8,0.86)}
.inv-cons-tag.lantern-off{color:#b8b09c;border:1px solid #6b615099;background:rgba(24,22,18,0.88)}
.inv-cons-tag.gshot{color:#ffe57a;border:1px solid #e0b342aa;background:rgba(46,32,6,0.88)}
.inv-slot.chaos-slot,.shop-card-art.chaos-slot,.inv-card-icon.chaos-slot{
  border-color:#d84b7a;
  background:radial-gradient(circle at 50% 48%,rgba(220,58,108,0.42) 0%,rgba(116,32,128,0.28) 54%,rgba(22,8,28,0.86) 100%);
  box-shadow:inset 0 0 11px rgba(235,84,142,0.36),0 0 6px rgba(176,54,196,0.28);
}
.inv-cons-tag.chaos{color:#ffb8e6;border:1px solid #d84b7aaa;background:rgba(44,10,36,0.88)}
.inv-ench-badge{
  position:absolute;top:1px;right:1px;padding:1px 3px;border-radius:3px;
  font:900 8px/1 system-ui;letter-spacing:.2px;pointer-events:none;z-index:3;
  text-shadow:1px 1px 0 #000;
}
.inv-ench-badge.e1{color:#ffb1ca;background:rgba(48,8,28,0.88);border:1px solid #e5508299}
.inv-ench-badge.e2{color:#e6b4ff;background:rgba(38,14,56,0.90);border:1px solid #c466ffaa}
.inv-ench-badge.e3{color:#ffe47a;background:linear-gradient(135deg,rgba(88,14,48,0.94),rgba(54,14,76,0.94));border:1px solid #ff6aa8cc}
.inv-card-actions{display:flex;gap:6px;margin-top:7px}
.inv-card-enchant-btn{
  flex:1;padding:6px 10px;border-radius:6px;cursor:pointer;
  border:1px solid #e05298;color:#ffeaf6;font:800 11px/1.1 system-ui;letter-spacing:.3px;
  background:linear-gradient(180deg,rgba(148,32,96,0.92),rgba(78,18,74,0.96));
  box-shadow:inset 0 1px 0 rgba(255,196,232,0.3),0 0 8px rgba(216,66,144,0.35);
  text-shadow:1px 1px 0 #000;
}
.inv-card-enchant-btn:active{transform:scale(0.98)}
.ench-backdrop{
  position:absolute;inset:0;z-index:42;display:flex;align-items:flex-end;justify-content:center;
  padding:max(10px,calc(env(safe-area-inset-top) + 8px)) 12px 162px;
  background:rgba(6,4,10,0.82);box-sizing:border-box;
}
.ench-backdrop[hidden]{display:none}
.ench-modal{
  width:min(312px,92vw);max-height:100%;overflow-y:auto;display:flex;flex-direction:column;gap:8px;
  padding:10px 12px;border-radius:12px;border:1.5px solid #c9488a;color:#f7eef8;
  background:radial-gradient(circle at 50% 0%,rgba(68,18,60,0.98),rgba(14,8,20,0.99) 74%);
  box-shadow:0 12px 32px rgba(0,0,0,0.82),inset 0 0 14px rgba(196,62,150,0.18);
  box-sizing:border-box;
}
.ench-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ench-head-title{display:flex;align-items:center;gap:7px;font:900 14px/1 system-ui;letter-spacing:.5px;color:#ffe2f4;text-shadow:1px 1px 0 #000}
.ench-head-title img{width:22px;height:22px;image-rendering:pixelated}
.ench-head-right{display:flex;align-items:center;gap:7px}
.ench-gem-pill{
  display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:99px;
  font:800 11.5px/1 system-ui;color:#ffc4eb;font-variant-numeric:tabular-nums;
  border:1px solid #d84b7aaa;background:rgba(48,12,40,0.92);
}
.ench-gem-pill img{width:14px;height:14px;image-rendering:pixelated}
.ench-close-btn{
  width:32px;height:32px;border-radius:7px;border:1px solid #6f4b6d;
  background:rgba(20,12,26,0.88);color:#eedff2;font:700 18px/1 system-ui;cursor:pointer;
  display:flex;align-items:center;justify-content:center;padding:0;
}
.ench-grid{
  display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;
}
.ench-slot{
  position:relative;height:48px;padding:0;border-radius:7px;
  border:1.5px solid #564059;background:rgba(20,12,26,0.9);color:#b7a8c2;
  cursor:pointer;display:flex;align-items:center;justify-content:center;box-sizing:border-box;
}
.ench-slot img,.ench-slot canvas{width:36px;height:36px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
.ench-slot.empty{opacity:0.34;cursor:default;font:800 8.5px/1 system-ui;letter-spacing:.2px;text-transform:uppercase}
.ench-slot.selected{
  border-color:#ffe066 !important;background:rgba(70,26,62,0.95);
  box-shadow:inset 0 0 0 1.5px #ffe066,0 0 10px rgba(255,224,102,0.34) !important;
}
.ench-slot.maxed:not(.selected){opacity:0.74}
.ench-stage{
  display:flex;flex-direction:column;gap:9px;padding:10px;border-radius:9px;
  background:rgba(0,0,0,0.44);border:1px solid #5c3358;
}
.ench-stage.flash-ok{animation:enchFlashOk 0.42s ease-out}
.ench-stage.flash-fail{animation:enchFlashFail 0.4s ease-out}
@keyframes enchFlashOk{
  0%{border-color:#7cf6ff;background:rgba(30,72,88,0.58)}
  100%{border-color:#5c3358;background:rgba(0,0,0,0.44)}
}
@keyframes enchFlashFail{
  0%,100%{transform:translateX(0)}
  25%{transform:translateX(-4px);border-color:#ff5470}
  55%{transform:translateX(4px)}
  80%{transform:translateX(-2px)}
}
.ench-empty-msg{
  padding:18px 10px;text-align:center;font:700 12px/1.35 system-ui;color:#ccb8d4;
}
.ench-target-row{display:flex;align-items:center;gap:10px}
.ench-target-ico{
  position:relative;width:50px;height:50px;flex:0 0 50px;border-radius:8px;
  border:1.5px solid #6b4d68;background:rgba(12,8,16,0.9);
  display:flex;align-items:center;justify-content:center;
}
.ench-target-ico img,.ench-target-ico canvas{width:38px;height:38px;object-fit:contain;image-rendering:pixelated}
.ench-target-meta{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1}
.ench-target-name{
  font:800 13.5px/1.15 system-ui;color:#fff6fc;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.ench-step-pill{
  align-self:flex-start;padding:3px 8px;border-radius:99px;font:900 11px/1 system-ui;letter-spacing:.35px;
  background:rgba(16,44,58,0.9);border:1px solid #44dcff99;color:#8bf0ff;
}
.ench-step-pill.t2{background:rgba(46,16,66,0.92);border-color:#c466ffaa;color:#e6b4ff}
.ench-step-pill.t3{background:rgba(82,14,48,0.94);border-color:#ff6aa8cc;color:#ffe47a}
.ench-step-pill.max{background:rgba(66,46,10,0.92);border-color:#f5cc54cc;color:#ffe88a}
.ench-deltas{display:flex;flex-wrap:wrap;gap:5px}
.ench-delta-chip{
  padding:4px 8px;border-radius:6px;font:700 11px/1.15 system-ui;font-variant-numeric:tabular-nums;
  background:rgba(28,16,38,0.88);border:1px solid #643d72;color:#e9daf4;
}
.ench-delta-chip b{color:#7dffae;font-weight:900}
.ench-odds-bar{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:6px 9px;border-radius:7px;font:800 11px/1.2 system-ui;
  background:rgba(48,18,30,0.68);border:1px solid #a8426688;color:#ffd0da;
}
.ench-odds-bar.safe{background:rgba(14,50,32,0.62);border-color:#3a996499;color:#bdf7d4}
.ench-odds-pct{font:900 12px/1 system-ui;color:#fff}
.ench-status{
  font:800 11.5px/1.2 system-ui;text-align:center;color:#9cf7ff;
}
.ench-status.fail{color:#ff8699}
.ench-roll-btn{
  width:100%;height:50px;padding:0 14px;border-radius:9px;cursor:pointer;
  display:flex;align-items:center;justify-content:center;gap:8px;
  border:1.5px solid #f060a6;color:#fff;font:900 13.5px/1 system-ui;letter-spacing:.5px;
  background:linear-gradient(180deg,#be2c76,#6f1669);
  box-shadow:inset 0 1px 0 rgba(255,214,238,0.35),0 3px 12px rgba(212,56,144,0.38);
  text-shadow:1px 1px 0 #000;
}
.ench-roll-btn img{width:20px;height:20px;image-rendering:pixelated;pointer-events:none}
.ench-roll-btn:disabled{opacity:0.45;cursor:not-allowed;box-shadow:none}
.ench-roll-btn:not(:disabled):active{transform:scale(0.985)}
.inv-slot.match{
  border-color:#5ce03c;
  box-shadow:inset 0 0 8px #5ce03c44;
}
.inv-paperdoll .inv-slot.match{
  box-shadow:inset 0 0 8px #5ce03c44,0 0 6px #5ce03c66;
}
.combine-spark{
  position:absolute;width:4px;height:4px;border-radius:50%;pointer-events:none;z-index:3;
  background:#b8ffa8;box-shadow:0 0 4px #4ff035;
  animation:chestSparkFloat 1.35s ease-out infinite;
}
.combine-spark.s1{left:15%;bottom:14%;animation-delay:0s}
.combine-spark.s2{right:15%;bottom:22%;animation-delay:.45s;width:3px;height:3px}
.combine-spark.s3{left:48%;bottom:8%;animation-delay:.9s;width:3.5px;height:3.5px}
@keyframes chestSparkFloat{
  0%{opacity:0;transform:translateY(2px) scale(.5)}
  25%{opacity:1;transform:translateY(-5px) scale(1.15)}
  100%{opacity:0;transform:translateY(-20px) scale(.3)}
}
@keyframes combinePop{
  0%{transform:scale(1);filter:brightness(1)}
  28%{transform:scale(1.24);filter:brightness(1.75)}
  62%{transform:scale(.95);filter:brightness(1.2)}
  100%{transform:scale(1);filter:brightness(1)}
}
@keyframes combineRing{
  0%{opacity:1;transform:translate(-50%,-50%) scale(.45)}
  100%{opacity:0;transform:translate(-50%,-50%) scale(1.95)}
}
@keyframes combineBurstDot{
  0%{opacity:1;transform:translate(-50%,-50%) translate(0,0) scale(1.2)}
  70%{opacity:1}
  100%{opacity:0;transform:translate(-50%,-50%) translate(var(--bx),var(--by)) scale(.25)}
}
.inv-slot.combine-pop{animation:combinePop .58s cubic-bezier(.22,1,.36,1)}
.combine-ring{
  position:absolute;left:50%;top:50%;width:44px;height:44px;border-radius:50%;
  border:2.5px solid #8cff70;box-shadow:0 0 12px #66ff4d,inset 0 0 8px #fff59e;
  pointer-events:none;z-index:12;animation:combineRing .52s ease-out forwards;
}
.combine-ring.gold{border-color:#ffe166;box-shadow:0 0 14px #ffd44d,inset 0 0 10px #fff}
.combine-burst-dot{
  position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:50%;
  pointer-events:none;z-index:13;animation:combineBurstDot .58s cubic-bezier(.16,1,.3,1) forwards;
}
.inv-slot.dragging{opacity:.35}
.inv-slot canvas,.inv-slot img{
  position:static;width:32px;height:32px;object-fit:contain;image-rendering:pixelated;display:block;pointer-events:none;
}
.inv-star{
  position:absolute;left:2px;bottom:1px;font:700 9px/1 system-ui;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000,0 -1px 0 #000;pointer-events:none;z-index:2;
}
.inv-qty{
  position:absolute;right:2px;bottom:1px;font:800 9.5px/1 system-ui;color:#fff6de;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000,0 -1px 0 #000;pointer-events:none;z-index:2;
}
.inv-bar{
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  background:rgba(0,0,0,0.7);border:1px solid #6b563c;border-radius:4px;
  padding:2px 6px;flex:0 0 auto;
}
.inv-bar h3{margin:0;font:700 11px/1 system-ui;letter-spacing:.5px;color:#fff0cc}
.inv-meta{display:flex;align-items:center;gap:8px;font-size:11px;color:#f0e3c4}
.inv-coin{
  width:15px;height:15px;image-rendering:pixelated;object-fit:contain;
  display:inline-block;vertical-align:-3px;margin-right:3px;pointer-events:none;
}
.inv-combine{
  background:#4fd632;color:#0e1c0a;border:2px solid #16360e;padding:5px 10px;
  min-height:28px;font:900 12px/1 system-ui;letter-spacing:.4px;text-shadow:none;
  border-radius:5px;cursor:pointer;flex-shrink:0;box-shadow:0 2px 0 #16360e;width:100%;
}
.inv-grid-wrap{
  position:relative;width:100%;flex:0 0 auto;min-height:0;
}
.inv-vfx-canvas{
  position:absolute;left:0;top:0;width:100%;height:100%;
  pointer-events:none;z-index:5;display:block;
}
.inv-grid{
  display:block;width:100%;flex:0 0 auto;min-height:0;margin:0;
  overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
  touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#7d6644 rgba(0,0,0,0.45);
  padding:0;background:rgba(0,0,0,0.7);border:1px solid #6b563c;border-top:none;border-radius:0 0 4px 4px;
  box-sizing:border-box;position:relative;z-index:2;contain:layout style paint;
}
.inv-grid-sizer{width:100%;pointer-events:none}
.inv-grid-window{
  position:absolute;left:4px;right:4px;top:0;
  display:grid;grid-template-columns:repeat(5,var(--bag-slot-sz,50px));
  grid-auto-rows:var(--bag-slot-sz,50px);
  justify-content:space-between;align-content:start;gap:3px;
  will-change:transform;
}
.inv-grid::-webkit-scrollbar{width:5px}
.inv-grid::-webkit-scrollbar-track{background:rgba(0,0,0,0.35);border-radius:3px}
.inv-grid::-webkit-scrollbar-thumb{background:#7d6644;border-radius:3px}
.inv-grid-window .inv-slot{
  width:var(--bag-slot-sz,50px);height:var(--bag-slot-sz,50px);
  aspect-ratio:auto;min-width:0;min-height:0;touch-action:pan-y;
  contain:layout style paint;
}
.inv-slot[hidden]{display:none}
.inv-sell-badge[hidden],
.inv-cons-tag[hidden],
.inv-star[hidden],
.inv-qty[hidden],
.inv-ench-badge[hidden],
.inv-slot img[hidden],
.inv-slot canvas[hidden]{display:none !important}

/* Yellow Sell Area sitting cleanly above the Bag stage */
.inv-sell-wrap{
  position:relative;display:flex;flex-direction:column;align-items:stretch;width:100%;
  flex:0 0 auto;min-height:46px;z-index:26;margin-bottom:0;
}
#inv-overlay:not(.no-trade):not(.bag-only) .inv-sell-wrap{flex:0 0 auto;min-height:46px;max-height:58px}
.inv-sellbar{
  position:relative;width:100%;height:100%;min-height:46px;flex:1 1 auto;
  padding:15px 8px 5px;border-radius:4px;
  background:#f7c948;color:#14120c;border:1.5px solid #161510;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  text-align:center;font:900 11.5px/1.1 system-ui;letter-spacing:.4px;touch-action:none;
  transition:background .12s ease;box-sizing:border-box;
}
#inv-overlay:not(.no-trade):not(.bag-only) .inv-sellbar{min-height:46px}
.inv-sellbar [data-sell-right]{font:800 9px/1 system-ui;opacity:.84}
.inv-sellbar.hot{background:#ffe066;box-shadow:inset 0 0 0 2px #14120c}
.inv-sell-handle{
  position:absolute;left:50%;top:0;transform:translateX(-50%);
  width:64px;height:14px;background:rgba(20,18,12,0.14);border:none;border-bottom:1px solid #1615103d;border-radius:0 0 4px 4px;
  color:#14120c;font:900 10px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:pointer;padding:0;text-shadow:none;touch-action:none;
}
.inv-bag-stage:has([data-ui-adjusted]):has(.shop-drawer[hidden]){overflow:visible}
.inv-bag-stage{
  position:relative;width:100%;flex:0 1 auto;min-height:0;
  display:flex;flex-direction:column;gap:0;overflow:hidden;border-radius:4px;
}
#inv-overlay:not(.no-trade) .shop-drawer{border-radius:4px}

/* Roll-up Shop Drawer covering ONLY the 5x5 inventory grid area from below (solid opaque dark backdrop) */
.shop-drawer{
  position:absolute;inset:0;z-index:25;
  background:#12100d;border:1.5px solid #7a6346;border-radius:4px;color:#f5efe0;
  display:flex;flex-direction:column;gap:4px;
  padding:24px 6px 5px;
  box-shadow:0 -6px 18px #000000cc;
  will-change:transform;
}
.shop-drawer.animating{transition:transform .22s cubic-bezier(.22,1,.36,1)}
.shop-drawer[hidden]{display:none}
.shop-handle{
  position:absolute;left:50%;top:2px;transform:translateX(-50%);
  width:64px;height:18px;background:#f7c948;border:1.5px solid #161510;border-radius:3px;
  color:#14120c;font:900 11px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:grab;padding:0;text-shadow:none;touch-action:none;
}
.shop-handle:active,.inv-sell-handle:active{cursor:grabbing}
.shop-head{display:flex;align-items:center;justify-content:flex-start;padding:0 2px;touch-action:none}
.shop-head h3{margin:0;font:800 11.5px/1 system-ui;letter-spacing:.5px;color:#fff7e2}
.shop-tabs{display:flex;gap:2px;border-bottom:1.5px solid #2b241c}
/* [Experiment] Mark for Sale + Goblin Auto-Sell toolbar & slot tags (isolated for easy revert) */
.inv-mark-bar{
  display:flex;align-items:center;justify-content:space-between;gap:5px;
  width:100%;min-height:28px;padding:2px 5px;border-radius:4px;
  background:rgba(0,0,0,0.7);border:1px solid #6b563c;box-sizing:border-box;flex:0 0 auto;
  transition:opacity .15s ease;
}
.inv-mark-bar.shop-dim{opacity:.42;pointer-events:none}
.inv-mark-bar[hidden]{display:none}
.inv-mark-btn{
  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:4px;
  background:rgba(28,24,18,0.86);border:1px solid #756042;color:#f3e6c8;
  font:800 10px/1 system-ui;letter-spacing:.25px;cursor:pointer;white-space:nowrap;
}
.inv-mark-btn .inv-coin{margin-right:0;vertical-align:0;width:13px;height:13px}
.inv-mark-btn.active{
  background:#f7c948;border-color:#161510;color:#14120c;text-shadow:none;
  box-shadow:0 0 8px rgba(247,201,72,0.45);
}
.inv-mark-info{
  flex:1;min-width:0;text-align:center;font:700 9.5px/1.1 system-ui;color:#dfd2b4;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.inv-mark-info.has-marks{color:#ffe484;font-weight:800}
.inv-mark-act{
  height:22px;padding:0 7px;border-radius:4px;background:rgba(36,30,20,0.88);
  border:1px solid #8c7248;color:#ffe69e;font:800 9.5px/1 system-ui;cursor:pointer;white-space:nowrap;
}
.inv-mark-act.sell-now{background:#f7c948;border-color:#161510;color:#14120c;text-shadow:none}
.inv-mark-act[hidden]{display:none}
.inv-grid.mark-mode,.inv-grid.mark-mode .inv-slot{touch-action:none}
.inv-slot.marked-sell{
  border-color:#f7c948 !important;
  box-shadow:inset 0 0 10px rgba(247,201,72,0.38),0 0 5px rgba(247,201,72,0.38) !important;
}
.inv-sell-badge{
  position:absolute;top:1px;left:1px;z-index:4;pointer-events:none;
  display:inline-flex;align-items:center;gap:2px;padding:1px 3px;border-radius:3px;
  background:rgba(24,18,4,0.92);border:1px solid #f7c948cc;color:#ffe680;
  font:900 6.5px/1 system-ui;letter-spacing:.2px;text-shadow:1px 1px 0 #000;
}
.inv-sell-badge img{width:9px !important;height:9px !important;display:block}
.inv-grid.mark-mode .inv-slot.sell-protected{opacity:.42}

/* Goblin Trader Golden Flask Upgrade cards inside FLASK shop tab */
.shop-tab{
  flex:1;min-height:28px;padding:4px 3px;border:1px solid #3c3328;border-bottom:none;border-radius:4px 4px 0 0;
  background:#1c1712;color:#d6c8a4;font:800 10px/1 system-ui;letter-spacing:.3px;
  cursor:pointer;text-shadow:none;
}
.shop-grid.flask-view{grid-template-columns:1fr;gap:4px;overflow-y:auto;max-height:100%}
.flask-upg-card{
  display:flex;align-items:center;gap:6px;width:100%;padding:4px 6px;text-align:left;
  background:#1b1713;border:1px solid #6b573b;border-radius:5px;color:#f5efe0;cursor:pointer;
}
.flask-upg-card:disabled{opacity:.55;cursor:default}
.flask-upg-ico{
  width:36px;height:36px;flex:0 0 36px;border-radius:5px;
  background:radial-gradient(circle at 50% 45%,rgba(38,118,148,0.45),rgba(16,14,11,0.9));
  border:1px solid #5d7f8f;display:flex;align-items:center;justify-content:center;
}
.flask-upg-ico img{width:28px;height:28px;image-rendering:pixelated;object-fit:contain;pointer-events:none}
.flask-upg-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.flask-upg-mid b{font:800 10.5px/1.15 system-ui;color:#fff4d4}
.flask-upg-mid small{font:700 9.5px/1.2 system-ui;color:#a9e6ff}
.flask-upg-buy{
  flex:0 0 auto;min-width:56px;height:26px;padding:0 7px;border-radius:5px;
  background:#2a2217;border:1.5px solid #f7c948;color:#ffe999;
  display:inline-flex;align-items:center;justify-content:center;gap:2px;
  font:900 10px/1 system-ui;white-space:nowrap;
}
.flask-upg-card:disabled .flask-upg-buy{border-color:#5a4e3c;color:#a89c86}
.shop-refresh[hidden]{display:none}
.shop-tab.active{background:#f7c948;color:#14120c;border-color:#171510}
.shop-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;
  flex:1;min-height:0;align-content:start;overflow-y:auto;
}
.shop-card{
  position:relative;display:flex;flex-direction:column;padding:0;
  background:#1b1713;border:1px solid #594b39;border-radius:3px;color:#f5efe0;
  cursor:pointer;overflow:hidden;text-shadow:none;
}
.shop-card:disabled{opacity:.42;cursor:default}
.shop-card-art{
  position:relative;height:36px;width:100%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 50%,#26211b 0%,#161310 85%);
}
.shop-card-art canvas,.shop-card-art img{
  position:static;width:32px;height:32px;object-fit:contain;image-rendering:pixelated;display:block;pointer-events:none;
}
.shop-price{
  background:#12100d;color:#fff4d4;padding:2px;font:800 9.5px/1 system-ui;
  display:flex;align-items:center;justify-content:center;gap:2px;border-top:1px solid #3d3326;
}
.shop-foot{
  display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:1px;
}
.shop-note{font-size:9px;color:#d6d0be;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.shop-refresh{
  background:rgba(0,0,0,0.7);color:#fff7e2;border:1.5px solid #f7c948;border-radius:10px;
  padding:3px 9px;font:800 9.5px/1 system-ui;letter-spacing:.3px;cursor:pointer;text-shadow:none;
  display:inline-flex;align-items:center;gap:3px;flex-shrink:0;
}
.inv-ghost{
  position:fixed;z-index:60;width:52px;height:52px;pointer-events:none;
  transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;
  background:rgba(0,0,0,0.7);border:2px solid #f7c948;border-radius:6px;
  box-shadow:0 6px 16px #00000099;transition:transform .08s ease;
}
.inv-ghost.hot{transform:translate(-50%,-50%) scale(1.14);border-color:#ffe87a;background:rgba(48,38,10,0.84)}
.inv-ghost.drop-hot{transform:translate(-50%,-50%) scale(1.1);border-color:#ff9e66;background:rgba(48,22,12,0.84)}
.inv-ghost-tag{
  position:absolute;top:-15px;left:50%;transform:translateX(-50%);white-space:nowrap;
  padding:1px 5px;border-radius:4px;font:900 8.5px/1.15 system-ui;letter-spacing:.3px;
  background:rgba(0,0,0,0.85);color:#ffe89e;border:1px solid #f7c948;pointer-events:none;
}
.inv-ghost.drop-hot .inv-ghost-tag{color:#ffb894;border-color:#ff9e66}
.inv-ghost-tag[hidden]{display:none}
.inv-ghost canvas,.inv-ghost img{
  position:static;width:88%;height:88%;object-fit:contain;image-rendering:pixelated;
  filter:drop-shadow(0 2px 3px #000000aa);pointer-events:none;
}
/* Compact RPG Tap-and-Hold Item Info Card (anchored high so thumbs never obscure it) */
.inv-card-backdrop{
  position:absolute;inset:0;z-index:45;display:flex;align-items:flex-start;justify-content:center;
  background:#0a0b0978;padding:max(18px,calc(env(safe-area-inset-top) + 14px)) 16px 16px;
}
.inv-card-backdrop[hidden]{display:none}
.inv-card{
  width:100%;max-width:258px;background:rgba(0,0,0,0.7);
  border:2px solid #d4b054;border-radius:8px;box-shadow:0 10px 28px #000000cc;
  padding:10px 11px;color:#f5efe0;display:flex;flex-direction:column;gap:7px;
  font:12px/1.3 system-ui,sans-serif;
}
.inv-card-top{display:flex;align-items:center;gap:9px}
.inv-card-icon{
  width:46px;height:46px;flex:0 0 46px;background:rgba(16,16,16,0.7);border:1px solid #6b5a42;
  border-radius:5px;display:flex;align-items:center;justify-content:center;position:relative;
}
.inv-card-icon img,.inv-card-icon canvas{width:86%;height:86%;object-fit:contain;image-rendering:pixelated}
.inv-card-head{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.inv-card-name{font:800 13px/1.15 system-ui;color:#fff7de}
.inv-card-sub{font:700 10px/1.1 system-ui;color:#c9be9e;text-transform:uppercase;letter-spacing:.4px}
.inv-card-x{
  align-self:flex-start;background:rgba(16,16,16,0.7);border:1px solid #6b5a42;color:#e6dec8;
  width:22px;height:22px;border-radius:4px;padding:0;font:700 14px/1 system-ui;cursor:pointer;
}
.inv-card-stats{display:flex;flex-wrap:wrap;gap:4px}
.inv-card-chip{
  background:rgba(24,24,24,0.7);border:1px solid #595042;border-radius:4px;padding:2px 6px;
  font:700 10px/1.2 system-ui;color:#b8f397;
}
.inv-card-chip.ep{color:#7cd8ff}
.inv-card-chip.pwr{color:#ff8278}
.inv-card-chip.spd{color:#74beff}
.inv-card-chip.enr{color:#7bf088}
.inv-card-chip.lck{color:#ffe46b}
.inv-card-desc{
  font:500 11px/1.35 system-ui;color:#dfd8c4;background:rgba(14,14,14,0.7);border:1px solid #3f382e;
  border-radius:5px;padding:6px 7px;
}
.inv-card-skill{
  font:600 11px/1.3 system-ui;color:#ffe699;background:#262115;border:1px solid #755b26;
  border-radius:5px;padding:5px 7px;
}
.inv-card-foot{
  display:flex;align-items:center;justify-content:space-between;font:700 11px/1 system-ui;
  color:#d9cca6;border-top:1px solid #3a3d36;padding-top:6px;
}
`;

export interface InventoryVitals {
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  xp: number;
  xpNeed: number;
}

export interface InventoryController {
  setGridGap(px: number): void;
  open(): void;
  openWithShop(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  addItem(itemId: string, parcel?: ContainerParcel, meta?: Record<string, unknown>): boolean;
  getBagCapacity(): number;
  setBagCapacity(cap: number): void;
  expandBag(delta: number): number;
  setGold(amount: number): void;
  setLevel(level: number): void;
  setVitals(vitals: InventoryVitals): void;
  setCanEquip(allowed: boolean): void;
  setCanTrade(allowed: boolean): void;
  syncMarkBarHost(): void;
  tryAutoSellNearTrader(): boolean;
  clearMarkedForSale(): void;
  getMarkedUids(): number[];
  setMarkedUids(uids: readonly number[]): void;
  restockShop(): void;
  getPreviewCanvas(): HTMLCanvasElement;
  isPaperdollVisible(): boolean;
  refresh(): void;
}

export function createInventoryUI(options: {
  mount: HTMLElement;
  equipped: EquippedMap;
  equippedEnchants?: EquippedEnchantsMap;
  equippedQualities?: EquippedQualityMap;
  bag: Bag;
  bagCapacity?: number;
  sheet: ActorSheet;
  onChange: () => void;
  onGoldChange?: (delta: number) => void;
  onConsume?: (lootId: string, slotUid?: number) => string | { consumed: boolean; message: string };
  onDropItem?: (itemId: string, count: number, parcels?: ContainerParcel[], meta?: Record<string, unknown>) => void;
  onOverflowDrop?: (itemId: string, count: number, meta?: Record<string, unknown>) => void;
  onOpenContainer?: (reward: {
    containerId: string;
    items: { id: string; qty: number }[];
    gold: number;
    spilled: number;
    source?: string;
  }) => void;
  onBlockedAction?: (msg: string) => void;
  onAutoSell?: (unitsSold: number, goldEarned: number) => void;
  getFlaskState?: () => { unlocked: boolean; potencyLvl: number; costLvl: number };
  onBuyFlaskUpgrade?: (kind: "potency" | "cost") => boolean;
  getLanternState?: () => { owned: boolean; radiusLvl: number; effLvl: number; lit: boolean };
  onBuyLanternUpgrade?: (kind: "radius" | "eff") => boolean;
  getDiscoveryCtx?: () => DiscoveryCtx;
  getHeroStats?: () => ComputedStats;
  quiverState?: {
    get: () => { arrows: number; arrowId: string; quality: Quality };
    set: (arrows: number, arrowId: string, quality?: Quality) => void;
    loadFromBag: () => { loaded: number; arrowId: string };
  };
  onVisibilityChange?: (open: boolean) => void;
}): InventoryController {
  const {
    mount,
    equipped,
    equippedEnchants = {},
    equippedQualities = {},
    bag,
    onChange,
    onGoldChange,
    onConsume,
    onDropItem,
    onOverflowDrop,
    onOpenContainer,
    onBlockedAction,
    onAutoSell,
    getFlaskState,
    onBuyFlaskUpgrade,
    getLanternState,
    onBuyLanternUpgrade,
    getDiscoveryCtx,
    getHeroStats,
    quiverState,
  } = options;

  function buildEquippedOutMeta(itemId: string, enchant: EnchantLevel, quality: Quality = 1): Record<string, unknown> | undefined {
    let outMeta = withQuality(withEnchantMeta(undefined, enchant), quality);
    const def = ITEMS[itemId];
    if (def?.backKind === "quiver" && quiverState) {
      const q = quiverState.get();
      outMeta = { ...(outMeta ?? {}), quiverQty: Math.max(0, Math.floor(q.arrows)), quiverArrowId: q.arrowId, quiverQuality: q.quality };
    }
    return outMeta;
  }

  function syncPackBagCapacity(prevBackId?: string, nextBackId?: string) {
    const prevBonus = prevBackId ? (ITEMS[prevBackId]?.bagCapacityBonus ?? 0) : 0;
    const nextBonus = nextBackId ? (ITEMS[nextBackId]?.bagCapacityBonus ?? 0) : 0;
    if (prevBonus === nextBonus) return;
    const delta = nextBonus - prevBonus;
    const minNeeded = Math.max(DEFAULT_BAG_CAPACITY + nextBonus, bag.length);
    const nextCap = Math.max(minNeeded, bag.getCapacity() + delta);
    bag.setCapacity(nextCap);
  }

  function applyIncomingBackMeta(nextId: string | undefined, incomingMeta?: Record<string, unknown>) {
    const def = nextId ? ITEMS[nextId] : undefined;
    if (def?.backKind === "quiver" && (def.quiverCapacity ?? 0) > 0 && quiverState) {
      const cap = def.quiverCapacity!;
      const rawQty = incomingMeta?.quiverQty;
      const qty =
        typeof rawQty === "number" && Number.isFinite(rawQty)
          ? Math.max(0, Math.min(cap, Math.floor(rawQty)))
          : Math.round(cap * 0.45);
      const rawAid = incomingMeta?.quiverArrowId;
      const arrowId = typeof rawAid === "string" && LOOT[rawAid]?.arrowStar !== undefined ? rawAid : "ammo-arrow-0";
      quiverState.set(qty, arrowId, getQuality({quality: incomingMeta?.quiverQuality}));
    } else {
      quiverState?.set(0, "ammo-arrow-0");
    }
  }

  if (!document.getElementById("inv-styles")) {
    const style = document.createElement("style");
    style.id = "inv-styles";
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  if (options.bagCapacity !== undefined) {
    bag.setCapacity(options.bagCapacity);
  } else {
    bag.setCapacity(bag.getCapacity() || DEFAULT_BAG_CAPACITY);
  }

  const root = document.createElement("section");
  root.id = "inv-overlay";
  root.hidden = true;
  root.setAttribute("aria-label", "Inventory");
  root.addEventListener("pointerdown", e => e.stopPropagation());
  root.innerHTML = `
    <div class="inv-left-stack">
      <div class="inv-paperdoll">
        <div class="inv-col" data-col="left"></div>
        <div class="inv-hero-col">
          <header class="inv-head">
            <div class="inv-title"><b>Bot</b><small>Lv. 1</small></div>
          </header>
          <div class="inv-preview-stage"><canvas class="inv-preview" width="184" height="148"></canvas></div>
          <div class="inv-stats"></div>
          <div class="inv-vitals" data-inv-vitals>
            <div class="inv-meter inv-hp-bar" data-inv-hp-bar><i></i><span>100 / 100</span></div>
            <div class="inv-meter inv-ep-bar" data-inv-ep-bar><i></i><span>50 / 50</span></div>
          </div>
        </div>
        <div class="inv-col" data-col="right"></div>
        <div class="inv-substats" data-substats></div>
      </div>
      <div class="inv-mark-bar" data-mark-bar>
        <button type="button" class="inv-mark-btn" data-mark-toggle aria-pressed="false">
          <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="">
          <span data-mark-lbl>Mark Sell</span>
        </button>
        <span class="inv-mark-info" data-mark-info>Auto-sells at Trader</span>
        <button type="button" class="inv-mark-act" data-mark-act hidden>Clear</button>
      </div>
      <div class="inv-bag-stage" data-bag-stage>
        <div class="inv-bag-body">
          <div class="inv-bag-tabs" role="tablist" aria-label="Bag filters">
            <button type="button" class="inv-bag-tab active" data-bag-tab="all" role="tab" aria-selected="true">All</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="armor" role="tab" aria-selected="false">Armor</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="weapons" role="tab" aria-selected="false">Weapons</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="misc" role="tab" aria-selected="false">Misc</button>
          </div>
          <div class="inv-grid-wrap">
            <div class="inv-grid">
              <div class="inv-grid-sizer"></div>
              <div class="inv-grid-window"></div>
            </div>
            <canvas class="inv-vfx-canvas"></canvas>
          </div>
        </div>
        <div class="shop-drawer" data-shop hidden>
          <button type="button" class="shop-handle" data-shop-close aria-label="Close shop">▼</button>
          <div class="shop-head">
            <span class="shop-head-title"><img class="shop-trader-ico" src="./hud/goblin-trader.png" alt=""><h3>GOBLIN SHOP</h3></span>
          </div>
          <div class="shop-tabs">
            <button type="button" class="shop-tab active" data-tab="weapon">WEAPON</button>
            <button type="button" class="shop-tab" data-tab="armor">ARMOR</button>
            <button type="button" class="shop-tab" data-tab="misc">MISC</button>
            <button type="button" class="shop-tab" data-tab="flask">UPGRADE</button>
          </div>
          <div class="shop-grid" data-shop-grid></div>
          <div class="shop-foot">
            <div class="shop-note" data-shop-note>Tap an item to buy.</div>
            <button type="button" class="shop-refresh" data-shop-refresh>
              REFRESH <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><span>${REFRESH_COST}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="inv-sell-wrap">
        <button type="button" class="inv-sell-handle" data-shop-open aria-label="Open shop">▲</button>
        <div class="inv-sellbar" data-sellbar>
          <span data-sell-left>SELL AREA</span>
          <span data-sell-right>TAP OR DRAG UP FOR SHOP</span>
        </div>
      </div>
    </div>
    <span data-gold hidden>0</span>
    <span data-count hidden>0/${bag.getCapacity()}</span>
    <div class="inv-card-backdrop" data-item-card-wrap hidden>
      <div class="inv-card" data-item-card role="dialog" aria-label="Item details"></div>
    </div>
    <div class="ench-backdrop" data-ench-wrap hidden>
      <div class="ench-modal" data-ench-modal role="dialog" aria-label="Chaos Gem Enchanting"></div>
    </div>
  `;
  mount.appendChild(root);

  const leftStack = root.querySelector<HTMLElement>(".inv-left-stack")!;
  const paperdollEl = root.querySelector<HTMLElement>(".inv-paperdoll")!;
  const sellWrapEl = root.querySelector<HTMLElement>(".inv-sell-wrap")!;
  const leftStackEl = root.querySelector<HTMLElement>(".inv-left-stack")!;
  const bagStageEl = root.querySelector<HTMLElement>("[data-bag-stage]")!;
  const markBarEl = root.querySelector<HTMLElement>("[data-mark-bar]")!;
  const markToggleBtn = root.querySelector<HTMLButtonElement>("[data-mark-toggle]")!;
  const markLblEl = root.querySelector<HTMLElement>("[data-mark-lbl]")!;
  const markInfoEl = root.querySelector<HTMLElement>("[data-mark-info]")!;
  const markActBtn = root.querySelector<HTMLButtonElement>("[data-mark-act]")!;
  function syncMarkBarHost() {
    const landscape = mount.classList.contains("landscape");
    const campGroup = landscape ? mount.querySelector<HTMLElement>("#camp-equip-group") : null;
    if (landscape && campGroup) {
      if (markBarEl.parentElement !== campGroup) campGroup.appendChild(markBarEl);
      markBarEl.hidden = root.hidden;
    } else {
      if (markBarEl.parentElement !== leftStackEl) leftStackEl.insertBefore(markBarEl, bagStageEl);
      markBarEl.hidden = false;
    }
  }
  const bagTabsEl = root.querySelector<HTMLElement>(".inv-bag-tabs")!;
  const leftCol = root.querySelector<HTMLElement>('[data-col="left"]')!;
  const rightCol = root.querySelector<HTMLElement>('[data-col="right"]')!;
  const preview = root.querySelector<HTMLCanvasElement>(".inv-preview")!;
  const statsEl = root.querySelector<HTMLElement>(".inv-stats")!;
  const invHpBarEl = root.querySelector<HTMLElement>("[data-inv-hp-bar]")!;
  const invHpFillEl = invHpBarEl.querySelector<HTMLElement>("i")!;
  const invHpTextEl = invHpBarEl.querySelector<HTMLElement>("span")!;
  const invEpBarEl = root.querySelector<HTMLElement>("[data-inv-ep-bar]")!;
  const invEpFillEl = invEpBarEl.querySelector<HTMLElement>("i")!;
  const invEpTextEl = invEpBarEl.querySelector<HTMLElement>("span")!;
  const substatsEl = root.querySelector<HTMLElement>("[data-substats]")!;
  const goldEl = root.querySelector<HTMLElement>("[data-gold]")!;
  const levelEl = root.querySelector<HTMLElement>(".inv-title small")!;
  const countEl = root.querySelector<HTMLElement>("[data-count]")!;
  const bagTabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-bag-tab]"));
  const bagStage = root.querySelector<HTMLElement>("[data-bag-stage]")!;
  const gridEl = root.querySelector<HTMLElement>(".inv-grid")!;
  const gridSizerEl = root.querySelector<HTMLElement>(".inv-grid-sizer")!;
  const gridWindowEl = root.querySelector<HTMLElement>(".inv-grid-window")!;
  const vfxCanvas = root.querySelector<HTMLCanvasElement>(".inv-vfx-canvas")!;
  const vfxCtx = vfxCanvas.getContext("2d")!;
  const sellBar = root.querySelector<HTMLElement>("[data-sellbar]")!;
  const sellLeft = root.querySelector<HTMLElement>("[data-sell-left]")!;
  const sellRight = root.querySelector<HTMLElement>("[data-sell-right]")!;
  const shopOpenBtn = root.querySelector<HTMLButtonElement>("[data-shop-open]")!;
  const shopDrawer = root.querySelector<HTMLElement>("[data-shop]")!;
  const shopCloseBtn = root.querySelector<HTMLButtonElement>("[data-shop-close]")!;
  const shopHead = root.querySelector<HTMLElement>(".shop-head")!;
  const shopGrid = root.querySelector<HTMLElement>("[data-shop-grid]")!;
  const shopNoteEl = root.querySelector<HTMLElement>("[data-shop-note]")!;
  const shopRefreshBtn = root.querySelector<HTMLButtonElement>("[data-shop-refresh]")!;
  const shopTabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-tab]"));
  const cardWrap = root.querySelector<HTMLElement>("[data-item-card-wrap]")!;
  const cardEl = root.querySelector<HTMLElement>("[data-item-card]")!;
  const enchWrap = root.querySelector<HTMLElement>("[data-ench-wrap]")!;
  const enchModal = root.querySelector<HTMLElement>("[data-ench-modal]")!;

  let note = "Tap: equip/use · Hold: info · Drag out: drop";
  let shopNote = "Tap an item to buy it.";
  let gold = 0;
  let coinTick = 0;
  let activeTab: ShopViewTab = "weapon";
  let activeBagTab: BagTab = "all";
  let shopOpen = false;
  let canEquip = true;
  let canTrade = false;
  let suppressCloseUntil = 0;
  // [Experiment] External UID set for Mark for Sale + Goblin Auto-Sell (never touches BagSlot.meta; Guardrail #4).
  const markedForSaleUids = new Set<number>();
  let markSellMode = false;
  root.classList.add("no-trade");
  const stock: Record<ShopCategory, (string | null)[]> = {
    weapon: rollShopStock("weapon", 9, getDiscoveryCtx?.()),
    armor: rollShopStock("armor", 9, getDiscoveryCtx?.()),
    misc: rollShopStock("misc", 9, getDiscoveryCtx?.()),
  };

  for (const src of COIN_FRAMES) {
    const img = new Image();
    img.src = src;
  }
  for (const chest of Object.values(CHESTS)) {
    for (const src of chest.frames) {
      const img = new Image();
      img.src = src;
    }
  }

  function advanceShopCoinGlint() {
    if (root.hidden || !shopOpen) return;
    coinTick = (coinTick + 1) % 24;
    const coinSrc = COIN_FRAMES[Math.min(8, coinTick)];
    const coins = shopDrawer.querySelectorAll<HTMLImageElement>("img[data-coin]");
    for (const img of coins) {
      if (img.src !== coinSrc) img.src = coinSrc;
    }
  }
  window.setInterval(advanceShopCoinGlint, 160);

  function applyGoldDelta(delta: number) {
    gold = Math.max(0, gold + delta);
    onGoldChange?.(delta);
    goldEl.textContent = String(gold);
  }

  function renderIcon(itemId: string): HTMLElement {
    if (isChest(itemId)) {
      const chest = CHESTS[itemId];
      const img = document.createElement("img");
      img.src = chest.frames[0];
      img.alt = chest.name;
      img.draggable = false;
      return img;
    }
    if (isLoot(itemId)) {
      const loot = LOOT[itemId];
      const img = document.createElement("img");
      img.src = loot.icon;
      img.alt = loot.name;
      img.draggable = false;
      return img;
    }
    const item = ITEMS[itemId];
    if (item.icon) {
      const img = document.createElement("img");
      img.src = item.icon;
      img.alt = item.name;
      img.draggable = false;
      img.onerror = () => {
        const c = document.createElement("canvas");
        c.width = 32;
        c.height = 32;
        drawPrototypeIcon(c.getContext("2d")!, item);
        img.replaceWith(c);
      };
      return img;
    }
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    drawPrototypeIcon(c.getContext("2d")!, item);
    return c;
  }

  function appendEnchantBadge(container: HTMLElement, enchant: EnchantLevel) {
    if (enchant <= 0) return;
    applyEnchantIcon(container, enchant);
    const badge = document.createElement("span");
    badge.className = `inv-ench-badge e${enchant}`;
    badge.textContent = `+${enchant}`;
    container.appendChild(badge);
  }

  function formatStats(itemId: string, enchant: EnchantLevel = 0, quality: Quality = 1): string {
    const item = ITEMS[itemId];
    if (!item) return "";
    const s = getEnchantedItemStats(itemId, enchant, quality);
    const parts: string[] = [];
    if (s.flatDmgBonus > 0) parts.push(`+${s.flatDmgBonus} DMG`);
    if (s.hp) parts.push(`+${s.hp} HP`);
    if (s.ep) parts.push(`+${s.ep} EP`);
    if (s.power) parts.push(`+${s.power} PWR`);
    if (s.speed) parts.push(`+${s.speed} SPD`);
    if (s.energy) parts.push(`+${s.energy} ENR`);
    if (s.luck) parts.push(`+${s.luck} LCK`);
    return parts.join(" · ");
  }

  const ENCHANT_EQUIP_GRID: readonly { slot: EquipSlot; label: string }[] = [
    { slot: "weapon1", label: "W1" },
    { slot: "weapon2", label: "W2" },
    { slot: "head", label: "HEAD" },
    { slot: "wings", label: "WINGS" },
    { slot: "back", label: "BACK" },
    { slot: "shoulders", label: "SHLD" },
    { slot: "chest", label: "CHEST" },
    { slot: "gloves", label: "HANDS" },
    { slot: "pants", label: "PANTS" },
    { slot: "boots", label: "BOOTS" },
  ];

  let enchSlot: EquipSlot | null = null;
  let enchStatusText = "";
  let enchStatusFail = false;
  let enchFlash: "ok" | "fail" | null = null;

  function syncModalFront() {
    root.classList.toggle("modal-front", !enchWrap.hidden || !cardWrap.hidden);
  }

  function closeEnchantModal() {
    enchWrap.hidden = true;
    enchFlash = null;
    syncModalFront();
  }

  enchWrap.addEventListener("pointerdown", e => {
    if (e.target === enchWrap) {
      e.stopPropagation();
      suppressCloseUntil = performance.now() + 260;
      closeEnchantModal();
    }
  });

  function isSlotEnchantable(slot: EquipSlot): boolean {
    if (slot === "weapon2" && equipped.weapon1 && ITEMS[equipped.weapon1]?.twoHanded) return false;
    const id = equipped[slot];
    return Boolean(id && ITEMS[id] && !ITEMS[id].noStar && !ITEMS[id].isLuckyCharmFish);
  }

  function renderEnchantModal() {
    const gemCount = bag.count("loot-chaos-gem");
    const candidates: { slot: EquipSlot; itemId: string; enchant: EnchantLevel }[] = [];
    for (const def of ENCHANT_EQUIP_GRID) {
      if (isSlotEnchantable(def.slot)) {
        candidates.push({
          slot: def.slot,
          itemId: equipped[def.slot]!,
          enchant: equippedEnchants[def.slot] ?? 0,
        });
      }
    }

    if (!enchSlot || !isSlotEnchantable(enchSlot)) {
      const firstUpgradeable = candidates.find(c => c.enchant < MAX_ENCHANT_LEVEL);
      enchSlot = firstUpgradeable?.slot ?? candidates[0]?.slot ?? null;
    }
    const sel = enchSlot ? candidates.find(c => c.slot === enchSlot) ?? null : null;

    enchModal.innerHTML = "";
    const head = document.createElement("div");
    head.className = "ench-head";
    const headTitle = document.createElement("div");
    headTitle.className = "ench-head-title";
    const gemIco = document.createElement("img");
    gemIco.src = LOOT["loot-chaos-gem"].icon;
    gemIco.alt = "";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = "ENCHANT";
    headTitle.append(gemIco, titleSpan);

    const headRight = document.createElement("div");
    headRight.className = "ench-head-right";
    const gemPill = document.createElement("span");
    gemPill.className = "ench-gem-pill";
    const pillIco = document.createElement("img");
    pillIco.src = LOOT["loot-chaos-gem"].icon;
    pillIco.alt = "";
    const pillQty = document.createElement("span");
    pillQty.textContent = String(gemCount);
    gemPill.append(pillIco, pillQty);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ench-close-btn";
    closeBtn.textContent = "×";
    closeBtn.onclick = () => {
      suppressCloseUntil = performance.now() + 220;
      closeEnchantModal();
    };
    headRight.append(gemPill, closeBtn);
    head.append(headTitle, headRight);
    enchModal.appendChild(head);

    // Fixed 5x2 Equipped Gear Grid (zero horizontal scrolling, consistent paperdoll positions)
    const grid = document.createElement("div");
    grid.className = "ench-grid";
    for (const def of ENCHANT_EQUIP_GRID) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ench-slot";
      if ((equippedQualities[def.slot] ?? 1) > 1) btn.classList.add(`build-q${equippedQualities[def.slot]}`);
      const ok = isSlotEnchantable(def.slot);
      if (!ok) {
        btn.classList.add("empty");
        btn.disabled = true;
        btn.textContent = def.label;
      } else {
        const itemId = equipped[def.slot]!;
        const item = ITEMS[itemId];
        const enchant: EnchantLevel = equippedEnchants[def.slot] ?? 0;
        if (def.slot === enchSlot) btn.classList.add("selected");
        if (enchant >= MAX_ENCHANT_LEVEL) btn.classList.add("maxed");
        btn.appendChild(renderIcon(itemId));
        const st = document.createElement("span");
        st.className = "inv-star";
        st.style.color = STAR_COLOR[item.star];
        st.textContent = `${item.star}★`;
        btn.appendChild(st);
        appendEnchantBadge(btn, enchant);
        btn.onclick = () => {
          enchSlot = def.slot;
          enchStatusText = "";
          enchFlash = null;
          sfx.play("ui_click", 0.55);
          renderEnchantModal();
        };
      }
      grid.appendChild(btn);
    }
    enchModal.appendChild(grid);

    const stage = document.createElement("div");
    stage.className = "ench-stage";
    if (enchFlash === "ok") stage.classList.add("flash-ok");
    else if (enchFlash === "fail") stage.classList.add("flash-fail");
    enchFlash = null;

    if (!sel) {
      const empty = document.createElement("div");
      empty.className = "ench-empty-msg";
      empty.textContent = "Equip weapons or armor to enchant.";
      stage.appendChild(empty);
      enchModal.appendChild(stage);
      return;
    }

    const item = ITEMS[sel.itemId];
    const cur = sel.enchant;
    const isMax = cur >= MAX_ENCHANT_LEVEL;
    const next = (isMax ? MAX_ENCHANT_LEVEL : cur + 1) as EnchantLevel;
    const before = getEnchantedItemStats(sel.itemId, cur, equippedQualities[sel.slot] ?? 1);
    const after = getEnchantedItemStats(sel.itemId, next, equippedQualities[sel.slot] ?? 1);
    const heroLuck = getHeroStats?.().luck ?? 1;
    const chancePct = Math.round(getEnchantSuccessChance(cur, heroLuck) * 100);

    const row = document.createElement("div");
    row.className = "ench-target-row";
    const icoBox = document.createElement("div");
    icoBox.className = "ench-target-ico";
    icoBox.appendChild(renderIcon(sel.itemId));
    const tStar = document.createElement("span");
    tStar.className = "inv-star";
    tStar.style.color = STAR_COLOR[item.star];
    tStar.textContent = `${item.star}★`;
    icoBox.appendChild(tStar);
    appendEnchantBadge(icoBox, cur);
    icoBox.classList.add(`build-q${equippedQualities[sel.slot] ?? 1}`);

    const metaBox = document.createElement("div");
    metaBox.className = "ench-target-meta";
    const tName = document.createElement("div");
    tName.className = "ench-target-name";
    tName.textContent = item.name;
    const stepPill = document.createElement("span");
    stepPill.className = `ench-step-pill${isMax ? " max" : next === 2 ? " t2" : next === 3 ? " t3" : ""}`;
    stepPill.textContent = isMax ? "MAX +3" : `+${cur}  →  +${next}`;
    metaBox.append(tName, stepPill);
    row.append(icoBox, metaBox);
    stage.appendChild(row);

    const deltas = document.createElement("div");
    deltas.className = "ench-deltas";
    const statRows: [string, number, number][] = [
      ["DMG", before.flatDmgBonus, after.flatDmgBonus],
      ["HP", before.hp, after.hp],
      ["EP", before.ep, after.ep],
      ["PWR", before.power, after.power],
      ["SPD", before.speed, after.speed],
      ["ENR", before.energy, after.energy],
      ["LCK", before.luck, after.luck],
    ];
    for (const [label, bVal, aVal] of statRows) {
      if (bVal <= 0 && aVal <= 0) continue;
      const chip = document.createElement("span");
      chip.className = "ench-delta-chip";
      if (isMax || aVal === bVal) {
        chip.textContent = `${label} +${bVal}`;
      } else {
        chip.innerHTML = `${label} +${bVal} → <b>+${aVal}</b>`;
      }
      deltas.appendChild(chip);
    }
    if (deltas.childElementCount > 0) stage.appendChild(deltas);

    if (!isMax) {
      const oddsBar = document.createElement("div");
      oddsBar.className = `ench-odds-bar${cur === 0 ? " safe" : ""}`;
      oddsBar.innerHTML = `<span class="ench-odds-pct">${chancePct}% Success</span><span>${cur === 0 ? "Safe · +0 kept" : "Fail resets to +0"}</span>`;
      stage.appendChild(oddsBar);
    }

    if (enchStatusText) {
      const stEl = document.createElement("div");
      stEl.className = `ench-status${enchStatusFail ? " fail" : ""}`;
      stEl.textContent = enchStatusText;
      stage.appendChild(stEl);
    }

    const rollBtn = document.createElement("button");
    rollBtn.type = "button";
    rollBtn.className = "ench-roll-btn";
    rollBtn.disabled = isMax || gemCount <= 0;
    if (isMax) {
      rollBtn.textContent = "MAXED (+3)";
    } else if (gemCount <= 0) {
      rollBtn.textContent = "NO CHAOS GEMS";
    } else {
      const bIco = document.createElement("img");
      bIco.src = LOOT["loot-chaos-gem"].icon;
      bIco.alt = "";
      const bTxt = document.createElement("span");
      bTxt.textContent = `ENCHANT +${next}`;
      rollBtn.append(bIco, bTxt);
    }
    rollBtn.onclick = () => {
      if (!enchSlot || isMax || bag.count("loot-chaos-gem") <= 0) return;
      if (bag.removeById("loot-chaos-gem", 1) <= 0) return;
      const res = rollChaosEnchant(cur, getHeroStats?.().luck ?? 1);
      if (res.nextLevel > 0) equippedEnchants[enchSlot] = res.nextLevel;
      else delete equippedEnchants[enchSlot];
      if (res.ok) {
        sfx.playEnchantSuccess(res.nextLevel as 1 | 2 | 3);
        enchStatusText = `+${res.nextLevel} Success!`;
        enchStatusFail = false;
        enchFlash = "ok";
        note = `${item.name} is now +${res.nextLevel}!`;
      } else {
        sfx.playEnchantFail(res.wasReset);
        enchStatusText = res.wasReset ? "Failed · Reset to +0" : "Failed · Still +0";
        enchStatusFail = true;
        enchFlash = "fail";
        note = enchStatusText;
      }
      onChange();
      refresh();
      renderEnchantModal();
    };
    stage.appendChild(rollBtn);
    enchModal.appendChild(stage);
  }

  function syncEnchantBottomToInventory(fallbackPadBottom?: number) {
    if (mount.classList.contains("landscape")) {
      enchWrap.style.paddingBottom = "";
      return;
    }
    const hudLower = document.querySelector<HTMLElement>("#hud-lower");
    const padBottom = fallbackPadBottom ?? (hudLower && hudLower.offsetHeight > 0 ? hudLower.offsetHeight + 8 : 162);
    const rootRect = root.getBoundingClientRect();
    const stackRect = leftStack.getBoundingClientRect();
    if (!root.hidden && rootRect.height > 0 && stackRect.height > 0 && stackRect.bottom <= rootRect.bottom) {
      enchWrap.style.paddingBottom = `${Math.max(padBottom, Math.round(rootRect.bottom - stackRect.bottom))}px`;
    } else {
      enchWrap.style.paddingBottom = `${padBottom}px`;
    }
  }

  function openEnchantModal(preselectSlot?: EquipSlot) {
    closeItemCard();
    syncEnchantBottomToInventory();
    if (preselectSlot && isSlotEnchantable(preselectSlot)) {
      enchSlot = preselectSlot;
    }
    enchStatusText = "";
    enchStatusFail = false;
    enchFlash = null;
    enchWrap.hidden = false;
    syncModalFront();
    renderEnchantModal();
    sfx.play("ui_click", 0.72);
  }

  function closeItemCard() {
    cardWrap.hidden = true;
    syncModalFront();
  }
  cardWrap.addEventListener("pointerdown", e => {
    if (e.target === cardWrap) {
      e.stopPropagation();
      suppressCloseUntil = performance.now() + 260;
      closeItemCard();
    }
  });

  const itemStarNum = (item?: ItemDef): number | undefined =>
    item && !item.noStar ? item.star : undefined;
  const itemDisplayName = (item: ItemDef): string =>
    item.noStar ? item.name : `${item.name} (${item.star}★)`;

  function openItemCard(
    itemId: string,
    inspectCtx?: { equipSlot?: EquipSlot; bagUid?: number; enchant?: EnchantLevel }
  ) {
    const item = ITEMS[itemId];
    const chest = CHESTS[itemId];
    const loot = LOOT[itemId];
    if (!item && !chest && !loot) return;

    const enchant: EnchantLevel = item ? (inspectCtx?.enchant ?? 0) : 0;
    const quality = inspectCtx?.equipSlot ? (equippedQualities[inspectCtx.equipSlot] ?? 1) : getQuality(inspectCtx?.bagUid === undefined ? undefined : bag.findByUid(inspectCtx.bagUid)?.meta);
    const title = item ? `${item.name}${enchant > 0 ? ` +${enchant}` : ""}` : chest ? chest.name : loot.name;
    const starNum = item ? itemStarNum(item) : chest ? chest.star : loot?.star;
    const supportsQuality = quality > 1 || (item && !item.isLuckyCharmFish) || (loot && !loot.isFish && (loot.isFood || loot.isBait || loot.isGoldShot || loot.isCraftMat || loot.arrowStar !== undefined));
    const subParts: string[] = supportsQuality ? [qualityName(quality)] : [];
    const qm = qualityMult(quality);
    const scaled = (n: number) => Number((n * qm).toFixed(1));
    if (starNum !== undefined) subParts.push(`${starNum}★`);
    if (item) {
      if (item.isFishingRod) {
        subParts.push("Fishing Rod", "Works from Bag");
      } else if (item.isLuckyCharmFish) {
        subParts.push("Lucky Charm Fish", "Hold in W1/W2");
      } else if (item.isWoodcuttingTool) {
        subParts.push("Woodcutting Tool", "Works from Bag");
      } else if (item.isMiningTool) {
        subParts.push("Mining Tool", "Works from Bag");
      } else {
        subParts.push(item.grade);
        subParts.push(item.category === "weapon" ? (item.twoHanded ? "2H Weapon" : "1H Weapon") : item.slot);
      }
    } else if (chest) {
      subParts.push(
        chest.kind === "pack"
          ? "Loot Bag"
          : chest.kind === "crate"
            ? "Sunken Treasure Crate"
            : "Corpse / Loot Chest"
      );
    } else if (loot) {
      subParts.push(
        loot.unlockAbility
          ? "HUD Artifact"
          : loot.isGoldShot
            ? "Combat Consumable"
            : loot.grantGrace
              ? "Sacred Grace · Stackable"
              : loot.isBait
                ? "Fishing Bait"
                : loot.isFish
                  ? loot.isPrizeFish
                    ? "Prize Trophy Fish · Sell Only"
                    : loot.instantFishBuffSec
                      ? "Consumable Buff Fish"
                      : loot.isCraftMat
                        ? "Refine-Only Material Fish"
                        : "Cookable Food Fish"
                  : loot.isFuel
                    ? "Campfire Fuel"
                    : loot.isKindling
                      ? "Kindling"
                      : loot.isFood
                        ? loot.cookable
                          ? "Raw Food"
                          : "Cooked Food"
                        : "Loot"
      );
    }

    const chips: { text: string; cls?: string }[] = [];
    if (item) {
      if (item.category === "weapon") {
        if (item.basicAttackAoe) {
          chips.push({ text: "2H · AoE Basic Attacks", cls: "pwr" });
        } else if (item.twoHanded) {
          chips.push({ text: "2H · Single-Target Shots", cls: "spd" });
        } else {
          chips.push({ text: "1H · Single-Target Atk" });
        }
      }
      const st = getEnchantedItemStats(itemId, enchant, quality);
      if (st.flatDmgBonus > 0) chips.push({ text: `+${st.flatDmgBonus} Flat DMG`, cls: "pwr" });
      if (st.hp) chips.push({ text: `+${st.hp} HP` });
      if (st.ep) chips.push({ text: `+${st.ep} EP`, cls: "ep" });
      if (st.power) chips.push({ text: `+${st.power} PWR`, cls: "pwr" });
      if (st.speed) chips.push({ text: `+${st.speed} SPD`, cls: "spd" });
      if (st.energy) chips.push({ text: `+${st.energy} ENR`, cls: "enr" });
      if (st.luck) chips.push({ text: `+${st.luck} LCK`, cls: "lck" });
      if (item.backKind === "quiver" && item.quiverCapacity) {
        const cap = item.quiverCapacity;
        const bagSlotMeta = inspectCtx?.bagUid !== undefined ? bag.findByUid(inspectCtx.bagUid)?.meta : undefined;
        const qArrows =
          inspectCtx?.equipSlot === "back" && quiverState
            ? quiverState.get().arrows
            : typeof bagSlotMeta?.quiverQty === "number"
              ? Math.min(cap, Math.max(0, Math.floor(bagSlotMeta.quiverQty)))
              : Math.round(cap * 0.45);
        const qArrowId =
          inspectCtx?.equipSlot === "back" && quiverState
            ? quiverState.get().arrowId
            : typeof bagSlotMeta?.quiverArrowId === "string" && LOOT[bagSlotMeta.quiverArrowId]
              ? bagSlotMeta.quiverArrowId
              : "ammo-arrow-0";
        const arrowQ = inspectCtx?.equipSlot === "back" && quiverState ? quiverState.get().quality : getQuality({quality:bagSlotMeta?.quiverQuality});
        const aName = `${qualityName(arrowQ)} ${LOOT[qArrowId]?.name ?? "Arrows"}`;
        chips.push({ text: `Quiver: ${qArrows}/${cap} (${aName})`, cls: "lck" });
        if (item.arrowSaveChance) {
          chips.push({ text: `${Math.round(item.arrowSaveChance * 100)}% Arrow Saver`, cls: "enr" });
        }
      } else if (item.backKind === "pack") {
        if (item.bagCapacityBonus) chips.push({ text: `+${item.bagCapacityBonus} Bag Slots`, cls: "ep" });
        if (item.gatherBonusQty) chips.push({ text: `+${item.gatherBonusQty} Gather/Chop/Mine`, cls: "enr" });
      } else if (item.backKind === "cape") {
        chips.push({ text: "Flowy 3D Back Cape", cls: "spd" });
      } else if (item.slot === "wings") {
        if (item.moveSpeedBonus) chips.push({ text: `+${item.moveSpeedBonus} Move SPD`, cls: "spd" });
        if (item.star >= 2) {
          const glowCol =
            item.wingStyle === "seraph"
              ? (item.star >= 3 ? "Celestial Gold" : "Bronze-Gold")
              : item.wingStyle === "abyss"
                ? (item.star >= 3 ? "Abyssal Crimson" : "Shadow-Violet")
                : (item.star >= 3 ? "Astral Starlight" : "Phoenix Ember");
          chips.push({ text: `Hover Flight · ${glowCol} Glow`, cls: "lck" });
        } else {
          chips.push({ text: "3D Wings · Wearable w/ Back", cls: "lck" });
        }
      }
    } else if (chest) {
      const nextParcel = bag.peekParcel(itemId);
      const qCount = bag.queuedParcelCount(itemId);
      if (nextParcel?.source) chips.push({ text: `From: ${nextParcel.source}`, cls: "lck" });
      if (qCount > 1) chips.push({ text: `${qCount} Queued`, cls: "ep" });
      chips.push({ text: "Tap in Bag to Open", cls: "enr" });
    } else if (loot) {
      if (loot.unlockAbility) chips.push({ text: "Unlocks HUD Slot", cls: "pwr" });
      if (loot.grantGrace) chips.push({ text: `+${loot.grantGrace} Grace`, cls: "pwr" });
      if (loot.isLantern) {
        const ls = getLanternState?.() ?? { owned: bag.has("loot-lantern"), radiusLvl: 0, effLvl: 0, lit: false };
        const rIdx = Math.min(LANTERN_RADIUS_TIERS.length - 1, Math.max(0, ls.radiusLvl));
        const eIdx = Math.min(LANTERN_EFF_TIERS.length - 1, Math.max(0, ls.effLvl));
        const curR = LANTERN_RADIUS_TIERS[rIdx];
        const curE = LANTERN_EFF_TIERS[eIdx];
        const curBurnSec = Math.round(LANTERN_BASE_BURN_SEC / Math.max(0.25, curR.burnMult * curE.burnMult));
        const lardPerMin = (60 / Math.max(1, curBurnSec)).toFixed(1);
        const lardHave = bag.count("loot-lard");
        const kindlingHave = bag.slots.reduce((n, s) => n + (isCampKindling(s.id) ? s.qty : 0), 0);
        const totalSec = lardHave * curBurnSec;
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        chips.push({ text: ls.lit ? `Lit · ${curR.radius}px (Lv.${rIdx + 1})` : `Unlit · ${curR.radius}px (Lv.${rIdx + 1})`, cls: "lck" });
        chips.push({ text: `Light: 1 Kindling / night (Have ${kindlingHave})`, cls: "enr" });
        chips.push({ text: `Burn: 1 Lard / ${curBurnSec}s (${lardPerMin}/min · Eff Lv.${eIdx + 1})`, cls: "pwr" });
        chips.push({
          text: lardHave > 0 ? `Fuel: ${lardHave} Lard (~${mins}m ${secs}s)` : "Fuel: 0 Lard",
          cls: lardHave > 0 ? "spd" : "pwr",
        });
      }
      if (loot.isEnchantMat) {
        chips.push({ text: "+1..+3 Gear Enchant", cls: "pwr" });
        chips.push({ text: "Tap in Bag to Imbue", cls: "lck" });
      }
      if (loot.isGoldShot) {
        chips.push({ text: "2× Attack DMG", cls: "lck" });
        chips.push({ text: "1 Shot / Hit", cls: "pwr" });
      }
      if (loot.isBait) {
        if (loot.baitPower) chips.push({ text: `${scaled(loot.baitPower)}% Bait Power`, cls: "lck" });
        if (loot.baitConsumeChance !== undefined) {
          chips.push({ text: `${Math.round(loot.baitConsumeChance * 100)}% Use/Catch`, cls: "enr" });
        }
        if (loot.baitBiteSpeedMult && loot.baitBiteSpeedMult < 1) {
          chips.push({ text: `+${Math.round((1 - loot.baitBiteSpeedMult) * 100)}% Bite Speed`, cls: "spd" });
        }
        if (loot.baitPrimeBonus) {
          chips.push({ text: `+${Math.round(loot.baitPrimeBonus * 100)}% Trophy Fish`, cls: "lck" });
        }
        if (loot.baitCrateBonus) {
          chips.push({ text: `+${Math.round(loot.baitCrateBonus * 100)}% Crate Odds`, cls: "pwr" });
        }
      }
      if (loot.isFish) {
        const st = loot.star ?? 0;
        if (loot.isPrizeFish) {
          chips.push({ text: "Sell-Only Prize Trophy", cls: "lck" });
        } else if (loot.instantFishBuffSec && loot.fishBuffId) {
          const mins = Math.round(loot.instantFishBuffSec / 60);
          chips.push({ text: `Tap in Bag · ${mins}m Buff`, cls: "lck" });
        } else if (loot.isCraftMat) {
          chips.push({ text: `Refine Only (${st + 1}× Yield)`, cls: "ep" });
        } else {
          chips.push({ text: st >= 3 ? "Cookable (2× Yield)" : st === 2 ? "Cookable (+1 on 3★)" : "Cookable at Camp", cls: "ep" });
        }
      }
      if (loot.arrowBonusDmg !== undefined) {
        chips.push({ text: `+${loot.arrowBonusDmg + arrowQualityBonus(quality)} Bow DMG`, cls: loot.isMasterwork ? "lck" : "pwr" });
      }
      if (loot.isFood) {
        const eatSec = loot.eatDurationSec ?? FOOD_EAT_DURATION_SEC;
        const hpRate =
          loot.foodRegenHpPerSec ?? (loot.healHp ? Math.round(loot.healHp / FOOD_REGEN_DURATION_SEC) : 0);
        const epRate =
          loot.foodRegenEpPerSec ?? (loot.restoreEp ? Math.round(loot.restoreEp / FOOD_REGEN_DURATION_SEC) : 0);
        chips.push({ text: `${eatSec.toFixed(1)}s Eat` });
        if (hpRate > 0) chips.push({ text: `+${scaled(hpRate)} HP/s (${FOOD_REGEN_DURATION_SEC}s)` });
        if (epRate > 0) chips.push({ text: `+${scaled(epRate)} EP/s (${FOOD_REGEN_DURATION_SEC}s)`, cls: "ep" });
        if (loot.grantsWellFed) {
          chips.push({
            text: `Well Fed (+${Math.round(WELL_FED_MAX_HP_MULT * 100)}% Max HP & Regen)`,
            cls: "lck",
          });
        }
      } else {
        if (loot.healHp) chips.push({ text: `+${scaled(loot.healHp)} HP` });
        if (loot.restoreEp) chips.push({ text: `+${scaled(loot.restoreEp)} EP`, cls: "ep" });
      }
      const fmtDur = (sec: number) => (sec >= 60 ? `${Math.round(sec / 60)}m` : `${sec}s`);
      if (loot.powerBoostSec) chips.push({ text: `+5 PWR (${fmtDur(loot.powerBoostSec)})`, cls: "pwr" });
      if (loot.speedBoostSec) chips.push({ text: `Haste (${fmtDur(loot.speedBoostSec)})`, cls: "spd" });
    }

    const ab = item?.category === "weapon" ? getWeaponAbility(itemId) : null;
    const descText = item
      ? item.isFishingRod
        ? `Works directly from Bag — no need to equip. Grants +Luck only; flimsy pole in combat (no weapon skill).${item.nextId ? ` Combine 3 matching ${item.star}★ rods to forge a ${item.star + 1}★ rod.` : ""}`
        : item.isLuckyCharmFish
          ? `Hand-held Lucky Charm fish: equip in W1 or W2 for its single-stat boost (flimsy slap in combat, no weapon skill).${item.nextId ? ` Combine 3 matching ${item.star}★ charms into a stronger ${item.star + 1}★ charm.` : " Max 3★ charm."}`
          : item.isWoodcuttingTool
          ? "Works directly from Bag to chop trees for Firewood & Scraps. Flimsy in combat with no weapon skill or stat bonuses."
          : item.isMiningTool
            ? "Works directly from Bag to mine Ore Veins. Flimsy in combat with no weapon skill or stat bonuses."
            : item.noStar
              ? "Unstarred utility gear."
              : item.nextId
                ? `Combine 3 copies of the same star, enchant and quality to forge a stronger ${item.star + 1}★ piece.`
                : "Max star tier (3★) for this grade."
      : chest
        ? chest.kind === "pack"
          ? `Tap in Bag to unpack this creature's loot. Protected from Auto-Sell.`
          : chest.kind === "crate"
            ? `Tap in Bag to crack open this sunken crate for rods, ores, gold, and rare loot. Protected from Auto-Sell.`
            : `Tap in Bag to open for rolled gear, material scraps, and gold. Protected from Auto-Sell.`
        : loot.description;

    const sellVal = getSellPrice(itemId, enchant, quality);
    const buyVal = getItemPrice(itemId);

    cardEl.innerHTML = "";
    const top = document.createElement("div");
    top.className = "inv-card-top";
    const iconBox = document.createElement("div");
    iconBox.className = `inv-card-icon${loot?.isLantern ? " lantern-slot" : loot?.isEnchantMat ? " chaos-slot" : ""}`;
    iconBox.appendChild(renderIcon(itemId));
    if (starNum !== undefined) {
      const st = document.createElement("span");
      st.className = "inv-star";
      st.style.color = STAR_COLOR[starNum];
      st.textContent = `${starNum}★`;
      iconBox.appendChild(st);
    }
    if (enchant > 0) appendEnchantBadge(iconBox, enchant);
    if (quality > 1) { iconBox.classList.add(`build-q${quality}`); iconBox.title = qualityName(quality); }
    const head = document.createElement("div");
    head.className = "inv-card-head";
    const nameEl = document.createElement("div");
    nameEl.className = `inv-card-name${loot?.isMasterwork ? " mw-name" : ""}`;
    nameEl.textContent = title;
    const subEl = document.createElement("div");
    subEl.className = "inv-card-sub";
    subEl.textContent = subParts.join(" · ");
    head.append(nameEl, subEl);
    const xBtn = document.createElement("button");
    xBtn.type = "button";
    xBtn.className = "inv-card-x";
    xBtn.textContent = "×";
    xBtn.onclick = () => {
      suppressCloseUntil = performance.now() + 220;
      closeItemCard();
    };
    top.append(iconBox, head, xBtn);
    cardEl.appendChild(top);

    if (chips.length) {
      const statsWrap = document.createElement("div");
      statsWrap.className = "inv-card-stats";
      for (const ch of chips) {
        const span = document.createElement("span");
        span.className = `inv-card-chip${ch.cls ? " " + ch.cls : ""}`;
        span.textContent = ch.text;
        statsWrap.appendChild(span);
      }
      cardEl.appendChild(statsWrap);
    }

    if (ab) {
      const skill = document.createElement("div");
      skill.className = "inv-card-skill";
      skill.textContent = `Skill: ${ab.name} (${ab.epCost} EP · ${ab.cooldown}s CD) — ${ab.description}`;
      cardEl.appendChild(skill);
    }

    const desc = document.createElement("div");
    desc.className = "inv-card-desc";
    desc.textContent = descText;
    cardEl.appendChild(desc);

    const foot = document.createElement("div");
    foot.className = "inv-card-foot";
    foot.innerHTML = `<span>Sell: <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G">${sellVal}</span><span>Value: <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G">${buyVal}</span>`;
    cardEl.appendChild(foot);

    if (
      item &&
      item.backKind === "quiver" &&
      item.quiverCapacity &&
      inspectCtx?.equipSlot === "back" &&
      quiverState &&
      canEquip &&
      quiverState.get().arrows < item.quiverCapacity &&
      bag.snapshot().arrowCount > 0
    ) {
      const qRow = document.createElement("div");
      qRow.className = "inv-card-actions";
      const qBtn = document.createElement("button");
      qBtn.type = "button";
      qBtn.className = "inv-card-enchant-btn";
      qBtn.textContent = `🏹 Load Bag Arrows (${quiverState.get().arrows}/${item.quiverCapacity})`;
      qBtn.onclick = () => {
        const res = quiverState.loadFromBag();
        if (res.loaded > 0) {
          sfx.play("equip_gear", 0.72);
          note = `Loaded +${res.loaded} ${LOOT[res.arrowId]?.name ?? "Arrows"} into Quiver`;
          onChange();
          refresh();
          openItemCard(itemId, inspectCtx);
        }
      };
      qRow.appendChild(qBtn);
      cardEl.appendChild(qRow);
    }

    const gemCount = bag.count("loot-chaos-gem");
    if (
      item &&
      !item.noStar &&
      gemCount > 0 &&
      enchant < MAX_ENCHANT_LEVEL &&
      inspectCtx?.equipSlot !== undefined
    ) {
      const actRow = document.createElement("div");
      actRow.className = "inv-card-actions";
      const eBtn = document.createElement("button");
      eBtn.type = "button";
      eBtn.className = "inv-card-enchant-btn";
      eBtn.textContent = `✨ Enchant (+${enchant} → +${enchant + 1})`;
      eBtn.onclick = () => openEnchantModal(inspectCtx.equipSlot);
      actRow.appendChild(eBtn);
      cardEl.appendChild(actRow);
    } else if (loot?.isEnchantMat && gemCount > 0) {
      const actRow = document.createElement("div");
      actRow.className = "inv-card-actions";
      const eBtn = document.createElement("button");
      eBtn.type = "button";
      eBtn.className = "inv-card-enchant-btn";
      eBtn.textContent = `✨ Enchant Equipped Gear (×${gemCount})`;
      eBtn.onclick = () => openEnchantModal();
      actRow.appendChild(eBtn);
      cardEl.appendChild(actRow);
    }

    cardWrap.hidden = false;
    syncModalFront();
    sfx.play("ui_click", 0.7);
  }

  /** Attach tap-and-hold (300ms) info card + normal tap onto non-draggable slots (equipped/shop). */
  function attachHoldOrTap(
    el: HTMLElement,
    itemId: string,
    onTap: () => void,
    inspectCtx?: { equipSlot?: EquipSlot; enchant?: EnchantLevel }
  ) {
    el.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let held = false;
      let moved = false;
      const timer = window.setTimeout(() => {
        held = true;
        suppressCloseUntil = performance.now() + 300;
        openItemCard(itemId, inspectCtx);
      }, 300);

      const cleanup = () => {
        window.clearTimeout(timer);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
      };
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 7) {
          moved = true;
          window.clearTimeout(timer);
        }
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        cleanup();
        if (!held && !moved) onTap();
      };
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        cleanup();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    });
  }

  let shopAnimToken = 0;

  function getShopTravel(): number {
    // Full height of the 5x5 bag grid area so the shop slides smoothly down from above to cover only the bag.
    return Math.max(120, bagStage.clientHeight || gridEl.clientHeight || 234);
  }

  function syncSellBarShopState(open: boolean) {
    shopOpenBtn.textContent = open ? "▼" : "▲";
    shopOpenBtn.setAttribute("aria-label", open ? "Close shop" : "Open shop");
    if (activeDragUid === null) {
      sellLeft.textContent = "SELL AREA";
      sellRight.textContent = open ? "TAP OR DRAG DOWN TO CLOSE" : "TAP OR DRAG UP FOR SHOP";
    }
  }

  function applyShopOffset(offset: number, travel: number) {
    // offset: +travel (closed below bag) -> 0 (open covering bag)
    const clamped = Math.max(0, Math.min(travel, offset));
    shopDrawer.style.transform = `translateY(${clamped}px)`;
    const openHalf = clamped < travel * 0.5;
    shopCloseBtn.textContent = openHalf ? "▼" : "▲";
    shopOpenBtn.textContent = openHalf ? "▼" : "▲";
  }

  function setShopOpen(open: boolean, animate = false) {
    if (open && !canTrade) return;
    const token = ++shopAnimToken;
    shopOpen = open;
    // Keep Mark Sell bar in-flow (dimmed only, never hidden) and never resize bag grid so Shop stays rock-steady with zero jitter.
    markBarEl.classList.toggle("shop-dim", open);
    syncSellBarShopState(open);
    if (open) {
      stopBagVfxLoop();
      renderShop();
      const wasHidden = shopDrawer.hidden;
      shopDrawer.hidden = false;
      const travel = getShopTravel();
      if (animate) {
        if (wasHidden) {
          shopDrawer.classList.remove("animating");
          applyShopOffset(travel, travel);
          void shopDrawer.offsetHeight;
        }
        shopDrawer.classList.add("animating");
        applyShopOffset(0, travel);
        const done = () => {
          if (token !== shopAnimToken) return;
          shopDrawer.classList.remove("animating");
        };
        shopDrawer.addEventListener("transitionend", done, { once: true });
        window.setTimeout(done, 260);
      } else {
        shopDrawer.classList.remove("animating");
        applyShopOffset(0, travel);
      }
      return;
    }

    if (!animate || shopDrawer.hidden) {
      shopDrawer.classList.remove("animating");
      shopDrawer.style.transform = "";
      shopDrawer.hidden = true;
      shopCloseBtn.textContent = "▼";
      if (!root.hidden) rebuildBagVfxCache();
      return;
    }

    const travel = getShopTravel();
    shopDrawer.classList.add("animating");
    applyShopOffset(travel, travel);
    if (!root.hidden) rebuildBagVfxCache();
    const finishClose = () => {
      if (token !== shopAnimToken) return;
      shopDrawer.classList.remove("animating");
      shopDrawer.style.transform = "";
      shopDrawer.hidden = true;
      shopCloseBtn.textContent = "▼";
    };
    shopDrawer.addEventListener("transitionend", finishClose, { once: true });
    window.setTimeout(finishClose, 260);
  }

  // Interactive 1:1 pointer-tracked Shop drawer drag & tap-toggle:
  // - Sell bar / handle ("toggle"): tap toggles UP/DOWN; drag UP when closed to open, drag DOWN when open to close.
  // - Shop handle / header ("close"): drag DOWN (or tap handle) to close.
  function attachShopDrag(el: HTMLElement, mode: "toggle" | "close", tapToggles: boolean) {
    el.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (el === sellBar && (e.target as HTMLElement)?.closest("[data-shop-open]")) return;
      e.preventDefault();
      const pointerId = e.pointerId;
      try {
        el.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }

      const effMode: "open" | "close" = mode === "toggle" ? (shopOpen ? "close" : "open") : "close";
      const startY = e.clientY;
      let lastY = startY;
      let lastT = performance.now();
      let velocity = 0;
      let dragging = false;
      let travel = 0;
      let currentOffset = 0;

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const dy = ev.clientY - startY;
        const started = effMode === "open" ? dy < -3 : dy > 3;
        if (!dragging && started) {
          dragging = true;
          ++shopAnimToken;
          if (effMode === "open") {
            renderShop();
            shopDrawer.hidden = false;
          }
          shopDrawer.classList.remove("animating");
          travel = getShopTravel();
        }
        if (!dragging) return;
        const now = performance.now();
        const dt = Math.max(1, now - lastT);
        velocity = (ev.clientY - lastY) / dt;
        lastY = ev.clientY;
        lastT = now;

        const baseOffset = effMode === "open" ? travel : 0;
        currentOffset = Math.max(0, Math.min(travel, baseOffset + dy));
        applyShopOffset(currentOffset, travel);
      };

      const finish = (cancelled: boolean) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        try {
          if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
        } catch {
          // Ignore release failures
        }
        if (dragging) {
          suppressCloseUntil = performance.now() + 250;
          if (cancelled) {
            setShopOpen(effMode === "close", true);
            return;
          }
          let shouldOpen: boolean;
          if (velocity < -0.35) shouldOpen = true;
          else if (velocity > 0.35) shouldOpen = false;
          else if (effMode === "open") shouldOpen = currentOffset < travel * 0.72;
          else shouldOpen = currentOffset < travel * 0.28;
          setShopOpen(shouldOpen, true);
        } else if (!cancelled && tapToggles) {
          suppressCloseUntil = performance.now() + 180;
          setShopOpen(effMode === "open", true);
        }
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(false);
      };
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(true);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    });
  }

  attachShopDrag(shopOpenBtn, "toggle", true);
  attachShopDrag(sellBar, "toggle", true);
  attachShopDrag(shopCloseBtn, "close", true);
  attachShopDrag(shopHead, "close", false);

  function isSlotProtectedFromMark(itemId: string, meta?: Record<string, unknown>): boolean {
    if (ITEMS[itemId] && getSlotEnchant(meta) > 0) return true;
    return isProtectedFromAutoSell(itemId, getDiscoveryCtx?.()?.unlocked);
  }

  function pruneMarkedForSale(): { units: number; totalGold: number; slots: number } {
    let units = 0;
    let totalGold = 0;
    let slots = 0;
    for (const uid of Array.from(markedForSaleUids)) {
      const slot = bag.findByUid(uid);
      if (!slot || slot.qty <= 0 || isSlotProtectedFromMark(slot.id, slot.meta)) {
        markedForSaleUids.delete(uid);
        continue;
      }
      slots++;
      units += slot.qty;
      totalGold += getSellPrice(slot.id, getSlotEnchant(slot.meta), getQuality(slot.meta)) * slot.qty;
    }
    return { units, totalGold, slots };
  }

  function decorateSlotMarkVisual(slotBtn: HTMLElement, marked: boolean) {
    slotBtn.classList.toggle("marked-sell", marked);
    const existing = slotBtn.querySelector<HTMLElement>(".inv-sell-badge");
    if (existing) {
      existing.hidden = !marked;
    } else if (marked) {
      const badge = document.createElement("span");
      badge.className = "inv-sell-badge";
      badge.innerHTML = `<img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="">SELL`;
      slotBtn.appendChild(badge);
    }
  }

  function syncMarkBarUI() {
    syncMarkBarHost();
    const summary = pruneMarkedForSale();
    markBarEl.classList.toggle("shop-dim", shopOpen);
    markToggleBtn.classList.toggle("active", markSellMode);
    markToggleBtn.setAttribute("aria-pressed", markSellMode ? "true" : "false");
    markLblEl.textContent = markSellMode ? "Done" : "Mark Sell";
    gridEl.classList.toggle("mark-mode", markSellMode);

    if (summary.slots > 0) {
      markInfoEl.textContent = `${summary.units} marked · +${summary.totalGold}G`;
      markInfoEl.classList.add("has-marks");
      markActBtn.hidden = false;
      if (canTrade) {
        markActBtn.textContent = `Sell +${summary.totalGold}G`;
        markActBtn.classList.add("sell-now");
      } else {
        markActBtn.textContent = "Clear";
        markActBtn.classList.remove("sell-now");
      }
    } else {
      markInfoEl.textContent = markSellMode ? "Tap or drag slots to tag" : "Auto-sells at Trader";
      markInfoEl.classList.remove("has-marks");
      markActBtn.hidden = true;
      markActBtn.classList.remove("sell-now");
    }
  }

  function executeBatchSellMarked(): boolean {
    const summary = pruneMarkedForSale();
    if (summary.slots <= 0) return false;
    let unitsSold = 0;
    let earnedGold = 0;
    for (const uid of Array.from(markedForSaleUids)) {
      const slot = bag.findByUid(uid);
      markedForSaleUids.delete(uid);
      if (!slot || slot.qty <= 0 || isSlotProtectedFromMark(slot.id, slot.meta)) continue;
      const unitPrice = getSellPrice(slot.id, getSlotEnchant(slot.meta), getQuality(slot.meta));
      const removed = bag.removeByUid(uid);
      if (removed > 0) {
        unitsSold += removed;
        earnedGold += removed * unitPrice;
      }
    }
    if (unitsSold <= 0) return false;
    applyGoldDelta(earnedGold);
    note = STRINGS.camp.autoSold(unitsSold, earnedGold);
    onAutoSell?.(unitsSold, earnedGold);
    onChange();
    if (!root.hidden) refresh();
    return true;
  }

  markToggleBtn.onclick = () => {
    markSellMode = !markSellMode;
    sfx.play("ui_click", 0.65);
    refresh();
  };

  markActBtn.onclick = () => {
    if (canTrade) {
      markSellMode = false;
      executeBatchSellMarked();
    } else {
      markedForSaleUids.clear();
      sfx.play("ui_click", 0.55);
      refresh();
    }
  };

  // Capture-phase tap & drag-paint handler across Bag slots when Mark Sell mode is active.
  gridEl.addEventListener(
    "pointerdown",
    e => {
      if (!markSellMode) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const firstBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-slot-uid]");
      if (!firstBtn) return;
      e.stopPropagation();
      e.preventDefault();

      const pointerId = e.pointerId;
      try {
        gridEl.setPointerCapture(pointerId);
      } catch {
        // Ignore synthetic capture failures
      }
      const visitedUids = new Set<number>();
      let paintMark: boolean | null = null;

      const visitSlotEl = (slotEl: HTMLElement | null, isInitialTap: boolean) => {
        if (!slotEl || !gridEl.contains(slotEl)) return;
        const uid = Number(slotEl.dataset.slotUid);
        if (!Number.isFinite(uid) || visitedUids.has(uid)) return;
        visitedUids.add(uid);
        const slot = bag.findByUid(uid);
        if (!slot || slot.qty <= 0) return;
        if (isSlotProtectedFromMark(slot.id, slot.meta)) {
          if (isInitialTap) {
            sfx.play("ui_click", 0.45);
            onBlockedAction?.(STRINGS.camp.protectedFromSell);
          }
          return;
        }
        if (paintMark === null) {
          paintMark = !markedForSaleUids.has(uid);
        }
        const changed = paintMark ? !markedForSaleUids.has(uid) : markedForSaleUids.has(uid);
        if (paintMark) markedForSaleUids.add(uid);
        else markedForSaleUids.delete(uid);
        if (changed) {
          decorateSlotMarkVisual(slotEl, paintMark);
          syncMarkBarUI();
          sfx.play("ui_click", 0.5);
        }
      };

      visitSlotEl(firstBtn, true);

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        ev.preventDefault();
        const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-slot-uid]") ?? null;
        visitSlotEl(hit, false);
      };
      const finish = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        try {
          if (gridEl.hasPointerCapture(pointerId)) gridEl.releasePointerCapture(pointerId);
        } catch {
          // Ignore release failures
        }
        suppressCloseUntil = performance.now() + 240;
      };
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    },
    true
  );

  for (const tabBtn of bagTabs) {
    tabBtn.onclick = () => {
      const next = tabBtn.dataset.bagTab as BagTab;
      if (next === activeBagTab) return;
      activeBagTab = next;
      sfx.play("ui_click", 0.55);
      gridEl.scrollTop = 0;
      refresh();
    };
  }

  for (const tabBtn of shopTabs) {
    tabBtn.onclick = () => {
      activeTab = tabBtn.dataset.tab as ShopViewTab;
      shopTabs.forEach(t => t.classList.toggle("active", t === tabBtn));
      sfx.play("ui_click", 0.55);
      renderShop();
    };
  }

  shopRefreshBtn.onclick = () => {
    if (activeTab === "flask") return;
    if (gold < REFRESH_COST) {
      shopNote = `Need ${REFRESH_COST}G to refresh.`;
      shopNoteEl.textContent = shopNote;
      return;
    }
    applyGoldDelta(-REFRESH_COST);
    stock[activeTab] = rollShopStock(activeTab, 9, getDiscoveryCtx?.());
    shopNote = `Refreshed ${activeTab.toUpperCase()} shop (-${REFRESH_COST}G).`;
    renderShop();
  };

  function renderFlaskShop() {
    shopGrid.classList.add("flask-view");
    shopRefreshBtn.hidden = true;
    const fs = getFlaskState?.() ?? { unlocked: false, potencyLvl: 0, costLvl: 0 };
    const ls = getLanternState?.() ?? { owned: bag.has("loot-lantern"), radiusLvl: 0, effLvl: 0, lit: false };
    const pIdx = Math.min(FLASK_POTENCY_TIERS.length - 1, Math.max(0, fs.potencyLvl));
    const cIdx = Math.min(FLASK_COST_TIERS.length - 1, Math.max(0, fs.costLvl));
    const curP = FLASK_POTENCY_TIERS[pIdx];
    const nextP = FLASK_POTENCY_TIERS[pIdx + 1];
    const curC = FLASK_COST_TIERS[cIdx];
    const nextC = FLASK_COST_TIERS[cIdx + 1];
    const rIdx = Math.min(LANTERN_RADIUS_TIERS.length - 1, Math.max(0, ls.radiusLvl));
    const eIdx = Math.min(LANTERN_EFF_TIERS.length - 1, Math.max(0, ls.effLvl));
    const curR = LANTERN_RADIUS_TIERS[rIdx];
    const nextR = LANTERN_RADIUS_TIERS[rIdx + 1];
    const curE = LANTERN_EFF_TIERS[eIdx];
    const nextE = LANTERN_EFF_TIERS[eIdx + 1];
    const curBurnSec = Math.round(LANTERN_BASE_BURN_SEC / Math.max(0.25, curR.burnMult * curE.burnMult));

    if (!fs.unlocked && !ls.owned) {
      shopNoteEl.textContent = "Unlock Golden Flask or buy Improvised Lantern (60G in MISC).";
    } else {
      shopNoteEl.textContent = shopNote;
    }

    const makeUpgradeCard = (opts: {
      icon: string;
      icoClass?: string;
      unlocked: boolean;
      title: string;
      detail: string;
      cost: number | null;
      maxLabel: string;
      onBuy: () => boolean;
      successMsg: string;
    }) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "flask-upg-card";
      const canBuy = opts.unlocked && opts.cost !== null && gold >= opts.cost;
      card.disabled = !canBuy;
      const buyHtml = !opts.unlocked
        ? "LOCKED"
        : opts.cost === null
          ? opts.maxLabel
          : `<img class="inv-coin" data-coin src="${COIN_FRAMES[Math.min(8, coinTick)]}" alt="G"><span>${opts.cost}</span>`;
      card.innerHTML = `
        <div class="flask-upg-ico${opts.icoClass ? ` ${opts.icoClass}` : ""}"><img src="${opts.icon}" alt=""></div>
        <div class="flask-upg-mid">
          <b>${opts.title}</b>
          <small>${opts.detail}</small>
        </div>
        <div class="flask-upg-buy">${buyHtml}</div>
      `;
      card.onclick = () => {
        if (!opts.unlocked || opts.cost === null) return;
        if (gold < opts.cost) {
          shopNote = `Not enough gold (need ${opts.cost}G).`;
          shopNoteEl.textContent = shopNote;
          return;
        }
        if (!opts.onBuy()) return;
        applyGoldDelta(-opts.cost);
        sfx.play("combine_upgrade");
        shopNote = opts.successMsg;
        onChange();
        renderShop();
      };
      return card;
    };

    const potencyCard = makeUpgradeCard({
      icon: "./hud/golden-potion.png",
      unlocked: fs.unlocked,
      title: `Flask Restore · Lv.${pIdx + 1}/${FLASK_POTENCY_TIERS.length}`,
      detail: nextP
        ? `+${curP.hp} HP / +${curP.ep} EP → +${nextP.hp} HP / +${nextP.ep} EP`
        : `MAX · Restores +${curP.hp} HP & +${curP.ep} EP`,
      cost: curP.upgradeCost,
      maxLabel: "MAX",
      onBuy: () => Boolean(onBuyFlaskUpgrade?.("potency")),
      successMsg: `Upgraded Flask Potency (-${curP.upgradeCost}G)!`,
    });

    const costCard = makeUpgradeCard({
      icon: "./hud/golden-potion.png",
      unlocked: fs.unlocked,
      title: `Flask Sip Cost · Lv.${cIdx + 1}/${FLASK_COST_TIERS.length}`,
      detail: nextC
        ? `${curC.sipCost}G → ${nextC.sipCost}G / sip (min ${GOLDEN_POTION_MIN_COST}G)`
        : `MIN FLOOR · ${curC.sipCost}G / sip`,
      cost: curC.upgradeCost,
      maxLabel: `MIN ${GOLDEN_POTION_MIN_COST}G`,
      onBuy: () => Boolean(onBuyFlaskUpgrade?.("cost")),
      successMsg: `Reduced Flask Sip Cost (-${curC.upgradeCost}G)!`,
    });

    const lanternRadCard = makeUpgradeCard({
      icon: "./equipment/icons/loot-lantern.png",
      icoClass: "lantern-slot",
      unlocked: ls.owned,
      title: `Lantern Radius · Lv.${rIdx + 1}/${LANTERN_RADIUS_TIERS.length}`,
      detail: nextR
        ? `${curR.radius}→${nextR.radius}px sphere (burns more Lard · ${curBurnSec}s/Lard)`
        : `MAX · ${curR.radius}px sphere (${curBurnSec}s/Lard)`,
      cost: curR.upgradeCost,
      maxLabel: "MAX",
      onBuy: () => Boolean(onBuyLanternUpgrade?.("radius")),
      successMsg: `Expanded Lantern Radius (-${curR.upgradeCost}G)!`,
    });

    const lanternEffCard = makeUpgradeCard({
      icon: "./equipment/icons/loot-lard.png",
      unlocked: ls.owned,
      title: `Lantern Fuel Eff. · Lv.${eIdx + 1}/${LANTERN_EFF_TIERS.length}`,
      detail: nextE
        ? `${Math.round(curE.burnMult * 100)}%→${Math.round(nextE.burnMult * 100)}% Lard burn (${curBurnSec}s/Lard)`
        : `MAX · ${Math.round(curE.burnMult * 100)}% Lard burn (${curBurnSec}s/Lard)`,
      cost: curE.upgradeCost,
      maxLabel: "MAX",
      onBuy: () => Boolean(onBuyLanternUpgrade?.("eff")),
      successMsg: `Improved Lantern Fuel Efficiency (-${curE.upgradeCost}G)!`,
    });

    shopGrid.replaceChildren(potencyCard, costCard, lanternRadCard, lanternEffCard);
  }

  function renderShop() {
    if (activeTab === "flask") {
      renderFlaskShop();
      return;
    }
    shopGrid.classList.remove("flask-view");
    shopRefreshBtn.hidden = false;
    shopNoteEl.textContent = shopNote;
    const offers = stock[activeTab];
    const visibleCount = mount.classList.contains("landscape") ? 9 : 6;
    const cards: HTMLButtonElement[] = [];
    offers.slice(0, visibleCount).forEach((id, idx) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "shop-card";
      const art = document.createElement("div");
      art.className = "shop-card-art";
      const priceBar = document.createElement("div");
      priceBar.className = "shop-price";

      if (!id) {
        card.disabled = true;
        art.textContent = "SOLD";
        priceBar.textContent = "—";
      } else {
        const price = getItemPrice(id);
        const item = ITEMS[id];
        const chest = CHESTS[id];
        const loot = LOOT[id];
        const buyQty = loot?.shopBuyQty ?? 1;
        const totalPrice = price * buyQty;
        card.title = item
          ? `${itemDisplayName(item)} ${formatStats(id)} — ${totalPrice}G`
          : chest
            ? `${chest.name} (${chest.star}★) — ${totalPrice}G`
            : `${loot.name}${buyQty > 1 ? ` ×${buyQty}` : ""} (${loot.description}) — ${totalPrice}G`;
        art.appendChild(renderIcon(id));
        if (loot?.isLantern) {
          art.classList.add("lantern-slot");
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag lantern";
          tag.textContent = "LIGHT";
          art.appendChild(tag);
        } else if (loot?.isGoldShot) {
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag gshot";
          tag.textContent = "2×";
          art.appendChild(tag);
        } else if (loot?.unlockAbility) {
          card.classList.add("relic-card");
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag relic";
          tag.textContent = "RELIC";
          art.appendChild(tag);
        } else if (loot?.grantGrace) {
          card.classList.add("grace-card");
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag grace";
          tag.textContent = "GRACE";
          art.appendChild(tag);
        }
        if (buyQty > 1) {
          const qty = document.createElement("span");
          qty.className = "inv-qty";
          qty.textContent = `×${buyQty}`;
          art.appendChild(qty);
        }
        const starVal = item ? itemStarNum(item) : chest ? chest.star : loot?.star;
        if (starVal !== undefined) {
          const star = document.createElement("span");
          star.className = "inv-star";
          star.style.color = STAR_COLOR[starVal];
          star.textContent = `${starVal}★`;
          art.appendChild(star);
        }
        priceBar.innerHTML = `<img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><span>${totalPrice}</span>`;
        attachHoldOrTap(card, id, () => {
          if (!bag.canAdd(id, buyQty)) {
            shopNote = "Bag is full. Sell or combine items first.";
            shopNoteEl.textContent = shopNote;
            return;
          }
          if (gold < totalPrice) {
            shopNote = `Not enough gold (need ${totalPrice}G).`;
            shopNoteEl.textContent = shopNote;
            return;
          }
          applyGoldDelta(-totalPrice);
          sfx.play("coin_pickup");
          bag.add(id, buyQty);
          offers[idx] = null;
          const label = item
            ? itemDisplayName(item)
            : chest
              ? chest.name
              : `${loot.name}${buyQty > 1 ? ` ×${buyQty}` : ""}`;
          shopNote = `Bought ${label} for ${totalPrice}G.`;
          note = shopNote;
          onChange();
          refresh();
          renderShop();
        });
      }
      card.append(art, priceBar);
      cards.push(card);
    });
    shopGrid.replaceChildren(...cards);
  }

  function matchesBagTab(id: string, tab: BagTab): boolean {
    if (tab === "all") return true;
    const item = ITEMS[id];
    if (tab === "armor") return item?.category === "armor";
    if (tab === "weapons") return item?.category === "weapon" || isArrow(id);
    return !item || Boolean(item.isLuckyCharmFish);
  }

  let activeDragUid: number | null = null;
  let cachedFilteredEntries: BagSlot[] = [];
  let cachedMatchBagUidSet = new Set<number>();
  let cachedTotalCells = 15;
  let cachedTotalRows = 3;
  let cachedSlotSz = 50;
  let gridGap = 3;
  let cachedGridInnerW = 280;
  let cachedColStride = 53;
  let layoutDirty = true;
  let lastWindowFirstRow = -1;
  let lastWindowRows = -1;

  interface SlotCellView {
    btn: HTMLButtonElement;
    icoImg: HTMLImageElement;
    protoCanvas: HTMLCanvasElement | null;
    starEl: HTMLSpanElement;
    qtyEl: HTMLSpanElement;
    tagEl: HTMLSpanElement;
    valEl: HTMLSpanElement;
    enchEl: HTMLSpanElement;
    sellEl: HTMLSpanElement;
    chestId: string;
    curSrc: string;
    slotUid: number;
    itemId: string;
    hidden: boolean;
  }
  const slotPool: SlotCellView[] = [];

  function createPooledSlotCell(): SlotCellView {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inv-slot";

    const icoImg = document.createElement("img");
    icoImg.draggable = false;
    icoImg.alt = "";
    icoImg.hidden = true;

    const tagEl = document.createElement("span");
    tagEl.className = "inv-cons-tag";
    tagEl.hidden = true;

    const valEl = document.createElement("span");
    valEl.className = "inv-val-tag";
    valEl.hidden = true;

    const starEl = document.createElement("span");
    starEl.className = "inv-star";
    starEl.hidden = true;

    const qtyEl = document.createElement("span");
    qtyEl.className = "inv-qty";
    qtyEl.hidden = true;

    const enchEl = document.createElement("span");
    enchEl.className = "inv-ench-badge";
    enchEl.hidden = true;

    const sellEl = document.createElement("span");
    sellEl.className = "inv-sell-badge";
    sellEl.innerHTML = `<img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="">SELL`;
    sellEl.hidden = true;

    btn.append(sellEl, valEl, tagEl, icoImg, starEl, qtyEl, enchEl);
    gridWindowEl.appendChild(btn);

    const cell: SlotCellView = {
      btn,
      icoImg,
      protoCanvas: null,
      starEl,
      qtyEl,
      tagEl,
      valEl,
      enchEl,
      sellEl,
      chestId: "",
      curSrc: "",
      slotUid: -1,
      itemId: "",
      hidden: false,
    };

    icoImg.onerror = () => {
      const it = cell.itemId ? ITEMS[cell.itemId] : undefined;
      if (!it) return;
      icoImg.hidden = true;
      if (!cell.protoCanvas) {
        const c = document.createElement("canvas");
        c.width = 32;
        c.height = 32;
        cell.protoCanvas = c;
        btn.insertBefore(c, starEl);
      }
      cell.protoCanvas.hidden = false;
      drawPrototypeIcon(cell.protoCanvas.getContext("2d")!, it);
    };
    return cell;
  }

  function ensureSlotPool(needed: number) {
    while (slotPool.length < needed) {
      slotPool.push(createPooledSlotCell());
    }
  }

  function handleBagSlotTap(slotUid: number, itemId: string) {
    const live = bag.findByUid(slotUid);
    if (!live || live.id !== itemId || live.qty <= 0) return;

    if (isChest(itemId)) {
      const chest = CHESTS[itemId];
      const queued = bag.dequeueParcel(itemId);
      if (bag.removeByUid(slotUid, 1) <= 0) return;
      sfx.play("chest_open");
      const reward = queued ?? openChest(itemId, getDiscoveryCtx?.());
      const groupedCounts = new Map<string, number>();
      for (const rId of reward.items) {
        groupedCounts.set(rId, (groupedCounts.get(rId) ?? 0) + 1);
      }
      const gained: string[] = [];
      const addedItems: { id: string; qty: number }[] = [];
      let spilledCount = 0;
      const spillToGround = (idOut: string, countOut: number, metaOut?: Record<string, unknown>) => {
        if (onOverflowDrop) onOverflowDrop(idOut, countOut, metaOut);
        else onDropItem?.(idOut, countOut, undefined, metaOut);
      };
      for (const [rId, count] of groupedCounts) {
        const { added, spilled } = bag.addOrSpill(rId, count, spillToGround);
        if (added > 0) addedItems.push({ id: rId, qty: added });
        spilledCount += spilled;
        const it = ITEMS[rId];
        const lt = LOOT[rId];
        const ch = CHESTS[rId];
        const baseName = it ? itemDisplayName(it) : lt ? lt.name : ch ? ch.name : rId;
        const name = count > 1 ? `${baseName} ×${count}` : baseName;
        gained.push(spilled > 0 ? `${name} (ground)` : name);
      }
      if (reward.gold > 0) {
        applyGoldDelta(reward.gold);
        gained.push(`+${reward.gold}G`);
      }
      note = gained.length
        ? `Opened ${chest.name}: ${gained.join(", ")}`
        : `Opened ${chest.name}: empty!`;
      onOpenContainer?.({
        containerId: itemId,
        items: addedItems,
        gold: reward.gold,
        spilled: spilledCount,
        source: queued?.source,
      });
      if (spilledCount > 0) {
        onBlockedAction?.(`Bag Full · +${spilledCount} Ground`);
      }
      onChange();
      refresh();
      return;
    }

    if (isLoot(itemId)) {
      const loot = LOOT[itemId];
      if (loot.isEnchantMat) {
        openEnchantModal();
        return;
      }
      const canConsume = Boolean(
        loot.unlockAbility || loot.grantGrace || loot.isLantern || loot.isFood || loot.isDrink || loot.healHp || loot.restoreEp || loot.speedBoostSec || loot.powerBoostSec || loot.instantFishBuffSec
      );
      if (!canConsume) {
        note = canTrade
          ? `${loot.name}: drag to Sell Area for ${loot.sellPrice}G${live.qty > 1 ? ` each` : ""}.`
          : `${loot.name}: sell to Goblin Trader (+${loot.sellPrice}G${live.qty > 1 ? ` each` : ""}).`;
        return;
      }
      const res = onConsume ? onConsume(itemId, slotUid) : `Used ${loot.name} (${loot.description})`;
      const consumed = typeof res === "string" ? true : res.consumed;
      note = typeof res === "string" ? res : res.message;
      if (consumed) bag.removeByUid(slotUid, 1);
      onChange();
      refresh();
      return;
    }

    const item = ITEMS[itemId];
    if (!item) return;
    const incomingEnch = getSlotEnchant(live.meta);
    const incomingQuality = getQuality(live.meta);
    if (cachedMatchBagUidSet.has(slotUid) && triggerCombine(itemId, slotUid, incomingEnch, incomingQuality)) return;
    if (!canEquip) {
      sfx.play("ui_click", 0.55);
      note = STRINGS.camp.equipAtCamp;
      onBlockedAction?.(STRINGS.camp.equipAtCamp);
      return;
    }
    const incomingMeta = live.meta ? { ...live.meta } : undefined;
    let targetSlot: EquipSlot = item.slot;
    const mainIsTwoHanded = Boolean(equipped.weapon1 && ITEMS[equipped.weapon1]?.twoHanded);
    if (item.slot === "weapon1" && !item.twoHanded && !mainIsTwoHanded && equipped.weapon1 && !equipped.weapon2) {
      targetSlot = "weapon2";
    }
    const prev = equipped[targetSlot];
    const prevEnch: EnchantLevel = equippedEnchants[targetSlot] ?? 0;
    const prevOutMeta = prev ? buildEquippedOutMeta(prev, prevEnch, equippedQualities[targetSlot] ?? 1) : undefined;
    equipped[targetSlot] = itemId;
    if (incomingEnch > 0) equippedEnchants[targetSlot] = incomingEnch;
    else delete equippedEnchants[targetSlot];
    if (incomingQuality > 1) equippedQualities[targetSlot] = incomingQuality; else delete equippedQualities[targetSlot];

    if (prev) bag.replaceByUid(slotUid, prev, prevOutMeta);
    else bag.removeByUid(slotUid, 1);
    if (targetSlot === "back") {
      applyIncomingBackMeta(itemId, incomingMeta);
      syncPackBagCapacity(prev, itemId);
    }
    if (item.twoHanded && equipped.weapon2) {
      const offhandId = equipped.weapon2;
      const offhandEnch: EnchantLevel = equippedEnchants.weapon2 ?? 0;
      const offhandQuality = equippedQualities.weapon2 ?? 1;
      delete equipped.weapon2;
      delete equippedEnchants.weapon2;
      delete equippedQualities.weapon2;
      const { spilled } = bag.addOrSpill(
        offhandId,
        1,
        (idOut, cntOut, metaOut) => {
          if (onOverflowDrop) onOverflowDrop(idOut, cntOut, metaOut);
          else onDropItem?.(idOut, cntOut, undefined, metaOut);
        },
        withQuality(withEnchantMeta(undefined, offhandEnch), offhandQuality)
      );
      if (spilled > 0) {
        const offName = ITEMS[offhandId]?.name ?? offhandId;
        onBlockedAction?.(`Bag Full · ${offName} Dropped`);
      }
    }
    sfx.play("equip_gear");
    note = `Equipped ${itemDisplayName(item)}${incomingEnch > 0 ? ` +${incomingEnch}` : ""} · ${formatStats(itemId, incomingEnch, incomingQuality)}`;
    onChange();
    refresh();
  }

  // Single delegated pointer handler across the virtualized bag window (zero per-slot listener churn on refresh/scroll).
  gridWindowEl.addEventListener("pointerdown", e => {
    if (markSellMode) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-slot-uid]");
    if (!btn) return;
    const slotUid = Number(btn.dataset.slotUid);
    const itemId = btn.dataset.itemId;
    if (!Number.isFinite(slotUid) || !itemId) return;

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const startScrollTop = gridEl.scrollTop;
    let dragging = false;
    let scrolling = false;
    let held = false;
    let ghost: HTMLDivElement | null = null;
    let ghostQtyEl: HTMLSpanElement | null = null;
    let ghostTag: HTMLSpanElement | null = null;
    let cachedSellRect: DOMRect | null = null;
    let cachedStackRect: DOMRect | null = null;

    const initSlot = bag.findByUid(slotUid);
    const slotEnchant = getSlotEnchant(initSlot?.meta);
    const sellVal = getSellPrice(itemId, slotEnchant, getQuality(initSlot?.meta));
    const liveQty = () => {
      const s = bag.findByUid(slotUid);
      return s && s.id === itemId ? s.qty : 0;
    };
    const holdTimer = window.setTimeout(() => {
      if (dragging || scrolling) return;
      if (Math.abs(gridEl.scrollTop - startScrollTop) > 3) return;
      if (liveQty() <= 0) return;
      held = true;
      suppressCloseUntil = performance.now() + 300;
      const curSlot = bag.findByUid(slotUid);
      openItemCard(itemId, { bagUid: slotUid, enchant: getSlotEnchant(curSlot?.meta) });
    }, 300);

    const isOverSell = (cx: number, cy: number) => {
      if (!canTrade || !cachedSellRect) return false;
      return cx >= cachedSellRect.left && cx <= cachedSellRect.right && cy >= cachedSellRect.top - 24 && cy <= cachedSellRect.bottom + 12;
    };
    const isOutsideInv = (cx: number, cy: number) => {
      if (!cachedStackRect) return false;
      if (document.elementFromPoint(cx, cy)?.closest(".inv-left-stack")) return false;
      return cx < cachedStackRect.left - 10 || cx > cachedStackRect.right + 10 || cy < cachedStackRect.top - 10 || cy > cachedStackRect.bottom + 10;
    };

    const positionGhost = (ev: PointerEvent) => {
      if (!ghost) return;
      const qtyNow = liveQty();
      if (qtyNow <= 0) {
        cleanup();
        return;
      }
      const totalSellVal = sellVal * qtyNow;
      if (ghostQtyEl) {
        ghostQtyEl.textContent = qtyNow > 1 ? `×${qtyNow}` : "";
        ghostQtyEl.hidden = qtyNow <= 1;
      }
      const lift = ev.pointerType === "touch" ? 14 : 0;
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY - lift}px`;
      const overSell = isOverSell(ev.clientX, ev.clientY);
      const outside = !overSell && isOutsideInv(ev.clientX, ev.clientY);
      ghost.classList.toggle("hot", overSell);
      ghost.classList.toggle("drop-hot", outside);
      sellBar.classList.toggle("hot", overSell);
      if (ghostTag) {
        if (overSell) {
          ghostTag.textContent = `+${totalSellVal}G`;
          ghostTag.hidden = false;
        } else if (outside) {
          ghostTag.textContent = qtyNow > 1 ? `DROP ×${qtyNow}` : "DROP";
          ghostTag.hidden = false;
        } else {
          ghostTag.hidden = true;
        }
      }
      if (canTrade) {
        sellLeft.textContent =
          qtyNow > 1 ? `DROP TO SELL ×${qtyNow} (+${totalSellVal}G)` : `DROP TO SELL (+${totalSellVal}G)`;
        sellRight.textContent = "";
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || held || scrolling) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const dist = Math.hypot(dx, dy);
      if (!dragging && dist > 8) {
        window.clearTimeout(holdTimer);
        if (ev.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.15) {
          scrolling = true;
          return;
        }
        const qtyNow = liveQty();
        if (qtyNow <= 0) return;
        dragging = true;
        activeDragUid = slotUid;
        cachedSellRect = canTrade && !sellWrapEl.inert ? sellBar.getBoundingClientRect() : null;
        cachedStackRect = leftStack.getBoundingClientRect();
        try {
          root.setPointerCapture(pointerId);
        } catch {
          // Ignore capture failures on synthetic events
        }
        btn.classList.add("dragging");
        ghost = document.createElement("div");
        ghost.className = "inv-ghost";
        ghostTag = document.createElement("span");
        ghostTag.className = "inv-ghost-tag";
        ghostTag.hidden = true;
        ghost.appendChild(ghostTag);
        ghost.appendChild(renderIcon(itemId));
        const starVal = itemStarNum(ITEMS[itemId]) ?? CHESTS[itemId]?.star ?? LOOT[itemId]?.star;
        if (starVal !== undefined) {
          const star = document.createElement("span");
          star.className = "inv-star";
          star.style.color = STAR_COLOR[starVal];
          star.textContent = `${starVal}★`;
          ghost.appendChild(star);
        }
        ghostQtyEl = document.createElement("span");
        ghostQtyEl.className = "inv-qty";
        ghostQtyEl.textContent = qtyNow > 1 ? `×${qtyNow}` : "";
        ghostQtyEl.hidden = qtyNow <= 1;
        ghost.appendChild(ghostQtyEl);
        root.appendChild(ghost);
      }
      if (dragging) {
        ev.preventDefault();
        positionGhost(ev);
      }
    };

    const cleanup = () => {
      window.clearTimeout(holdTimer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      try {
        if (root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId);
      } catch {
        // Ignore release failures
      }
      if (activeDragUid === slotUid) activeDragUid = null;
      btn.classList.remove("dragging");
      gridWindowEl.querySelector<HTMLElement>(`[data-slot-uid="${slotUid}"]`)?.classList.remove("dragging");
      ghost?.remove();
      ghost = null;
      ghostTag = null;
      ghostQtyEl = null;
      sellBar.classList.remove("hot");
      sellLeft.textContent = "SELL AREA";
      sellRight.textContent = shopOpen ? "TAP OR DRAG DOWN TO CLOSE" : "TAP OR DRAG UP FOR SHOP";
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const wasDragging = dragging;
      const wasScrolling = scrolling || Math.abs(gridEl.scrollTop - startScrollTop) > 3;
      const wasHeld = held;
      const droppedOnSell = wasDragging && isOverSell(ev.clientX, ev.clientY);
      const droppedOutside = wasDragging && !droppedOnSell && isOutsideInv(ev.clientX, ev.clientY);
      cleanup();
      if (wasDragging || wasHeld) suppressCloseUntil = performance.now() + 260;
      const live = bag.findByUid(slotUid);
      if (!live || live.id !== itemId || live.qty <= 0) return;
      if (droppedOnSell) {
        const taken = bag.removeByUid(slotUid);
        if (taken <= 0) return;
        const earned = sellVal * taken;
        const soldName = ITEMS[itemId]
          ? itemDisplayName(ITEMS[itemId])
          : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
        applyGoldDelta(earned);
        sfx.play("coin_pickup");
        note = `Sold ${soldName}${taken > 1 ? ` ×${taken}` : ""} for +${earned}G`;
        onChange();
        refresh();
      } else if (droppedOutside) {
        const droppedParcels = isChest(itemId) ? bag.dequeueParcels(itemId, live.qty) : undefined;
        const droppedMeta = live.meta ? { ...live.meta } : undefined;
        const taken = bag.removeByUid(slotUid);
        if (taken <= 0) return;
        const dropName = ITEMS[itemId]
          ? itemDisplayName(ITEMS[itemId])
          : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
        onDropItem?.(itemId, taken, droppedParcels, droppedMeta);
        note = `Dropped ${dropName}${taken > 1 ? ` ×${taken}` : ""}`;
        onChange();
        refresh();
      } else if (!wasDragging && !wasScrolling && !wasHeld) {
        handleBagSlotTap(slotUid, itemId);
      }
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  });

  // Lazy desktop hover tooltip (avoids formatting 240 title strings on every bag refresh)
  gridWindowEl.addEventListener(
    "pointerenter",
    e => {
      if (e.pointerType !== "mouse") return;
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-slot-uid]");
      if (!btn || btn.title) return;
      const uid = Number(btn.dataset.slotUid);
      const entry = bag.findByUid(uid);
      if (!entry) return;
      const id = entry.id;
      if (isChest(id)) {
        const chest = CHESTS[id];
        const nextSrc = bag.peekParcel(id)?.source;
        btn.title = `${chest.name} (${chest.star}★)${entry.qty > 1 ? ` ×${entry.qty}` : ""}${nextSrc ? ` · ${nextSrc}` : ""}`;
      } else if (isLoot(id)) {
        const loot = LOOT[id];
        btn.title = `${loot.name}${entry.qty > 1 ? ` ×${entry.qty}` : ""} — ${loot.description}`;
      } else if (ITEMS[id]) {
        const item = ITEMS[id];
        const ench = getSlotEnchant(entry.meta);
        btn.title = cachedMatchBagUidSet.has(uid)
          ? `${itemDisplayName(item)}${ench > 0 ? ` +${ench}` : ""} — Tap to COMBINE 3× into ${item.star + 1}★!`
          : `${itemDisplayName(item)}${ench > 0 ? ` +${ench}` : ""} ${formatStats(id, ench, getQuality(entry.meta))} · Sell ${getSellPrice(id, ench, getQuality(entry.meta))}G`;
      }
    },
    true
  );

  let pendingCombineVfx: { itemId: string; equippedSlot?: EquipSlot; createdUid?: number } | null = null;

  function spawnCombineVfx(slotEl: HTMLElement, star: number) {
    slotEl.classList.remove("combine-pop");
    void slotEl.offsetWidth;
    slotEl.classList.add("combine-pop");
    const ring = document.createElement("span");
    ring.className = `combine-ring${star >= 3 ? " gold" : ""}`;
    slotEl.appendChild(ring);
    const colors = star >= 3
      ? ["#ffe166", "#fff7c2", "#7cff6b", "#ffffff"]
      : ["#7cff6b", "#baff9e", "#ffe87a", "#ffffff"];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = 24 + Math.random() * 18;
      const dot = document.createElement("span");
      dot.className = "combine-burst-dot";
      const col = colors[i % colors.length];
      dot.style.background = col;
      dot.style.boxShadow = `0 0 6px ${col}`;
      dot.style.setProperty("--bx", `${Math.round(Math.cos(ang) * dist)}px`);
      dot.style.setProperty("--by", `${Math.round(Math.sin(ang) * dist)}px`);
      slotEl.appendChild(dot);
      window.setTimeout(() => dot.remove(), 620);
    }
    window.setTimeout(() => {
      ring.remove();
      slotEl.classList.remove("combine-pop");
    }, 620);
  }

  function triggerCombine(itemId: string, preferredBagUid?: number, targetEnchant?: EnchantLevel, targetQuality?: Quality): boolean {
    const res = combineThree(bag, itemId, equipped, preferredBagUid, equippedEnchants, targetEnchant, equippedQualities, targetQuality);
    if (!res) return false;
    const nextItem = ITEMS[res.created];
    sfx.playCombine(nextItem?.star ?? 1);
    pendingCombineVfx = { itemId: res.created, equippedSlot: res.equippedSlot, createdUid: res.createdUid };
    const enchTag = res.enchant > 0 ? ` +${res.enchant}` : "";
    const qualTag = res.quality > 1 ? ` ${qualityName(res.quality)}` : "";
    note = res.autoEquipped
      ? `Combined & equipped${qualTag} ${nextItem.name}${enchTag} (${nextItem.star}★) · ${formatStats(res.created, res.enchant, res.quality)}`
      : `Combined into${qualTag} ${nextItem.name}${enchTag} (${nextItem.star}★) · ${formatStats(res.created, res.enchant, res.quality)}`;
    onChange();
    refresh();
    return true;
  }

  function makeEquipSlotButton(slot: EquipSlot, label: string, matched: boolean): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inv-slot";
    btn.dataset.eqSlot = slot;
    const id = equipped[slot];
    if (id && ITEMS[id]) {
      const item = ITEMS[id];
      const enchant: EnchantLevel = equippedEnchants[slot] ?? 0;
      const quality = equippedQualities[slot] ?? 1;
      btn.classList.add("filled", `eq-q${item.star}`, `build-q${quality}`);
      if (matched) {
        btn.classList.add("match");
      }
      btn.title = matched
        ? `${itemDisplayName(item)}${enchant > 0 ? ` +${enchant}` : ""} — Tap to COMBINE 3× into ${item.star + 1}★!`
        : `${itemDisplayName(item)}${enchant > 0 ? ` +${enchant}` : ""} ${formatStats(id, enchant, quality)} · ${qualityName(quality)}`;
      btn.appendChild(renderIcon(id));
      if (!item.noStar) {
        const star = document.createElement("span");
        star.className = "inv-star";
        star.style.color = STAR_COLOR[item.star];
        star.textContent = `${item.star}★`;
        btn.appendChild(star);
      }
      appendEnchantBadge(btn, enchant);
      attachHoldOrTap(
        btn,
        id,
        () => {
          if (matched && triggerCombine(id, undefined, enchant, quality)) return;
          if (!canEquip) {
            onBlockedAction?.(STRINGS.camp.equipAtCamp);
            return;
          }
          const outMeta = buildEquippedOutMeta(id, enchant, quality);
          if (!bag.canAdd(id, 1, outMeta)) {
            note = "Bag is full.";
            onBlockedAction?.("Bag Full");
            refresh();
            return;
          }
          delete equipped[slot];
          delete equippedEnchants[slot];
          delete equippedQualities[slot];
          if (slot === "back") {
            applyIncomingBackMeta(undefined, undefined);
          }
          bag.add(id, 1, outMeta);
          if (slot === "back") {
            syncPackBagCapacity(id, undefined);
          }
          sfx.play("equip_gear");
          note = `Unequipped ${itemDisplayName(item)}${enchant > 0 ? ` +${enchant}` : ""}`;
          onChange();
          refresh();
        },
        { equipSlot: slot, enchant }
      );
    } else if (slot === "weapon2" && equipped.weapon1 && ITEMS[equipped.weapon1]?.twoHanded) {
      // Two-handed weapons (2H polearms/melee & 2H bows): off-hand shows a dimmed ghost and stays locked.
      btn.classList.add("eq-locked");
      btn.title = ITEMS[equipped.weapon1]?.basicAttackAoe
        ? "Two-handed weapon uses both hands (basic attacks cleave in AoE)"
        : "Two-handed weapon uses both hands";
      const ghost = renderIcon(equipped.weapon1);
      ghost.style.opacity = "0.35";
      btn.appendChild(ghost);
    } else {
      btn.textContent = label;
    }
    return btn;
  }

  let visibleBagRows = 5;

  function sizePreviewTo2xGamePixels(force = false) {
    if (!force && !layoutDirty) return;
    layoutDirty = false;
    // Dynamically match #hud-lower's real height so Inventory NEVER intersects or overlaps the HUD on any device.
    const hudLower = document.querySelector<HTMLElement>("#hud-lower");
    const baseline = hudLower && hudLower.offsetHeight > 0 ? hudLower.offsetHeight + 8 : 162;
    // Keep the original bag size wherever the lowered HUD already leaves room for loot.
    // Reserve the gap before opening a chest so the sell target never shifts under a finger.
    const landscape = mount.classList.contains("landscape");
    root.style.paddingBottom = landscape ? "" : `max(${baseline}px, calc(var(--hud-bottom) + 38px))`;
    const padBottom = parseFloat(getComputedStyle(root).paddingBottom) || 0;

    // Compute exact rigid 1:1 square slot size & adaptive visible row count so slots never squish or overlap on mobile browsers.
    const stackW = (landscape ? bagStage.clientWidth : leftStack.clientWidth) || Math.min(304, Math.max(220, (root.clientWidth || window.innerWidth) - 76));
    const gap = gridGap;
    const innerW = Math.max(180, stackW - 16); // 2px borders + 8px padding + 6px scrollbar margin
    const slotSz = Math.max(34, Math.floor((innerW - gap * 4) / 5));
    cachedSlotSz = slotSz;
    gridEl.style.setProperty("--bag-slot-sz", `${slotSz}px`);

    // On short phones let the gear pane scroll before it can crowd out the entire bag.
    const showPaperdoll = canEquip || landscape;
    const sellH = canTrade ? (sellWrapEl.offsetHeight || 48) + 3 : 0;
    const sellReserve = landscape ? 0 : sellH;
    const available = root.clientHeight - padBottom - parseFloat(getComputedStyle(root).paddingTop);
    const paperRoom = landscape ? available : Math.floor(available - sellReserve - markBarEl.offsetHeight - bagTabsEl.offsetHeight
      - 6 - (slotSz * 2 + gap + 10));
    const compact = showPaperdoll && paperRoom < 222;
    paperdollEl.classList.toggle("compact", compact);
    paperdollEl.style.maxHeight = compact ? `${Math.max(52, paperRoom)}px` : "";

    // Measure the flow position, so editing the window or grid cannot change row count.
    const rootRect = root.getBoundingClientRect();
    const zoom = rootRect.height / root.clientHeight || 1;
    const windowShift = parseFloat(leftStack.style.translate.split(" ")[1]) || 0;
    const gridTop = (bagStage.getBoundingClientRect().top-rootRect.top)/zoom - windowShift + bagTabsEl.offsetHeight;
    const gridPadY = 10; // 5px top + 4px bottom + 1px bottom border
    let availGridH: number;
    if ((showPaperdoll || landscape) && root.clientHeight > 0 && gridTop > 0) {
      // At Camp / Dev (top-aligned stack): measure exact space from .inv-grid top down to #hud-lower (reserving bottom sell bar in portrait).
      availGridH = root.clientHeight - padBottom - sellReserve - gridTop;
    } else {
      const rootStyle = window.getComputedStyle(root);
      const padTop = parseFloat(rootStyle.paddingTop) || 4;
      const availStackH = Math.max(220, (root.clientHeight || window.innerHeight) - padTop - padBottom);
      const paperH = showPaperdoll ? (paperdollEl.offsetHeight || 226) + 3 : 0;
      const markH = (markBarEl.offsetHeight || 28) + 3;
      const tabsH = bagTabsEl.offsetHeight || 42;
      availGridH = availStackH - paperH - sellReserve - markH - tabsH - 2;
    }
    const fitRows = Math.max(3, Math.floor((Math.max(0, availGridH) - gridPadY + gap) / (slotSz + gap)));
    let displayRows: number;
    if (showPaperdoll) {
      visibleBagRows = fitRows;
      displayRows = fitRows;
    } else {
      visibleBagRows = 3;
      displayRows = 3;
    }
    const rowHeight = displayRows * slotSz + Math.max(0, displayRows - 1) * gap + gridPadY;
    // Very short screens still need to scroll all the way to the last item.
    const snappedGridH = Math.min(rowHeight, Math.max(slotSz, Math.floor(availGridH)));
    gridEl.style.height = `${snappedGridH}px`;
    gridEl.style.maxHeight = `${snappedGridH}px`;
    const cw = Math.max(1, Math.round(gridEl.clientWidth || innerW + 8));
    const ch = Math.max(1, Math.round(snappedGridH));
    cachedGridInnerW = Math.max(slotSz * 5, cw - 8);
    cachedColStride = slotSz + Math.max(gap, (cachedGridInnerW - slotSz * 5) / 4);
    if (vfxCanvas.width !== cw || vfxCanvas.height !== ch) {
      vfxCanvas.width = cw;
      vfxCanvas.height = ch;
    }
    syncEnchantBottomToInventory(padBottom);
  }
  // The content height also changes when switching cameras with the bag open.
  new ResizeObserver(() => {
    layoutDirty = true;
    if (!root.hidden) {
      sizePreviewTo2xGamePixels(true);
      renderVirtualBagWindow(true);
      rebuildBagVfxCache();
    }
  }).observe(root);

  let lastVitals: InventoryVitals | null = null;
  let lastVitalsSig = "";
  let lastInvHpDivs = -1;
  function renderVitalsBars() {
    const st = getHeroStats?.();
    const maxHp = Math.max(1, Math.round(lastVitals?.maxHp ?? st?.maxHp ?? 100));
    const hp = Math.max(0, Math.min(maxHp, Math.ceil(lastVitals?.hp ?? maxHp)));
    const maxEp = Math.max(1, Math.round(lastVitals?.maxEp ?? st?.maxEp ?? 50));
    const ep = Math.max(0, Math.min(maxEp, Math.floor(lastVitals?.ep ?? maxEp)));
    const hpPct = Math.round(Math.max(0, Math.min(100, (hp / maxHp) * 100)) * 2) / 2;
    const epPct = Math.round(Math.max(0, Math.min(100, (ep / maxEp) * 100)) * 2) / 2;
    const sig = `${hp}/${maxHp}|${ep}/${maxEp}`;
    if (sig !== lastVitalsSig) {
      lastVitalsSig = sig;
      invHpFillEl.style.width = `${hpPct}%`;
      invHpTextEl.textContent = `${hp} / ${maxHp}`;
      invEpFillEl.style.width = `${epPct}%`;
      invEpTextEl.textContent = `${ep} / ${maxEp}`;
    }
    const hpDivs = Math.max(2, Math.min(10, 2 + Math.floor(((maxHp - 300) / 2700) * 8)));
    if (hpDivs !== lastInvHpDivs) {
      lastInvHpDivs = hpDivs;
      const imgs: string[] = [];
      const pos: string[] = [];
      for (let i = 1; i <= hpDivs; i++) {
        imgs.push("linear-gradient(#0b1c08b0,#0b1c08b0)");
        pos.push(`${((i / (hpDivs + 1)) * 100).toFixed(4)}% 0`);
      }
      invHpBarEl.style.setProperty("--div-img", imgs.join(","));
      invHpBarEl.style.setProperty("--div-pos", pos.join(","));
    }
  }

  let lastStatsSig = "";
  function renderStatsPanel(force = false) {
    renderVitalsBars();
    const st = getHeroStats?.();
    const totals = sumEquipmentStats(equipped, equippedEnchants, equippedQualities);
    const cap4 = (n: number) => Math.min(9999, Math.max(0, Math.round(n)));
    const pwrVal = cap4(st ? st.power : totals.power);
    const spdVal = cap4(st ? st.speed : totals.speed);
    const enrVal = cap4(st ? st.energy : totals.energy);
    const lckVal = cap4(st ? st.luck : totals.luck);
    const accStr = st ? `${(st.accuracy * 100).toFixed(1)}%` : "88.0%";
    const ccStr = st ? `${Math.round(st.ccChance * 100)}%` : "7%";
    const atkEpStr = st ? `${effectiveEpCost(st.attackEpCost, st)} EP` : "1 EP";
    const atkRangeStr = st ? `${st.minBasicAtkDmg}–${st.maxBasicAtkDmg}` : "10–14";
    const critDmgStr = st ? `×${st.critDmgMult.toFixed(2)}` : "×1.65";
    const blkRedStr = st ? `${Math.round(st.blockDmgRdct * 100)}%` : "45%";
    const sig = `${pwrVal}:${spdVal}:${enrVal}:${lckVal}|${accStr}:${ccStr}:${atkEpStr}:${atkRangeStr}:${critDmgStr}:${blkRedStr}`;
    if (!force && sig === lastStatsSig) return;
    lastStatsSig = sig;
    statsEl.innerHTML = `
      <div class="inv-stat-row st-pwr" data-stat-info="power"><img class="inv-stat-ico" src="./hud/stat-power.png" alt=""><small>Power</small><span>${pwrVal}</span></div>
      <div class="inv-stat-row st-spd" data-stat-info="speed"><img class="inv-stat-ico" src="./hud/stat-speed.png" alt=""><small>Speed</small><span>${spdVal}</span></div>
      <div class="inv-stat-row st-enr" data-stat-info="energy"><img class="inv-stat-ico" src="./hud/stat-energy.png" alt=""><small>Energy</small><span>${enrVal}</span></div>
      <div class="inv-stat-row st-lck" data-stat-info="luck"><img class="inv-stat-ico" src="./hud/stat-luck.png" alt=""><small>Luck</small><span>${lckVal}</span></div>
    `;
    substatsEl.innerHTML = `
      <div class="inv-substat-item"><small>Accuracy</small><b>${accStr}</b></div>
      <div class="inv-substat-item"><small>CC Chance</small><b>${ccStr}</b></div>
      <div class="inv-substat-item"><small>Atk EP Cost</small><b>${atkEpStr}</b></div>
      <div class="inv-substat-item"><small>Basic Atk</small><b>${atkRangeStr}</b></div>
      <div class="inv-substat-item"><small>Crit Dmg</small><b>${critDmgStr}</b></div>
      <div class="inv-substat-item"><small>Block Red.</small><b>${blkRedStr}</b></div>
    `;
    statsEl.querySelectorAll<HTMLElement>("[data-stat-info]").forEach(row => {
      row.addEventListener("click", () => {
        const cur = getHeroStats?.();
        if (!cur) return;
        const key = row.dataset.statInfo as CoreStatKey;
        if (key === "power") {
          note = `PWR ${cur.power}: ×${cur.damageAmp.toFixed(2)} DMG · ${Math.round(cur.critChance * 100)}% Crit · +${cur.pierceCount} Prc`;
        } else if (key === "speed") {
          note = `SPD ${cur.speed}: ${Math.round(cur.moveSpeed)} Spd · ${cur.attackSpeed.toFixed(2)}/s · ${(cur.parryChance * 100).toFixed(1)}% Parry`;
        } else if (key === "energy") {
          note = `ENR ${cur.energy}: ${cur.maxHp} HP · ${cur.maxEp} EP · ×${cur.abilityRegen.toFixed(2)} CD`;
        } else {
          note = `LCK ${cur.luck}: ×${cur.dropRateMult.toFixed(2)} Drop · ×${cur.rareFindMult.toFixed(2)} Rare`;
        }
        onBlockedAction?.(note);
      });
    });
  }

  function bindPooledSlotCell(cell: SlotCellView, entry: BagSlot | undefined) {
    const btn = cell.btn;
    btn.title = "";
    cell.chestId = "";
    cell.slotUid = -1;
    cell.itemId = "";
    cell.starEl.hidden = true;
    cell.qtyEl.hidden = true;
    cell.tagEl.hidden = true;
    cell.valEl.hidden = true;
    cell.enchEl.hidden = true;
    cell.sellEl.hidden = true;
    if (cell.protoCanvas) cell.protoCanvas.hidden = true;

    const id = entry?.id;
    if (!entry || !id) {
      btn.className = "inv-slot";
      delete btn.dataset.slotUid;
      delete btn.dataset.itemId;
      delete btn.dataset.bagItem;
      cell.icoImg.hidden = true;
      applyEnchantIcon(btn, 0);
      return;
    }

    cell.slotUid = entry.uid;
    cell.itemId = id;
    btn.dataset.slotUid = String(entry.uid);
    btn.dataset.itemId = id;

    let cls = "inv-slot filled";
    if (activeDragUid === entry.uid) cls += " dragging";
    if (markedForSaleUids.has(entry.uid)) {
      cls += " marked-sell";
      cell.sellEl.hidden = false;
    } else if (markSellMode && isSlotProtectedFromMark(id, entry.meta)) {
      cls += " sell-protected";
    }

    let iconSrc = "";
    let protoItem: ItemDef | null = null;

    if (isChest(id)) {
      delete btn.dataset.bagItem;
      const chest = CHESTS[id];
      const isPack = isMaterialPack(id);
      const isCrate = isFishingCrate(id);
      cls += isPack ? " pack-slot" : " chest-slot";
      if (isPack) {
        if (chest.star >= 1) cls += ` pack-q${chest.star}`;
        cell.tagEl.className = "inv-cons-tag pack";
        cell.tagEl.textContent = "LOOT";
        cell.tagEl.hidden = false;
      } else if (isCrate) {
        if (chest.star === 1) cls += " chest-iron";
        else if (chest.star === 2) cls += " chest-red";
        else if (chest.star >= 3) cls += " chest-prism";
        cell.tagEl.className = "inv-cons-tag pack";
        cell.tagEl.textContent = "CRATE";
        cell.tagEl.hidden = false;
      } else if (id.includes("iron")) {
        cls += " chest-iron";
      } else if (id.includes("red")) {
        cls += " chest-red";
      } else if (id.includes("prismatic")) {
        cls += " chest-prism";
      }
      iconSrc = chest.frames[0];
      cell.starEl.style.color = STAR_COLOR[chest.star];
      cell.starEl.textContent = `${chest.star}★`;
      cell.starEl.hidden = false;
      if (entry.qty > 1) {
        cell.qtyEl.textContent = `×${entry.qty}`;
        cell.qtyEl.hidden = false;
      }
    } else if (isLoot(id)) {
      delete btn.dataset.bagItem;
      const loot = LOOT[id];
      const isRelic = Boolean(loot.unlockAbility);
      const isGrace = Boolean(loot.grantGrace);
      const canConsume = Boolean(
        isRelic ||
          isGrace ||
          loot.instantFishBuffSec ||
          loot.isFood ||
          loot.isDrink ||
          loot.healHp ||
          loot.restoreEp ||
          loot.speedBoostSec ||
          loot.powerBoostSec
      );
      if (isRelic) {
        cls += " relic-slot";
        cell.tagEl.className = "inv-cons-tag relic";
        cell.tagEl.textContent = "RELIC";
        cell.tagEl.hidden = false;
      } else if (isGrace) {
        cls += " grace-slot";
        cell.tagEl.className = "inv-cons-tag grace";
        cell.tagEl.textContent = "GRACE";
        cell.tagEl.hidden = false;
      } else if (loot.isPrizeFish) {
        cls += " prize-slot";
        cell.tagEl.className = "inv-cons-tag prize";
        cell.tagEl.textContent = "PRIZE";
        cell.tagEl.hidden = false;
      } else if (loot.isFish && loot.isCraftMat) {
        cls += " mat-fish-slot";
        cell.tagEl.className = "inv-cons-tag refine";
        cell.tagEl.textContent = "REFINE";
        cell.tagEl.hidden = false;
      } else if (canConsume) {
        cls += " cons-slot";
        if (loot.cookable) {
          cls += " cons-raw";
          cell.tagEl.className = "inv-cons-tag raw";
          cell.tagEl.textContent = "RAW";
        } else if (loot.instantFishBuffSec || loot.powerBoostSec || loot.speedBoostSec) {
          cls += " cons-buff";
          cell.tagEl.className = "inv-cons-tag buff";
          cell.tagEl.textContent = "BUFF";
        } else if (loot.isDrink || (!loot.isFood && loot.restoreEp && !loot.healHp)) {
          cls += " cons-ep";
          cell.tagEl.className = "inv-cons-tag ep";
          cell.tagEl.textContent = "EP";
        } else {
          cls += " cons-hp";
          cell.tagEl.className = "inv-cons-tag hp";
          cell.tagEl.textContent = "HP";
        }
        if (loot.star !== undefined) cls += ` cons-q${loot.star}`;
        cell.tagEl.hidden = false;
      } else if (loot.isMasterwork) {
        cell.tagEl.className = "inv-cons-tag mw";
        cell.tagEl.textContent = "MW";
        cell.tagEl.hidden = false;
      } else if (loot.isLantern) {
        const isLit = Boolean(getLanternState?.().lit);
        cls += isLit ? " lantern-slot" : " lantern-slot lantern-off";
        cell.tagEl.className = isLit ? "inv-cons-tag lantern" : "inv-cons-tag lantern-off";
        cell.tagEl.textContent = isLit ? "ON" : "OFF";
        cell.tagEl.hidden = false;
      } else if (loot.isEnchantMat) {
        cls += " chaos-slot";
        cell.tagEl.className = "inv-cons-tag chaos";
        cell.tagEl.textContent = "CHAOS";
        cell.tagEl.hidden = false;
      } else if (loot.isGoldShot) {
        cell.tagEl.className = "inv-cons-tag gshot";
        cell.tagEl.textContent = "2×";
        cell.tagEl.hidden = false;
      } else if (loot.isFuel || loot.isKindling) {
        cell.tagEl.className = `inv-cons-tag ${loot.isFuel ? "fuel" : "kindling"}`;
        cell.tagEl.textContent = loot.isFuel ? "WOOD" : "FIRE";
        cell.tagEl.hidden = false;
      }
      // At-a-glance gold value & 4-tier visual value/rarity borders for all Fishes and Crafting/Refining Materials
      const showValTier = Boolean(
        loot.isFish || loot.isCraftMat || loot.isFuel || loot.isKindling || loot.isLanternFuel
      );
      if (showValTier && !isRelic && !isGrace && !loot.isEnchantMat && !loot.isLantern) {
        const sp = loot.sellPrice;
        const vt = sp >= 15 ? 3 : sp >= 6 ? 2 : sp >= 3 ? 1 : 0;
        cls += ` val-t${vt}`;
        cell.valEl.textContent = `${sp}G`;
        cell.valEl.hidden = false;
      }
      iconSrc = loot.icon;
      if (loot.star !== undefined) {
        cell.starEl.style.color = STAR_COLOR[loot.star];
        cell.starEl.textContent = `${loot.star}★`;
        cell.starEl.hidden = false;
      }
      if (entry.qty > 1) {
        cell.qtyEl.textContent = `×${entry.qty}`;
        cell.qtyEl.hidden = false;
      }
    } else if (ITEMS[id]) {
      const item = ITEMS[id];
      const enchant = getSlotEnchant(entry.meta);
      cls += item.isLuckyCharmFish ? " charm-slot" : ` eq-q${item.star}`;
      btn.dataset.bagItem = id;
      if (cachedMatchBagUidSet.has(entry.uid)) cls += " match";
      if (item.isLuckyCharmFish) {
        const sp = item.sellPrice;
        const vt = sp >= 15 ? 3 : sp >= 6 ? 2 : sp >= 3 ? 1 : 0;
        cls += ` val-t${vt}`;
        cell.tagEl.className = "inv-cons-tag charm";
        cell.tagEl.textContent = "CHARM";
        cell.tagEl.hidden = false;
        cell.valEl.textContent = `${sp}G`;
        cell.valEl.hidden = false;
      }
      if (enchant > 0) {
        cls += ` enchant-${enchant}`;
        cell.enchEl.className = `inv-ench-badge e${enchant}`;
        cell.enchEl.textContent = `+${enchant}`;
        cell.enchEl.hidden = false;
      }
      if (!item.noStar) {
        cell.starEl.style.color = STAR_COLOR[item.star];
        cell.starEl.textContent = `${item.star}★`;
        cell.starEl.hidden = false;
      }
      if (item.icon) iconSrc = item.icon;
      else protoItem = item;
    }

    btn.className = cls + (getQuality(entry.meta) > 1 ? ` build-q${getQuality(entry.meta)}` : "");
    if (iconSrc) {
      if (cell.curSrc !== iconSrc) {
        cell.curSrc = iconSrc;
        cell.icoImg.src = iconSrc;
      }
      cell.icoImg.hidden = false;
    } else if (protoItem) {
      cell.icoImg.hidden = true;
      if (!cell.protoCanvas) {
        const c = document.createElement("canvas");
        c.width = 32;
        c.height = 32;
        cell.protoCanvas = c;
        btn.insertBefore(c, cell.starEl);
      }
      cell.protoCanvas.hidden = false;
      drawPrototypeIcon(cell.protoCanvas.getContext("2d")!, protoItem);
    } else {
      cell.icoImg.hidden = true;
    }
    applyEnchantIcon(btn, ITEMS[id] ? getSlotEnchant(entry.meta) : 0);
  }

  function renderVirtualBagWindow(forceRebind: boolean) {
    const rowPitch = cachedSlotSz + gridGap;
    const scrollTop = gridEl.scrollTop;
    const firstRow = Math.max(0, Math.floor((scrollTop - 5) / rowPitch) - 1);
    const endRow = Math.min(cachedTotalRows, firstRow + visibleBagRows + 3);
    const windowRows = Math.max(0, endRow - firstRow);
    if (!forceRebind && firstRow === lastWindowFirstRow && windowRows === lastWindowRows) return;
    lastWindowFirstRow = firstRow;
    lastWindowRows = windowRows;

    const startIdx = firstRow * 5;
    const visibleCells = Math.max(0, Math.min(windowRows * 5, cachedTotalCells - startIdx));
    ensureSlotPool(visibleCells);
    gridWindowEl.style.transform = `translate3d(0,${5 + firstRow * rowPitch}px,0)`;

    for (let i = 0; i < visibleCells; i++) {
      const cell = slotPool[i];
      if (cell.hidden) {
        cell.hidden = false;
        cell.btn.hidden = false;
      }
      bindPooledSlotCell(cell, cachedFilteredEntries[startIdx + i]);
    }
    for (let i = visibleCells; i < slotPool.length; i++) {
      const cell = slotPool[i];
      if (!cell.hidden) {
        cell.hidden = true;
        cell.btn.hidden = true;
        cell.chestId = "";
      }
    }
  }

  function refresh() {
    const bagCap = bag.getCapacity();
    renderStatsPanel(false);
    goldEl.textContent = String(gold);
    const allEntries = bag.slots;
    countEl.textContent = `${allEntries.length}/${bagCap}`;

    const combinable = findCombinableGroups(bag, equipped, equippedEnchants, equippedQualities);
    const matchBagUidSet = new Set(combinable.flatMap(g => g.bagUids));
    const matchEquipSet = new Set(combinable.flatMap(g => g.equippedSlots));
    cachedMatchBagUidSet = matchBagUidSet;
    syncMarkBarUI();

    // Sync active bag tab state + green combine dots when matches exist in a tab.
    for (const tabBtn of bagTabs) {
      const tabKey = tabBtn.dataset.bagTab as BagTab;
      const isAct = tabKey === activeBagTab;
      tabBtn.classList.toggle("active", isAct);
      tabBtn.setAttribute("aria-selected", isAct ? "true" : "false");
      const existingDot = tabBtn.querySelector(".inv-tab-dot");
      const hasCombine = combinable.some(g => matchesBagTab(g.itemId, tabKey));
      if (hasCombine && !existingDot) {
        const dot = document.createElement("span");
        dot.className = "inv-tab-dot";
        tabBtn.appendChild(dot);
      } else if (!hasCombine && existingDot) {
        existingDot.remove();
      }
    }

    leftCol.replaceChildren(...LEFT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label, matchEquipSet.has(s.slot))));
    rightCol.replaceChildren(...RIGHT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label, matchEquipSet.has(s.slot))));

    const entries =
      activeBagTab === "all" ? allEntries : allEntries.filter(e => matchesBagTab(e.id, activeBagTab));
    cachedFilteredEntries = entries;
    sizePreviewTo2xGamePixels(false);

    const showPaperdoll = canEquip || mount.classList.contains("landscape");
    paperdollEl.classList.toggle("equip-locked", mount.classList.contains("landscape") && !canEquip);
    const filledRows = Math.max(3, Math.ceil(entries.length / 5));
    const targetRows = showPaperdoll
      ? Math.max(visibleBagRows, filledRows + (entries.length > visibleBagRows * 5 ? 1 : 0))
      : filledRows;
    cachedTotalCells = Math.min(bagCap, Math.max(15, targetRows * 5));
    cachedTotalRows = Math.max(3, Math.ceil(cachedTotalCells / 5));
    const totalContentH = 5 + cachedTotalRows * cachedSlotSz + Math.max(0, cachedTotalRows - 1) * gridGap + 4;
    const sellPad = mount.classList.contains("landscape") && canTrade ? (sellWrapEl.offsetHeight || 42) : 0;
    gridSizerEl.style.height = `${totalContentH + sellPad}px`;

    renderVirtualBagWindow(true);
    rebuildBagVfxCache();
    if (pendingCombineVfx) {
      const target = pendingCombineVfx;
      pendingCombineVfx = null;
      const star = ITEMS[target.itemId]?.star ?? 1;
      const slotEl = target.equippedSlot
        ? root.querySelector<HTMLElement>(`[data-eq-slot="${target.equippedSlot}"]`)
        : (target.createdUid
            ? gridWindowEl.querySelector<HTMLElement>(`[data-slot-uid="${target.createdUid}"]`)
            : null) ?? gridWindowEl.querySelector<HTMLElement>(`[data-bag-item="${target.itemId}"]`);
      if (slotEl) spawnCombineVfx(slotEl, star);
    }
    if (shopOpen) renderShop();
    if (!enchWrap.hidden) syncEnchantBottomToInventory();
  }

  type BagVfxKind = "combine" | "chest" | "iron" | "prism" | "relic" | "chaos";
  interface BagVfxEntry {
    x: number;
    y: number;
    w: number;
    h: number;
    kind: BagVfxKind;
    phase: number;
  }
  const bagVfxEntries: BagVfxEntry[] = [];
  let bagVfxRaf = 0;
  let bagVfxLastDraw = 0;
  gridEl.addEventListener(
    "scroll",
    () => {
      renderVirtualBagWindow(false);
      bagVfxLastDraw = 0;
    },
    { passive: true }
  );

  function stopBagVfxLoop() {
    if (bagVfxRaf) {
      cancelAnimationFrame(bagVfxRaf);
      bagVfxRaf = 0;
    }
    vfxCtx.clearRect(0, 0, vfxCanvas.width, vfxCanvas.height);
  }

  function rebuildBagVfxCache() {
    bagVfxEntries.length = 0;
    if (root.hidden || shopOpen) {
      stopBagVfxLoop();
      return;
    }
    const slotSz = cachedSlotSz;
    const rowPitch = slotSz + gridGap;
    const colStride = cachedColStride;
    for (let i = 0; i < cachedFilteredEntries.length; i++) {
      const entry = cachedFilteredEntries[i];
      const id = entry?.id;
      if (!entry || !id) continue;
      let kind: BagVfxKind | null = null;
      if (cachedMatchBagUidSet.has(entry.uid)) {
        kind = "combine";
      } else if (isChest(id)) {
        if (!isMaterialPack(id)) {
          kind =
            id.includes("prismatic") || id === "crate-abyssal"
              ? "prism"
              : id.includes("iron")
                ? "iron"
                : "chest";
        }
      } else if (isLoot(id)) {
        const lt = LOOT[id];
        if (lt.unlockAbility) kind = "relic";
        else if (lt.isEnchantMat) kind = "chaos";
        else if (lt.isFish && lt.sellPrice >= 30) kind = "chest";
      } else if (ITEMS[id]) {
        const item = ITEMS[id];
        if (item.isLuckyCharmFish && item.sellPrice >= 30) kind = "chest";
      }
      if (!kind) continue;
      const row = Math.floor(i / 5);
      const col = i - row * 5;
      bagVfxEntries.push({
        x: Math.round(4 + col * colStride),
        y: 5 + row * rowPitch,
        w: slotSz,
        h: slotSz,
        kind,
        phase: (i * 0.37) % 1,
      });
    }
    if (bagVfxEntries.length === 0) {
      stopBagVfxLoop();
      return;
    }
    if (!bagVfxRaf) {
      bagVfxRaf = requestAnimationFrame(renderBagVfxFrame);
    }
  }

  function renderBagVfxFrame(nowMs: number) {
    bagVfxRaf = 0;
    if (root.hidden || shopOpen || bagVfxEntries.length === 0) {
      vfxCtx.clearRect(0, 0, vfxCanvas.width, vfxCanvas.height);
      return;
    }
    bagVfxRaf = requestAnimationFrame(renderBagVfxFrame);
    // Crisp 30fps cap for subtle bag sparkles/glow — ~0.08ms/frame, zero DOM repaints
    if (nowMs - bagVfxLastDraw < 33) return;
    bagVfxLastDraw = nowMs;

    const W = vfxCanvas.width;
    const H = vfxCanvas.height;
    vfxCtx.clearRect(0, 0, W, H);

    const scrollTop = gridEl.scrollTop;
    const t = nowMs * 0.001;

    for (let i = 0; i < bagVfxEntries.length; i++) {
      const e = bagVfxEntries[i];
      const sy = e.y - scrollTop;
      if (sy + e.h < -2 || sy > H + 2) continue;

      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + e.phase * 6.283);
      let borderCol: string;
      let sparkCol: string;
      if (e.kind === "combine") {
        borderCol = `rgba(128,255,98,${(0.28 + pulse * 0.42).toFixed(2)})`;
        sparkCol = "#b8ffa8";
      } else if (e.kind === "prism") {
        borderCol = pulse > 0.5 ? `rgba(138,232,255,${(0.38 + pulse * 0.4).toFixed(2)})` : `rgba(240,163,255,${(0.38 + (1 - pulse) * 0.4).toFixed(2)})`;
        sparkCol = "#d4f7ff";
      } else if (e.kind === "iron") {
        borderCol = `rgba(184,216,246,${(0.24 + pulse * 0.3).toFixed(2)})`;
        sparkCol = "#e4f2ff";
      } else if (e.kind === "chaos") {
        borderCol = `rgba(242,96,178,${(0.38 + pulse * 0.48).toFixed(2)})`;
        sparkCol = "#ff9ce8";
      } else {
        borderCol = `rgba(255,222,110,${(0.3 + pulse * 0.42).toFixed(2)})`;
        sparkCol = "#fff3a8";
      }

      // Lightweight breathing inner rim highlight
      vfxCtx.strokeStyle = borderCol;
      vfxCtx.lineWidth = e.kind === "chaos" ? 1.8 : 1.5;
      vfxCtx.strokeRect(e.x + 1, sy + 1, e.w - 2, e.h - 2);

      // Abyssal Vortex rotating spiral ring on Chaos Gem slots
      if (e.kind === "chaos") {
        const cx = e.x + e.w * 0.5;
        const cy = sy + e.h * 0.5;
        const rad = Math.min(e.w, e.h) * 0.36;
        const a0 = t * 2.8 + e.phase * 6.283;
        vfxCtx.save();
        vfxCtx.strokeStyle = `rgba(186,62,255,${(0.48 + pulse * 0.36).toFixed(2)})`;
        vfxCtx.lineWidth = 1.6;
        vfxCtx.beginPath();
        vfxCtx.arc(cx, cy, rad, a0, a0 + Math.PI * 1.15);
        vfxCtx.stroke();
        vfxCtx.strokeStyle = `rgba(255,72,148,${(0.50 + (1 - pulse) * 0.38).toFixed(2)})`;
        vfxCtx.beginPath();
        vfxCtx.arc(cx, cy, rad * 0.72, -a0 * 1.3, -a0 * 1.3 + Math.PI * 1.05);
        vfxCtx.stroke();
        vfxCtx.restore();
      }

      // Rising pixel sparks strictly inside the visible slot
      vfxCtx.fillStyle = sparkCol;
      const sparkCount = e.kind === "chaos" ? 3 : 2;
      for (let s = 0; s < sparkCount; s++) {
        const life = (t * 0.72 + e.phase + s / sparkCount) % 1;
        const alpha = life < 0.25 ? life / 0.25 : 1 - (life - 0.25) / 0.75;
        if (alpha <= 0.04) continue;
        const lane = sparkCount === 3 ? (s === 0 ? 0.20 : s === 1 ? 0.52 : 0.80) : s === 0 ? 0.22 : 0.76;
        const px = e.x + e.w * lane + Math.sin(life * 5 + e.phase * 6 + s) * 2.5;
        const py = sy + e.h * (0.82 - life * 0.58);
        const sz = life < 0.5 ? 3 : 2;
        vfxCtx.globalAlpha = alpha * 0.92;
        vfxCtx.fillRect(Math.round(px), Math.round(py), sz, sz);
      }
      vfxCtx.globalAlpha = 1;
    }
  }

  const setInvVisible = (open: boolean) => {
    if (!open) {
      stopBagVfxLoop();
      markSellMode = false;
      closeItemCard();
      closeEnchantModal();
      setShopOpen(false);
    } else {
      layoutDirty = true;
    }
    root.hidden = !open;
    mount.classList.toggle("inv-open", open);
    syncMarkBarHost();
    const hudBagCount = document.querySelector<HTMLElement>("#bag-count");
    if (hudBagCount) hudBagCount.textContent = open ? "CLOSE ×" : `${bag.length} / ${bag.getCapacity()}`;
    if (open) refresh();
    options.onVisibilityChange?.(open);
  };

  // Tapping empty space inside the inventory overlay (not on slots/buttons/panels) closes it.
  root.addEventListener("click", e => {
    if (performance.now() < suppressCloseUntil) return;
    if (!cardWrap.hidden || !enchWrap.hidden) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest("button, .inv-slot, .inv-grid, .inv-sellbar, .shop-drawer, .inv-stats, .inv-preview, .inv-card-backdrop, .ench-backdrop, .inv-left-stack")
    ) {
      return;
    }
    setInvVisible(false);
  });

  return {
    setGridGap(px: number) {
      if (gridGap === px) return;
      gridGap = px;
      gridWindowEl.style.gap = px + "px";
      layoutDirty = true;
      if (!root.hidden) refresh();
    },
    open() {
      setInvVisible(true);
    },
    openWithShop() {
      if (!canTrade) {
        canTrade = true;
        root.classList.remove("no-trade");
      }
      setInvVisible(true);
      setShopOpen(true, true);
    },
    close() {
      setInvVisible(false);
    },
    toggle() {
      setInvVisible(Boolean(root.hidden));
    },
    isOpen() {
      return !root.hidden;
    },
    addItem(itemId: string, parcel?: ContainerParcel, meta?: Record<string, unknown>) {
      const ok = isChest(itemId) ? bag.addContainer(itemId, parcel) : bag.add(itemId, 1, meta) > 0;
      if (!ok) return false;
      const ench = getSlotEnchant(meta);
      note = isChest(itemId)
        ? `Picked up ${CHESTS[itemId].name}`
        : isLoot(itemId)
          ? `Picked up ${LOOT[itemId].name}`
          : `Picked up ${itemDisplayName(ITEMS[itemId])}${ench > 0 ? ` +${ench}` : ""}`;
      if (!root.hidden) refresh();
      return true;
    },
    getBagCapacity() {
      return bag.getCapacity();
    },
    setBagCapacity(cap: number) {
      const next = bag.setCapacity(cap);
      const hudBagCount = document.querySelector<HTMLElement>("#bag-count");
      if (hudBagCount && root.hidden) hudBagCount.textContent = `${bag.length} / ${next}`;
      if (!root.hidden) refresh();
    },
    expandBag(delta: number) {
      const next = bag.setCapacity(bag.getCapacity() + Math.floor(delta));
      const hudBagCount = document.querySelector<HTMLElement>("#bag-count");
      if (hudBagCount && root.hidden) hudBagCount.textContent = `${bag.length} / ${next}`;
      if (!root.hidden) refresh();
      return next;
    },
    setGold(amount: number) {
      gold = amount;
      if (!root.hidden) {
        goldEl.textContent = String(gold);
      }
    },
    setLevel(level: number) {
      levelEl.textContent = `Lv. ${level}`;
    },
    setVitals(v: InventoryVitals) {
      lastVitals = v;
      if (!root.hidden) {
        renderVitalsBars();
        renderStatsPanel(false);
      }
    },
    setCanEquip(allowed: boolean) {
      if (canEquip === allowed) return;
      canEquip = allowed;
      layoutDirty = true;
      root.classList.toggle("bag-only", !canEquip);
      paperdollEl.classList.toggle("equip-locked", mount.classList.contains("landscape") && !canEquip);
      if (!root.hidden) refresh();
    },
    setCanTrade(allowed: boolean) {
      if (canTrade === allowed) return;
      canTrade = allowed;
      layoutDirty = true;
      root.classList.toggle("no-trade", !canTrade);
      if (!canTrade && shopOpen) setShopOpen(false, false);
      syncMarkBarHost();
      if (!root.hidden) refresh();
    },
    syncMarkBarHost,
    tryAutoSellNearTrader() {
      if (markSellMode || markedForSaleUids.size === 0) return false;
      return executeBatchSellMarked();
    },
    clearMarkedForSale() {
      markedForSaleUids.clear();
      markSellMode = false;
      if (!root.hidden) refresh();
    },
    getMarkedUids() {
      pruneMarkedForSale();
      return Array.from(markedForSaleUids);
    },
    setMarkedUids(uids: readonly number[]) {
      markedForSaleUids.clear();
      for (let i = 0; i < uids.length; i++) {
        const uid = uids[i];
        const slot = bag.findByUid(uid);
        if (slot && slot.qty > 0 && !isSlotProtectedFromMark(slot.id, slot.meta)) {
          markedForSaleUids.add(uid);
        }
      }
      if (!root.hidden) refresh();
      else syncMarkBarUI();
    },
    restockShop() {
      const ctx = getDiscoveryCtx?.();
      stock.weapon = rollShopStock("weapon", 9, ctx);
      stock.armor = rollShopStock("armor", 9, ctx);
      stock.misc = rollShopStock("misc", 9, ctx);
      if (shopOpen) renderShop();
    },
    getPreviewCanvas() {
      return preview;
    },
    isPaperdollVisible() {
      return !root.hidden && (canEquip || mount.classList.contains("landscape"));
    },
    refresh,
  };
}
