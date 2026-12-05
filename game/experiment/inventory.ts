import {
  ActorSheet,
  CHESTS,
  EquipSlot,
  EquippedMap,
  ITEMS,
  LEFT_SLOTS,
  RIGHT_SLOTS,
  combineThree,
  drawPrototypeIcon,
  findCombinableGroups,
  isChest,
  openChest,
  sumEquipmentStats,
} from "./equipment";

const STAR_COLOR = ["#9a9a9a", "#d9dde2", "#f0c84b", "#ff9e2c"] as const;
const BAG_SLOTS = 18; // 6 columns x 3 rows

const STYLES = `
#inv-overlay{
  position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;
  background:#2d2f2de8;color:#f5efe0;font:12px/1.2 system-ui,sans-serif;
  padding:max(8px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom));
  user-select:none;-webkit-user-select:none;gap:6px;
}
#inv-overlay[hidden]{display:none}
.inv-head{display:flex;align-items:center;justify-content:space-between;padding:0 2px}
.inv-title{display:flex;flex-direction:column;align-items:center;flex:1}
.inv-title b{font-size:14px;letter-spacing:.2px}
.inv-title small{color:#c9c4b6;font-size:11px}
.inv-close{
  background:#1f211f;border:1px solid #6b6e68;color:#fff4d8;
  width:28px;height:28px;padding:0;font:700 16px/1 system-ui;text-shadow:none;
}
.inv-paperdoll{
  display:grid;grid-template-columns:46px 1fr 46px;gap:6px;align-items:center;flex:1;min-height:0;
}
.inv-col{display:flex;flex-direction:column;gap:5px;align-items:center}
.inv-center{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-width:0;
}
.inv-preview{
  width:136px;height:136px;image-rendering:pixelated;
  background:radial-gradient(circle at 50% 65%,#434942 0%,#262926 70%);
  border:1px solid #4d514b;
}
.inv-stats{
  display:flex;gap:8px;font-size:11px;color:#d8d2c2;background:#1e201ecc;
  padding:3px 8px;border:1px solid #454843;
}
.inv-slot{
  position:relative;width:44px;height:44px;padding:0;
  background:#232523;border:1px solid #595d57;color:#8e938b;
  display:flex;align-items:center;justify-content:center;
  font:600 10px/1 system-ui;text-shadow:none;cursor:pointer;
}
.inv-slot.filled{background:#2a2d29;border-color:#8a8e84}
.inv-slot.match{border-color:#5ce03c;box-shadow:inset 0 0 0 1px #5ce03c}
.inv-slot canvas,.inv-slot img{
  width:86%;height:86%;object-fit:contain;image-rendering:pixelated;display:block;pointer-events:none;
}
.inv-star{
  position:absolute;left:2px;bottom:1px;font:700 10px/1 system-ui;
  text-shadow:1px 1px 0 #000,-1px 0 0 #000,0 -1px 0 #000;pointer-events:none;
}
.inv-bar{
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  border-top:2px solid #171917;padding-top:6px;
}
.inv-bar h3{margin:0;font:700 12px/1 system-ui;letter-spacing:.5px}
.inv-meta{display:flex;align-items:center;gap:8px;font-size:11px;color:#e5dec8}
.inv-info{
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  min-height:24px;padding:3px 6px;background:#1f211f;border:1px solid #454843;font-size:11px;
}
.inv-combine{
  background:#4fd632;color:#0e1c0a;border:1px solid #1b3d12;padding:3px 8px;
  font:800 11px/1 system-ui;letter-spacing:.3px;text-shadow:none;border-radius:3px;cursor:pointer;
}
.inv-grid{
  display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;
  padding:4px;background:#1a1c1a;border:1px solid #3f423d;
}
.inv-grid .inv-slot{width:100%;height:auto;aspect-ratio:1;min-width:34px}
`;

export interface InventoryController {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  addItem(itemId: string): boolean;
  setGold(amount: number): void;
  refresh(): void;
}

export function createInventoryUI(options: {
  mount: HTMLElement;
  equipped: EquippedMap;
  bag: string[];
  sheet: ActorSheet;
  onChange: () => void;
  onGoldChange?: (delta: number) => void;
}): InventoryController {
  const { mount, equipped, bag, sheet, onChange, onGoldChange } = options;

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
        <div class="inv-stats"></div>
      </div>
      <div class="inv-col" data-col="right"></div>
    </div>
    <div class="inv-bar">
      <h3>INVENTORY</h3>
      <div class="inv-meta"><span data-gold>G 0</span><span data-count>0/${BAG_SLOTS}</span></div>
    </div>
    <div class="inv-info"><span data-note>Tap gear to equip. 3 matching items combine.</span></div>
    <div class="inv-grid"></div>
  `;
  mount.appendChild(root);

  const leftCol = root.querySelector<HTMLElement>('[data-col="left"]')!;
  const rightCol = root.querySelector<HTMLElement>('[data-col="right"]')!;
  const preview = root.querySelector<HTMLCanvasElement>(".inv-preview")!;
  const previewCtx = preview.getContext("2d")!;
  const statsEl = root.querySelector<HTMLElement>(".inv-stats")!;
  const goldEl = root.querySelector<HTMLElement>("[data-gold]")!;
  const countEl = root.querySelector<HTMLElement>("[data-count]")!;
  const infoEl = root.querySelector<HTMLElement>(".inv-info")!;
  const gridEl = root.querySelector<HTMLElement>(".inv-grid")!;
  const closeBtn = root.querySelector<HTMLButtonElement>(".inv-close")!;

  let note = "Tap gear to equip. Tap chests to open. 3 matching items combine.";
  let gold = 0;
  let spinFrame = 0;

  // Preload all 8 rotation frames for every chest so spinning in inventory never flickers.
  for (const chest of Object.values(CHESTS)) {
    for (const src of chest.frames) {
      const img = new Image();
      img.src = src;
    }
  }

  function advanceChestSpins() {
    if (root.hidden) return;
    spinFrame = (spinFrame + 1) % 8;
    const imgs = gridEl.querySelectorAll<HTMLImageElement>("img[data-chest]");
    for (const img of imgs) {
      const chest = CHESTS[img.dataset.chest!];
      if (chest) img.src = chest.frames[spinFrame];
    }
  }
  window.setInterval(advanceChestSpins, 180);

  function renderIcon(itemId: string): HTMLElement {
    const item = ITEMS[itemId];
    if (item.icon) {
      const img = document.createElement("img");
      img.src = item.icon;
      img.alt = item.name;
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
    if (s.power) parts.push(`+${s.power} PWR`);
    if (s.speed) parts.push(`+${s.speed} SPD`);
    return parts.join(" · ");
  }

  function makeEquipSlotButton(slot: EquipSlot, label: string): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "inv-slot";
    const id = equipped[slot];
    if (id && ITEMS[id]) {
      const item = ITEMS[id];
      btn.classList.add("filled");
      btn.title = `${item.name} (${item.star}★)`;
      btn.appendChild(renderIcon(id));
      const star = document.createElement("span");
      star.className = "inv-star";
      star.style.color = STAR_COLOR[item.star];
      star.textContent = `${item.star}★`;
      btn.appendChild(star);
      btn.onclick = () => {
        if (bag.length >= BAG_SLOTS) {
          note = "Bag is full.";
          refresh();
          return;
        }
        delete equipped[slot];
        bag.push(id);
        note = `Unequipped ${item.name} (${item.star}★)`;
        onChange();
        refresh();
      };
    } else {
      btn.textContent = label;
    }
    return btn;
  }

  function refresh() {
    sheet.drawSouthIdle(previewCtx, preview.width, preview.height);

    const totals = sumEquipmentStats(equipped);
    statsEl.textContent = `HP ${100 + totals.hp} · PWR ${totals.power} · SPD ${totals.speed}`;
    goldEl.textContent = `G ${gold}`;
    countEl.textContent = `${bag.length}/${BAG_SLOTS}`;

    leftCol.replaceChildren(...LEFT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label)));
    rightCol.replaceChildren(...RIGHT_SLOTS.map(s => makeEquipSlotButton(s.slot, s.label)));

    const combinable = findCombinableGroups(bag);
    const matchSet = new Set(combinable.flatMap(g => g.indices));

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
        const created = combineThree(bag, first.itemId);
        if (created) {
          const item = ITEMS[created];
          note = `Combined into ${item.name} (${item.star}★) · ${formatStats(created)}`;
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
        btn.title = `${chest.name} (tap to open)`;
        const img = document.createElement("img");
        img.src = chest.frames[spinFrame];
        img.alt = chest.name;
        img.dataset.chest = id;
        btn.appendChild(img);
        btn.onclick = () => {
          bag.splice(i, 1);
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
            gold += reward.gold;
            onGoldChange?.(reward.gold);
            gained.push(`+${reward.gold}G`);
          }
          note = gained.length
            ? `Opened ${chest.name}: ${gained.join(", ")}`
            : `Opened ${chest.name}: empty!`;
          onChange();
          refresh();
        };
      } else if (id && ITEMS[id]) {
        const item = ITEMS[id];
        btn.classList.add("filled");
        if (matchSet.has(i)) btn.classList.add("match");
        btn.title = `${item.name} (${item.star}★) ${formatStats(id)}`;
        btn.appendChild(renderIcon(id));
        const star = document.createElement("span");
        star.className = "inv-star";
        star.style.color = STAR_COLOR[item.star];
        star.textContent = `${item.star}★`;
        btn.appendChild(star);
        btn.onclick = () => {
          const prev = equipped[item.slot];
          equipped[item.slot] = id;
          if (prev) bag[i] = prev;
          else bag.splice(i, 1);
          note = `Equipped ${item.name} (${item.star}★) · ${formatStats(id)}`;
          onChange();
          refresh();
        };
      }
      cells.push(btn);
    }
    gridEl.replaceChildren(...cells);
  }

  sheet.onUpdate(() => {
    if (!root.hidden) sheet.drawSouthIdle(previewCtx, preview.width, preview.height);
  });

  closeBtn.onclick = () => {
    root.hidden = true;
  };

  return {
    open() {
      root.hidden = false;
      refresh();
    },
    close() {
      root.hidden = true;
    },
    toggle() {
      root.hidden = !root.hidden;
      if (!root.hidden) refresh();
    },
    isOpen() {
      return !root.hidden;
    },
    addItem(itemId: string) {
      if (bag.length >= BAG_SLOTS || (!ITEMS[itemId] && !isChest(itemId))) return false;
      bag.push(itemId);
      note = isChest(itemId)
        ? `Picked up ${CHESTS[itemId].name}`
        : `Picked up ${ITEMS[itemId].name} (${ITEMS[itemId].star}★)`;
      if (!root.hidden) refresh();
      return true;
    },
    setGold(amount: number) {
      gold = amount;
      if (!root.hidden) goldEl.textContent = `G ${gold}`;
    },
    refresh,
  };
}
