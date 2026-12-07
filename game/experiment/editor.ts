// Dev-only map editor for the meadow (open the dev server with ?editor).
// It edits the same scene the game renders, so lighting, shadows and depth are final.
import {shadowOf,shadowSpecs,litFire,canvas,engine,scene,camera,depth,setupWorld,trackSun,resize,props,editable,footOf,pixelsPerUnit,type Placement} from "./world";
import placements from "./placements.json";
import {campfire} from "./fire";
import {road,pathRadius} from "./ground";

const MAP_W=640,MAP_H=3648;
const DIRS=["north","north-east","east","south-east","south","south-west","west","north-west"];
type Prop=typeof props[number];
type Entry={key:string,x:number,row:number,sx:number,sy:number};
type Knob={kx:number,ky:number,x:number,row:number};
type Info={key:string,prop:Prop,file:string,size:number,foot:number,category:string,group:string};
type Mask={w:number,h:number,a:Uint8Array,x0:number,y0:number,x1:number,y1:number};

function classify(p:Prop):[string,string]|null{
  const f=p.family;
  if(p.kind==="pile"||p.kind==="coin")return null;
  if(p.kind==="grass"){
    if(p.size<=24)return ["Grass","Short tufts"];
    return ["Grass",(/yellow/i.test(f)?"Yellow":/dark/i.test(f)?"Dark green":"Green")+" "+p.size];
  }
  if(p.kind==="flowers")return ["Flowers","Flowers"];
  if(p.kind==="rock")return ["Stones","Rocks "+p.size];
  if(/crumbling/.test(f))return ["Stones","Small crumbling rocks"];
  if(/boulder/.test(f))return ["Stones","Boulders"];
  if(p.kind==="tree")return ["Trees",(/birch/.test(f)?"Birch":/pine/.test(f)?"Pine":"Leafy")+" "+p.size];
  if(/bush/.test(f))return ["Bushes","Wild bushes"];
  if(/sap/.test(f))return ["Bushes","Saplings"];
  if(p.kind==="log")return ["Ground litter","Fallen logs"];
  if(/twig/.test(f))return ["Ground litter","Twigs"];
  if(/branch/.test(f))return ["Ground litter","Branches"];
  if(p.kind==="fence")return ["Fences","Fence "+p.size+" · "+p.id.slice(0,4)];
  if(/tent/.test(f))return ["Camp","Tents"];
  if(/campfire/.test(f))return ["Camp","Campfires"];
  if(p.kind==="firewood")return ["Camp","Firewood"];
  if(p.kind==="barricade")return ["Camp","Barricades"];
  return ["Other",f];
}
const CATEGORIES=["Grass","Flowers","Stones","Trees","Bushes","Ground litter","Fences","Camp","Other"];

const infos=new Map<string,Info>();
function infoOf(key:string):Info{
  let info=infos.get(key);
  if(!info){
    const prop=props.find(p=>key.startsWith(p.id))!;
    const [category,group]=classify(prop)??["Other",prop.family];
    info={key,prop,file:prop.file.replace(".png",key.slice(prop.id.length)+".png"),size:prop.size,foot:footOf(key,prop.size),category,group};
    infos.set(key,info);
  }
  return info;
}
const masks=new Map<string,Mask|null>();
function loadMask(key:string){
  if(masks.has(key))return;
  masks.set(key,null);
  const img=new Image();img.src=infoOf(key).file;
  img.decode().then(()=>{
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const g=c.getContext("2d")!;g.drawImage(img,0,0);
    const d=g.getImageData(0,0,c.width,c.height).data,a=new Uint8Array(c.width*c.height);
    let x0=c.width,y0=c.height,x1=-1,y1=-1;
    for(let i=0;i<a.length;i++)if((a[i]=d[4*i+3]>=115?1:0)){const x=i%c.width,y=(i/c.width)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    masks.set(key,{w:c.width,h:c.height,a,x0,y0,x1,y1});
  }).catch(()=>{});
}

const CSS=`
body.editor main{width:calc(100vw - 330px);margin:0}
body.editor #fullscreen,body.editor #restart,body.editor #gold{display:none}
#overlay{position:absolute;inset:0;pointer-events:none;width:100%;height:100%;image-rendering:auto}
#editor{position:fixed;right:0;top:0;width:330px;height:100vh;overflow:auto;background:#1b2119;border-left:1px solid #3a4636;padding:10px 12px;font:12px system-ui;color:#efe9d6}
#editor h2{font-size:15px;margin:0 0 8px}#editor h3{font-size:12px;margin:12px 0 4px;color:#cfc6a6;text-transform:uppercase;letter-spacing:.04em}
#editor .row{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0;align-items:center}
#editor button{background:#2c3629;border:1px solid #4a5844;color:#efe9d6;border-radius:4px;padding:4px 8px;font:12px system-ui;text-shadow:none;cursor:pointer}
#editor button.on{background:#6d5a26;border-color:#d8b44c}#editor button:disabled{opacity:.4;cursor:default}
#editor label{display:flex;gap:6px;align-items:center}#editor input[type=range]{width:120px}
#editor details{margin:2px 0}#editor summary{cursor:pointer;padding:3px 0;font-weight:600}
#editor .group{margin:4px 0 6px}#editor .group>button{padding:1px 6px;margin-bottom:3px}
#editor .tiles{display:flex;flex-wrap:wrap;gap:3px}
#editor .tile{width:44px;height:44px;padding:1px;background:#11160f;border:1px solid #33402f;border-radius:3px;display:flex;align-items:center;justify-content:center}
#editor .tile img{max-width:40px;max-height:40px;image-rendering:pixelated}
#editor .tile.on{border-color:#ffd65c;box-shadow:0 0 0 1px #ffd65c}
#editor #selInfo{white-space:pre-wrap}#editor #status{min-height:32px;color:#bdb59a;white-space:pre-wrap}#editor .help{color:#9a9580;line-height:1.5}
#editor kbd{background:#2c3629;border-radius:3px;padding:0 3px}`;

export async function edit(){
  if(!matchMedia("(hover: hover) and (pointer: fine)").matches)throw Error("The map editor needs a desktop mouse.");
  const style=document.createElement("style");style.textContent=CSS;document.head.append(style);
  document.body.classList.add("editor");
  document.title="Botrun map editor";
  const main=document.querySelector("main")!;
  const overlay=document.createElement("canvas");overlay.id="overlay";main.append(overlay);
  const panel=document.createElement("aside");panel.id="editor";document.body.append(panel);
  resize();
  const animate=await setupWorld();
  const fire=campfire();
  document.querySelector("output")!.hidden=true;

  // ---------- state ----------
  let list:Entry[]=(placements as Placement[]).map(([key,x,row,sx=1,sy=1])=>({key,x,row,sx,sy}));
  const files=new Set<string>(await fetch("/__editor/files").then(r=>r.ok?r.json():[]).catch(()=>[]));
  const palette:Info[]=[];
  for(const p of props){
    if(!classify(p))continue;
    const name=p.file.split("/").pop()!;
    const dirs=DIRS.filter(d=>files.has(name.replace(".png","-"+d+".png")))
      // Large fences read as tall posts end-on, so their east and west views stay out.
      .filter(d=>!(p.kind==="fence"&&p.size>=68&&(d==="east"||d==="west")));
    const keys=dirs.length?[...(files.has(name)?[p.id]:[]),...dirs.map(d=>p.id+"-"+d)]:[p.id];
    for(const key of keys)palette.push(infoOf(key));
  }
  palette.forEach(i=>loadMask(i.key));list.forEach(e=>loadMask(e.key));
  const groupOf=(key:string)=>{const g=infoOf(key).group;return palette.filter(i=>i.group===g).map(i=>i.key)};

  type Tool="select"|"place"|"paint"|"erase";
  let tool:Tool="select",chosen:string[]=[],selection=new Set<Entry>();
  const brush={radius:40,density:3,spacing:.5,avoidRoad:true,erase:"chosen"};
  let snapScale=true;
  let undo:string[]=[],redo:string[]=[],dirty=false,showGrid=false;
  const saved=JSON.parse(sessionStorage.getItem("botrun-editor-camera")??"null");
  const cam={x:saved?.x??320,row:saved?.row??3300,zoom:saved?.zoom??1};
  const entry=(e:Entry):Placement=>e.sx===1&&e.sy===1?[e.key,e.x,e.row]:[e.key,e.x,e.row,e.sx,e.sy];
  const sha=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,"0")).join("");
  // The version of the map this editor loaded. Save refuses to overwrite a newer map on disk.
  let base=await sha(JSON.stringify(placements));
  // ?editor&testSave saves to .botrun-editor/editor-test instead of the live map.
  const target=new URLSearchParams(location.search).has("testSave")?"test":"live";
  const snap=()=>JSON.stringify(list.map(entry));
  function checkpoint(){undo.push(snap());if(undo.length>200)undo.shift();redo=[];dirty=true;refresh()}
  function restore(s:string){
    const data=JSON.parse(s) as Placement[];
    list=data.map(([key,x,row,sx=1,sy=1])=>({key,x,row,sx,sy}));list.forEach(e=>loadMask(e.key));
    editable.replace(data);selection.clear();dirty=true;refresh();
  }
  const clampX=(x:number)=>Math.max(0,Math.min(MAP_W-1,Math.round(x)));
  const clampRow=(r:number)=>Math.max(0,Math.min(MAP_H-1,Math.round(r)));
  function add(key:string,x:number,row:number,sx=1,sy=1){const e={key,x:clampX(x),row:clampRow(row),sx,sy};list.push(e);editable.add(entry(e));loadMask(key);return e}
  function rescale(e:Entry,sx:number,sy:number){
    sx=Math.round(Math.max(.1,Math.min(8,sx))*100)/100;sy=Math.round(Math.max(.1,Math.min(8,sy))*100)/100;
    if(sx===e.sx&&sy===e.sy)return;e.sx=sx;e.sy=sy;editable.scale(list.indexOf(e),sx,sy);
  }
  function remove(e:Entry){const i=list.indexOf(e);if(i<0)return;list.splice(i,1);editable.remove(i);selection.delete(e)}
  function move(e:Entry,x:number,row:number){
    x=clampX(x);row=clampRow(row);if(x===e.x&&row===e.row)return;
    e.x=x;e.row=row;editable.move(list.indexOf(e),x,row);
  }
  function rekey(e:Entry,key:string){
    const i=list.indexOf(e);if(i<0||e.key===key)return;
    list.splice(i,1);editable.remove(i);e.key=key;list.push(e);editable.add(entry(e));loadMask(key);
  }

  // ---------- coordinates ----------
  const ox=()=>camera.orthoRight!,oy=()=>camera.orthoTop!;
  function toMap(cx:number,cy:number){
    const r=canvas.getBoundingClientRect();
    return {x:cam.x-ox()+(cx-r.left)/r.width*2*ox(),row:cam.row-oy()+(cy-r.top)/r.height*2*oy()};
  }
  function toScreen(x:number,row:number){
    const r=canvas.getBoundingClientRect(),m=overlay.getBoundingClientRect();
    return {x:r.left-m.left+(x-cam.x+ox())/(2*ox())*r.width,y:r.top-m.top+(row-cam.row+oy())/(2*oy())*r.height,scale:r.width/(2*ox())};
  }
  // A sprite pixel (px,py) of an entry appears at screen row entry.row-foot+py, on every card,
  // because laid cards trade height for depth one to one in this camera.
  function hits(cx:number,cy:number){
    const m=toMap(cx,cy);
    return list.filter(e=>{
      const i=infoOf(e.key),mask=masks.get(e.key);
      const px=(m.x-(e.x-i.size*e.sx/2))/e.sx,py=(m.row-(e.row-i.foot*e.sy))/e.sy;
      if(px<0||py<0||px>=i.size||py>=i.size)return false;
      if(!mask)return true;
      return mask.a[Math.floor(py*mask.h/i.size)*mask.w+Math.floor(px*mask.w/i.size)]===1;
    }).sort((a,b)=>b.row-a.row);
  }
  function bounds(e:Entry){
    const i=infoOf(e.key),m=masks.get(e.key),k=m?i.size/m.w:1;
    const kx=k*e.sx,ky=k*e.sy,left=e.x-i.size*e.sx/2,top=e.row-i.foot*e.sy;
    return m&&m.x1>=0?{l:left+m.x0*kx,t:top+m.y0*ky,r:left+(m.x1+1)*kx,b:top+(m.y1+1)*ky}:{l:left,t:top,r:left+i.size*e.sx,b:top+i.size*e.sy};
  }
  // Eight knobs around the selection. kx/ky say which sides they pull: -1 left/top, 1 right/bottom, 0 the middle.
  function knobs():Knob[]{
    if(tool!=="select"||!selection.size)return [];
    const bs=[...selection].map(bounds);
    const l=Math.min(...bs.map(b=>b.l)),r=Math.max(...bs.map(b=>b.r)),t=Math.min(...bs.map(b=>b.t)),b=Math.max(...bs.map(b=>b.b));
    const out:Knob[]=[];
    for(const ky of [-1,0,1])for(const kx of [-1,0,1])if(kx||ky)out.push({kx,ky,x:kx<0?l:kx>0?r:(l+r)/2,row:ky<0?t:ky>0?b:(t+b)/2});
    return out;
  }
  function knobAt(cx:number,cy:number){
    const m=overlay.getBoundingClientRect();
    return knobs().find(k=>{const p=toScreen(k.x,k.row);return Math.abs(p.x-(cx-m.left))<=6&&Math.abs(p.y-(cy-m.top))<=6})??null;
  }

  // ---------- panel ----------
  panel.innerHTML=`<h2>Map editor</h2>
  <div class="row" id="tools"></div>
  <div class="row"><button id="undo">Undo</button><button id="redo">Redo</button><button id="save">Save</button><button id="night2">Night</button><button id="grid">Grid</button><button id="play">Play</button></div>
  <div id="status"></div>
  <h3>Brush</h3>
  <label>Radius <input type="range" id="radius" min="6" max="200"><span id="radiusV"></span></label>
  <label>Density <input type="range" id="density" min="1" max="12"><span id="densityV"></span></label>
  <label>Spacing <input type="range" id="spacing" min="10" max="150"><span id="spacingV"></span></label>
  <label><input type="checkbox" id="avoid"> Keep off the road</label>
  <label>Erase <select id="erase"><option value="chosen">palette selection</option><option value="all">everything</option>${CATEGORIES.map(c=>`<option>${c}</option>`).join("")}</select></label>
  <h3>Selected object</h3>
  <div id="selInfo">Nothing selected</div>
  <div class="row"><button data-act="prev">◀ Variant</button><button data-act="next">Variant ▶</button><button data-act="rotate">Rotate</button><button data-act="dup">Duplicate</button><button data-act="del">Delete</button></div>
  <div class="row"><label>Scale <input type="number" id="scale" min="0.1" max="8" step="0.05" style="width:64px"></label><span id="scaleV"></span><button data-act="unscale">Reset scale</button><label><input type="checkbox" id="snapScale" checked> Snap scale</label></div>
  <h3>Shadow (every copy of this sprite)</h3>
  <label>Depth <input type="range" id="sdepth" min="0" max="48"><span id="sdepthV"></span></label>
  <label>Height <input type="range" id="sheight" min="20" max="120"><span id="sheightV"></span></label>
  <div class="row"><button id="sdefault">Default shadow</button></div>
  <h3>Palette</h3><div id="palette"></div>
  <h3>Keys</h3><div class="help">
  <kbd>1</kbd> select <kbd>2</kbd> place <kbd>3</kbd> paint <kbd>4</kbd> erase<br>
  Drag objects to move. <kbd>Shift</kbd>-click adds to the selection; drag on empty ground draws a box.
  Click the same spot again to pick the object behind.<br>
  Drag the knobs to scale: corners keep the proportions (<kbd>Shift</kbd> frees them), side knobs stretch one way, <kbd>Alt</kbd> scales from the center. Snap scale keeps steps of 0.25 so pixels stay even.<br>
  <kbd>Arrows</kbd> nudge 1 px (<kbd>Shift</kbd> 8) · <kbd>Del</kbd> delete · <kbd>Ctrl D</kbd> duplicate ·
  <kbd>[</kbd> <kbd>]</kbd> variant · <kbd>R</kbd> rotate<br>
  <kbd>Ctrl Z</kbd> undo · <kbd>Ctrl Y</kbd> redo · <kbd>Ctrl S</kbd> save · <kbd>N</kbd> night · <kbd>G</kbd> grid<br>
  Pan: right or middle drag, <kbd>Space</kbd>+drag or <kbd>WASD</kbd>. Zoom: wheel. <kbd>Alt</kbd>+wheel: brush size.<br>
  Palette: click picks one, <kbd>Ctrl</kbd>-click adds more, a group name picks the whole group. Paint mixes the picked sprites.</div>`;
  const $=<T extends HTMLElement>(s:string)=>panel.querySelector<T>(s)!;
  const toolNames:[Tool,string][]=[["select","Select 1"],["place","Place 2"],["paint","Paint 3"],["erase","Erase 4"]];
  for(const [t,label] of toolNames){const b=document.createElement("button");b.textContent=label;b.dataset.tool=t;b.onclick=()=>setTool(t);$("#tools").append(b)}
  function setTool(t:Tool){tool=t;refresh()}
  const sliders:[string,()=>number,(v:number)=>void,(v:number)=>string][]=[
    ["radius",()=>brush.radius,v=>brush.radius=v,v=>v+" px"],
    ["density",()=>brush.density,v=>brush.density=v,v=>v+" per dab"],
    ["spacing",()=>Math.round(brush.spacing*100),v=>brush.spacing=v/100,v=>v+"% of size"]];
  for(const [id,get,set,fmt] of sliders){
    const input=$<HTMLInputElement>("#"+id);input.value=String(get());$("#"+id+"V").textContent=fmt(get());
    input.oninput=()=>{set(Number(input.value));$("#"+id+"V").textContent=fmt(Number(input.value))};
  }
  $<HTMLInputElement>("#avoid").checked=brush.avoidRoad;$<HTMLInputElement>("#avoid").onchange=e=>brush.avoidRoad=(e.target as HTMLInputElement).checked;
  // Shadow depth sets the hidden caster back into the footprint (sprite rows); height shortens it.
  const shadowInputs=()=>{
    const keys=[...new Set([...selection].map(s=>s.key))];
    const d=$<HTMLInputElement>("#sdepth"),h=$<HTMLInputElement>("#sheight");
    for(const k of keys)editable.shadow(k,{depth:Number(d.value),height:Number(h.value)/100});
    if(keys.length){dirty=true;refresh()}
  };
  $<HTMLInputElement>("#sdepth").oninput=shadowInputs;$<HTMLInputElement>("#sheight").oninput=shadowInputs;
  $("#sdefault").onclick=()=>{const keys=new Set([...selection].map(s=>s.key));keys.forEach(k=>editable.shadow(k,null));if(keys.size){dirty=true;refresh()}};
  $<HTMLInputElement>("#snapScale").onchange=e=>snapScale=(e.target as HTMLInputElement).checked;
  $<HTMLInputElement>("#scale").onchange=e=>{const v=Number((e.target as HTMLInputElement).value);if(!selection.size||!(v>0))return;checkpoint();selection.forEach(s=>rescale(s,v,v));refresh()};
  $<HTMLSelectElement>("#erase").onchange=e=>brush.erase=(e.target as HTMLSelectElement).value;
  const nightButton=document.querySelector<HTMLButtonElement>("#night")!;
  $("#night2").onclick=()=>{nightButton.click();refresh()};
  $("#grid").onclick=()=>{showGrid=!showGrid;refresh()};
  $("#undo").onclick=()=>{if(undo.length){redo.push(snap());restore(undo.pop()!)}};
  $("#redo").onclick=()=>{if(redo.length){undo.push(snap());restore(redo.pop()!)}};
  $("#save").onclick=save;
  $("#play").onclick=()=>{if(!dirty||confirm("Leave without saving?")){dirty=false;location.search=""}};
  panel.querySelectorAll<HTMLButtonElement>("[data-act]").forEach(b=>b.onclick=()=>act(b.dataset.act!));

  const tiles=new Map<string,HTMLButtonElement>();
  for(const category of CATEGORIES){
    const groups=[...new Set(palette.filter(i=>i.category===category).map(i=>i.group))];
    if(!groups.length)continue;
    const d=document.createElement("details");d.open=category==="Grass";
    d.innerHTML=`<summary>${category}</summary>`;
    for(const g of groups){
      const box=document.createElement("div");box.className="group";
      const head=document.createElement("button");head.textContent=g;
      head.title="Pick every sprite in this group";
      head.onclick=()=>{chosen=palette.filter(i=>i.group===g).map(i=>i.key);if(tool!=="paint")setTool("paint");refresh()};
      const row=document.createElement("div");row.className="tiles";
      for(const i of palette.filter(i=>i.group===g)){
        const t=document.createElement("button");t.className="tile";t.title=`${i.prop.family} · ${i.size}px${i.key.length>36?" · "+i.key.slice(37):""}`;
        t.innerHTML=`<img src="${i.file}" alt="">`;
        t.onclick=e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey)chosen=chosen.includes(i.key)?chosen.filter(k=>k!==i.key):[...chosen,i.key];
          else{chosen=[i.key];if(tool==="select"||tool==="erase")setTool("place")}
          refresh();
        };
        tiles.set(i.key,t);row.append(t);
      }
      box.append(head,row);d.append(box);
    }
    $("#palette").append(d);
  }
  let message="";
  function refresh(){
    fire.sync(list.filter(e=>litFire(e.key)).map(({key,x,row,sx,sy})=>({key,x,row,sx,sy,burnRemaining:999999,visualState:key==="93630188-d917-47ba-8e0a-1092b6c8bbe2"?"embers":"roaring"})));
    panel.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach(b=>b.classList.toggle("on",b.dataset.tool===tool));
    tiles.forEach((t,k)=>t.classList.toggle("on",chosen.includes(k)));
    $<HTMLButtonElement>("#undo").disabled=!undo.length;$<HTMLButtonElement>("#redo").disabled=!redo.length;
    $("#save").textContent=dirty?"Save •":"Save";
    $("#grid").classList.toggle("on",showGrid);
    $("#night2").textContent=nightButton.textContent==="Day"?"Day":"Night";
    const sel=[...selection];
    $("#selInfo").textContent=!sel.length?"Nothing selected":sel.length>1?sel.length+" objects":
      `${infoOf(sel[0].key).group} · ${infoOf(sel[0].key).prop.family}${sel[0].key.length>36?" · "+sel[0].key.slice(37):""}\nx ${sel[0].x}, row ${sel[0].row}`;
    {const spec=sel.length?shadowOf(sel[0].key):null,d=$<HTMLInputElement>("#sdepth"),h=$<HTMLInputElement>("#sheight");
      d.disabled=h.disabled=!spec;
      if(spec&&document.activeElement!==d&&document.activeElement!==h){d.value=String(spec.depth);h.value=String(Math.round(spec.height*100))}
      $("#sdepthV").textContent=spec?spec.depth+" px"+(shadowSpecs[sel[0].key]?"":" (default)"):"";
      $("#sheightV").textContent=spec?Math.round(spec.height*100)+"%":"";}
    const scaleInput=$<HTMLInputElement>("#scale");
    if(document.activeElement!==scaleInput)scaleInput.value=sel.length?String(sel[0].sx):"";
    $("#scaleV").textContent=sel.length&&sel.some(s=>s.sx!==s.sy||s.sx!==sel[0].sx)?sel.length===1?`${sel[0].sx} × ${sel[0].sy}`:"mixed":"";
    $("#status").textContent=`${list.length} objects · ${tool} · zoom ${cam.zoom}×${message?"\n"+message:""}`;
  }

  // ---------- actions ----------
  function act(a:string){
    const sel=[...selection];if(!sel.length)return;
    if(a==="del"){checkpoint();sel.forEach(remove)}
    else if(a==="dup"){checkpoint();selection=new Set(sel.map(e=>add(e.key,e.x+8,e.row+8,e.sx,e.sy)))}
    else if(a==="unscale"){checkpoint();sel.forEach(e=>rescale(e,1,1))}
    else if(a==="prev"||a==="next"||a==="rotate"){
      checkpoint();
      for(const e of sel){
        const id=infoOf(e.key).prop.id;
        const pool=a==="rotate"?palette.filter(i=>i.prop.id===id).map(i=>i.key):groupOf(e.key);
        if(pool.length<2)continue;
        const at=pool.indexOf(e.key);
        rekey(e,pool[(at+(a==="prev"?pool.length-1:1))%pool.length]);
      }
    }
    refresh();
  }
  function nudge(dx:number,dr:number){if(!selection.size)return;checkpoint();selection.forEach(e=>move(e,e.x+dx,e.row+dr));refresh()}
  async function save(){
    message="Saving…";refresh();
    try{
      const post=(force:boolean)=>fetch("/__editor/save",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({list:JSON.parse(snap()),shadows:shadowSpecs,base,force,target})});
      let r=await post(false),body=await r.json();
      if(r.status===409){
        if(!confirm("The map on disk changed since this editor loaded it (another tab or another save). Saving now would overwrite those changes.\n\nOverwrite anyway? A backup is kept either way.")){message="Not saved: the map on disk is newer. Reload to get it (your unsaved edits here would be lost).";refresh();return}
        r=await post(true);body=await r.json();
      }
      if(!r.ok)throw Error(body.error);
      base=body.version;
      dirty=false;message=`Saved ${body.saved} objects${body.target==="test"?" to the TEST copy":""}. Backup: ${body.backup}`;
      sessionStorage.setItem("botrun-editor-camera",JSON.stringify(cam));
    }catch(e){message="Save failed: "+(e as Error).message}
    refresh();
  }
  addEventListener("beforeunload",e=>{sessionStorage.setItem("botrun-editor-camera",JSON.stringify(cam));if(dirty)e.preventDefault()});

  // ---------- brush ----------
  function choose(x:number,row:number){
    if(!chosen.length)return null;
    const near=list.filter(e=>Math.abs(e.x-x)<48&&Math.abs(e.row-row)<48);
    const score=(k:string)=>near.filter(e=>e.key===k).length;
    const best=Math.min(...chosen.map(score));
    const pool=chosen.filter(k=>score(k)===best);
    return pool[Math.floor(Math.random()*pool.length)];
  }
  function paintDab(x:number,row:number){
    for(let n=0;n<brush.density;n++){
      const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*brush.radius;
      const px=Math.round(x+Math.cos(a)*r),prow=Math.round(row+Math.sin(a)*r);
      if(px<0||px>=MAP_W||prow<0||prow>=MAP_H)continue;
      const key=choose(px,prow);if(!key)return;
      const info=infoOf(key);
      if(brush.avoidRoad&&Math.abs(px-road(prow))<pathRadius(prow)+info.size*.35)continue;
      const gap=info.size*brush.spacing;
      if(list.some(e=>infoOf(e.key).category===info.category&&Math.hypot(e.x-px,e.row-prow)<gap))continue;
      add(key,px,prow);
    }
  }
  function eraseDab(x:number,row:number){
    for(const e of list.filter(e=>Math.hypot(e.x-x,e.row-row)<=brush.radius)){
      if(brush.erase==="chosen"?!chosen.includes(e.key):brush.erase!=="all"&&infoOf(e.key).category!==brush.erase)continue;
      remove(e);
    }
  }

  // ---------- input ----------
  let drag:null|{kind:"pan"|"move"|"box"|"paint"|"erase"|"scale",sx:number,sy:number,cx:number,cy:number,start:{x:number,row:number},offsets?:Map<Entry,[number,number]>,moved:boolean,checked?:boolean,knob?:Knob,anchor?:{x:number,row:number},origin?:Map<Entry,Entry>,last?:{x:number,row:number}}=null;
  let hover:Entry|null=null,pointer:{x:number,y:number}|null=null,spaceDown=false,lastPick:{x:number,y:number,e:Entry}|null=null;
  canvas.addEventListener("contextmenu",e=>e.preventDefault());
  canvas.addEventListener("pointerdown",e=>{
    canvas.setPointerCapture(e.pointerId);
    const m=toMap(e.clientX,e.clientY);
    const base={sx:e.clientX,sy:e.clientY,cx:cam.x,cy:cam.row,start:m,moved:false};
    if(e.button===1||e.button===2||spaceDown){drag={kind:"pan",...base};return}
    if(e.button!==0)return;
    const knob=tool==="select"?knobAt(e.clientX,e.clientY):null;
    if(knob){
      const ks=knobs(),opposite=ks.find(k=>k.kx===-knob.kx&&k.ky===-knob.ky)!;
      const center={x:ks.find(k=>k.kx===0&&k.ky===-1)!.x,row:ks.find(k=>k.kx===-1&&k.ky===0)!.row};
      drag={kind:"scale",...base,knob,anchor:e.altKey?center:{x:opposite.x,row:opposite.row},origin:new Map([...selection].map(s=>[s,{...s}]))};
    }else if(tool==="select"){
      const found=hits(e.clientX,e.clientY);
      let hit=found[0]??null;
      // Clicking the same spot again steps to the object behind.
      if(hit&&lastPick&&Math.hypot(lastPick.x-e.clientX,lastPick.y-e.clientY)<3&&found.includes(lastPick.e))hit=found[(found.indexOf(lastPick.e)+1)%found.length];
      lastPick=hit?{x:e.clientX,y:e.clientY,e:hit}:null;
      if(hit){
        if(e.shiftKey){selection.has(hit)?selection.delete(hit):selection.add(hit)}
        else if(!selection.has(hit))selection=new Set([hit]);
        drag={kind:"move",...base,offsets:new Map([...selection].map(s=>[s,[s.x-m.x,s.row-m.row]]))};
      }else{if(!e.shiftKey)selection.clear();drag={kind:"box",...base}}
    }else if(tool==="place"){
      const key=choose(m.x,m.row);
      if(key){checkpoint();const placed=add(key,m.x,m.row);selection=new Set([placed])}
      else message="Pick a sprite in the palette first.";
    }else{
      if(tool==="paint"&&!chosen.length){message="Pick sprites in the palette first.";refresh();return}
      checkpoint();drag={kind:tool,...base,last:m};
      tool==="paint"?paintDab(m.x,m.row):eraseDab(m.x,m.row);
    }
    refresh();
  });
  canvas.addEventListener("pointermove",e=>{
    pointer={x:e.clientX,y:e.clientY};
    const m=toMap(e.clientX,e.clientY);
    if(!drag){
      const k=knobAt(e.clientX,e.clientY);
      canvas.style.cursor=k?(k.kx&&k.ky?(k.kx===k.ky?"nwse-resize":"nesw-resize"):k.kx?"ew-resize":"ns-resize"):"";
      hover=tool==="select"&&!k?hits(e.clientX,e.clientY)[0]??null:null;return;
    }
    if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>2)drag.moved=true;
    if(drag.kind==="pan"){
      const r=canvas.getBoundingClientRect();
      cam.x=drag.cx-(e.clientX-drag.sx)/r.width*2*ox();cam.row=drag.cy-(e.clientY-drag.sy)/r.height*2*oy();
    }else if(drag.kind==="move"&&drag.moved){
      if(!drag.checked){checkpoint();drag.checked=true}
      drag.offsets!.forEach(([dx,dr],s)=>move(s,m.x+dx,m.row+dr));refresh();
    }else if(drag.kind==="scale"&&drag.moved){
      if(!drag.checked){checkpoint();drag.checked=true}
      const {knob,anchor,origin}=drag as Required<typeof drag>;
      const ratio=(v:number,a:number,k:number)=>Math.abs(k-a)<.5?1:Math.max(.05,(v-a)/(k-a));
      let fx=knob.kx?ratio(m.x,anchor.x,knob.x):1,fy=knob.ky?ratio(m.row,anchor.row,knob.row):1;
      if(knob.kx&&knob.ky&&!e.shiftKey)fx=fy=Math.max(fx,fy);
      // Snap the first object's resulting scale, then apply the same factor to the whole selection.
      const [first]=origin.values();
      const step=(v:number,base:number)=>snapScale?Math.max(.25,Math.round(base*v*4)/4)/base:v;
      if(knob.kx&&knob.ky&&!e.shiftKey)fx=fy=step(fx,first.sx);
      else{fx=knob.kx?step(fx,first.sx):1;fy=knob.ky?step(fy,first.sy):1}
      origin.forEach((o,s)=>{
        rescale(s,o.sx*fx,o.sy*fy);
        move(s,anchor.x+(o.x-anchor.x)*fx,anchor.row+(o.row-anchor.row)*fy);
      });
      refresh();
    }else if((drag.kind==="paint"||drag.kind==="erase")&&drag.last&&Math.hypot(m.x-drag.last.x,m.row-drag.last.row)>=Math.max(3,brush.radius*.45)){
      drag.last=m;drag.kind==="paint"?paintDab(m.x,m.row):eraseDab(m.x,m.row);refresh();
    }
  });
  canvas.addEventListener("pointerup",e=>{
    if(drag?.kind==="box"&&drag.moved){
      const a=drag.start,b=toMap(e.clientX,e.clientY);
      const [l,r,t,btm]=[Math.min(a.x,b.x),Math.max(a.x,b.x),Math.min(a.row,b.row),Math.max(a.row,b.row)];
      list.filter(s=>s.x>=l&&s.x<=r&&s.row>=t&&s.row<=btm).forEach(s=>selection.add(s));
    }
    drag=null;refresh();
  });
  const zooms=[.25,.5,1,2,3,4];
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    if(e.altKey){brush.radius=Math.max(6,Math.min(200,Math.round(brush.radius*(e.deltaY<0?1.15:1/1.15))));$<HTMLInputElement>("#radius").value=String(brush.radius);$("#radiusV").textContent=brush.radius+" px";return}
    const before=toMap(e.clientX,e.clientY);
    const i=zooms.indexOf(cam.zoom);cam.zoom=zooms[Math.max(0,Math.min(zooms.length-1,i+(e.deltaY<0?1:-1)))];
    setOrtho();
    const after=toMap(e.clientX,e.clientY);
    cam.x+=before.x-after.x;cam.row+=before.row-after.row;refresh();
  },{passive:false});
  addEventListener("keydown",e=>{
    if((e.target as Element).closest?.("input,select,textarea"))return;
    const k=e.key,ctrl=e.ctrlKey||e.metaKey;
    if(ctrl&&(k==="z"||k==="Z")){e.preventDefault();$<HTMLButtonElement>(e.shiftKey?"#redo":"#undo").click();return}
    if(ctrl&&k==="y"){e.preventDefault();$<HTMLButtonElement>("#redo").click();return}
    if(ctrl&&k==="s"){e.preventDefault();save();return}
    if(ctrl&&k==="d"){e.preventDefault();act("dup");return}
    if(k===" "){spaceDown=true;e.preventDefault();return}
    const step=e.shiftKey?8:1,pan=(e.shiftKey?4:1)*48/cam.zoom;
    if(k.startsWith("Arrow")&&selection.size){e.preventDefault();nudge(k==="ArrowLeft"?-step:k==="ArrowRight"?step:0,k==="ArrowUp"?-step:k==="ArrowDown"?step:0);return}
    const map:Record<string,()=>void>={
      "1":()=>setTool("select"),"2":()=>setTool("place"),"3":()=>setTool("paint"),"4":()=>setTool("erase"),
      Delete:()=>act("del"),Backspace:()=>act("del"),"[":()=>act("prev"),"]":()=>act("next"),r:()=>act("rotate"),
      n:()=>$<HTMLButtonElement>("#night2").click(),g:()=>$<HTMLButtonElement>("#grid").click(),
      Escape:()=>{selection.clear();refresh()},
      w:()=>cam.row-=pan,a:()=>cam.x-=pan,s:()=>cam.row+=pan,d:()=>cam.x+=pan,
      ArrowUp:()=>cam.row-=pan,ArrowLeft:()=>cam.x-=pan,ArrowDown:()=>cam.row+=pan,ArrowRight:()=>cam.x+=pan};
    const f=map[k.length===1?k.toLowerCase():k];
    if(f){e.preventDefault();f()}
  });
  addEventListener("keyup",e=>{if(e.key===" ")spaceDown=false});

  // ---------- render ----------
  function setOrtho(){
    camera.orthoTop=engine.getRenderHeight()/(2*pixelsPerUnit*cam.zoom);camera.orthoBottom=-camera.orthoTop;
    camera.orthoRight=engine.getRenderWidth()/(2*pixelsPerUnit*cam.zoom);camera.orthoLeft=-camera.orthoRight;
  }
  const g=overlay.getContext("2d")!;
  function drawOverlay(){
    const dpr=devicePixelRatio||1,w=Math.round(overlay.clientWidth*dpr),h=Math.round(overlay.clientHeight*dpr);
    if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const top=cam.row-oy(),bottom=cam.row+oy();
    if(showGrid){
      g.lineWidth=1;g.strokeStyle="rgba(255,255,255,.16)";g.fillStyle="rgba(255,255,255,.55)";g.font="10px system-ui";
      for(let x=0;x<=MAP_W;x+=64){const a=toScreen(x,top),b=toScreen(x,bottom);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()}
      for(let r=Math.max(0,Math.floor(top/64)*64);r<=Math.min(MAP_H,bottom);r+=64){const a=toScreen(0,r),b=toScreen(MAP_W,r);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.fillText(String(r),a.x+2,a.y-2)}
      for(const side of [-1,0,1]){
        g.strokeStyle=side?"rgba(255,200,90,.7)":"rgba(255,200,90,.35)";g.setLineDash(side?[]:[4,4]);g.beginPath();
        for(let r=Math.max(0,Math.floor(top));r<=Math.min(MAP_H,bottom);r+=4){const p=toScreen(road(r)+side*pathRadius(r),r);r===Math.max(0,Math.floor(top))?g.moveTo(p.x,p.y):g.lineTo(p.x,p.y)}
        g.stroke();
      }
      g.setLineDash([]);
    }
    const box=(e:Entry,color:string)=>{
      const b=bounds(e),a=toScreen(b.l,b.t),c=toScreen(b.r,b.b),f=toScreen(e.x,e.row);
      g.strokeStyle=color;g.lineWidth=1;g.strokeRect(Math.round(a.x)+.5,Math.round(a.y)+.5,Math.round(c.x-a.x),Math.round(c.y-a.y));
      g.beginPath();g.moveTo(f.x-3,f.y);g.lineTo(f.x+3,f.y);g.moveTo(f.x,f.y-3);g.lineTo(f.x,f.y+3);g.stroke();
    };
    if(hover&&!selection.has(hover))box(hover,"rgba(255,255,255,.6)");
    selection.forEach(e=>box(e,"#ffd65c"));
    const ks=knobs();
    if(ks.length){
      const a=toScreen(ks[0].x,ks[0].row),c=toScreen(ks[7].x,ks[7].row);
      g.strokeStyle="rgba(255,214,92,.7)";g.setLineDash([4,3]);g.strokeRect(Math.round(a.x)+.5,Math.round(a.y)+.5,Math.round(c.x-a.x),Math.round(c.y-a.y));g.setLineDash([]);
      for(const k of ks){const p=toScreen(k.x,k.row);g.fillStyle="#fff";g.strokeStyle="#1b2119";g.fillRect(Math.round(p.x)-3.5,Math.round(p.y)-3.5,7,7);g.strokeRect(Math.round(p.x)-3.5,Math.round(p.y)-3.5,7,7)}
    }
    if(drag?.kind==="box"&&drag.moved&&pointer){
      g.strokeStyle="#ffd65c";g.setLineDash([3,3]);g.strokeRect(drag.sx-overlay.getBoundingClientRect().left,drag.sy-overlay.getBoundingClientRect().top,pointer.x-drag.sx,pointer.y-drag.sy);g.setLineDash([]);
    }
    if((tool==="paint"||tool==="erase")&&pointer){
      const m=toMap(pointer.x,pointer.y),p=toScreen(m.x,m.row);
      g.strokeStyle=tool==="paint"?"rgba(140,255,140,.85)":"rgba(255,110,110,.85)";g.lineWidth=1.5;
      g.beginPath();g.arc(p.x,p.y,brush.radius*p.scale,0,Math.PI*2);g.stroke();
    }
  }
  refresh();
  const t0=performance.now();
  engine.runRenderLoop(()=>{
    const time=(performance.now()-t0)/1000;
    setOrtho();
    cam.x=Math.max(0,Math.min(MAP_W,cam.x));cam.row=Math.max(0,Math.min(MAP_H,cam.row));
    // Whole art pixels keep the sprites crisp while panning.
    const x=Math.round(cam.x),z=depth(Math.round(cam.row));
    camera.position.set(x,800,z-800);canvas.style.transform="";
    trackSun(x,z);animate(time,x,z);fire.update(time);
    scene.render();
    drawOverlay();
  });
}
