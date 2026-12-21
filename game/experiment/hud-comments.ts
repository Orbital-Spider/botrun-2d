import { clamp, targets, visible, type HudComment, type Layout, type Target } from "./hud-layout";
import { bounds } from "./hud-selection";
import { describe } from "./hud-tools";

type Point = HudComment["point"];
export function reviewUI(overlay:HTMLElement, view:HTMLElement, read:()=>Layout,
  update:(comments:HudComment[],message:string)=>void, fit:()=>void) {
  const dialog=document.createElement("dialog");
  dialog.className="he-review";
  overlay.append(dialog);
  const all=()=>read().comments ?? [];
  const screen=():HudComment["screen"]=>{
    const panel=targets.find(t=>t.panel && visible(t));
    if(!panel) return "HUD";
    if(panel.id==="inventoryWindow") return "Inventory";
    return panel.el.dataset.workbench==="refine"?"Refining":"Crafting";
  };
  function point(x:number,y:number):Point {
    const r=view.getBoundingClientRect();
    const relative=(v:number)=>Math.round(clamp(v,0,1)*10000)/10000;
    return [relative((x-r.left)/r.width),relative((y-r.top)/r.height)];
  }
  function context(c:HudComment) {
    const where=c.targets.length ? c.targets.map(id=>describe(id,read())).join(", ")
      : "Pin "+c.point.map(v=>Math.round(v*100)+"%").join(", ");
    return c.screen+" · "+where;
  }
  function page(title:string,map=false) {
    dialog.replaceChildren();
    dialog.classList.toggle("he-map",map);
    overlay.classList.toggle("he-reviewing",map);
    dialog.setAttribute("aria-label",title);
    if(!dialog.open) dialog.showModal();
    if(!map) add(dialog,"strong",title);
  }
  function close() {
    overlay.classList.remove("he-reviewing");
    dialog.close();
    dialog.replaceChildren();
  }
  function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text="") {
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent:HTMLElement,title:string,action:()=>void,kind="") {
    const el=add(parent,"button",title);
    el.className=kind;
    el.onclick=action;
    return el;
  }
  let back=close;
  dialog.oncancel=e=>{e.preventDefault();back()};
  dialog.onwheel=e=>e.stopPropagation();
  function write(c:HudComment,message:string,remove=false) {
    const comments=all().filter(n=>n.id!==c.id);
    if(!remove) comments.push(c);
    close();
    update(comments.sort((a,b)=>a.id-b.id),message+" · Tap Save to keep");
  }
  function list(resolved=false) {
    page("UI comments");
    back=close;
    const filters=add(dialog,"div");
    for(const state of [false,true]) {
      const count=all().filter(c=>c.resolved===state).length;
      button(filters,(state?"Resolved ":"Open ")+count,()=>list(state)).setAttribute("aria-pressed",String(state===resolved));
    }
    const rows=add(dialog,"section");
    for(const c of all().filter(n=>n.resolved===resolved).reverse()) {
      const row=button(rows,"",()=>edit(c,true));
      add(row,"small","#"+c.id+" · "+context(c));
      add(row,"span",c.text);
    }
    if(!rows.childElementCount) add(rows,"small",resolved?"No resolved comments.":"No open comments. Select an item or place a pin.");
    button(dialog,"Done",close);
  }
  function edit(c:HudComment,existing=false) {
    page(existing?"Comment #"+c.id:"New comment");
    add(dialog,"small",context(c));
    const input=add(dialog,"textarea");
    input.setAttribute("aria-label","Comment");
    input.placeholder="What should change?";
    input.maxLength=600;
    input.value=c.text;
    back=()=>{
      if(input.value!==c.text && !confirm("Discard this text change?")) return;
      if(existing) list(c.resolved); else close();
    };
    if(existing) {
      const actions=add(dialog,"div");
      const draft=()=>({...c,text:input.value.trim() || c.text});
      const locate=button(actions,"Show",()=>map(c,()=>{
        edit(c,true);
        const field=dialog.querySelector("textarea")!;
        field.value=input.value;
        field.dispatchEvent(new Event("input"));
      }));
      if(c.screen!==screen()) {
        locate.disabled=true;
        add(dialog,"small","Open "+c.screen+" to see this location.");
      }
      button(actions,c.resolved?"Reopen":"Resolve",()=>write({...draft(),resolved:!c.resolved},c.resolved?"Reopened":"Resolved"),"he-ok");
      button(actions,"Delete",()=>{if(confirm("Delete this comment?")) write(c,"Deleted",true)},"he-remove");
    }
    const row=add(dialog,"div");
    button(row,existing?"Back":"Cancel",back);
    const submit=button(row,existing?"Update":"Add comment",()=>write({...c,text:input.value.trim()},existing?"Updated":"Added"),"he-submit");
    const check=()=>submit.disabled=!input.value.trim() || input.value.trim()===c.text;
    input.oninput=check;
    check();
    if(!existing) input.focus();
  }
  function create(items:Target[],at:Point) {
    if(all().length>=100) {alert("Delete an old comment to add more (100 maximum).");close();return}
    edit({id:Math.max(0,...all().map(c=>c.id))+1,screen:screen(),point:at,
      targets:items.map(t=>t.id),text:"",resolved:false});
  }
  function map(c?:HudComment,done=close) {
    page(c?"Comment location":"Place pin",true);
    back=done;
    if(c) fit();
    const r=view.getBoundingClientRect();
    const surface=add(dialog,"section");
    Object.assign(surface.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    if(!c) surface.onclick=e=>create([],point(e.clientX,e.clientY));
    const live=c?targets.filter(t=>c.targets.includes(t.id) && visible(t)):[];
    for(const t of live) {
      const b=t.el.getBoundingClientRect();
      Object.assign(add(surface,"i").style,{left:b.left-r.left+"px",top:b.top-r.top+"px",width:b.width+"px",height:b.height+"px"});
    }
    if(c && !live.length) {
      const pin=add(surface,"b","+" );
      Object.assign(pin.style,{left:c.point[0]*100+"%",top:c.point[1]*100+"%"});
    }
    const banner=add(dialog,"div");
    if(c && (live.length?bounds(live).top:r.top+c.point[1]*r.height)<innerHeight/2) banner.className="he-low";
    const detail=!live.length?" · Original location":" · "+live.length+" of "+c?.targets.length;
    add(banner,"span",c?"#"+c.id+(live.length<c.targets.length?detail:" · "+c.screen):"Tap to place a pin");
    button(banner,c?"Back":"Cancel",done);
  }
  return {
    active:()=>dialog.open,
    list, pin:()=>map(),
    comment(items:Target[]) {
      const b=bounds(items);
      create(items,point(b.left+b.width/2,b.top+b.height/2));
    }
  };
}
