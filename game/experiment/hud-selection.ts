import { clamp, pose, type Target, type Layout, type Pose } from "./hud-layout";

export function bounds(items: Target[]) {
  const boxes = items.map(t=>t.el.getBoundingClientRect());
  const x = Math.min(...boxes.map(r=>r.left)), y = Math.min(...boxes.map(r=>r.top));
  return new DOMRect(x,y,Math.max(...boxes.map(r=>r.right))-x,Math.max(...boxes.map(r=>r.bottom))-y);
}

// Capture geometry once per gesture so repeated pointer moves never compound rounding.
export function selectionFrame(view: HTMLElement, items: Target[], before: Layout) {
  const frame = view.getBoundingClientRect(), box = bounds(items);
  const cx = box.left+box.width/2, cy = box.top+box.height/2;
  const members = items.map(({id,el})=>{
    const r = el.getBoundingClientRect();
    const [x=0,y=0] = el.style.translate.split(" ").map(n=>parseFloat(n)||0);
    const p = pose(before,id);
    p[0]=x/view.clientWidth;
    p[1]=y/view.clientHeight;
    return {id,p,r,x:r.left+r.width/2,y:r.top+r.height/2};
  });
  type Member = typeof members[number];
  function write(next: Layout,m: Member,dx:number,dy:number,sx=1,sy=1,turn=0) {
    const p:Pose = [...m.p];
    p[0]=clamp(p[0]+dx/frame.width,-1,1);
    p[1]=clamp(p[1]+dy/frame.height,-1,1);
    p[2]=clamp(p[2]*sx,.25,4);
    p[3]=clamp(p[3]*sy,.25,4);
    p[4]=((p[4]+turn+540)%360)-180;
    next[m.id]=p;
  }
  function transform(dx=0,dy=0,sx=1,sy=1,turn=0) {
    const next={...before};
    const limit = (axis:2|3, room:number) => Math.min(room,...members.map(m=>4/m.p[axis]));
    const minX=Math.max(...members.map(m=>.25/m.p[2])), minY=Math.max(...members.map(m=>.25/m.p[3]));
    const maxX=limit(2,frame.width/box.width), maxY=limit(3,frame.height/box.height);
    if (sx===sy) sx=sy=clamp(sx,Math.max(minX,minY),Math.min(maxX,maxY));
    else { sx=clamp(sx,minX,maxX); sy=clamp(sy,minY,maxY); }
    const a=turn*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    const hw=(Math.abs(c)*box.width*sx+Math.abs(s)*box.height*sy)/2;
    const hh=(Math.abs(s)*box.width*sx+Math.abs(c)*box.height*sy)/2;
    dx=clamp(dx,frame.left+hw-cx,frame.right-hw-cx);
    dy=clamp(dy,frame.top+hh-cy,frame.bottom-hh-cy);
    for(const m of members) {
      const u=(m.x-cx)*sx,v=(m.y-cy)*sy;
      write(next,m,cx+dx+u*c-v*s-m.x,cy+dy+u*s+v*c-m.y,sx,sy,turn);
    }
    return next;
  }
  function arrange(mode:string) {
    const next={...before}, ref=members[0];
    if(mode==="across" || mode==="down") {
      const horizontal=mode==="across", pos=horizontal?"left":"top", size=horizontal?"width":"height";
      const sorted=[...members].sort((a,b)=>a.r[pos]-b.r[pos]);
      const space=(box[size]-members.reduce((n,m)=>n+m.r[size],0))/(members.length-1);
      let cursor=box[pos];
      for(const m of sorted) {
        const d=cursor-m.r[pos];
        write(next,m,horizontal?d:0,horizontal?0:d);
        cursor+=m.r[size]+space;
      }
    } else for(const m of members) {
      const dx=mode==="left"?box.left-m.r.left:mode==="right"?box.right-m.r.right:mode==="center"?cx-m.x:0;
      const dy=mode==="top"?box.top-m.r.top:mode==="bottom"?box.bottom-m.r.bottom:mode==="middle"?cy-m.y:0;
      const sx=mode==="width"?ref.r.width/m.r.width:mode==="scale"?ref.p[2]/m.p[2]:1;
      const sy=mode==="height"?ref.r.height/m.r.height:mode==="scale"?ref.p[3]/m.p[3]:1;
      write(next,m,dx,dy,sx,sy);
    }
    return next;
  }
  return {box,transform,arrange};
}

export function sameSet(a:string[],b:string[]) {
  return a.length===b.length && a.every(id=>b.includes(id));
}
export function regroup(layout:Layout,ids:string[],remove:boolean) {
  // Retain nested subgroups, disallow overlaps that are not a hierarchy.
  const groups=(layout.groups??[]).filter(g=>remove ? !sameSet(g,ids) :
    g.every(id=>ids.includes(id)) || ids.every(id=>g.includes(id)) || !g.some(id=>ids.includes(id)));
  if(!remove) groups.push(ids);
  return {...layout,groups};
}
export function deleteItems(layout:Layout,ids:string[]) {
  const shapes=(layout.shapes??[]).filter(s=>!ids.includes(s.id));
  const groups=(layout.groups??[]).map(g=>g.filter(id=>!ids.includes(id))).filter(g=>g.length>1);
  const locked=(layout.locked??[]).filter(id=>!ids.includes(id));
  const next:Layout={...layout,shapes,groups,locked};
  for(const id of ids) {
    if(id.startsWith("shape")) delete next[id];
    else next[id]=[...pose(layout,id),1];
  }
  return next;
}
