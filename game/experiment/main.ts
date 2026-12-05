import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import {canvas,scene,engine,V,camera,depth,height,terrain,cast,uncast,upright,spriteMaterial,texture,trackSun,setupWorld,followCamera,desktopPointer} from "./world";
import additions from "./library.json";
import {resize} from "./world";
import {road} from "./ground";
import {campfire} from "./fire";
import {ActorSheet,CHESTS,type EquippedMap,ITEMS,drawPrototypeIcon,rollChestId,rollNpcEquipment,sumEquipmentStats} from "./equipment";
import {createInventoryUI} from "./inventory";
const full=document.querySelector<HTMLButtonElement>("#fullscreen")!;
const viewport=document.querySelector("main")!;
function updateFullscreen(){
  const active=!!document.fullscreenElement||viewport.classList.contains("expanded");
  full.textContent=active?"Exit full screen":"Full screen";full.setAttribute("aria-pressed",String(active));resize();
}
full.onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(viewport.classList.contains("expanded"))viewport.classList.remove("expanded");
  else try{await viewport.requestFullscreen()}catch{viewport.classList.add("expanded")}
  updateFullscreen();
};
document.addEventListener("fullscreenchange",updateFullscreen);
const atlas=new URL("../human-combat.png",import.meta.url).href;
// Each direction occupies one row of centered 96-pixel cells.
const clips={
  idle:{column:0,count:1}, "running-6-frames":{column:1,count:6},
  "cross-punch":{column:7,count:6}, "falling-back-death":{column:13,count:7}
} as const;
type Action=keyof typeof clips;
const directions=["east","south-east","south","south-west","west","north-west","north","north-east"];
const face=(x:number,z:number)=>directions[(Math.round(Math.atan2(-z*Math.SQRT1_2,x)/(Math.PI/4))+8)%8];
const output=document.querySelector("output")!;
async function play(){
  const animateScenery=await setupWorld();
  const sheet=texture(atlas);
  sheet.anisotropicFilteringLevel=1;
  if(!sheet.isReady())await new Promise<void>(resolve=>sheet.onLoadObservable.addOnce(()=>resolve()));
  function actor(name:string,row:number,equipped:EquippedMap={},danger=0){
    const mat=spriteMaterial(name,atlas);
    const actorSheet=new ActorSheet(name,atlas);
    mat.albedoTexture=actorSheet.texture;
    // The painted body has its own shading. Shade the whole card uniformly to avoid
    // sampling the shadow of a zero-thickness silhouette against itself.
    mat.unlit=true;
    const mesh=upright(name,96,0,mat);
    mesh.receiveShadows=false;
    cast(mesh);
    const baseUV=mesh.getVerticesData(VertexBuffer.UVKind)!;
    mesh.setVerticesData(VertexBuffer.UVKind,baseUV,true);
    const bar=MeshBuilder.CreatePlane(name+" HP",{width:26,height:5},scene);
    const fill=MeshBuilder.CreatePlane(name+" health",{width:24,height:3},scene);
    for(const [part,color] of [[bar,"#141611"],[fill,"#67dc72"]] as const){
      const m=new StandardMaterial("HP",scene);m.disableLighting=true;m.emissiveColor=Color3.FromHexString(color);part.material=m;part.isPickable=false;
    }
    const maxHp=100+sumEquipmentStats(equipped).hp;
    return {name,mat,sheet:actorSheet,equipped,mesh,bar,fill,baseUV,cell:-1,spawnRow:row,danger,x:road(row),z:depth(row),hp:maxHp,maxHp,dir:"south",action:"idle" as Action,start:0,next:0,respawnAt:0};
  }
  type Actor=ReturnType<typeof actor>;
  const hero=actor("Player",3328,{});
  const npcRows=[3168,2740,2320,1900,1480,1060,640];
  const npcs=npcRows.map((row,i)=>{
    const danger=i/(npcRows.length-1);
    return actor(`Bandit ${i+1}`,row,rollNpcEquipment(danger),danger);
  });
  await Promise.all([hero.sheet.compose(hero.equipped),...npcs.map(n=>n.sheet.compose(n.equipped))]);
  const bag=["cloth-hands-0","cloth-hands-0","cloth-hands-0","cloth-hands-1","cloth-hands-2","cloth-hands-3"];
  const bagBtn=document.querySelector<HTMLButtonElement>("#bag")!;
  const updateBagLabel=()=>{bagBtn.textContent=bag.length?`Bag (${bag.length})`:"Bag";};
  const gold=document.querySelector<HTMLElement>("#gold b")!;
  const inventory=createInventoryUI({
    mount:viewport,
    equipped:hero.equipped,
    bag,
    sheet:hero.sheet,
    onChange:()=>{
      const prevMax=hero.maxHp;
      hero.maxHp=100+sumEquipmentStats(hero.equipped).hp;
      if(hero.hp>0)hero.hp=Math.max(1,Math.min(hero.maxHp,hero.hp+(hero.maxHp-prevMax)));
      updateBagLabel();
      void hero.sheet.compose(hero.equipped);
    },
    onGoldChange:delta=>{
      gold.textContent=String(Number(gold.textContent)+delta);
    },
  });
  updateBagLabel();
  bagBtn.onclick=()=>inventory.toggle();
  window.addEventListener("keydown",e=>{
    if(e.key==="i"||e.key==="I"||e.key==="Tab"){e.preventDefault();inventory.toggle();}
    else if(e.key==="Escape"&&inventory.isOpen())inventory.close();
  });
  const coin=additions.find(p=>p.kind==="coin")!;
  const piles=additions.filter(p=>p.kind==="pile");
  const coinFrames=Array.from({length:9},(_,i)=>{const img=new Image();img.src=coin.file.replace(".png","-"+i+".png");return img});
  const icon=document.querySelector<HTMLImageElement>("#gold img")!;
  let lastCoin=-1;
  // Preload 8-direction textures for each chest tier so ground drops spin smoothly.
  const chestTextures=Object.fromEntries(
    Object.values(CHESTS).map(c=>[c.id,c.frames.map(url=>{
      const t=texture(url);t.hasAlpha=true;t.anisotropicFilteringLevel=1;return t;
    })])
  );
  // A one-pixel glint with a faint cross, drawn at art-pixel scale.
  const glint=new DynamicTexture("Glint",{width:3,height:3},scene,false,Texture.NEAREST_SAMPLINGMODE);
  {const g=glint.getContext();g.fillStyle="rgba(255,255,255,.45)";g.fillRect(1,0,1,3);g.fillRect(0,1,3,1);g.fillStyle="white";g.fillRect(1,1,1,1);glint.update();}
  function dropGold(x:number,z:number){
    const pile=piles[Math.floor(Math.random()*piles.length)];
    const mat=spriteMaterial("Dropped gold",pile.file);
    mat.unlit=true;
    const mesh=upright("Dropped gold",pile.size,pile.size/2,mat);
    mesh.position.set(x,height(x,z)+.2,z-.5);mesh.receiveShadows=false;
    // Sparse glints pop and fade at random spots on the coins.
    const shine=new ParticleSystem("Gold glints",8,scene);
    shine.particleTexture=glint;shine.emitter=new V(x,mesh.position.y+5,z-2);
    shine.minEmitBox=new V(-4,-3,0);shine.maxEmitBox=new V(4,4,0);
    shine.direction1=shine.direction2=V.Zero();shine.minEmitPower=shine.maxEmitPower=0;shine.gravity=V.Zero();
    shine.minSize=2;shine.maxSize=3;shine.minLifeTime=.22;shine.maxLifeTime=.38;
    shine.addColorGradient(0,new Color4(1,.9,.5,0));shine.addColorGradient(.35,new Color4(1,.97,.8,1));shine.addColorGradient(1,new Color4(1,.8,.3,0));
    shine.emitRate=3.5;shine.blendMode=ParticleSystem.BLENDMODE_ADD;shine.start();
    return {mesh,mat,shine};
  }
  function dropEquipment(itemId:string,x:number,z:number){
    const item=ITEMS[itemId];
    const tex=new DynamicTexture("Dropped "+itemId,{width:32,height:32},scene,false,Texture.NEAREST_SAMPLINGMODE);
    tex.hasAlpha=true;
    drawPrototypeIcon(tex.getContext() as unknown as CanvasRenderingContext2D,item);
    tex.update(true);
    const mat=spriteMaterial("Dropped "+itemId,atlas);
    mat.albedoTexture=tex;
    mat.unlit=true;
    const mesh=upright("Dropped "+itemId,36,18,mat);
    mesh.position.set(x,height(x,z)+.2,z-.5);mesh.receiveShadows=false;
    const shine=new ParticleSystem("Gear glints",6,scene);
    shine.particleTexture=glint;shine.emitter=new V(x,mesh.position.y+10,z-2);
    shine.minEmitBox=new V(-9,-5,0);shine.maxEmitBox=new V(9,9,0);
    shine.direction1=shine.direction2=V.Zero();shine.minEmitPower=shine.maxEmitPower=0;shine.gravity=V.Zero();
    shine.minSize=2;shine.maxSize=3;shine.minLifeTime=.25;shine.maxLifeTime=.45;
    shine.addColorGradient(0,new Color4(.9,1,.75,0));shine.addColorGradient(.35,new Color4(1,1,.9,1));shine.addColorGradient(1,new Color4(.75,1,.6,0));
    shine.emitRate=3;shine.blendMode=ParticleSystem.BLENDMODE_ADD;shine.start();
    return {itemId,mesh,mat,tex,shine};
  }
  function dropChest(chestId:string,x:number,z:number){
    const frames=chestTextures[chestId];
    const mat=spriteMaterial("Dropped "+chestId,CHESTS[chestId].frames[0]);
    mat.albedoTexture=frames[0];
    const mesh=upright("Dropped "+chestId,34,17,mat);
    mesh.position.set(x,height(x,z)+.1,z-.6);
    cast(mesh);
    return {chestId,frames,mat,mesh,frame:0};
  }
  const goldDrops:ReturnType<typeof dropGold>[]=[];
  const gearDrops:ReturnType<typeof dropEquipment>[]=[];
  const chestDrops:ReturnType<typeof dropChest>[]=[];
  let toastUntil=0;
  let lastCombat=-99;
  function showToast(text:string,duration=2.4){
    output.textContent=text;output.hidden=false;toastUntil=time+duration;
  }
  const fire=campfire();let target:{x:number,z:number}|null=null;
  canvas.addEventListener("pointerdown",e=>{
    if(inventory.isOpen())return;
    const rect=canvas.getBoundingClientRect();
    const pick=scene.pick(e.clientX-rect.left,e.clientY-rect.top,m=>m===terrain);
    if(pick?.pickedPoint&&hero.hp)target=pick.pickedPoint.clone();
  });
  const pose=(a:Actor,action:Action,t:number)=>{if(a.action!==action){a.action=action;a.start=t;}};
  function move(a:Actor,x:number,z:number,speed:number,dt:number){
    const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz*Math.SQRT1_2);
    if(d<.1)return false;
    const step=Math.min(1,speed*dt/d);a.dir=face(dx,dz);a.x+=dx*step;a.z+=dz*step;return true;
  }
  function strike(a:Actor,b:Actor,damage:number,t:number){
    if(t<a.next)return;
    a.dir=face(b.x-a.x,b.z-a.z);a.action="cross-punch";a.start=t;a.next=t+.9;
    if(a===hero||b===hero)lastCombat=t;
    const bonus=sumEquipmentStats(a.equipped).power;
    b.hp=Math.max(0,b.hp-(damage+bonus));
    if(!b.hp){
      if(b!==hero){
        goldDrops.push(dropGold(b.x-9,b.z));
        const worn=Object.entries(b.equipped).filter(([,id])=>Boolean(id)) as [keyof EquippedMap,string][];
        worn.forEach(([slot,id],i)=>{
          const angle=(i/Math.max(1,worn.length))*Math.PI*2;
          gearDrops.push(dropEquipment(id,b.x+10+Math.cos(angle)*6,b.z+Math.sin(angle)*4));
          delete b.equipped[slot];
        });
        if(worn.length)void b.sheet.compose(b.equipped);
        // Randomly drop one of the 8-direction spinning chests (better odds further north).
        if(Math.random()<0.45+b.danger*0.15){
          chestDrops.push(dropChest(rollChestId(b.danger),b.x,b.z-12));
        }
        b.respawnAt=t+30;
      }else{
        document.querySelector<HTMLButtonElement>("#restart")!.hidden=false;
      }
      pose(b,"falling-back-death",t);
    }
  }
  function draw(a:Actor,t:number){
    const clip=clips[a.action];
    const frameRate=a.action==="running-6-frames"?12:8;
    const step=Math.floor((t-a.start)*frameRate);
    const column=clip.column+(a.hp?step%clip.count:Math.min(step,clip.count-1));
    const row=directions.indexOf(a.dir);
    const cell=row*20+column;
    if(cell!==a.cell){
      const uv=Array.from(a.baseUV,(value,i)=>i%2?(7-row+value)/8:(column+value)/20);
      a.mesh.updateVerticesData(VertexBuffer.UVKind,uv);
      a.cell=cell;
    }
    const x=a.x,z=a.z,y=height(x,z);
    fire.tint(a.mat.albedoColor,x,z);
    a.mesh.position.set(x,y+30*Math.SQRT2,z);
    a.bar.position.set(x,y+68*Math.SQRT2,z-.8);
    a.fill.position.copyFrom(a.bar.position);a.fill.position.z-=.1;
    a.fill.scaling.x=a.hp/a.maxHp;a.fill.position.x-=12*(1-a.fill.scaling.x);
    a.bar.isVisible=a.fill.isVisible=a.hp>0;
  }
  document.querySelector<HTMLButtonElement>("#restart")!.onclick=()=>location.reload();
  let time=0;
  output.hidden=true;
  engine.runRenderLoop(()=>{
    const dt=Math.min(desktopPointer.matches?.15:.07,engine.getDeltaTime()/1000);time+=dt;
    const heroSpeed=92+sumEquipmentStats(hero.equipped).speed*4;
    const running=hero.hp&&target&&move(hero,target.x,target.z,heroSpeed,dt);
    if(!running)target=null;
    const distTo=(a:Actor,b:Actor)=>Math.hypot(a.x-b.x,(a.z-b.z)*Math.SQRT1_2);
    let nearestTarget:Actor|null=null,nearestDist=Infinity;
    for(const n of npcs){
      if(!n.hp&&n.respawnAt&&time>=n.respawnAt){
        n.equipped=rollNpcEquipment(n.danger);
        n.maxHp=100+sumEquipmentStats(n.equipped).hp;
        n.hp=n.maxHp;
        n.x=road(n.spawnRow);n.z=depth(n.spawnRow);
        n.dir="south";n.action="idle";n.start=time;n.next=time;n.respawnAt=0;
        void n.sheet.compose(n.equipped);
      }
      const d=distTo(hero,n);
      const npcSpeed=45+sumEquipmentStats(n.equipped).speed*2;
      const chasing=n.hp&&hero.hp&&d<=100&&d>22&&move(n,hero.x,hero.z,npcSpeed,dt);
      if(n.hp&&hero.hp&&d<=23){
        if(d<nearestDist){nearestDist=d;nearestTarget=n;}
        strike(n,hero,10,time);
      }
      if(n.hp&&(n.action!=="cross-punch"||time-n.start>=.75))pose(n,chasing?"running-6-frames":"idle",time);
      draw(n,time);
    }
    if(hero.hp&&nearestTarget)strike(hero,nearestTarget,14,time);
    // Slowly regenerate player HP while out of combat (4s after last hit/strike).
    if(hero.hp>0&&hero.hp<hero.maxHp&&time-lastCombat>=4){
      hero.hp=Math.min(hero.maxHp,hero.hp+hero.maxHp*0.04*dt);
    }
    if(hero.hp&&(hero.action!=="cross-punch"||time-hero.start>=.75))pose(hero,running?"running-6-frames":"idle",time);
    draw(hero,time);
    const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
    const cx=limit(hero.x,camera.orthoRight!,640-camera.orthoRight!);
    const cz=limit(hero.z,camera.orthoTop!*Math.SQRT2,depth(0)-camera.orthoTop!*Math.SQRT2);
    followCamera(cx,cz);
    trackSun(cx,cz);
    animateScenery(time,cx,cz);
    const coinFrame=Math.min(8,Math.floor(time*8)%34);
    if(coinFrame!==lastCoin){icon.src=coinFrames[coinFrame].src;lastCoin=coinFrame}
    for(let i=goldDrops.length-1;i>=0;i--){
      const d=goldDrops[i];
      if(Math.hypot(hero.x-d.mesh.position.x,(hero.z-d.mesh.position.z)*Math.SQRT1_2)<12){
        const nextGold=Number(gold.textContent)+1;
        gold.textContent=String(nextGold);inventory.setGold(nextGold);d.shine.dispose(false);d.mesh.dispose();d.mat.dispose();
        goldDrops.splice(i,1);
      }
    }
    for(let i=gearDrops.length-1;i>=0;i--){
      const g=gearDrops[i];
      if(Math.hypot(hero.x-g.mesh.position.x,(hero.z-g.mesh.position.z)*Math.SQRT1_2)<16){
        if(inventory.addItem(g.itemId)){
          const item=ITEMS[g.itemId];
          updateBagLabel();
          showToast(`Looted ${item.name} (${item.star}★)`);
          g.shine.dispose(false);g.mesh.dispose();g.mat.dispose();g.tex.dispose();
          gearDrops.splice(i,1);
        }
      }
    }
    const chestSpin=Math.floor(time*5.5)%8;
    for(let i=chestDrops.length-1;i>=0;i--){
      const c=chestDrops[i];
      if(c.frame!==chestSpin){c.mat.albedoTexture=c.frames[chestSpin];c.frame=chestSpin;}
      if(Math.hypot(hero.x-c.mesh.position.x,(hero.z-c.mesh.position.z)*Math.SQRT1_2)<15){
        if(inventory.addItem(c.chestId)){
          updateBagLabel();
          showToast(`Looted ${CHESTS[c.chestId].name}`);
          uncast(c.mesh);c.mesh.dispose();c.mat.dispose();
          chestDrops.splice(i,1);
        }
      }
    }
    if(toastUntil&&time>=toastUntil){output.hidden=true;toastUntil=0;}
    fire.update(time);scene.render();
  });
}
// The map editor exists only on the dev server (?editor). Production builds drop it.
const start=import.meta.env.DEV&&new URLSearchParams(location.search).has("editor")?import("./editor").then(m=>m.edit()):play();
start.catch(e=>{output.hidden=false;output.textContent="Meadow could not load: "+e.message;console.error(e);});


