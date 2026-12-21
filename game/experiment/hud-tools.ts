import { targets, type Layout, type Shape, type Target, pose, clamp } from "./hud-layout";

export const extraTools = `
<div class="he-multi" hidden>
  <div class="he-row"><button data-act="group">Group</button><button data-act="lock">Lock</button><button data-act="delete">Delete</button></div>
  <div class="he-row"><button data-align="left">Left</button><button data-align="center">Center</button><button data-align="right">Right</button></div>
  <div class="he-row"><button data-align="top">Top</button><button data-align="middle">Middle</button><button data-align="bottom">Bottom</button></div>
  <div class="he-row"><button data-align="across">Space across</button><button data-align="down">Space down</button></div>
  <div class="he-row"><span>Match</span><button data-align="width">Width</button><button data-align="height">Height</button><button data-align="scale">Scale</button></div>
  <div class="he-row"><span>Rotate</span><button data-turn="-45">−45°</button><button data-turn="45">45°</button><button data-turn="90">90°</button><button data-turn="180">180°</button></div>
</div>
<div class="he-add" hidden>
  <div class="he-row"><button data-act="pin">+ Pin</button><button data-act="comments">Comments</button></div>
  <div class="he-row"><button data-draw="rect">▭ Rectangle</button><button data-draw="ellipse">○ Circle</button></div>
  <div class="he-row"><button data-act="layers">Layers</button></div>
</div>
<div class="he-layers" hidden></div>
<div class="he-style" hidden>
  <div class="he-row"><span>Fill</span><input aria-label="Fill" type="color" data-style="fill"><span>Border</span><input aria-label="Border color" type="color" data-style="stroke"></div>
  <label class="he-row"><span>Opacity</span><input data-style="opacity" type="range" min="0" max="100"><span></span></label>
  <label class="he-row"><span>Border</span><input data-style="border" type="range" min="0" max="12"><span></span></label>
  <label class="he-row"><span>Radius</span><input data-style="radius" type="range" min="0" max="128"><span></span></label>
  <div class="he-row"><button data-act="lower">Backward</button><button data-act="raise">Forward</button><button data-act="copy">Copy</button></div>
</div>`;

export function newShape(layout:Layout, view:HTMLElement, scope:Shape["scope"], kind:Shape["kind"], start:Point, end:Point, source?:Shape) {
  const shapes=[...layout.shapes??[]];
  let num=1;
  // Deleted shapes can still be referenced in review history.
  while(shapes.some(s=>s.id==="shape"+num) || layout.comments?.some(c=>c.targets.includes("shape"+num))) num++;
  const id="shape"+num;
  const host=scope==="hud"?view:view.querySelector<HTMLElement>(scope==="craft"?"#craft-pop":".inv-left-stack")!;
  const frame=view.getBoundingClientRect(), r=host.getBoundingClientRect(), zoom=frame.width/view.clientWidth;
  const w=Math.abs(start.x-end.x)/zoom,h=Math.abs(start.y-end.y)/zoom;
  const tap=Math.max(w,h)<8;
  const shape:Shape=source?{...source,id}:{
    id,scope,kind,width:tap?(kind==="rect"?120:72):clamp(Math.round(w),8,4096),
    height:tap?(kind==="rect"?60:72):clamp(Math.round(h),8,4096),
    fill:"#000000",opacity:.6,stroke:"#ffffff",border:0,radius:0
  };
  const p=source?pose(layout,source.id):[0,0,1,1,0];
  p[0]=clamp(source?p[0]+12/view.clientWidth:((start.x+end.x)/2-r.left-r.width/2)/frame.width,-1,1);
  p[1]=clamp(source?p[1]+12/view.clientHeight:((start.y+end.y)/2-r.top-r.height/2)/frame.height,-1,1);
  return {id,next:{...layout,shapes:[...shapes,shape],[id]:p}};
}
export type Point={x:number;y:number};

export function describe(id:string,layout:Layout) {
  const s=layout.shapes?.find(s=>s.id===id);
  if(s) return (s.kind==="rect"?"Rectangle ":"Ellipse ")+id.slice(5);
  return id.replace(/([A-Z])/g," $1").replace(/^./, c => c.toUpperCase());
}

export function setupStyle(panel:HTMLElement, shape:Shape) {
  for(const input of panel.querySelectorAll<HTMLInputElement>("[data-style]")) {
    const key=input.dataset.style as keyof Shape;
    const value=key==="opacity"?Math.round(shape.opacity*100):shape[key];
    input.value=String(value);
    if(input.type==="range") {
      input.parentElement!.hidden=key==="radius" && shape.kind==="ellipse";
      input.nextElementSibling!.textContent=value+(key==="opacity"?"%":" px");
    }
  }
}

export function renderLayers(panel:HTMLElement,layout:Layout,items:Target[]) {
  panel.replaceChildren();
  for(const t of [...targets].reverse()) {
    if(t.panel || !t.el.offsetWidth || t.el.inert) continue;
    const row=document.createElement("div");
    row.className="he-row";
    const name=document.createElement("button"), lock=document.createElement("button");
    name.textContent=describe(t.id,layout);
    name.dataset.layer=t.id;
    name.setAttribute("aria-pressed",String(items.includes(t)));
    name.disabled=!!layout.locked?.includes(t.id);
    lock.textContent=name.disabled?"Unlock":"Lock";
    lock.dataset.lock=t.id;
    row.append(name,lock);
    panel.append(row);
  }
}
