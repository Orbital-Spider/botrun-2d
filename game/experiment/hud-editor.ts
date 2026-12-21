import "./hud-editor.css";
import { reviewUI } from "./hud-comments";
import { clamp, pose, targets, visible, removed, type Layout, type Target, type Pose, type createLayout } from "./hud-layout";
import { editorView } from "./hud-viewport";
import { bounds, selectionFrame, sameSet, regroup, deleteItems } from "./hud-selection";
import { extraTools, describe, newShape, renderLayers, setupStyle, type Point } from "./hud-tools";

const arrow = '<svg viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M4 11h10q7 0 7 8"/></svg>';
const markup = `
  <div class="he-grid" hidden></div>
  <div class="he-members"></div><div class="he-draft" hidden></div>
  <div class="he-line he-v" hidden></div><div class="he-line he-h" hidden></div>
  <div class="he-focus" hidden>
    <div class="he-handles" hidden>
      <div data-axis="x">↔</div><div data-axis="y">↕</div><div data-axis="xy">⤡</div>
    </div>
  </div>
  <button class="he-zoom" hidden></button>
  <div class="he-tools">
    <div class="he-note" role="status"></div>
    <div class="he-bar">
      <div class="he-grip" title="Drag toolbar"><svg viewBox="0 0 20 24" fill="currentColor">
        <path d="M5 4h3v3H5zM12 4h3v3h-3zM5 11h3v3H5zM12 11h3v3h-3zM5 18h3v3H5zM12 18h3v3h-3z"/></svg></div>
      <button aria-label="Undo" title="Undo">${arrow}</button>
      <button aria-label="Redo" title="Redo">${arrow}</button>
      <button class="he-select" aria-pressed="false">Select</button>
      <button class="he-more" aria-expanded="false">Tools</button>
      <button class="he-save" aria-label="Save and resume">Save</button>
      <button aria-label="Cancel" title="Discard changes"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M6 18 18 6"/></svg></button>
    </div>
    <div class="he-quick" hidden><button data-act="size">Resize</button><button data-act="arrange">Arrange</button><button data-act="comment">Comment</button></div>
    <div class="he-sheet" hidden>
      ${extraTools}
      <div class="he-selection">
        <div class="he-row"><button data-act="style">Style</button><button data-act="lock">Lock</button><button data-act="comment">Comment</button></div>
        <div class="he-row"><button data-act="size">Resize</button><span class="he-read"></span><button data-act="reset">Reset</button></div>
        <div class="he-row"><span>1 px</span><button data-act="left" aria-label="Left">←</button><button data-act="up" aria-label="Up">↑</button><button data-act="down" aria-label="Down">↓</button><button data-act="right" aria-label="Right">→</button></div>
        <div class="he-row"><span>Rotate</span><button data-turn="-45">−45°</button><button data-turn="45">45°</button><button data-turn="90">90°</button><button data-turn="180">180°</button></div>
        <div class="he-row"><button data-act="minus" aria-label="Rotate left one degree">−1°</button><input type="range" min="-180" max="180" step="1" aria-label="Angle"><button data-act="plus" aria-label="Rotate right one degree">+1°</button></div>
        <div class="he-row he-gap" hidden><span>Slot gap</span><button data-act="tighter">−</button><span class="he-px"></span><button data-act="wider">+</button></div>
      </div>
      <div class="he-row he-actions"><button data-act="panel">Move window</button><button data-act="home">Reset window</button><button data-act="delete">Delete</button></div>
      <div class="he-row"><button data-act="snap" aria-pressed="true">Snap</button><button data-act="grid" aria-pressed="false">Grid</button><button data-act="zoom">Zoom +</button><button data-act="preview">Preview</button></div>
      <div class="he-restore" hidden></div>
      <button class="he-original">Original layout</button>
    </div>
  </div>`;

export function installHudEditor(view: HTMLElement, layout: ReturnType<typeof createLayout>, freeze: (v: boolean) => void) {
  const menu = document.getElementById("menu-pop")!;
  const entry = document.createElement("button");
  entry.id = "edit-ui";
  entry.textContent = "Edit UI";
  menu.prepend(entry);

  entry.onclick = event => {
    event.stopPropagation();
    menu.hidden = true;
    freeze(true);
    const base = layout.current;
    const history: Layout[] = [], future: Layout[] = [];
    const overlay = document.createElement("div");
    overlay.id = "hud-editor";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Edit HUD");
    overlay.innerHTML = markup;
    view.append(overlay);
    const part = (selector: string) => overlay.querySelector<HTMLElement>(selector)!;
    const tools = part(".he-tools"), bar = part(".he-bar"), note = part(".he-note");
    const focus = part(".he-focus"), handles = part(".he-handles"), sheet = part(".he-sheet");
    const [undo, redo, select, more, save, cancel] = Array.from(bar.querySelectorAll("button"));
    const original = sheet.querySelector<HTMLButtonElement>(".he-original")!;
    const angle = sheet.querySelector<HTMLInputElement>("[aria-label=Angle]")!;
    const quick=part(".he-quick"), members=part(".he-members"), draft=part(".he-draft");
    const stylePanel=part(".he-style"), layers=part(".he-layers");
    let selecting=false;
    let others: Target[]=[];
    let draw: "rect"|"ellipse"|undefined;
    let drawing: {pointer:number;start:Point}|undefined;
    let pendingTap: Target|undefined;
    let beforeTouch: Target[]=[];
    let special: "style"|"layers"|undefined;
    let selected: Target | undefined;
    const items = () => selected ? [selected,...others] : [];
    const ids = () => items().map(t=>t.id);
    const rectOf = (t:Target) => others.length ? bounds(items()) : t.el.getBoundingClientRect();
    const locked = (t:Target) => !!layout.current.locked?.includes(t.id);
    function choose(list:Target[]) {
      [selected,...others]=list;
      handles.hidden=true;
    }
    function toggle(t:Target) {
      choose(items().includes(t)?items().filter(i=>i!==t):[...items(),t]);
    }
    function chooseGroup(t?:Target) {
      const group=t && layout.current.groups?.filter(g=>g.includes(t.id)).sort((a,b)=>b.length-a.length)[0];
      choose(!t?[]:!group?[t]:[t,...targets.filter(other=>other!==t && group.includes(other.id) && visible(other) && !locked(other))]);
    }
    let saving = false, snapping = true, preview = false;
    let drag: { pointer: number; x: number; y: number; rect: DOMRect; before: Layout;
      group?: ReturnType<typeof selectionFrame>; target?: Target; start?: Pose; axis?: string; width: number; height: number } | undefined;
    const camera = editorView(view, overlay, outline);
    const busy = () => saving || !!drag || !!drawing || camera.busy;
    const windowTarget = () => targets.find(t => t.panel && visible(t));
    const label = (id: string) => describe(id,layout.current);
    const review=reviewUI(overlay,view,()=>layout.current,(comments,message)=>{
      const next:Layout={...layout.current,comments};
      if(!comments.length) delete next.comments;
      commit(next);
      show(message);
    },camera.reset);
    function openReview(action:string) {
      if(busy()) return;
      sheet.hidden=true;
      show();
      if(action==="pin") review.pin();
      else if(action==="comments") review.list();
      else if(selected) review.comment(items());
    }
    part('.he-quick [data-act="comment"]').onclick=()=>openReview("comment");
    function syncSheet() {
      if (sheet.hidden) return;
      const panel = windowTarget();
      const many=others.length>0;
      sheet.dataset.page=special ?? (many?"multi":"standard");
      part(".he-multi").hidden=!many;
      part(".he-add").hidden=!!selected;
      part('[data-act="comments"]').textContent="Comments ("+(layout.current.comments??[]).filter(c=>!c.resolved).length+")";
      stylePanel.hidden=special!=="style";
      layers.hidden=special!=="layers";
      if(special==="layers") renderLayers(layers,layout.current,items());
      const shape=layout.current.shapes?.find(s=>s.id===selected?.id);
      if(special==="style" && shape) setupStyle(stylePanel,shape);
      part('[data-act="style"]').hidden=!shape;
      part('[data-act="group"]').textContent=layout.current.groups?.some(g=>sameSet(g,ids()))?"Ungroup":"Group";
      for(const b of sheet.querySelectorAll<HTMLButtonElement>('[data-align="across"],[data-align="down"]')) b.disabled=items().length<3;
      const del = part('.he-actions [data-act="delete"]'), move = part('[data-act="panel"]');
      del.hidden = !selected || selected.panel;
      move.hidden = !panel;
      part('[data-act="home"]').hidden = !panel || !layout.current[panel.id] || !!selected;
      part(".he-actions").hidden = del.hidden && move.hidden;
      part(".he-selection").hidden = !selected || selected.panel;
      part(".he-gap").hidden = selected?.id !== "bagGrid";
      part(".he-px").textContent = (layout.current.bagGap?.[0] ?? 3) + " px";
      const restore = part(".he-restore");
      const deleted = Object.keys(layout.current).filter(id => removed(layout.current,id));
      restore.hidden = !deleted.length || !!selected;
      if (!restore.hidden) restore.replaceChildren(...deleted.map(id => {
        const button = document.createElement("button");
        button.textContent = "Restore " + label(id);
        button.dataset.restore = id;
        return button;
      }));
    }

    function place(x: number, y: number) {
      tools.style.left = clamp(x, 2, overlay.clientWidth - bar.offsetWidth - 2) + "px";
      tools.style.top = clamp(y, 48, overlay.clientHeight - bar.offsetHeight - 24) + "px";
    }
    function outline() {
      members.replaceChildren();
      focus.hidden = !selected || preview;
      if (!selected || preview) return;
      const r = rectOf(selected), frame = overlay.getBoundingClientRect();
      if (others.length) for(const t of items()) {
        const rect=t.el.getBoundingClientRect(), mark=document.createElement("i");
        Object.assign(mark.style,{left:rect.left-frame.left+"px",top:rect.top-frame.top+"px",width:rect.width+"px",height:rect.height+"px"});
        members.append(mark);
      }
      const [, , sx, sy, angleValue] = pose(layout.current, selected.id);
      const degrees=others.length ? 0 : angleValue;
      const [a,b=a] = selected.el.style.scale.split(" ").map(n => parseFloat(n) || 1);
      const w = others.length?r.width:selected.el.offsetWidth * a * camera.zoom, h = others.length?r.height:selected.el.offsetHeight * b * camera.zoom;
      const cx = r.left + r.width/2 - frame.left, cy = r.top + r.height/2 - frame.top;
      Object.assign(focus.style, { left: cx-w/2+"px", top: cy-h/2+"px", width:w+"px", height:h+"px",
        transform: "rotate(" + degrees + "deg)" });
      // Place handles on the side with more room, including near the edge of a phone.
      const rad = degrees * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
      const signX = (frame.width/2-cx)*c + (frame.height/2-cy)*s >= 0 ? 1 : -1;
      const signY = (frame.height/2-cy)*c - (frame.width/2-cx)*s >= 0 ? 1 : -1;
      const hx = signX*Math.max(46,w/2+14), hy = signY*Math.max(46,h/2+14);
      for (const handle of Array.from(handles.children) as HTMLElement[]) {
        const u = handle.dataset.axis === "y" ? 0 : hx;
        const v = handle.dataset.axis === "x" ? 0 : hy;
        const px = clamp(cx+u*c-v*s,22,frame.width-22)-cx;
        const py = clamp(cy+u*s+v*c,22,frame.height-22)-cy;
        handle.style.left = px*c+py*s+"px";
        handle.style.top = py*c-px*s+"px";
      }
      part(".he-read").textContent = Math.round(sx*100)+" × "+Math.round(sy*100)+"%  ·  "+degrees+"°";
      angle.value = String(degrees);
    }
    function show(message = "") {
      if(sheet.hidden) special=undefined;
      select.setAttribute("aria-pressed",String(selecting));
      select.textContent=selecting?"Clear":"Select";
      quick.hidden = !selected || (!selecting && !others.length) || !sheet.hidden || !handles.hidden;
      quick.classList.toggle("he-up",tools.offsetTop>overlay.clientHeight/2);
      part('[data-act="arrange"]').textContent=others.length?"Arrange":"Adjust";
      note.textContent = message || (draw?"Drag to draw · Tap for default size":selecting || others.length ? items().length+" selected" : "");
      undo.disabled = !history.length;
      redo.disabled = !future.length;
      original.disabled = !Object.keys(layout.current).some(k=>k!=="comments");
      more.textContent = draw || !handles.hidden || !sheet.hidden || selected?.panel || selecting ? "Done" : selected ? "Adjust" : "Tools";
      more.dataset.mode = more.textContent;
      more.setAttribute("aria-expanded", String(!sheet.hidden));
      syncSheet();
      outline();
    }
    function remember(before: Layout) {
      if (before === layout.current) return;
      history.push(before);
      future.length = 0;
    }
    function commit(next: Layout) {
      const before = layout.current;
      layout.apply(next);
      remember(before);
      show();
    }
    function resetPosition() {
      sheet.hidden = handles.hidden = true;
      camera.reset();
      place((overlay.clientWidth - bar.offsetWidth)/2, overlay.clientHeight * 0.41);
      if (windowTarget()) place((overlay.clientWidth-bar.offsetWidth)/2,overlay.clientHeight-bar.offsetHeight-28);
      show("Drag to move · Pinch to zoom");
    }
    const observer = new ResizeObserver(resetPosition);
    observer.observe(overlay);
    resetPosition();

    function pick(x: number, y: number) {
      let best: Target | undefined, distance = Infinity;
      for (const target of targets) {
        const r = target.el.getBoundingClientRect();
        if (target.panel || !visible(target) || locked(target)) continue;
        const dx = Math.max(0, r.left-x, x-r.right), dy = Math.max(0, r.top-y, y-r.bottom);
        if (dx > Math.max(4, (44-r.width)/2) || dy > Math.max(4, (44-r.height)/2)) continue;
        const d = dx*dx + dy*dy;
        if (!selecting && !d && target.el.hasAttribute("data-decoration") && items().includes(target)) return target;
        if (d <= distance) { best = target; distance = d; }
      }
      return best;
    }
    function actual(target: Target) {
      const values = pose(layout.current, target.id);
      const [dx=0,dy=0] = target.el.style.translate.split(" ").map(n => parseFloat(n) || 0);
      values[0] = dx/view.clientWidth;
      values[1] = dy/view.clientHeight;
      return values;
    }
    function avoidSelection() {
      if (!selected) return;
      const b = bar.getBoundingClientRect(), r = rectOf(selected);
      const pad = handles.hidden ? 8 : 64;
      if (r.bottom >= b.top-pad && r.top <= b.bottom+pad && r.left < b.right && r.right > b.left)
        place(tools.offsetLeft, overlay.clientHeight * (r.top+r.height/2 < overlay.clientHeight/2 ? .78 : .12));
    }
    overlay.onpointerdown = e => {
      e.stopPropagation();
      if (saving || review.active() || e.button !== 0) return;
      const hit = e.target as HTMLElement;
      if (preview) { preview = false; overlay.classList.remove("he-preview"); show(); return; }
      if (hit.closest("button, .he-sheet, .he-quick")) return;
      overlay.setPointerCapture(e.pointerId);
      if (camera.down(e)) {
        if (drag) layout.apply(drag.before);
        if (selecting) choose(beforeTouch);
        pendingTap=undefined;
        drawing=undefined;
        draft.hidden=true;
        drag = undefined;
        camera.hideLines();
        show();
        return;
      }
      const grip = !!hit.closest(".he-grip");
      beforeTouch=items();
      const axis = hit.dataset.axis;
      sheet.hidden = true;
      if(draw && !grip) {
        drawing={pointer:e.pointerId,start:{x:e.clientX,y:e.clientY}};
        return;
      }
      if (!grip && !axis) {
        const bounds = selected?.panel && selected.el.getBoundingClientRect();
        const next = bounds && e.clientX >= bounds.left && e.clientX <= bounds.right &&
          e.clientY >= bounds.top && e.clientY <= bounds.bottom ? selected : pick(e.clientX, e.clientY);
        if(selecting) {
          if(!next) return;
          if(items().includes(next)) pendingTap=next;
          else toggle(next);
        } else if(!next || !items().includes(next)) chooseGroup(next);
      }
      show();
      const target = grip ? undefined : selected;
      if (!target && !grip) return;
      drag = { pointer: e.pointerId, x:e.clientX, y:e.clientY, axis,
        start: target && actual(target), width:focus.offsetWidth, height:focus.offsetHeight,
        group: target && others.length ? selectionFrame(view,items(),layout.current) : undefined,
        rect:target?rectOf(target):bar.getBoundingClientRect(), target, before:layout.current };
    };
    overlay.onpointermove = e => {
      if (camera.move(e)) return;
      if (drawing?.pointer===e.pointerId) {
        const {x,y}=drawing.start, f=overlay.getBoundingClientRect();
        draft.hidden=false;
        Object.assign(draft.style,{left:Math.min(x,e.clientX)-f.left+"px",top:Math.min(y,e.clientY)-f.top+"px",
          width:Math.abs(e.clientX-x)+"px",height:Math.abs(e.clientY-y)+"px",borderRadius:draw==="ellipse"?"50%":"0"});
        return;
      }
      if (!drag || drag.pointer !== e.pointerId) return;
      const {rect, target, before, start, axis} = drag;
      let dx = e.clientX-drag.x, dy = e.clientY-drag.y;
      const frame = overlay.getBoundingClientRect();
      if (!target || !start) {
        place(rect.left-frame.left+dx, rect.top-frame.top+dy);
        quick.classList.toggle("he-up", tools.offsetTop>overlay.clientHeight/2);
        return;
      }
      if (layout.current === before && Math.hypot(dx,dy) < 3) return;
      pendingTap=undefined;
      if(drag.group) {
        if(axis) {
          const u=dx*Math.sign(drag.x-rect.left-rect.width/2);
          const v=dy*Math.sign(drag.y-rect.top-rect.height/2);
          const factor=1+2*(u*rect.width+v*rect.height)/(rect.width**2+rect.height**2);
          const sx=axis==="xy"?factor:axis==="x"?1+2*u/rect.width:1;
          const sy=axis==="xy"?factor:axis==="y"?1+2*v/rect.height:1;
          layout.apply(drag.group.transform(0,0,sx,sy));
        } else {
          if(snapping) [dx,dy]=camera.snap(target,rect,dx,dy,items());
          layout.apply(drag.group.transform(dx,dy));
        }
        outline();
        avoidSelection();
        return;
      }
      const next: Pose = [...start];
      if (axis) {
        const rad = start[4]*Math.PI/180, c = Math.cos(rad), s = Math.sin(rad);
        const vx = drag.x-rect.left-rect.width/2, vy = drag.y-rect.top-rect.height/2;
        const ax = Math.sign(vx*c+vy*s), ay = Math.sign(vy*c-vx*s);
        const u = (dx*c+dy*s)*ax, v = (dy*c-dx*s)*ay;
        if (axis === "xy") {
          const factor = clamp(1 + 2*(u*drag.width+v*drag.height)/(drag.width**2+drag.height**2),
            .25/Math.min(start[2],start[3]), 4/Math.max(start[2],start[3]));
          next[2] *= factor;
          next[3] *= factor;
        } else if (axis === "x") next[2] *= 1 + 2*u/drag.width;
        else next[3] *= 1 + 2*v/drag.height;
        for (const i of [2,3] as const) next[i] = clamp(Math.round(next[i]*100)/100,.25,4);
        note.textContent = Math.round(next[2]*100)+" × "+Math.round(next[3]*100)+"%";
      } else {
        if (snapping) [dx,dy] = camera.snap(target, rect, dx, dy);
        const bounds = view.getBoundingClientRect();
        next[0] = clamp(Math.round(start[0]*view.clientWidth+clamp(dx,bounds.left-rect.left,bounds.right-rect.right)/camera.zoom)/view.clientWidth,-1,1);
        next[1] = clamp(Math.round(start[1]*view.clientHeight+clamp(dy,bounds.top-rect.top,bounds.bottom-rect.bottom)/camera.zoom)/view.clientHeight,-1,1);
      }
      layout.apply({ ...before, [target.id]: target.panel ? [next[0],next[1]] : next });
      outline();
      avoidSelection();
    };
    function release(e: PointerEvent) {
      camera.up(e);
      if(draw && drawing?.pointer===e.pointerId) {
        if(e.type==="pointerup") {
          const panel=windowTarget();
          const scope=!panel?"hud":panel.id==="inventoryWindow"?"inventory":"craft";
          const {id,next}=newShape(layout.current,view,scope,draw,drawing.start,{x:e.clientX,y:e.clientY});
          draw=undefined;
          commit(next);
          choose(targets.filter(t=>t.id===id));
          avoidSelection();
          show("Adjust to change style");
        }
        drawing=undefined;
        draft.hidden=true;
        return;
      }
      if (!drag || drag.pointer !== e.pointerId) return;
      if(pendingTap && e.type==="pointerup") toggle(pendingTap);
      pendingTap=undefined;
      if (e.type === "pointerup") remember(drag.before);
      else layout.apply(drag.before);
      drag = undefined;
      camera.hideLines();
      show();
    }
    overlay.onpointerup = overlay.onpointercancel = overlay.onlostpointercapture = release;
    overlay.oncontextmenu = e => e.preventDefault();
    overlay.onclick = e => e.stopPropagation();
    // Chrome may suppress a tap immediately after a touch drag.
    overlay.addEventListener("touchend", e => {
      if(review.active()) return;
      const button = (e.target as Element).closest("button");
      if (!button || !e.cancelable) return;
      e.preventDefault();
      const finger = e.changedTouches[0];
      if (!e.touches.length && button.contains(document.elementFromPoint(finger.clientX, finger.clientY)))
        button.click();
    }, { passive: false });
    function step(from: Layout[], to: Layout[]) {
      if (busy() || !from.length) return;
      to.push(layout.current);
      layout.apply(from.pop()!);
      choose(items().filter(t=>visible(t) && !locked(t)));
      if(special==="style" && !selected) sheet.hidden=true;
      show();
    }
    undo.onclick = () => step(history, future);
    redo.onclick = () => step(future, history);
    select.onclick = () => {
      if(busy()) return;
      sheet.hidden=handles.hidden=true;
      draw=undefined;
      if(selecting || selected?.panel) choose([]);
      selecting=!selecting;
      show(selecting?"Tap items to select or deselect":"");
    };
    function resizeSelection() {
      if(!selected || busy()) return;
      selecting=false;
      sheet.hidden=true;
      handles.hidden=false;
      avoidSelection();
      show("Corner scales both · Sides stretch");
    }
    part('.he-quick [data-act="size"]').onclick=resizeSelection;
    part('[data-act="arrange"]').onclick=()=>{
      if(busy()) return;
      selecting=false;
      more.click();
    };
    more.onclick = () => {
      if (busy()) return;
      if(draw || (selecting && sheet.hidden)) {
        draw=undefined;
        selecting=false;
        show();
        return;
      }
      if (selected?.panel) {
        selected = undefined;
        show();
        return;
      }
      if (!handles.hidden || !sheet.hidden) {
        sheet.hidden = handles.hidden = true;
      } else {
        part(".he-selection").hidden = !selected;
        sheet.hidden = false;
        const rect = selected && rectOf(selected);
        const above = rect ? rect.top + rect.height/2 > overlay.clientHeight/2 : tools.offsetTop < overlay.clientHeight/2;
        tools.classList.toggle("he-above", !above);
        place(tools.offsetLeft, above ? 48 : overlay.clientHeight - bar.offsetHeight - 24);
      }
      show();
    };
    original.onclick = () => {
      if (busy()) return;
      choose([]);
      selecting=false;
      sheet.hidden = true;
      camera.reset();
      commit(layout.current.comments ? {comments:layout.current.comments} : {});
      show("Original preview · Save to keep or Undo");
    };
    function nudge(action: string) {
      if (!selected || busy()) return;
      if(others.length) {
        const dx=action==="left"?-1:action==="right"?1:0, dy=action==="up"?-1:action==="down"?1:0;
        commit(selectionFrame(view,items(),layout.current).transform(dx*camera.zoom,dy*camera.zoom));
        return;
      }
      const p = actual(selected);
      p[0] = clamp(p[0]+(action==="left"?-1:action==="right"?1:0)/view.clientWidth,-1,1);
      p[1] = clamp(p[1]+(action==="up"?-1:action==="down"?1:0)/view.clientHeight,-1,1);
      commit({...layout.current,[selected.id]:selected.panel ? [p[0],p[1]] : p});
    }
    let turning: Layout | undefined;
    angle.oninput = () => {
      if (!selected || busy()) return;
      turning ??= layout.current;
      const p = pose(turning,selected.id);
      p[4] = angle.valueAsNumber;
      layout.apply({...turning,[selected.id]:p});
      outline();
    };
    angle.onchange = () => {
      if (turning) remember(turning);
      turning = undefined;
      show();
    };
    let styling:Layout|undefined;
    stylePanel.oninput=e=>{
      const input=e.target as HTMLInputElement;
      const field=input.dataset.style;
      if(!field || !selected || saving) return;
      styling??=layout.current;
      const value=input.type==="color"?input.value:input.valueAsNumber/(field==="opacity"?100:1);
      const shapes=layout.current.shapes?.map(s=>s.id===selected?.id?{...s,[field]:value}:s);
      if(input.type==="range") input.nextElementSibling!.textContent=input.value+(field==="opacity"?"%":" px");
      layout.apply({...layout.current,shapes});
    };
    stylePanel.onchange=()=>{
      if(styling) remember(styling);
      styling=undefined;
      show();
    };
    sheet.onclick = e => {
      const btn = (e.target as Element).closest("button");
      if (!btn || busy()) return;
      const action = btn.dataset.act;
      if(action==="pin" || action==="comments" || action==="comment") return openReview(action);
      const current=layout.current;
      if(btn.dataset.draw) {
        if((current.shapes?.length??0)>=64) { show("Shape limit reached"); return; }
        draw=btn.dataset.draw==="rect"?"rect":"ellipse";
        choose([]);
        sheet.hidden=true;
        selecting=false;
        show();
        return;
      }
      if(action==="layers" || action==="style") {
        special=action;
        show();
        return;
      }
      if(btn.dataset.layer) {
        const t=targets.find(t=>t.id===btn.dataset.layer);
        if(t) {
          if(selecting) toggle(t); else choose([t]);
          sheet.hidden=true;
          avoidSelection();
          show();
        }
        return;
      }
      if(btn.dataset.lock || action==="lock") {
        const locks=new Set(current.locked);
        if(btn.dataset.lock && locks.has(btn.dataset.lock)) locks.delete(btn.dataset.lock);
        else for(const id of btn.dataset.lock?[btn.dataset.lock]:ids()) locks.add(id);
        choose(items().filter(t=>!locks.has(t.id)));
        if(!btn.dataset.lock) sheet.hidden=true;
        commit({...current,locked:[...locks]});
        if(!btn.dataset.lock) show("Locked · Unlock in Tools → Layers");
        return;
      }
      if(action==="group") {
        const remove=!!current.groups?.some(g=>sameSet(g,ids()));
        sheet.hidden=true;
        commit(regroup(current,ids(),remove));
        show(remove?"Ungrouped":"Grouped · Tap any member to select");
        return;
      }
      if(btn.dataset.align && others.length) {
        commit(selectionFrame(view,items(),current).arrange(btn.dataset.align));
        return;
      }
      if(btn.dataset.turn && others.length) {
        commit(selectionFrame(view,items(),current).transform(0,0,1,1,Number(btn.dataset.turn)));
        return;
      }
      if(action==="raise" || action==="lower" || action==="copy") {
        const shapes=[...current.shapes??[]], i=shapes.findIndex(s=>s.id===selected?.id);
        if(i<0) return;
        const source=shapes[i];
        if(action==="copy") {
          if(shapes.length>=64) { show("Shape limit reached"); return; }
          const zero={x:0,y:0};
          const {id,next}=newShape(current,view,source.scope,source.kind,zero,zero,source);
          sheet.hidden=true;
          commit(next);
          choose(targets.filter(t=>t.id===id));
          show("Copy selected");
        } else {
          const j=i+(action==="raise"?1:-1);
          if(shapes[j]) {
            [shapes[i],shapes[j]]=[shapes[j],shapes[i]];
            commit({...current,shapes});
          }
        }
        return;
      }
      const restoreId = btn.dataset.restore;
      if (restoreId && removed(layout.current, restoreId)) {
        commit({...layout.current,[restoreId]:pose(layout.current,restoreId)});
        return;
      }
      if (action === "panel" || action === "home") {
        const panel = windowTarget();
        if (!panel) return;
        if (action === "home") {
          const next = {...layout.current};
          delete next[panel.id];
          commit(next);
        } else {
          choose([panel]);
          sheet.hidden = true;
          avoidSelection();
          show("Drag inside the window · Done to finish");
        }
        return;
      }
      if (action === "snap") btn.setAttribute("aria-pressed", String(snapping = !snapping));
      else if (action === "grid") btn.setAttribute("aria-pressed", String(camera.toggleGrid()));
      else if (action === "preview") {
        sheet.hidden = true;
        preview = true;
        camera.reset();
        overlay.classList.add("he-preview");
      } else if (action === "zoom") {
        sheet.hidden = true;
        camera.zoomIn(selected);
        show();
        avoidSelection();
      } else if (selected) {
        if (action === "delete" && !selected.panel) {
          const keys=ids(), name=keys.length>1?keys.length+" items":label(selected.id);
          choose([]);
          selecting=false;
          sheet.hidden = handles.hidden = true;
          commit(deleteItems(current,keys));
          show(name+" deleted · Undo to restore");
        } else if (action === "wider" || action === "tighter") {
          const gap = layout.current.bagGap?.[0] ?? 3;
          const px = clamp(gap + (action === "wider" ? 1 : -1),0,8);
          if (px !== gap) commit({...layout.current,bagGap:[px]});
        } else if (action === "size") {
          resizeSelection();
        } else if (action === "reset") {
          const next = {...layout.current};
          delete next[selected.id];
          if (selected.id === "bagGrid") delete next.bagGap;
          commit(next);
        } else if (btn.dataset.turn || action === "plus" || action === "minus") {
          const p = pose(layout.current, selected.id);
          p[4] += Number(btn.dataset.turn ?? (action === "plus" ? 1 : -1));
          if (p[4] > 180) p[4] -= 360;
          if (p[4] < -180) p[4] += 360;
          commit({...layout.current,[selected.id]:p});
        } else if (action) nudge(action);
      }
    };
    function finish() {
      observer.disconnect();
      window.removeEventListener("keydown", key, true);
      camera.reset();
      overlay.remove();
      freeze(false);
    }
    cancel.onclick = () => {
      if (busy()) return;
      if (layout.current !== base && !confirm("Discard your HUD changes?")) return;
      layout.apply(base);
      finish();
    };
    function key(e: KeyboardEvent) {
      e.stopImmediatePropagation();
      if(review.active()) return;
      if (e.key === "Escape") {
        if (preview) { preview = false; overlay.classList.remove("he-preview"); show(); }
        else if (!sheet.hidden || !handles.hidden || draw || selecting) more.click();
        else cancel.click();
      } else if (e.key.startsWith("Arrow") && e.target !== angle) {
        e.preventDefault();
        nudge(e.key.slice(5).toLowerCase());
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        (e.shiftKey ? redo : undo).click();
      }
    }
    window.addEventListener("keydown", key, true);
    save.onclick = async () => {
      if (busy()) return;
      if (layout.current === base) return finish();
      saving = true;
      save.disabled = true;
      sheet.hidden = handles.hidden = true;
      show("Saving…");
      try {
        let code = "";
        for (;;) {
          const response = await fetch("/__hud/save", {
            method: "POST", headers: { "Content-Type": "application/json", "X-Botrun-Code": code },
            body: JSON.stringify({ base, layout: layout.current, variant: layout.variant }), signal: AbortSignal.timeout(10000),
          });
          if (response.ok) { finish(); return; }
          if (response.status !== 401) { show((await response.json()).error); return; }
          const next = prompt((code ? "Incorrect code. " : "") + "Pair this browser for HUD saves. Enter the 6-digit code from the Preview on phone window on your PC.");
          code = next?.trim() ?? "";
          if (!code) { show("Changes still open · Tap Save to retry"); return; }
        }
      } catch {
        show("Save unconfirmed. Check Wi-Fi and retry.");
      } finally {
        saving = false;
        save.disabled = false;
      }
    };
  };
}


