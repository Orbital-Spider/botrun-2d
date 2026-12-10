import { sfx } from "./audio";
import type { Bag } from "./bag";
import type { ComputedStats, CoreStatKey } from "./stats";
import {
  ActorSheet,
  CHESTS,
  DEFAULT_BAG_CAPACITY,
  DiscoveryCtx,
  EquipSlot,
  EquippedMap,
  ITEMS,
  LEFT_SLOTS,
  LOOT,
  RIGHT_SLOTS,
  ShopCategory,
  combineThree,
  drawPrototypeIcon,
  findCombinableGroups,
  getItemPrice,
  getSellPrice,
  getWeaponAbility,
  isArrow,
  isChest,
  isLoot,
  openChest,
  rollShopStock,
  sumEquipmentStats,
} from "./equipment";

const STAR_COLOR = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
const REFRESH_COST = 10;
type BagTab = "all" | "armor" | "weapons" | "misc";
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
  display:grid;grid-template-columns:42px 1fr 42px;
  gap:4px;align-items:start;flex:0 0 auto;width:100%;
}
.inv-col{display:flex;flex-direction:column;gap:3px;align-items:center}
.inv-hero-col{
  display:flex;flex-direction:column;align-items:center;gap:0;width:100%;min-width:0;
  background:radial-gradient(circle at 50% 48%,rgba(22,22,22,0.7) 0%,rgba(0,0,0,0.7) 78%);
  border:1.5px solid #7d6644;border-radius:5px;
  box-shadow:inset 0 0 12px #000a,0 3px 10px #0008;
  overflow:hidden;
}
.inv-hero-col .inv-head{
  background:transparent;border:none;border-radius:0;padding:4px 6px 0;min-height:18px;
}
.inv-preview{
  position:static;width:152px;height:152px;image-rendering:pixelated;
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
.inv-stat-row{
  display:flex;align-items:center;justify-content:space-between;gap:5px;
  font:800 10px/1.15 system-ui;font-variant-numeric:tabular-nums;text-shadow:1px 1px 0 #000;
  padding:2px 6px;border-radius:3px;background:rgba(0,0,0,0.7);cursor:pointer;box-sizing:border-box;
}
.inv-stat-row span{min-width:4ch;text-align:right}
.inv-stat-row.st-pwr{color:#ff6b61}
.inv-stat-row.st-spd{color:#63b3ff}
.inv-stat-row.st-enr{color:#69e878}
.inv-stat-row.st-lck{color:#ffe055}
.inv-stat-row small{opacity:.92;font-size:9.5px;letter-spacing:.15px;white-space:nowrap}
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
.inv-slot.enchanted{border-color:#6bc4ff;box-shadow:inset 0 0 10px #4fa8ff44,0 0 6px #4fa8ff44}
/* Consumable slots: neutral border only (no colored outlines); keep slight green fill for food and subtle purple fill for buffs */
.inv-slot.cons-slot{
  border-radius:10px;
  background:rgba(0,0,0,0.7);
  border-color:#5e5344;
  box-shadow:none;
}
.inv-slot.cons-hp{background:linear-gradient(145deg,rgba(14,34,16,0.7),rgba(4,10,6,0.7));border-color:#5e5344}
.inv-slot.cons-ep{background:rgba(0,0,0,0.7);border-color:#5e5344}
.inv-slot.cons-buff{background:linear-gradient(145deg,rgba(32,16,40,0.7),rgba(10,4,14,0.7));border-color:#5e5344}
.inv-slot.cons-raw{background:rgba(0,0,0,0.7);border-color:#5e5344}
.inv-slot.cons-q0,.inv-slot.cons-q1,.inv-slot.cons-q2,.inv-slot.cons-q3{border-color:#5e5344;box-shadow:none}
.inv-cons-tag{
  position:absolute;top:1px;right:1px;padding:1px 3px;border-radius:3px;
  font:800 7px/1 system-ui;letter-spacing:.2px;color:#fff;background:rgba(0,0,0,0.7);
  pointer-events:none;z-index:2;
}
.inv-cons-tag.hp{color:#c9e8c5}
.inv-cons-tag.ep{color:#c6d9e6}
.inv-cons-tag.buff{color:#dfc9e8}
.inv-cons-tag.raw{color:#d9ccb8}
.inv-cons-tag.fuel{color:#d9ccb8}
.inv-cons-tag.kindling{color:#d9ccb8}
.inv-cons-tag.relic{color:#ffe678;border:1px solid #f7c948aa;background:rgba(42,28,4,0.85)}
.inv-cons-tag.grace{color:#ff9b8f;border:1px solid #e64d45aa;background:rgba(44,10,10,0.85)}
.inv-slot.relic-slot{
  border-color:#ffd44d;border-radius:8px;
  background:radial-gradient(circle at 50% 50%,rgba(92,66,12,0.78),rgba(14,10,4,0.75));
  animation:chestPulse 1.9s ease-in-out infinite;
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
/* Loot Chest inviting shimmer + floating particle VFX */
.inv-slot.chest-slot{
  border-color:#f7c948;
  background:radial-gradient(circle at 50% 55%,rgba(84,58,14,0.7),rgba(10,8,4,0.7));
  animation:chestPulse 1.8s ease-in-out infinite;
}
.inv-slot.chest-red{
  border-color:#ff7b4a;
  background:radial-gradient(circle at 50% 55%,rgba(96,26,14,0.7),rgba(14,6,4,0.7));
}
.inv-slot.chest-prism{
  border-color:#9be8ff;
  background:radial-gradient(circle at 50% 55%,rgba(56,34,94,0.7),rgba(10,14,26,0.7));
  animation:chestPrism 2.2s linear infinite;
}
.chest-spark{
  position:absolute;width:4px;height:4px;border-radius:50%;pointer-events:none;z-index:3;
  background:#fff4a8;box-shadow:0 0 6px #ffd44d,0 0 2px #fff;
  animation:chestSparkFloat 1.6s ease-out infinite;
}
.chest-spark.s1{left:14%;bottom:18%;animation-delay:0s}
.chest-spark.s2{right:14%;bottom:24%;animation-delay:.55s;width:3px;height:3px}
.chest-spark.s3{left:48%;bottom:10%;animation-delay:1.1s;width:3.5px;height:3.5px}
.inv-slot.chest-prism .chest-spark{background:#b8f5ff;box-shadow:0 0 7px #d08aff,0 0 3px #fff}
@keyframes chestPulse{
  0%,100%{box-shadow:inset 0 0 8px #ffd44d44,0 0 5px #f7c94855}
  50%{box-shadow:inset 0 0 14px #ffe47a88,0 0 11px #ffd44daa}
}
@keyframes chestPrism{
  0%{box-shadow:inset 0 0 10px #6ef0ff66,0 0 9px #c97bffaa;border-color:#8ae8ff}
  50%{box-shadow:inset 0 0 14px #ff9be888,0 0 11px #75d6ffaa;border-color:#f0a3ff}
  100%{box-shadow:inset 0 0 10px #6ef0ff66,0 0 9px #c97bffaa;border-color:#8ae8ff}
}
@keyframes chestSparkFloat{
  0%{opacity:0;transform:translateY(2px) scale(.5)}
  25%{opacity:1;transform:translateY(-5px) scale(1.15)}
  100%{opacity:0;transform:translateY(-20px) scale(.3)}
}
.inv-slot.match{
  border-color:#5ce03c;
  box-shadow:inset 0 0 10px #5ce03c55,0 0 8px #5ce03c77;
  animation:combinePulse 1.5s ease-in-out infinite;
}
.combine-spark{
  position:absolute;width:4px;height:4px;border-radius:50%;pointer-events:none;z-index:3;
  background:#b8ffa8;box-shadow:0 0 6px #4ff035,0 0 2px #fff;
  animation:chestSparkFloat 1.35s ease-out infinite;
}
.combine-spark.s1{left:15%;bottom:14%;animation-delay:0s}
.combine-spark.s2{right:15%;bottom:22%;animation-delay:.45s;width:3px;height:3px}
.combine-spark.s3{left:48%;bottom:8%;animation-delay:.9s;width:3.5px;height:3.5px}
@keyframes combinePulse{
  0%,100%{box-shadow:inset 0 0 8px #5ce03c44,0 0 6px #5ce03c66}
  50%{box-shadow:inset 0 0 14px #7cff5e88,0 0 12px #5ce03caa}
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
.inv-grid{
  display:grid;grid-template-columns:repeat(5,var(--bag-slot-sz,50px));
  grid-auto-rows:var(--bag-slot-sz,50px);
  justify-content:space-between;align-content:start;gap:3px;
  width:100%;flex:0 0 auto;min-height:0;margin:0;
  overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
  touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#7d6644 rgba(0,0,0,0.45);
  padding:5px 4px 4px;background:rgba(0,0,0,0.7);border:1px solid #6b563c;border-top:none;border-radius:0 0 4px 4px;
  box-sizing:border-box;position:relative;z-index:2;
}
.inv-grid::-webkit-scrollbar{width:5px}
.inv-grid::-webkit-scrollbar-track{background:rgba(0,0,0,0.35);border-radius:3px}
.inv-grid::-webkit-scrollbar-thumb{background:#7d6644;border-radius:3px}
.inv-grid .inv-slot{
  width:var(--bag-slot-sz,50px);height:var(--bag-slot-sz,50px);
  aspect-ratio:auto;min-width:0;min-height:0;touch-action:pan-y;
}

/* Yellow Sell Area sitting cleanly above the Bag stage */
.inv-sell-wrap{
  position:relative;display:flex;flex-direction:column;align-items:stretch;width:100%;
  flex:0 0 auto;min-height:46px;z-index:26;margin-bottom:0;
}
#inv-overlay:not(.no-trade):not(.bag-only) .inv-sell-wrap{flex:0 0 auto;min-height:46px;max-height:58px}
.inv-sellbar{
  position:relative;width:100%;height:100%;min-height:46px;flex:1 1 auto;
  padding:5px 8px 15px;border-radius:4px;
  background:#f7c948;color:#14120c;border:1.5px solid #161510;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  text-align:center;font:900 11.5px/1.1 system-ui;letter-spacing:.4px;touch-action:none;
  transition:background .12s ease;box-sizing:border-box;
}
#inv-overlay:not(.no-trade):not(.bag-only) .inv-sellbar{min-height:46px}
.inv-sellbar [data-sell-right]{font:800 9px/1 system-ui;opacity:.84}
.inv-sellbar.hot{background:#ffe066;box-shadow:inset 0 0 0 2px #14120c}
.inv-sell-handle{
  position:absolute;left:50%;bottom:0;transform:translateX(-50%);
  width:64px;height:14px;background:rgba(20,18,12,0.14);border:none;border-top:1px solid #1615103d;border-radius:4px 4px 0 0;
  color:#14120c;font:900 10px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:pointer;padding:0;text-shadow:none;touch-action:none;
}
.inv-bag-stage{
  position:relative;width:100%;flex:0 1 auto;min-height:0;
  display:flex;flex-direction:column;gap:0;overflow:hidden;border-radius:4px;
}
#inv-overlay:not(.no-trade) .shop-drawer{border-radius:4px}

/* Pull-down Shop Drawer covering ONLY the 5x5 inventory grid area (solid opaque dark backdrop) */
.shop-drawer{
  position:absolute;inset:0;z-index:25;
  background:#12100d;border:1.5px solid #7a6346;border-radius:4px;color:#f5efe0;
  display:flex;flex-direction:column;gap:4px;
  padding:5px 6px 24px;
  box-shadow:0 6px 18px #000000cc;
  will-change:transform;
}
.shop-drawer.animating{transition:transform .22s cubic-bezier(.22,1,.36,1)}
.shop-drawer[hidden]{display:none}
.shop-handle{
  position:absolute;left:50%;bottom:2px;transform:translateX(-50%);
  width:64px;height:18px;background:#f7c948;border:1.5px solid #161510;border-radius:3px;
  color:#14120c;font:900 11px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:grab;padding:0;text-shadow:none;touch-action:none;
}
.shop-handle:active,.inv-sell-handle:active{cursor:grabbing}
.shop-head{display:flex;align-items:center;justify-content:flex-start;padding:0 2px;touch-action:none}
.shop-head h3{margin:0;font:800 11.5px/1 system-ui;letter-spacing:.5px;color:#fff7e2}
.shop-tabs{display:flex;gap:2px;border-bottom:1.5px solid #2b241c}
.shop-tab{
  flex:1;min-height:32px;padding:6px 4px;border:1px solid #3c3328;border-bottom:none;border-radius:4px 4px 0 0;
  background:#1c1712;color:#d6c8a4;font:800 11px/1 system-ui;letter-spacing:.4px;
  cursor:pointer;text-shadow:none;
}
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
  position:relative;height:40px;width:100%;display:flex;align-items:center;justify-content:center;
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
  open(): void;
  openWithShop(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  addItem(itemId: string): boolean;
  getBagCapacity(): number;
  setBagCapacity(cap: number): void;
  expandBag(delta: number): number;
  setGold(amount: number): void;
  setLevel(level: number): void;
  setVitals(vitals: InventoryVitals): void;
  setCanEquip(allowed: boolean): void;
  setCanTrade(allowed: boolean): void;
  restockShop(): void;
  refresh(): void;
}

export function createInventoryUI(options: {
  mount: HTMLElement;
  equipped: EquippedMap;
  bag: Bag;
  bagCapacity?: number;
  sheet: ActorSheet;
  onChange: () => void;
  onGoldChange?: (delta: number) => void;
  onConsume?: (lootId: string) => string | { consumed: boolean; message: string };
  onDropItem?: (itemId: string, count: number) => void;
  onOverflowDrop?: (itemId: string, count: number) => void;
  onBlockedAction?: (msg: string) => void;
  getDiscoveryCtx?: () => DiscoveryCtx;
  getHeroStats?: () => ComputedStats;
}): InventoryController {
  const {
    mount,
    equipped,
    bag,
    sheet,
    onChange,
    onGoldChange,
    onConsume,
    onDropItem,
    onOverflowDrop,
    onBlockedAction,
    getDiscoveryCtx,
    getHeroStats,
  } = options;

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
          <canvas class="inv-preview" width="152" height="152"></canvas>
          <div class="inv-stats"></div>
        </div>
        <div class="inv-col" data-col="right"></div>
      </div>
      <div class="inv-sell-wrap">
        <div class="inv-sellbar" data-sellbar>
          <span data-sell-left>SELL AREA</span>
          <span data-sell-right>DRAG DOWN FOR SHOP</span>
        </div>
        <button type="button" class="inv-sell-handle" data-shop-open aria-label="Open shop">▼</button>
      </div>
      <div class="inv-bag-stage" data-bag-stage>
        <div class="inv-bag-body">
          <div class="inv-bag-tabs" role="tablist" aria-label="Bag filters">
            <button type="button" class="inv-bag-tab active" data-bag-tab="all" role="tab" aria-selected="true">All</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="armor" role="tab" aria-selected="false">Armor</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="weapons" role="tab" aria-selected="false">Weapons</button>
            <button type="button" class="inv-bag-tab" data-bag-tab="misc" role="tab" aria-selected="false">Misc</button>
          </div>
          <div class="inv-grid"></div>
        </div>
        <div class="shop-drawer" data-shop hidden>
          <div class="shop-head">
            <span class="shop-head-title"><img class="shop-trader-ico" src="./hud/goblin-trader.png" alt=""><h3>GOBLIN SHOP</h3></span>
          </div>
          <div class="shop-tabs">
            <button type="button" class="shop-tab active" data-tab="weapon">WEAPON</button>
            <button type="button" class="shop-tab" data-tab="armor">ARMOR</button>
            <button type="button" class="shop-tab" data-tab="misc">MISC</button>
          </div>
          <div class="shop-grid" data-shop-grid></div>
          <div class="shop-foot">
            <div class="shop-note" data-shop-note>Tap an item to buy.</div>
            <button type="button" class="shop-refresh" data-shop-refresh>
              REFRESH <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><span>${REFRESH_COST}</span>
            </button>
          </div>
          <button type="button" class="shop-handle" data-shop-close aria-label="Close shop">▲</button>
        </div>
      </div>
    </div>
    <span data-gold hidden>0</span>
    <span data-count hidden>0/${bag.getCapacity()}</span>
    <div class="inv-card-backdrop" data-item-card-wrap hidden>
      <div class="inv-card" data-item-card role="dialog" aria-label="Item details"></div>
    </div>
  `;
  mount.appendChild(root);

  const leftStack = root.querySelector<HTMLElement>(".inv-left-stack")!;
  const paperdollEl = root.querySelector<HTMLElement>(".inv-paperdoll")!;
  const sellWrapEl = root.querySelector<HTMLElement>(".inv-sell-wrap")!;
  const bagTabsEl = root.querySelector<HTMLElement>(".inv-bag-tabs")!;
  const leftCol = root.querySelector<HTMLElement>('[data-col="left"]')!;
  const rightCol = root.querySelector<HTMLElement>('[data-col="right"]')!;
  const preview = root.querySelector<HTMLCanvasElement>(".inv-preview")!;
  const previewCtx = preview.getContext("2d")!;
  const statsEl = root.querySelector<HTMLElement>(".inv-stats")!;
  const goldEl = root.querySelector<HTMLElement>("[data-gold]")!;
  const levelEl = root.querySelector<HTMLElement>(".inv-title small")!;
  const countEl = root.querySelector<HTMLElement>("[data-count]")!;
  const bagTabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-bag-tab]"));
  const bagStage = root.querySelector<HTMLElement>("[data-bag-stage]")!;
  const gridEl = root.querySelector<HTMLElement>(".inv-grid")!;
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

  let note = "Tap: equip/use · Hold: info · Drag out: drop";
  let shopNote = "Tap an item to buy it.";
  let gold = 0;
  let spinFrame = 0;
  let coinTick = 0;
  let activeTab: ShopCategory = "weapon";
  let activeBagTab: BagTab = "all";
  let shopOpen = false;
  let canEquip = true;
  let canTrade = false;
  let suppressCloseUntil = 0;
  root.classList.add("no-trade");
  const stock: Record<ShopCategory, (string | null)[]> = {
    weapon: rollShopStock("weapon", 6, getDiscoveryCtx?.()),
    armor: rollShopStock("armor", 6, getDiscoveryCtx?.()),
    misc: rollShopStock("misc", 6, getDiscoveryCtx?.()),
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

  function advanceChestSpins() {
    if (root.hidden) return;
    spinFrame = (spinFrame + 1) % 8;
    const imgs = root.querySelectorAll<HTMLImageElement>("img[data-chest]");
    for (const img of imgs) {
      const chest = CHESTS[img.dataset.chest!];
      if (chest) img.src = chest.frames[spinFrame];
    }
    coinTick = (coinTick + 1) % 24;
    const coinSrc = COIN_FRAMES[Math.min(8, coinTick)];
    const coins = root.querySelectorAll<HTMLImageElement>("img[data-coin]");
    for (const img of coins) {
      if (img.src !== coinSrc) img.src = coinSrc;
    }
  }
  window.setInterval(advanceChestSpins, 160);

  function applyGoldDelta(delta: number) {
    gold = Math.max(0, gold + delta);
    onGoldChange?.(delta);
    goldEl.textContent = String(gold);
  }

  function renderIcon(itemId: string): HTMLElement {
    if (isChest(itemId)) {
      const chest = CHESTS[itemId];
      const img = document.createElement("img");
      img.src = chest.frames[spinFrame];
      img.alt = chest.name;
      img.draggable = false;
      img.dataset.chest = itemId;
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

  function formatStats(itemId: string): string {
    const s = ITEMS[itemId]?.stats;
    if (!s) return "";
    const parts: string[] = [];
    if (s.hp) parts.push(`+${s.hp} HP`);
    if (s.ep) parts.push(`+${s.ep} EP`);
    if (s.power) parts.push(`+${s.power} PWR`);
    if (s.speed) parts.push(`+${s.speed} SPD`);
    return parts.join(" · ");
  }

  function closeItemCard() {
    cardWrap.hidden = true;
  }
  cardWrap.addEventListener("pointerdown", e => {
    if (e.target === cardWrap) {
      e.stopPropagation();
      suppressCloseUntil = performance.now() + 260;
      closeItemCard();
    }
  });

  function openItemCard(itemId: string) {
    const item = ITEMS[itemId];
    const chest = CHESTS[itemId];
    const loot = LOOT[itemId];
    if (!item && !chest && !loot) return;

    const title = item ? item.name : chest ? chest.name : loot.name;
    const starNum = item ? item.star : loot?.star;
    const subParts: string[] = [];
    if (starNum !== undefined) subParts.push(`${starNum}★`);
    if (item) {
      subParts.push(item.grade);
      subParts.push(item.category === "weapon" ? "Weapon" : item.slot);
    } else if (chest) {
      subParts.push(`${chest.tier} Chest`);
    } else if (loot) {
      subParts.push(
        loot.unlockAbility
          ? "HUD Artifact"
          : loot.grantGrace
            ? "Sacred Grace · Stackable"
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
      if (item.stats.hp) chips.push({ text: `+${item.stats.hp} HP` });
      if (item.stats.ep) chips.push({ text: `+${item.stats.ep} EP`, cls: "ep" });
      if (item.stats.power) chips.push({ text: `+${item.stats.power} PWR`, cls: "pwr" });
      if (item.stats.speed) chips.push({ text: `+${item.stats.speed} SPD`, cls: "spd" });
      if (item.stats.energy) chips.push({ text: `+${item.stats.energy} ENR`, cls: "enr" });
      if (item.stats.luck) chips.push({ text: `+${item.stats.luck} LCK`, cls: "lck" });
    } else if (loot) {
      if (loot.unlockAbility) chips.push({ text: "Unlocks HUD Slot", cls: "pwr" });
      if (loot.grantGrace) chips.push({ text: `+${loot.grantGrace} Grace`, cls: "pwr" });
      if (loot.healHp) chips.push({ text: `+${loot.healHp} HP` });
      if (loot.restoreEp) chips.push({ text: `+${loot.restoreEp} EP`, cls: "ep" });
      const fmtDur = (sec: number) => (sec >= 60 ? `${Math.round(sec / 60)}m` : `${sec}s`);
      if (loot.powerBoostSec) chips.push({ text: `+5 PWR (${fmtDur(loot.powerBoostSec)})`, cls: "pwr" });
      if (loot.speedBoostSec) chips.push({ text: `Haste (${fmtDur(loot.speedBoostSec)})`, cls: "spd" });
    }

    const ab = item?.category === "weapon" ? getWeaponAbility(itemId) : null;
    const descText = item
      ? item.nextId
        ? `Combine 3 matching ${item.star}★ copies to forge a stronger ${item.star + 1}★ piece.`
        : "Max star tier (3★) for this grade."
      : chest
        ? `Tap in bag to open. Contains randomized gear, weapons, or bonus gold.`
        : loot.description;

    const sellVal = getSellPrice(itemId);
    const buyVal = getItemPrice(itemId);

    cardEl.innerHTML = "";
    const top = document.createElement("div");
    top.className = "inv-card-top";
    const iconBox = document.createElement("div");
    iconBox.className = "inv-card-icon";
    iconBox.appendChild(renderIcon(itemId));
    if (starNum !== undefined) {
      const st = document.createElement("span");
      st.className = "inv-star";
      st.style.color = STAR_COLOR[starNum];
      st.textContent = `${starNum}★`;
      iconBox.appendChild(st);
    }
    const head = document.createElement("div");
    head.className = "inv-card-head";
    const nameEl = document.createElement("div");
    nameEl.className = "inv-card-name";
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

    cardWrap.hidden = false;
    sfx.play("ui_click", 0.7);
  }

  /** Attach tap-and-hold (300ms) info card + normal tap onto non-draggable slots (equipped/shop). */
  function attachHoldOrTap(el: HTMLElement, itemId: string, onTap: () => void) {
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
        openItemCard(itemId);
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

  function applyShopOffset(offset: number, travel: number) {
    // offset: -travel (closed above bag) -> 0 (open covering bag)
    const clamped = Math.max(-travel, Math.min(0, offset));
    shopDrawer.style.transform = `translateY(${clamped}px)`;
    shopCloseBtn.textContent = clamped > -travel * 0.5 ? "▲" : "▼";
  }

  function setShopOpen(open: boolean, animate = false) {
    if (open && !canTrade) return;
    const token = ++shopAnimToken;
    shopOpen = open;
    if (!canEquip && !root.hidden) sizePreviewTo2xGamePixels();
    if (open) {
      renderShop();
      const wasHidden = shopDrawer.hidden;
      shopDrawer.hidden = false;
      shopOpenBtn.style.visibility = "hidden";
      const travel = getShopTravel();
      if (animate) {
        if (wasHidden) {
          shopDrawer.classList.remove("animating");
          applyShopOffset(-travel, travel);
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
      shopOpenBtn.style.visibility = "";
      shopCloseBtn.textContent = "▲";
      return;
    }

    const travel = getShopTravel();
    shopDrawer.classList.add("animating");
    applyShopOffset(-travel, travel);
    const finishClose = () => {
      if (token !== shopAnimToken) return;
      shopDrawer.classList.remove("animating");
      shopDrawer.style.transform = "";
      shopDrawer.hidden = true;
      shopOpenBtn.style.visibility = "";
      shopCloseBtn.textContent = "▲";
    };
    shopDrawer.addEventListener("transitionend", finishClose, { once: true });
    window.setTimeout(finishClose, 260);
  }

  // Interactive 1:1 pointer-tracked Shop drawer drag (DOWN from ▼/sellbar to open over bag, UP from ▲/header to close).
  function attachShopDrag(el: HTMLElement, mode: "open" | "close", tapToggles: boolean) {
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
        const started = mode === "open" ? dy > 3 : dy < -3;
        if (!dragging && started) {
          dragging = true;
          ++shopAnimToken;
          if (mode === "open") {
            renderShop();
            shopDrawer.hidden = false;
          }
          shopOpenBtn.style.visibility = "hidden";
          shopDrawer.classList.remove("animating");
          travel = getShopTravel();
        }
        if (!dragging) return;
        const now = performance.now();
        const dt = Math.max(1, now - lastT);
        velocity = (ev.clientY - lastY) / dt;
        lastY = ev.clientY;
        lastT = now;

        const baseOffset = mode === "open" ? -travel : 0;
        currentOffset = Math.max(-travel, Math.min(0, baseOffset + dy));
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
            setShopOpen(mode === "close", true);
            return;
          }
          let shouldOpen: boolean;
          if (velocity > 0.35) shouldOpen = true;
          else if (velocity < -0.35) shouldOpen = false;
          else if (mode === "open") shouldOpen = currentOffset > -travel * 0.72;
          else shouldOpen = currentOffset > -travel * 0.28;
          setShopOpen(shouldOpen, true);
        } else if (!cancelled && tapToggles) {
          suppressCloseUntil = performance.now() + 180;
          setShopOpen(mode === "open", true);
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

  attachShopDrag(shopOpenBtn, "open", true);
  attachShopDrag(sellBar, "open", true);
  attachShopDrag(shopCloseBtn, "close", true);
  attachShopDrag(shopHead, "close", false);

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
      activeTab = tabBtn.dataset.tab as ShopCategory;
      shopTabs.forEach(t => t.classList.toggle("active", t === tabBtn));
      renderShop();
    };
  }

  shopRefreshBtn.onclick = () => {
    if (gold < REFRESH_COST) {
      shopNote = `Need ${REFRESH_COST}G to refresh.`;
      shopNoteEl.textContent = shopNote;
      return;
    }
    applyGoldDelta(-REFRESH_COST);
    stock[activeTab] = rollShopStock(activeTab, 6, getDiscoveryCtx?.());
    shopNote = `Refreshed ${activeTab.toUpperCase()} shop (-${REFRESH_COST}G).`;
    renderShop();
  };

  function renderShop() {
    shopNoteEl.textContent = shopNote;
    const offers = stock[activeTab];
    const cards: HTMLButtonElement[] = [];
    offers.forEach((id, idx) => {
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
        card.title = item
          ? `${item.name} (${item.star}★) ${formatStats(id)} — ${price}G`
          : chest
            ? `${chest.name} — ${price}G`
            : `${loot.name} (${loot.description}) — ${price}G`;
        art.appendChild(renderIcon(id));
        if (loot?.unlockAbility) {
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
        const starVal = item ? item.star : loot?.star;
        if (starVal !== undefined) {
          const star = document.createElement("span");
          star.className = "inv-star";
          star.style.color = STAR_COLOR[starVal];
          star.textContent = `${starVal}★`;
          art.appendChild(star);
        }
        priceBar.innerHTML = `<img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><span>${price}</span>`;
        attachHoldOrTap(card, id, () => {
          if (!bag.canAdd(id, 1)) {
            shopNote = "Bag is full. Sell or combine items first.";
            shopNoteEl.textContent = shopNote;
            return;
          }
          if (gold < price) {
            shopNote = `Not enough gold (need ${price}G).`;
            shopNoteEl.textContent = shopNote;
            return;
          }
          applyGoldDelta(-price);
          sfx.play("coin_pickup");
          bag.add(id, 1);
          offers[idx] = null;
          const label = item ? `${item.name} (${item.star}★)` : chest ? chest.name : loot.name;
          shopNote = `Bought ${label} for ${price}G.`;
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
    return !item;
  }

  let activeDragUid: number | null = null;

  /**
   * Attach horizontal-drag-to-sell/drop bound to immutable `slotUid` (immune to live auto-loot / arrow-fire re-sorts)
   * while preserving native vertical touch scroll and instant tap behavior.
   */
  function attachDragToSell(btn: HTMLButtonElement, slotUid: number, itemId: string, onTap: () => void) {
    btn.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const startScrollTop = gridEl.scrollTop;
      let dragging = false;
      let scrolling = false;
      let held = false;
      let ghost: HTMLDivElement | null = null;
      let ghostQtyEl: HTMLSpanElement | null = null;
      const sellVal = getSellPrice(itemId);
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
        openItemCard(itemId);
      }, 300);

      const isOverSell = (cx: number, cy: number) => {
        if (!canTrade) return false;
        const r = sellBar.getBoundingClientRect();
        return cx >= r.left && cx <= r.right && cy >= r.top - 12 && cy <= r.bottom + 24;
      };
      const isOutsideInv = (cx: number, cy: number) => {
        const r = leftStack.getBoundingClientRect();
        return cx < r.left - 10 || cx > r.right + 10 || cy < r.top - 10 || cy > r.bottom + 10;
      };
      let ghostTag: HTMLSpanElement | null = null;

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
          // Capture on persistent overlay root so mid-drag bag refreshes never detach the capture target!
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
          const starVal = ITEMS[itemId]?.star ?? LOOT[itemId]?.star;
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
        gridEl.querySelector<HTMLElement>(`[data-slot-uid="${slotUid}"]`)?.classList.remove("dragging");
        ghost?.remove();
        ghost = null;
        ghostTag = null;
        ghostQtyEl = null;
        sellBar.classList.remove("hot");
        sellLeft.textContent = "SELL AREA";
        sellRight.textContent = "DRAG DOWN FOR SHOP";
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
            ? `${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`
            : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
          applyGoldDelta(earned);
          sfx.play("coin_pickup");
          note = `Sold ${soldName}${taken > 1 ? ` ×${taken}` : ""} for +${earned}G`;
          onChange();
          refresh();
        } else if (droppedOutside) {
          const taken = bag.removeByUid(slotUid);
          if (taken <= 0) return;
          const dropName = ITEMS[itemId]
            ? `${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`
            : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
          onDropItem?.(itemId, taken);
          note = `Dropped ${dropName}${taken > 1 ? ` ×${taken}` : ""}`;
          onChange();
          refresh();
        } else if (!wasDragging && !wasScrolling && !wasHeld) {
          onTap();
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
  }

  let pendingCombineVfx: { itemId: string; equippedSlot?: EquipSlot; createdUid?: number } | null = null;

  function appendCombineSparks(btn: HTMLElement) {
    for (const cls of ["s1", "s2", "s3"]) {
      const sp = document.createElement("span");
      sp.className = `combine-spark ${cls}`;
      btn.appendChild(sp);
    }
  }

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

  function triggerCombine(itemId: string): boolean {
    const res = combineThree(bag, itemId, equipped);
    if (!res) return false;
    const nextItem = ITEMS[res.created];
    sfx.playCombine(nextItem?.star ?? 1);
    pendingCombineVfx = { itemId: res.created, equippedSlot: res.equippedSlot, createdUid: res.createdUid };
    note = res.autoEquipped
      ? `Combined & equipped ${nextItem.name} (${nextItem.star}★) · ${formatStats(res.created)}`
      : `Combined into ${nextItem.name} (${nextItem.star}★) · ${formatStats(res.created)}`;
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
      btn.classList.add("filled", `eq-q${item.star}`);
      if (matched) {
        btn.classList.add("match");
        appendCombineSparks(btn);
      }
      btn.title = matched
        ? `${item.name} (${item.star}★) — Tap to COMBINE 3× into ${item.star + 1}★!`
        : `${item.name} (${item.star}★) ${formatStats(id)}`;
      btn.appendChild(renderIcon(id));
      const star = document.createElement("span");
      star.className = "inv-star";
      star.style.color = STAR_COLOR[item.star];
      star.textContent = `${item.star}★`;
      btn.appendChild(star);
      attachHoldOrTap(btn, id, () => {
        if (matched && triggerCombine(id)) return;
        if (!canEquip) {
          onBlockedAction?.("Equip gear at Camp.");
          return;
        }
        if (!bag.canAdd(id, 1)) {
          note = "Bag is full.";
          onBlockedAction?.("Bag is full!");
          refresh();
          return;
        }
        delete equipped[slot];
        bag.add(id, 1);
        sfx.play("equip_gear");
        note = `Unequipped ${item.name} (${item.star}★)`;
        onChange();
        refresh();
      });
    } else if (slot === "weapon2" && equipped.weapon1 && ITEMS[equipped.weapon1]?.twoHanded) {
      // Two-handed bow: off-hand shows a dimmed ghost of the bow and stays locked.
      btn.classList.add("eq-locked");
      btn.title = "Two-handed bow uses both hands";
      const ghost = renderIcon(equipped.weapon1);
      ghost.style.opacity = "0.35";
      btn.appendChild(ghost);
    } else {
      btn.textContent = label;
    }
    return btn;
  }

  let visibleBagRows = 5;
  let lastFilteredCount = 0;

  function sizePreviewTo2xGamePixels(filteredCount = lastFilteredCount) {
    lastFilteredCount = filteredCount;
    // Dynamically match #hud-lower's real height so Inventory NEVER intersects or overlaps the HUD on any device.
    const hudLower = document.querySelector<HTMLElement>("#hud-lower");
    const padBottom = hudLower && hudLower.offsetHeight > 0 ? hudLower.offsetHeight + 8 : 162;
    root.style.paddingBottom = `${padBottom}px`;
    // Keep preview at exact integer 2x scale (152px CSS for 152px canvas cropping 76x76 art px -> 2x64 = 128px char, zero fractional scaling).
    preview.style.width = "152px";
    preview.style.height = "152px";

    // Compute exact rigid 1:1 square slot size & adaptive visible row count so slots never squish or overlap on mobile browsers.
    const stackW = leftStack.clientWidth || Math.min(304, Math.max(220, (root.clientWidth || window.innerWidth) - 76));
    const gap = 3;
    const innerW = Math.max(180, stackW - 16); // 2px borders + 8px padding + 6px scrollbar margin
    const slotSz = Math.max(34, Math.floor((innerW - gap * 4) / 5));
    gridEl.style.setProperty("--bag-slot-sz", `${slotSz}px`);

    const rootRect = root.getBoundingClientRect();
    const gridRect = gridEl.getBoundingClientRect();
    const gridPadY = 10; // 5px top + 4px bottom + 1px bottom border
    let availGridH: number;
    if (canEquip && rootRect.height > 0 && gridRect.top > rootRect.top) {
      // At Camp / Dev (top-aligned stack): measure exact space from .inv-grid top down to #hud-lower.
      availGridH = rootRect.bottom - padBottom - gridRect.top;
    } else {
      const rootStyle = window.getComputedStyle(root);
      const padTop = parseFloat(rootStyle.paddingTop) || 4;
      const availStackH = Math.max(220, (root.clientHeight || window.innerHeight) - padTop - padBottom);
      const paperH = canEquip ? (paperdollEl.offsetHeight || 226) + 3 : 0;
      const sellH = canTrade ? (sellWrapEl.offsetHeight || 48) + 3 : 0;
      const tabsH = bagTabsEl.offsetHeight || 42;
      availGridH = availStackH - paperH - sellH - tabsH - 2;
    }
    const fitRows = Math.max(2, Math.floor((Math.max(0, availGridH) - gridPadY + gap) / (slotSz + gap)));
    // Adaptive row display:
    // - At Camp (or with Shop drawer open on the road): show whole unclipped square rows fitting cleanly above HUD.
    // - While running (Bag-only): show exact filled rows (min 1 row, max 3 scrollable rows).
    let displayRows: number;
    if (canEquip) {
      visibleBagRows = fitRows;
      displayRows = fitRows;
    } else if (shopOpen) {
      visibleBagRows = Math.min(5, fitRows);
      displayRows = visibleBagRows;
    } else {
      const filledRows = Math.max(1, Math.ceil(filteredCount / 5));
      visibleBagRows = Math.min(3, fitRows, filledRows);
      displayRows = visibleBagRows;
    }
    const snappedGridH = displayRows * slotSz + Math.max(0, displayRows - 1) * gap + gridPadY;
    gridEl.style.height = `${snappedGridH}px`;
    gridEl.style.maxHeight = `${snappedGridH}px`;
  }
  window.addEventListener("resize", () => {
    if (!root.hidden) sizePreviewTo2xGamePixels();
  });

  let lastStatsSig = "";
  function renderStatsPanel(force = false) {
    const st = getHeroStats?.();
    const totals = sumEquipmentStats(equipped);
    const cap4 = (n: number) => Math.min(9999, Math.max(0, Math.round(n)));
    const pwrVal = cap4(st ? st.power : totals.power);
    const spdVal = cap4(st ? st.speed : totals.speed);
    const enrVal = cap4(st ? st.energy : totals.energy);
    const lckVal = cap4(st ? st.luck : totals.luck);
    const sig = `${pwrVal}:${spdVal}:${enrVal}:${lckVal}`;
    if (!force && sig === lastStatsSig) return;
    lastStatsSig = sig;
    statsEl.innerHTML = `
      <div class="inv-stat-row st-pwr" data-stat-info="power"><small>Power</small><span>${pwrVal}</span></div>
      <div class="inv-stat-row st-spd" data-stat-info="speed"><small>Speed</small><span>${spdVal}</span></div>
      <div class="inv-stat-row st-enr" data-stat-info="energy"><small>Energy</small><span>${enrVal}</span></div>
      <div class="inv-stat-row st-lck" data-stat-info="luck"><small>Luck</small><span>${lckVal}</span></div>
    `;
    statsEl.querySelectorAll<HTMLElement>("[data-stat-info]").forEach(row => {
      row.addEventListener("click", () => {
        const cur = getHeroStats?.();
        if (!cur) return;
        const key = row.dataset.statInfo as CoreStatKey;
        if (key === "power") {
          note = `Power ${cur.power}: ×${cur.damageAmp.toFixed(2)} DMG · ${Math.round(cur.critChance * 100)}% Crit · ×${cur.epCostMult.toFixed(2)} EP`;
        } else if (key === "speed") {
          note = `Speed ${cur.speed}: ${Math.round(cur.moveSpeed)} Move · ${cur.attackSpeed.toFixed(2)}/s · ${Math.round(cur.blockChance * 100)}% Blk · ${Math.round(cur.dodgeChance * 100)}% Ddg`;
        } else if (key === "energy") {
          note = `Energy ${cur.energy}: ${cur.maxHp} HP (${cur.hpRegen.toFixed(1)}/s) · ${cur.maxEp} EP (${cur.epRegen.toFixed(1)}/s)`;
        } else {
          note = `Luck ${cur.luck}: ×${cur.dropRateMult.toFixed(2)} Drops · ×${cur.rareFindMult.toFixed(2)} Rare · ${Math.round(cur.accuracy * 100)}% Acc`;
        }
        onBlockedAction?.(note);
      });
    });
  }

  function refresh() {
    const bagCap = bag.getCapacity();
    sheet.drawSouthIdle(previewCtx, preview.width, preview.height);
    renderStatsPanel(true);
    goldEl.textContent = String(gold);
    const allEntries = bag.slots;
    countEl.textContent = `${allEntries.length}/${bagCap}`;

    const combinable = findCombinableGroups(bag, equipped);
    const matchBagUidSet = new Set(combinable.flatMap(g => g.bagUids));
    const matchEquipSet = new Set(combinable.flatMap(g => g.equippedSlots));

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
    // Measure exact available grid height AFTER paperdoll, stats, equip columns, and active tab filtering are known.
    sizePreviewTo2xGamePixels(entries.length);

    const prevScrollTop = gridEl.scrollTop;
    const filledRows = Math.max(1, Math.ceil(entries.length / 5));
    const targetRows = canEquip
      ? Math.max(visibleBagRows, filledRows + (entries.length > visibleBagRows * 5 ? 1 : 0))
      : shopOpen
        ? Math.max(visibleBagRows, filledRows)
        : filledRows;
    const totalCells = Math.min(bagCap, Math.max(5, targetRows * 5));
    const cells: HTMLButtonElement[] = [];
    for (let i = 0; i < totalCells; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inv-slot";
      const entry = entries[i];
      const id = entry?.id;
      if (entry) {
        btn.dataset.slotUid = String(entry.uid);
        if (activeDragUid === entry.uid) btn.classList.add("dragging");
      }
      if (entry && id && isChest(id)) {
        const chest = CHESTS[id];
        btn.classList.add("filled", "chest-slot");
        if (id.includes("red")) btn.classList.add("chest-red");
        else if (id.includes("prismatic")) btn.classList.add("chest-prism");
        btn.title = `${chest.name}${entry.qty > 1 ? ` ×${entry.qty}` : ""} (tap to open${canTrade ? `, drag to sell for ${chest.sellPrice}G each` : ", drag out to drop"})`;
        btn.appendChild(renderIcon(id));
        for (const cls of ["s1", "s2", "s3"]) {
          const sp = document.createElement("span");
          sp.className = `chest-spark ${cls}`;
          btn.appendChild(sp);
        }
        if (entry.qty > 1) {
          const qty = document.createElement("span");
          qty.className = "inv-qty";
          qty.textContent = `×${entry.qty}`;
          btn.appendChild(qty);
        }
        attachDragToSell(btn, entry.uid, id, () => {
          if (bag.removeByUid(entry.uid, 1) <= 0) return;
          sfx.play("chest_open");
          const reward = openChest(id, getDiscoveryCtx?.());
          const gained: string[] = [];
          let spilledCount = 0;
          for (const itemId of reward.items) {
            const { spilled } = bag.addOrSpill(itemId, 1, onOverflowDrop ?? onDropItem);
            spilledCount += spilled;
            const it = ITEMS[itemId];
            const lt = LOOT[itemId];
            const ch = CHESTS[itemId];
            const name = it ? `${it.name} (${it.star}★)` : lt ? lt.name : ch ? ch.name : itemId;
            gained.push(spilled > 0 ? `${name} (ground)` : name);
          }
          if (reward.gold > 0) {
            applyGoldDelta(reward.gold);
            gained.push(`+${reward.gold}G`);
          }
          note = gained.length
            ? `Opened ${chest.name}: ${gained.join(", ")}`
            : `Opened ${chest.name}: empty!`;
          if (spilledCount > 0) {
            onBlockedAction?.(`Bag full · Spilled ${spilledCount} chest reward${spilledCount > 1 ? "s" : ""} on ground`);
          }
          onChange();
          refresh();
        });
      } else if (entry && id && isLoot(id)) {
        const loot = LOOT[id];
        const isRelic = Boolean(loot.unlockAbility);
        const isGrace = Boolean(loot.grantGrace);
        const canConsume = Boolean(
          isRelic || isGrace || loot.healHp || loot.restoreEp || loot.speedBoostSec || loot.powerBoostSec
        );
        btn.classList.add("filled");
        if (isRelic) {
          btn.classList.add("relic-slot");
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag relic";
          tag.textContent = "RELIC";
          btn.appendChild(tag);
        } else if (isGrace) {
          btn.classList.add("grace-slot");
          const tag = document.createElement("span");
          tag.className = "inv-cons-tag grace";
          tag.textContent = "GRACE";
          btn.appendChild(tag);
        } else if (canConsume) {
          btn.classList.add("cons-slot");
          const tag = document.createElement("span");
          if (loot.cookable) {
            btn.classList.add("cons-raw");
            tag.className = "inv-cons-tag raw";
            tag.textContent = "RAW";
          } else if (loot.isDrink) {
            btn.classList.add("cons-ep");
            tag.className = "inv-cons-tag ep";
            tag.textContent = "EP";
          } else if (loot.isFood) {
            btn.classList.add("cons-hp");
            tag.className = "inv-cons-tag hp";
            tag.textContent = "HP";
          } else {
            btn.classList.add("cons-buff");
            tag.className = "inv-cons-tag buff";
            tag.textContent = "BUFF";
          }
          if (loot.star !== undefined) btn.classList.add(`cons-q${loot.star}`);
          btn.appendChild(tag);
        } else if (loot.isFuel || loot.isKindling) {
          const tag = document.createElement("span");
          tag.className = `inv-cons-tag ${loot.isFuel ? "fuel" : "kindling"}`;
          tag.textContent = loot.isFuel ? "WOOD" : "FIRE";
          btn.appendChild(tag);
        }
        btn.title = `${loot.name}${entry.qty > 1 ? ` ×${entry.qty}` : ""} — ${loot.description} (${canConsume ? (isRelic ? "tap to unlock, " : "tap to use 1, ") : ""}hold for info${canTrade ? `, drag to sell for ${loot.sellPrice}G each` : ", drag out to drop"})`;
        btn.appendChild(renderIcon(id));
        if (loot.star !== undefined) {
          const star = document.createElement("span");
          star.className = "inv-star";
          star.style.color = STAR_COLOR[loot.star];
          star.textContent = `${loot.star}★`;
          btn.appendChild(star);
        }
        if (entry.qty > 1) {
          const qty = document.createElement("span");
          qty.className = "inv-qty";
          qty.textContent = `×${entry.qty}`;
          btn.appendChild(qty);
        }
        attachDragToSell(btn, entry.uid, id, () => {
          if (!canConsume) {
            note = canTrade
              ? `${loot.name}: drag to Sell Area for ${loot.sellPrice}G${entry.qty > 1 ? ` each` : ""}.`
              : `${loot.name}: sell to Goblin Trader (+${loot.sellPrice}G${entry.qty > 1 ? ` each` : ""}).`;
            refresh();
            return;
          }
          if (!bag.findByUid(entry.uid)) return;
          const res = onConsume ? onConsume(id) : `Used ${loot.name} (${loot.description})`;
          const consumed = typeof res === "string" ? true : res.consumed;
          note = typeof res === "string" ? res : res.message;
          if (consumed) bag.removeByUid(entry.uid, 1);
          onChange();
          refresh();
        });
      } else if (entry && id && ITEMS[id]) {
        const item = ITEMS[id];
        const isMatched = matchBagUidSet.has(entry.uid);
        btn.classList.add("filled", `eq-q${item.star}`);
        btn.dataset.bagItem = id;
        if (isMatched) {
          btn.classList.add("match");
          appendCombineSparks(btn);
        }
        btn.title = isMatched
          ? `${item.name} (${item.star}★) — Tap to COMBINE 3× into ${item.star + 1}★!`
          : `${item.name} (${item.star}★) ${formatStats(id)} · Sell ${item.sellPrice}G`;
        btn.appendChild(renderIcon(id));
        const star = document.createElement("span");
        star.className = "inv-star";
        star.style.color = STAR_COLOR[item.star];
        star.textContent = `${item.star}★`;
        btn.appendChild(star);
        attachDragToSell(btn, entry.uid, id, () => {
          if (isMatched && triggerCombine(id)) return;
          if (!canEquip) {
            sfx.play("ui_click", 0.55);
            note = "Equip gear at Camp.";
            onBlockedAction?.("Equip gear at Camp.");
            return;
          }
          const live = bag.findByUid(entry.uid);
          if (!live || live.id !== id) return;
          let targetSlot: EquipSlot = item.slot;
          const mainIsTwoHanded = Boolean(equipped.weapon1 && ITEMS[equipped.weapon1]?.twoHanded);
          // Fill W2 offhand automatically when equipping a second weapon while W1 is occupied (never next to a two-handed bow).
          if (item.slot === "weapon1" && !item.twoHanded && !mainIsTwoHanded && equipped.weapon1 && !equipped.weapon2) {
            targetSlot = "weapon2";
          }
          const prev = equipped[targetSlot];
          equipped[targetSlot] = id;
          if (prev) bag.replaceByUid(entry.uid, prev);
          else bag.removeByUid(entry.uid, 1);
          // Two-handed bows take both hands: return off-hand weapon to bag, or spill onto ground if bag is 200/200 full.
          if (item.twoHanded && equipped.weapon2) {
            const offhandId = equipped.weapon2;
            delete equipped.weapon2;
            const { spilled } = bag.addOrSpill(offhandId, 1, onOverflowDrop ?? onDropItem);
            if (spilled > 0) {
              const offName = ITEMS[offhandId]?.name ?? offhandId;
              onBlockedAction?.(`Bag full · Spilled ${offName} on ground`);
            }
          }
          sfx.play("equip_gear");
          note = `Equipped ${item.name} (${item.star}★) · ${formatStats(id)}`;
          onChange();
          refresh();
        });
      }
      cells.push(btn);
    }
    gridEl.replaceChildren(...cells);
    gridEl.scrollTop = prevScrollTop;
    if (pendingCombineVfx) {
      const target = pendingCombineVfx;
      pendingCombineVfx = null;
      const star = ITEMS[target.itemId]?.star ?? 1;
      const slotEl = target.equippedSlot
        ? root.querySelector<HTMLElement>(`[data-eq-slot="${target.equippedSlot}"]`)
        : (target.createdUid
            ? gridEl.querySelector<HTMLElement>(`[data-slot-uid="${target.createdUid}"]`)
            : null) ?? gridEl.querySelector<HTMLElement>(`[data-bag-item="${target.itemId}"]`);
      if (slotEl) spawnCombineVfx(slotEl, star);
    }
    if (shopOpen) renderShop();
  }

  sheet.onUpdate(() => {
    if (!root.hidden) sheet.drawSouthIdle(previewCtx, preview.width, preview.height);
  });

  const setInvVisible = (open: boolean) => {
    if (!open) {
      closeItemCard();
      setShopOpen(false);
    }
    root.hidden = !open;
    mount.classList.toggle("inv-open", open);
    const hudBagCount = document.querySelector<HTMLElement>("#bag-count");
    if (hudBagCount) hudBagCount.textContent = open ? "CLOSE ×" : `${bag.length} / ${bag.getCapacity()}`;
    if (open) refresh();
  };

  // Tapping empty space inside the inventory overlay (not on slots/buttons/panels) closes it.
  root.addEventListener("click", e => {
    if (performance.now() < suppressCloseUntil) return;
    if (!cardWrap.hidden) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest("button, .inv-slot, .inv-grid, .inv-sellbar, .shop-drawer, .inv-stats, .inv-preview, .inv-card-backdrop, .inv-left-stack")
    ) {
      return;
    }
    setInvVisible(false);
  });

  return {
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
    addItem(itemId: string) {
      if (bag.add(itemId, 1) <= 0) return false;
      note = isChest(itemId)
        ? `Picked up ${CHESTS[itemId].name}`
        : isLoot(itemId)
          ? `Picked up ${LOOT[itemId].name}`
          : `Picked up ${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`;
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
    setVitals(_v: InventoryVitals) {
      // HP/EP/XP bars are shown live on the bottom HUD character bar; keep live buff/SP stat readout fresh.
      if (!root.hidden) renderStatsPanel(false);
    },
    setCanEquip(allowed: boolean) {
      if (canEquip === allowed) return;
      canEquip = allowed;
      root.classList.toggle("bag-only", !canEquip);
      if (!root.hidden) refresh();
    },
    setCanTrade(allowed: boolean) {
      if (canTrade === allowed) return;
      canTrade = allowed;
      root.classList.toggle("no-trade", !canTrade);
      if (!canTrade && shopOpen) setShopOpen(false, false);
      if (!root.hidden) refresh();
    },
    restockShop() {
      const ctx = getDiscoveryCtx?.();
      stock.weapon = rollShopStock("weapon", 6, ctx);
      stock.armor = rollShopStock("armor", 6, ctx);
      stock.misc = rollShopStock("misc", 6, ctx);
      if (shopOpen) renderShop();
    },
    refresh,
  };
}
