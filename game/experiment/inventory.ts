import { sfx } from "./audio";
import {
  ActorSheet,
  CHESTS,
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
  isChest,
  isLoot,
  openChest,
  rollShopStock,
  sumEquipmentStats,
} from "./equipment";

const STAR_COLOR = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
const BAG_SLOTS = 36; // 6 columns x 6 rows
const REFRESH_COST = 10;
const COIN_FRAMES = Array.from(
  { length: 9 },
  (_, i) => `./meadow/woodland/73ebaa4f-d3db-4452-b3fe-d9ce727fa243-${i}.png`
);

const STYLES = `
#inv-overlay{
  position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;
  background:#2d2f2de8;color:#f5efe0;font:12px/1.2 system-ui,sans-serif;
  padding:max(4px,env(safe-area-inset-top)) 8px 0;
  user-select:none;-webkit-user-select:none;gap:3px;overflow:hidden;
}
#inv-overlay[hidden]{display:none}
.inv-head{display:flex;align-items:center;justify-content:space-between;padding:0 2px;min-height:24px}
.inv-title{display:flex;align-items:baseline;justify-content:center;gap:6px;flex:1}
.inv-title b{font-size:13px;letter-spacing:.2px}
.inv-title small{color:#c9c4b6;font-size:11px}
.inv-close{
  background:#1f211f;border:1px solid #6b6e68;color:#fff4d8;
  width:24px;height:24px;padding:0;font:700 15px/1 system-ui;text-shadow:none;cursor:pointer;
}
.inv-paperdoll{
  display:grid;grid-template-columns:40px 1fr 40px;gap:5px;align-items:start;flex:0 0 auto;
}
.inv-col{display:flex;flex-direction:column;gap:3px;align-items:center}
.inv-center{
  display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;min-width:0;padding-top:2px;
}
.inv-preview{
  position:static;width:102px;height:102px;image-rendering:pixelated;
  background:radial-gradient(circle at 50% 65%,#434942 0%,#262926 70%);
  border:1px solid #4d514b;
}
.inv-vitals{width:100%;max-width:176px;display:flex;flex-direction:column;gap:2px}
.inv-meter{position:relative;height:12px;background:#161816;border:1px solid #454843;border-radius:2px;overflow:hidden}
.inv-meter i{position:absolute;inset:0 auto 0 0;display:block;width:100%}
.inv-meter span{position:relative;z-index:1;display:block;text-align:center;font:700 9px/11px system-ui;color:#fff;text-shadow:1px 1px 0 #000}
.inv-meter.hp i{background:linear-gradient(180deg,#6ce03d,#3eb31e)}
.inv-meter.ep i{background:linear-gradient(180deg,#3bc6ff,#1089d8)}
.inv-meter.xp{height:5px}
.inv-meter.xp i{background:linear-gradient(90deg,#d8d1be,#fff7d6)}
.inv-stats{
  display:flex;flex-wrap:wrap;justify-content:center;gap:4px;font-size:10px;color:#d8d2c2;
  background:#1e201ecc;padding:2px 6px;border:1px solid #454843;
}
.inv-slot{
  position:relative;width:36px;height:36px;padding:0;
  background:#232523;border:1px solid #595d57;color:#8e938b;
  display:flex;align-items:center;justify-content:center;
  font:600 9px/1 system-ui;text-shadow:none;cursor:pointer;touch-action:none;
}
.inv-slot.filled{background:#2a2d29;border-color:#8a8e84}
.inv-slot.match{border-color:#5ce03c;box-shadow:inset 0 0 0 1px #5ce03c}
.inv-slot.dragging{opacity:.35}
.inv-slot canvas,.inv-slot img{
  position:static;width:86%;height:86%;object-fit:contain;image-rendering:pixelated;display:block;pointer-events:none;
}
.inv-star{
  position:absolute;left:2px;bottom:1px;font:700 9px/1 system-ui;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000,0 -1px 0 #000;pointer-events:none;
}
.inv-bar{
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  border-top:2px solid #171917;padding-top:4px;flex:0 0 auto;
}
.inv-bar h3{margin:0;font:700 12px/1 system-ui;letter-spacing:.5px}
.inv-meta{display:flex;align-items:center;gap:8px;font-size:11px;color:#e5dec8}
.inv-coin{
  width:16px;height:16px;image-rendering:pixelated;object-fit:contain;
  display:inline-block;vertical-align:-3px;margin-right:3px;pointer-events:none;
}
.inv-info{
  display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto;
  min-height:24px;padding:3px 6px;background:#1f211f;border:1px solid #454843;font-size:11px;
}
.inv-combine{
  background:#4fd632;color:#0e1c0a;border:2px solid #16360e;padding:9px 18px;
  min-height:38px;font:900 15px/1 system-ui;letter-spacing:.5px;text-shadow:none;
  border-radius:6px;cursor:pointer;flex-shrink:0;box-shadow:0 2px 0 #16360e;
}
.inv-grid{
  display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;
  padding:3px;background:#1a1c1a;border:1px solid #3f423d;
  flex:1 1 auto;min-height:0;overflow-y:auto;align-content:start;
}
.inv-grid .inv-slot{width:100%;height:auto;aspect-ratio:1;min-width:28px}

/* Yellow Sell Area + Pull-up Shop handle along bottom */
.inv-sellbar{
  position:relative;margin:3px -8px 0;flex:0 0 auto;min-height:58px;
  padding:20px 10px max(18px,env(safe-area-inset-bottom));
  background:#f7c948;color:#14120c;border-top:2px solid #161510;
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  font:800 12px/1.1 system-ui;letter-spacing:.3px;touch-action:none;
  transition:background .12s ease;
}
.inv-sellbar.hot{background:#ffe066;box-shadow:inset 0 0 0 2px #14120c}
.inv-sell-handle{
  position:absolute;left:50%;top:-13px;transform:translateX(-50%);
  width:56px;height:18px;background:#f7c948;border:2px solid #161510;
  color:#14120c;font:900 11px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:pointer;padding:0;text-shadow:none;touch-action:none;
}

/* Pull-up Full Shop Drawer */
.shop-drawer{
  position:absolute;left:0;right:0;bottom:0;top:30%;z-index:25;
  background:#313330f6;border-top:2px solid #141512;color:#f5efe0;
  display:flex;flex-direction:column;gap:6px;
  padding:14px 10px max(10px,env(safe-area-inset-bottom));
  box-shadow:0 -8px 24px #00000088;
  will-change:transform;
}
.shop-drawer.animating{transition:transform .22s cubic-bezier(.22,1,.36,1)}
.shop-drawer[hidden]{display:none}
.shop-handle{
  position:absolute;left:50%;top:-13px;transform:translateX(-50%);
  width:56px;height:18px;background:#f7c948;border:2px solid #161510;
  color:#14120c;font:900 11px/1 system-ui;display:flex;align-items:center;justify-content:center;
  cursor:grab;padding:0;text-shadow:none;touch-action:none;
}
.shop-handle:active,.inv-sell-handle:active{cursor:grabbing}
.shop-head{display:flex;align-items:center;justify-content:space-between;padding:0 2px;touch-action:none}
.shop-head h3{margin:0;font:800 14px/1 system-ui;letter-spacing:.5px;color:#fff7e2}
.shop-tabs{display:flex;gap:0;border-bottom:2px solid #171917}
.shop-tab{
  flex:1;padding:6px 4px;border:1px solid #171917;border-bottom:none;
  background:#f7c948;color:#14120c;font:800 11px/1 system-ui;letter-spacing:.4px;
  cursor:pointer;text-shadow:none;
}
.shop-tab.active{background:#242624;color:#fff7e2}
.shop-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;
  flex:1;min-height:0;align-content:start;
}
.shop-card{
  position:relative;display:flex;flex-direction:column;padding:0;
  background:#232523;border:1px solid #595d57;color:#f5efe0;
  cursor:pointer;overflow:hidden;text-shadow:none;
}
.shop-card:disabled{opacity:.42;cursor:default}
.shop-card-art{
  position:relative;aspect-ratio:1;width:100%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 50%,#363936 0%,#1f211f 80%);
}
.shop-card-art canvas,.shop-card-art img{
  position:static;width:80%;height:80%;object-fit:contain;image-rendering:pixelated;display:block;pointer-events:none;
}
.shop-price{
  background:#0f100f;color:#fff4d4;padding:4px 3px;font:800 11px/1 system-ui;
  display:flex;align-items:center;justify-content:center;gap:2px;border-top:1px solid #3f423d;
}
.shop-foot{
  display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:auto;
}
.shop-note{font-size:11px;color:#d6d0be;min-height:14px;text-align:center}
.shop-refresh{
  background:#121312;color:#fff7e2;border:2px solid #f7c948;border-radius:14px;
  padding:5px 16px;font:800 11px/1 system-ui;letter-spacing:.4px;cursor:pointer;text-shadow:none;
  display:inline-flex;align-items:center;gap:4px;
}
.inv-ghost{
  position:fixed;z-index:60;width:52px;height:52px;pointer-events:none;
  transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;
  background:#232623c8;border:2px solid #f7c948;border-radius:6px;
  box-shadow:0 6px 16px #00000099;transition:transform .08s ease;
}
.inv-ghost.hot{transform:translate(-50%,-50%) scale(1.14);border-color:#ffe87a;background:#3a3214d8}
.inv-ghost canvas,.inv-ghost img{
  position:static;width:88%;height:88%;object-fit:contain;image-rendering:pixelated;
  filter:drop-shadow(0 2px 3px #000000aa);pointer-events:none;
}
/* Compact RPG Tap-and-Hold Item Info Card */
.inv-card-backdrop{
  position:absolute;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;
  background:#0a0b0988;padding:16px;
}
.inv-card-backdrop[hidden]{display:none}
.inv-card{
  width:100%;max-width:258px;background:linear-gradient(180deg,#262824,#191b18);
  border:2px solid #d4b054;border-radius:8px;box-shadow:0 10px 28px #000000cc;
  padding:10px 11px;color:#f5efe0;display:flex;flex-direction:column;gap:7px;
  font:12px/1.3 system-ui,sans-serif;
}
.inv-card-top{display:flex;align-items:center;gap:9px}
.inv-card-icon{
  width:46px;height:46px;flex:0 0 46px;background:#1d201c;border:1px solid #6b6e68;
  border-radius:5px;display:flex;align-items:center;justify-content:center;position:relative;
}
.inv-card-icon img,.inv-card-icon canvas{width:86%;height:86%;object-fit:contain;image-rendering:pixelated}
.inv-card-head{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.inv-card-name{font:800 13px/1.15 system-ui;color:#fff7de}
.inv-card-sub{font:700 10px/1.1 system-ui;color:#c9be9e;text-transform:uppercase;letter-spacing:.4px}
.inv-card-x{
  align-self:flex-start;background:#1b1d1a;border:1px solid #595d57;color:#e6dec8;
  width:22px;height:22px;border-radius:4px;padding:0;font:700 14px/1 system-ui;cursor:pointer;
}
.inv-card-stats{display:flex;flex-wrap:wrap;gap:4px}
.inv-card-chip{
  background:#2d322a;border:1px solid #51584d;border-radius:4px;padding:2px 6px;
  font:700 10px/1.2 system-ui;color:#b8f397;
}
.inv-card-chip.ep{color:#7cd8ff}
.inv-card-chip.pwr{color:#ffcf70}
.inv-card-chip.spd{color:#e6d5ff}
.inv-card-desc{
  font:500 11px/1.35 system-ui;color:#dfd8c4;background:#141613;border:1px solid #353832;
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
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  addItem(itemId: string): boolean;
  setGold(amount: number): void;
  setLevel(level: number): void;
  setVitals(vitals: InventoryVitals): void;
  refresh(): void;
}

export function createInventoryUI(options: {
  mount: HTMLElement;
  equipped: EquippedMap;
  bag: string[];
  sheet: ActorSheet;
  onChange: () => void;
  onGoldChange?: (delta: number) => void;
  onConsume?: (lootId: string) => string;
}): InventoryController {
  const { mount, equipped, bag, sheet, onChange, onGoldChange, onConsume } = options;

  if (!document.getElementById("inv-styles")) {
    const style = document.createElement("style");
    style.id = "inv-styles";
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  const root = document.createElement("section");
  root.id = "inv-overlay";
  root.hidden = true;
  root.setAttribute("aria-label", "Inventory");
  root.addEventListener("pointerdown", e => e.stopPropagation());
  root.innerHTML = `
    <header class="inv-head">
      <span style="width:28px"></span>
      <div class="inv-title"><b>Bot</b><small>Lv. 1</small></div>
      <button type="button" class="inv-close" aria-label="Close inventory">×</button>
    </header>
    <div class="inv-paperdoll">
      <div class="inv-col" data-col="left"></div>
      <div class="inv-center">
        <canvas class="inv-preview" width="96" height="96"></canvas>
        <div class="inv-vitals">
          <div class="inv-meter hp"><i data-inv-hp></i><span data-inv-hp-txt>100 / 100</span></div>
          <div class="inv-meter ep"><i data-inv-ep></i><span data-inv-ep-txt>50 / 50</span></div>
          <div class="inv-meter xp"><i data-inv-xp></i></div>
        </div>
        <div class="inv-stats"></div>
      </div>
      <div class="inv-col" data-col="right"></div>
    </div>
    <div class="inv-bar">
      <h3>INVENTORY</h3>
      <div class="inv-meta">
        <span><img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><b data-gold>0</b></span>
        <span data-count>0/${BAG_SLOTS}</span>
      </div>
    </div>
    <div class="inv-info"><span data-note>Tap gear to equip · Hold for info · Drag down to sell.</span></div>
    <div class="inv-grid"></div>
    <div class="inv-card-backdrop" data-item-card-wrap hidden>
      <div class="inv-card" data-item-card role="dialog" aria-label="Item details"></div>
    </div>
    <div class="inv-sellbar" data-sellbar>
      <button type="button" class="inv-sell-handle" data-shop-open aria-label="Open full shop">▲</button>
      <span data-sell-left>SELL AREA</span>
      <span data-sell-right>DRAG UP FOR FULL SHOP</span>
    </div>
    <div class="shop-drawer" data-shop hidden>
      <button type="button" class="shop-handle" data-shop-close aria-label="Close shop">▼</button>
      <div class="shop-head">
        <h3>SHOP</h3>
        <div class="inv-meta"><span><img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><b data-shop-gold>0</b></span></div>
      </div>
      <div class="shop-tabs">
        <button type="button" class="shop-tab active" data-tab="weapon">WEAPON</button>
        <button type="button" class="shop-tab" data-tab="armor">ARMOR</button>
        <button type="button" class="shop-tab" data-tab="misc">MISC</button>
      </div>
      <div class="shop-grid" data-shop-grid></div>
      <div class="shop-foot">
        <div class="shop-note" data-shop-note>Tap an item to buy it.</div>
        <button type="button" class="shop-refresh" data-shop-refresh>
          REFRESH <img class="inv-coin" data-coin src="${COIN_FRAMES[0]}" alt="G"><span>${REFRESH_COST}</span>
        </button>
      </div>
    </div>
  `;
  mount.appendChild(root);

  const leftCol = root.querySelector<HTMLElement>('[data-col="left"]')!;
  const rightCol = root.querySelector<HTMLElement>('[data-col="right"]')!;
  const preview = root.querySelector<HTMLCanvasElement>(".inv-preview")!;
  const previewCtx = preview.getContext("2d")!;
  const invHpFill = root.querySelector<HTMLElement>("[data-inv-hp]")!;
  const invHpTxt = root.querySelector<HTMLElement>("[data-inv-hp-txt]")!;
  const invEpFill = root.querySelector<HTMLElement>("[data-inv-ep]")!;
  const invEpTxt = root.querySelector<HTMLElement>("[data-inv-ep-txt]")!;
  const invXpFill = root.querySelector<HTMLElement>("[data-inv-xp]")!;
  const statsEl = root.querySelector<HTMLElement>(".inv-stats")!;
  const goldEl = root.querySelector<HTMLElement>("[data-gold]")!;
  const levelEl = root.querySelector<HTMLElement>(".inv-title small")!;
  const shopGoldEl = root.querySelector<HTMLElement>("[data-shop-gold]")!;
  const countEl = root.querySelector<HTMLElement>("[data-count]")!;
  const infoEl = root.querySelector<HTMLElement>(".inv-info")!;
  const gridEl = root.querySelector<HTMLElement>(".inv-grid")!;
  const closeBtn = root.querySelector<HTMLButtonElement>(".inv-close")!;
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

  let note = "Tap to equip/use · Hold item for info · Drag down to sell.";
  let shopNote = "Tap an item to buy it.";
  let gold = 0;
  let spinFrame = 0;
  let coinTick = 0;
  let activeTab: ShopCategory = "weapon";
  let shopOpen = false;
  let suppressCloseUntil = 0;
  const stock: Record<ShopCategory, (string | null)[]> = {
    weapon: rollShopStock("weapon", 6),
    armor: rollShopStock("armor", 6),
    misc: rollShopStock("misc", 6),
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
    shopGoldEl.textContent = String(gold);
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
      subParts.push(loot.isFood ? (loot.cookable ? "Raw Food" : "Cooked Food") : "Loot");
    }

    const chips: { text: string; cls?: string }[] = [];
    if (item) {
      if (item.stats.hp) chips.push({ text: `+${item.stats.hp} HP` });
      if (item.stats.ep) chips.push({ text: `+${item.stats.ep} EP`, cls: "ep" });
      if (item.stats.power) chips.push({ text: `+${item.stats.power} PWR`, cls: "pwr" });
      if (item.stats.speed) chips.push({ text: `+${item.stats.speed} SPD`, cls: "spd" });
    } else if (loot) {
      if (loot.healHp) chips.push({ text: `+${loot.healHp} HP` });
      if (loot.restoreEp) chips.push({ text: `+${loot.restoreEp} EP`, cls: "ep" });
      if (loot.powerBoostSec) chips.push({ text: `+5 PWR (${loot.powerBoostSec}s)`, cls: "pwr" });
      if (loot.speedBoostSec) chips.push({ text: `Haste (${loot.speedBoostSec}s)`, cls: "spd" });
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
    // Distance from the open drawer top (30%) down to the sell bar top so the ▲/▼ tab tracks 1:1.
    const openTop = shopDrawer.offsetTop || root.clientHeight * 0.3;
    const closedTop = sellBar.offsetTop || Math.max(openTop + 120, root.clientHeight - 36);
    return Math.max(40, closedTop - openTop);
  }

  function applyShopOffset(offset: number, travel: number) {
    const clamped = Math.max(0, Math.min(travel, offset));
    shopDrawer.style.transform = `translateY(${clamped}px)`;
    shopCloseBtn.textContent = clamped < travel * 0.5 ? "▼" : "▲";
  }

  function setShopOpen(open: boolean, animate = false) {
    const token = ++shopAnimToken;
    shopOpen = open;
    if (open) {
      renderShop();
      const wasHidden = shopDrawer.hidden;
      shopDrawer.hidden = false;
      shopOpenBtn.style.visibility = "hidden";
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
      shopOpenBtn.style.visibility = "";
      shopCloseBtn.textContent = "▼";
      return;
    }

    const travel = getShopTravel();
    shopDrawer.classList.add("animating");
    applyShopOffset(travel, travel);
    const finishClose = () => {
      if (token !== shopAnimToken) return;
      shopDrawer.classList.remove("animating");
      shopDrawer.style.transform = "";
      shopDrawer.hidden = true;
      shopOpenBtn.style.visibility = "";
      shopCloseBtn.textContent = "▼";
    };
    shopDrawer.addEventListener("transitionend", finishClose, { once: true });
    window.setTimeout(finishClose, 260);
  }

  // Interactive 1:1 pointer-tracked Shop drawer drag (up from ▲/sellbar, down from ▼/header).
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
        const started = mode === "open" ? dy < -3 : dy > 3;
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

        const baseOffset = mode === "open" ? travel : 0;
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
            setShopOpen(mode === "close", true);
            return;
          }
          let shouldOpen: boolean;
          if (velocity < -0.35) shouldOpen = true;
          else if (velocity > 0.35) shouldOpen = false;
          else if (mode === "open") shouldOpen = currentOffset < travel * 0.72;
          else shouldOpen = currentOffset < travel * 0.28;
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
  attachShopDrag(sellBar, "open", false);
  attachShopDrag(shopCloseBtn, "close", true);
  attachShopDrag(shopHead, "close", false);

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
    stock[activeTab] = rollShopStock(activeTab, 6);
    shopNote = `Refreshed ${activeTab.toUpperCase()} shop (-${REFRESH_COST}G).`;
    renderShop();
  };

  function renderShop() {
    shopGoldEl.textContent = String(gold);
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
          if (bag.length >= BAG_SLOTS) {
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
          bag.push(id);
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

  /** Attach drag-to-sell onto any filled bag slot while preserving instant tap behavior. */
  function attachDragToSell(btn: HTMLButtonElement, bagIndex: number, itemId: string, onTap: () => void) {
    btn.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      const pointerId = e.pointerId;
      try {
        btn.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;
      let held = false;
      let ghost: HTMLDivElement | null = null;
      const sellVal = getSellPrice(itemId);
      const holdTimer = window.setTimeout(() => {
        if (dragging) return;
        held = true;
        suppressCloseUntil = performance.now() + 300;
        openItemCard(itemId);
      }, 300);

      const isOverSell = (cx: number, cy: number) => {
        const r = sellBar.getBoundingClientRect();
        return cx >= r.left && cx <= r.right && cy >= r.top - 12 && cy <= r.bottom + 24;
      };

      const positionGhost = (ev: PointerEvent) => {
        if (!ghost) return;
        const lift = ev.pointerType === "touch" ? 14 : 0;
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY - lift}px`;
        const over = isOverSell(ev.clientX, ev.clientY);
        ghost.classList.toggle("hot", over);
        sellBar.classList.toggle("hot", over);
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId || held) return;
        const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (!dragging && dist > 6) {
          window.clearTimeout(holdTimer);
          dragging = true;
          btn.classList.add("dragging");
          ghost = document.createElement("div");
          ghost.className = "inv-ghost";
          ghost.appendChild(renderIcon(itemId));
          const starVal = ITEMS[itemId]?.star ?? LOOT[itemId]?.star;
          if (starVal !== undefined) {
            const star = document.createElement("span");
            star.className = "inv-star";
            star.style.color = STAR_COLOR[starVal];
            star.textContent = `${starVal}★`;
            ghost.appendChild(star);
          }
          // Mount inside #inv-overlay so the sprite stays visible even in fullscreen mode.
          root.appendChild(ghost);
          sellLeft.textContent = `DROP TO SELL (+${sellVal}G)`;
          sellRight.textContent = "";
        }
        if (dragging) positionGhost(ev);
      };

      const cleanup = () => {
        window.clearTimeout(holdTimer);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        try {
          if (btn.hasPointerCapture(pointerId)) btn.releasePointerCapture(pointerId);
        } catch {
          // Ignore release failures
        }
        btn.classList.remove("dragging");
        ghost?.remove();
        ghost = null;
        sellBar.classList.remove("hot");
        sellLeft.textContent = "SELL AREA";
        sellRight.textContent = "DRAG UP FOR FULL SHOP";
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const wasDragging = dragging;
        const wasHeld = held;
        const droppedOnSell = wasDragging && isOverSell(ev.clientX, ev.clientY);
        cleanup();
        if (wasDragging || wasHeld) suppressCloseUntil = performance.now() + 260;
        if (droppedOnSell) {
          const soldName = ITEMS[itemId]
            ? `${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`
            : CHESTS[itemId]?.name ?? LOOT[itemId]?.name ?? itemId;
          bag.splice(bagIndex, 1);
          applyGoldDelta(sellVal);
          sfx.play("coin_pickup");
          note = `Sold ${soldName} for +${sellVal}G`;
          onChange();
          refresh();
        } else if (!wasDragging && !wasHeld) {
          onTap();
        }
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

  function makeEquipSlotButton(slot: EquipSlot, label: string, matched: boolean): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inv-slot";
    const id = equipped[slot];
    if (id && ITEMS[id]) {
      const item = ITEMS[id];
      btn.classList.add("filled");
      if (matched) btn.classList.add("match");
      btn.title = `${item.name} (${item.star}★) ${formatStats(id)}`;
      btn.appendChild(renderIcon(id));
      const star = document.createElement("span");
      star.className = "inv-star";
      star.style.color = STAR_COLOR[item.star];
      star.textContent = `${item.star}★`;
      btn.appendChild(star);
      attachHoldOrTap(btn, id, () => {
        if (bag.length >= BAG_SLOTS) {
          note = "Bag is full.";
          refresh();
          return;
        }
        delete equipped[slot];
        bag.push(id);
        sfx.play("equip_gear");
        note = `Unequipped ${item.name} (${item.star}★)`;
        onChange();
        refresh();
      });
    } else {
      btn.textContent = label;
    }
    return btn;
  }

  function refresh() {
    sheet.drawSouthIdle(previewCtx, preview.width, preview.height);

    const totals = sumEquipmentStats(equipped);
    statsEl.textContent = `HP ${100 + totals.hp} · EP ${50 + totals.ep} · PWR ${totals.power} · SPD ${totals.speed}`;
    goldEl.textContent = String(gold);
    shopGoldEl.textContent = String(gold);
    countEl.textContent = `${bag.length}/${BAG_SLOTS}`;

    const combinable = findCombinableGroups(bag, equipped);
    const matchBagSet = new Set(combinable.flatMap(g => g.bagIndices));
    const matchEquipSet = new Set(combinable.map(g => g.equippedSlot).filter((s): s is EquipSlot => Boolean(s)));

    leftCol.replaceChildren(...LEFT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label, matchEquipSet.has(s.slot))));
    rightCol.replaceChildren(...RIGHT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label, matchEquipSet.has(s.slot))));

    infoEl.replaceChildren();
    const noteSpan = document.createElement("span");
    noteSpan.textContent = note;
    infoEl.appendChild(noteSpan);
    if (combinable.length > 0) {
      const first = combinable[0];
      const next = ITEMS[ITEMS[first.itemId].nextId!];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inv-combine";
      btn.textContent = `COMBINE → ${next.star}★`;
      btn.onclick = () => {
        const res = combineThree(bag, first.itemId, equipped);
        if (res) {
          sfx.play("combine_upgrade");
          const item = ITEMS[res.created];
          note = res.autoEquipped
            ? `Combined & equipped ${item.name} (${item.star}★) · ${formatStats(res.created)}`
            : `Combined into ${item.name} (${item.star}★) · ${formatStats(res.created)}`;
          onChange();
          refresh();
        }
      };
      infoEl.appendChild(btn);
    }

    const totalCells = Math.max(BAG_SLOTS, Math.ceil(bag.length / 6) * 6);
    const cells: HTMLButtonElement[] = [];
    for (let i = 0; i < totalCells; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inv-slot";
      const id = bag[i];
      if (id && isChest(id)) {
        const chest = CHESTS[id];
        btn.classList.add("filled");
        btn.title = `${chest.name} (tap to open, drag down to sell for ${chest.sellPrice}G)`;
        btn.appendChild(renderIcon(id));
        attachDragToSell(btn, i, id, () => {
          bag.splice(i, 1);
          sfx.play("chest_open");
          const reward = openChest(id);
          const gained: string[] = [];
          for (const itemId of reward.items) {
            if (bag.length < BAG_SLOTS) {
              bag.push(itemId);
              const it = ITEMS[itemId];
              gained.push(`${it.name} (${it.star}★)`);
            }
          }
          if (reward.gold > 0) {
            applyGoldDelta(reward.gold);
            gained.push(`+${reward.gold}G`);
          }
          note = gained.length
            ? `Opened ${chest.name}: ${gained.join(", ")}`
            : `Opened ${chest.name}: empty!`;
          onChange();
          refresh();
        });
      } else if (id && isLoot(id)) {
        const loot = LOOT[id];
        const canConsume = Boolean(loot.healHp || loot.restoreEp || loot.speedBoostSec || loot.powerBoostSec);
        btn.classList.add("filled");
        btn.title = `${loot.name} — ${loot.description} (${canConsume ? "tap to use, " : ""}hold for info, drag down to sell for ${loot.sellPrice}G)`;
        btn.appendChild(renderIcon(id));
        if (loot.star !== undefined) {
          const star = document.createElement("span");
          star.className = "inv-star";
          star.style.color = STAR_COLOR[loot.star];
          star.textContent = `${loot.star}★`;
          btn.appendChild(star);
        }
        attachDragToSell(btn, i, id, () => {
          if (!canConsume) {
            note = `${loot.name}: drag down to sell for ${loot.sellPrice}G.`;
            refresh();
            return;
          }
          bag.splice(i, 1);
          note = onConsume ? onConsume(id) : `Used ${loot.name} (${loot.description})`;
          onChange();
          refresh();
        });
      } else if (id && ITEMS[id]) {
        const item = ITEMS[id];
        btn.classList.add("filled");
        if (matchBagSet.has(i)) btn.classList.add("match");
        btn.title = `${item.name} (${item.star}★) ${formatStats(id)} · Sell ${item.sellPrice}G`;
        btn.appendChild(renderIcon(id));
        const star = document.createElement("span");
        star.className = "inv-star";
        star.style.color = STAR_COLOR[item.star];
        star.textContent = `${item.star}★`;
        btn.appendChild(star);
        attachDragToSell(btn, i, id, () => {
          let targetSlot: EquipSlot = item.slot;
          // Fill W2 offhand automatically when equipping a second weapon while W1 is occupied.
          if (item.slot === "weapon1" && equipped.weapon1 && !equipped.weapon2) {
            targetSlot = "weapon2";
          }
          const prev = equipped[targetSlot];
          equipped[targetSlot] = id;
          if (prev) bag[i] = prev;
          else bag.splice(i, 1);
          sfx.play("equip_gear");
          note = `Equipped ${item.name} (${item.star}★) · ${formatStats(id)}`;
          onChange();
          refresh();
        });
      }
      cells.push(btn);
    }
    gridEl.replaceChildren(...cells);
    if (shopOpen) renderShop();
  }

  sheet.onUpdate(() => {
    if (!root.hidden) sheet.drawSouthIdle(previewCtx, preview.width, preview.height);
  });

  closeBtn.onclick = () => {
    closeItemCard();
    setShopOpen(false);
    root.hidden = true;
  };

  // Tapping empty space inside the inventory overlay (not on slots/buttons/panels) closes it.
  root.addEventListener("click", e => {
    if (performance.now() < suppressCloseUntil) return;
    if (!cardWrap.hidden) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest("button, .inv-slot, .inv-grid, .inv-sellbar, .shop-drawer, .inv-info, .inv-stats, .inv-preview, .inv-card-backdrop")
    ) {
      return;
    }
    setShopOpen(false);
    root.hidden = true;
  });

  return {
    open() {
      root.hidden = false;
      refresh();
    },
    close() {
      setShopOpen(false);
      root.hidden = true;
    },
    toggle() {
      if (!root.hidden) setShopOpen(false);
      root.hidden = !root.hidden;
      if (!root.hidden) refresh();
    },
    isOpen() {
      return !root.hidden;
    },
    addItem(itemId: string) {
      if (bag.length >= BAG_SLOTS || (!ITEMS[itemId] && !isChest(itemId) && !isLoot(itemId))) return false;
      bag.push(itemId);
      note = isChest(itemId)
        ? `Picked up ${CHESTS[itemId].name}`
        : isLoot(itemId)
          ? `Picked up ${LOOT[itemId].name}`
          : `Picked up ${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`;
      if (!root.hidden) refresh();
      return true;
    },
    setGold(amount: number) {
      gold = amount;
      if (!root.hidden) {
        goldEl.textContent = String(gold);
        shopGoldEl.textContent = String(gold);
      }
    },
    setLevel(level: number) {
      levelEl.textContent = `Lv. ${level}`;
    },
    setVitals(v: InventoryVitals) {
      invHpFill.style.width = `${Math.max(0, Math.min(100, (v.hp / Math.max(1, v.maxHp)) * 100))}%`;
      invHpTxt.textContent = `HP ${Math.ceil(v.hp)} / ${v.maxHp}`;
      invEpFill.style.width = `${Math.max(0, Math.min(100, (v.ep / Math.max(1, v.maxEp)) * 100))}%`;
      invEpTxt.textContent = `EP ${Math.floor(v.ep)} / ${v.maxEp}`;
      invXpFill.style.width = `${Math.max(0, Math.min(100, (v.xp / Math.max(1, v.xpNeed)) * 100))}%`;
    },
    refresh,
  };
}
