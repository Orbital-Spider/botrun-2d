import type { EnchantLevel } from './data/items';

/** Apply the animated tier texture through the item's real alpha mask, never the slot frame. */
export function applyEnchantIcon(host: HTMLElement, enchant: EnchantLevel): void {
  let layer = host.querySelector<HTMLElement>(':scope > .enchant-icon-shader');
  host.classList.remove('enchant-1', 'enchant-2', 'enchant-3');
  if (!enchant) { layer?.remove(); return; }
  host.classList.add(`enchant-${enchant}`);
  const image = host.querySelector<HTMLImageElement>(':scope > img:not([hidden])');
  const canvas = host.querySelector<HTMLCanvasElement>(':scope > canvas:not([hidden])');
  const mask = image?.getAttribute('src') || canvas?.toDataURL();
  if (!mask) { layer?.remove(); return; }
  if (!layer) {
    layer = document.createElement('span');
    layer.className = 'enchant-icon-shader';
    layer.setAttribute('aria-hidden', 'true');
    host.append(layer);
  }
  layer.style.setProperty('--enchant-mask', `url(${JSON.stringify(mask)})`);
}
