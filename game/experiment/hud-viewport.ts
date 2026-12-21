import { clamp, targets, visible, type Target } from "./hud-layout";

type Point = { x: number; y: number };

export function editorView(view: HTMLElement, overlay: HTMLElement, redraw: () => void) {
  let z = 1, x = 0, y = 0;
  const fingers = new Map<number, Point>();
  let pinch: ReturnType<typeof measure> | undefined;
  const badge = overlay.querySelector<HTMLButtonElement>(".he-zoom")!;
  const grid = overlay.querySelector<HTMLElement>(".he-grid")!;
  const lines = overlay.querySelectorAll<HTMLElement>(".he-line");
  function measure() {
    const [a,b] = [...fingers.values()];
    return { x:(a.x+b.x)/2, y:(a.y+b.y)/2, distance: Math.max(1, Math.hypot(a.x-b.x,a.y-b.y)) };
  }
  function update(scale: number, left: number, top: number) {
    z = scale;
    const w = view.clientWidth, h = view.clientHeight;
    x = clamp(left, w*(1-z), 0);
    y = clamp(top, h*(1-z), 0);
    // Keep controls and pointer coordinates at normal screen size inside fullscreen main.
    view.style.scale = z === 1 ? "" : String(z);
    view.style.translate = z === 1 ? "" : `${x}px ${y}px`;
    view.style.clipPath = z === 1 ? "" : `inset(${-y/z}px ${w-(w-x)/z}px ${h-(h-y)/z}px ${-x/z}px)`;
    overlay.style.transform = z === 1 ? "" : `scale(${1/z}) translate(${-x}px,${-y}px)`;
    badge.hidden = z === 1;
    badge.textContent = Math.round(z*100) + "% · Fit";
    grid.style.backgroundSize = (z >= 3 ? z : 8*z) + "px " + (z >= 3 ? z : 8*z) + "px";
    grid.style.backgroundPosition = x + "px " + y + "px";
    redraw();
  }
  function zoomAt(next: number, a: Point, b = a) {
    const rect = overlay.getBoundingClientRect();
    const scale = clamp(next, 1, 6);
    update(scale, b.x-rect.left-(a.x-rect.left-x)*scale/z, b.y-rect.top-(a.y-rect.top-y)*scale/z);
  }
  const reset = () => update(1,0,0);
  badge.onclick = reset;
  overlay.onwheel = e => {
    e.preventDefault();
    zoomAt(z * Math.exp(-e.deltaY * .002), e);
  };
  function hideLines() { lines.forEach(line => line.hidden = true); }
  function snap(target: Target, start: DOMRect, dx: number, dy: number, exclude: Target[] = []) {
    const frame = view.getBoundingClientRect(), screen = overlay.getBoundingClientRect();
    const refs = [frame, ...targets.filter(t => t !== target && !exclude.includes(t) && visible(t) && !target.el.contains(t.el)).map(t => t.el.getBoundingClientRect())
      .filter(r => r.width && r.height && r.right > screen.left && r.left < screen.right &&
        r.bottom > screen.top && r.top < screen.bottom)];
    function axis(i: number, delta: number) {
      const points = (r: DOMRect) => i ? [r.top, r.top+r.height/2, r.bottom] : [r.left, r.left+r.width/2, r.right];
      let best = 5, guide = 0, correction = 0;
      const moving = points(start);
      for (const ref of refs) for (const p of points(ref)) for (const edge of moving) {
        const d = p-edge-delta;
        if (Math.abs(d) < best) { best = Math.abs(d); correction = d; guide = p; }
      }
      lines[i].hidden = best === 5;
      lines[i].style[i ? "top" : "left"] = guide - (i ? screen.top : screen.left) + "px";
      return delta + correction;
    }
    return [axis(0, dx), axis(1, dy)];
  }
  return {
    get zoom() { return z; }, get busy() { return fingers.size > 0; },
    reset, hideLines, snap,
    down(e: PointerEvent) {
      fingers.set(e.pointerId, {x:e.clientX, y:e.clientY});
      if (fingers.size === 2) pinch = measure();
      return fingers.size > 1;
    },
    move(e: PointerEvent) {
      if (!fingers.has(e.pointerId)) return false;
      fingers.set(e.pointerId, {x:e.clientX,y:e.clientY});
      if (!pinch || fingers.size !== 2) return false;
      const next = measure();
      zoomAt(z * next.distance/pinch.distance, pinch, next);
      pinch = next;
      return true;
    },
    up(e: PointerEvent) {
      if (fingers.delete(e.pointerId)) pinch = fingers.size === 2 ? measure() : undefined;
    },
    toggleGrid() {
      grid.hidden = !grid.hidden;
      update(z,x,y);
      return !grid.hidden;
    },
    zoomIn(target?: Target) {
      const rect = (target?.el ?? overlay).getBoundingClientRect();
      zoomAt(z >= 6 ? 1 : z*2,{x:rect.left+rect.width/2,y:rect.top+rect.height/2});
    }
  };
}
