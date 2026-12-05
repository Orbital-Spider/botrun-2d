import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import {canvas,scene,engine,V,camera,depth,height,terrain,cast,upright,spriteMaterial,texture,sun,setupWorld,pixelsPerUnit} from "./world";
import {road} from "./ground";
import {campfire} from "./fire";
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
  function actor(name:string,row:number){
    const mat=spriteMaterial(name,atlas);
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
    return {name,mat,mesh,bar,fill,baseUV,cell:-1,x:road(row),z:depth(row),hp:100,dir:"south",action:"idle" as Action,start:0,next:0};
  }
  type Actor=ReturnType<typeof actor>;
  const hero=actor("Player",3328),npc=actor("Bandit",3168);
  const fire=campfire();let target:{x:number,z:number}|null=null;
  canvas.addEventListener("pointerdown",e=>{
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
    b.hp=Math.max(0,b.hp-damage);
    if(!b.hp){pose(b,"falling-back-death",t);document.querySelector<HTMLButtonElement>("#restart")!.hidden=false;}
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
    a.fill.scaling.x=a.hp/100;a.fill.position.x-=12*(1-a.fill.scaling.x);
    a.bar.isVisible=a.fill.isVisible=a.hp>0;
  }
  document.querySelector<HTMLButtonElement>("#restart")!.onclick=()=>location.reload();
  let time=0,cx=hero.x,cz=hero.z;
  output.hidden=true;
  engine.runRenderLoop(()=>{
    const dt=Math.min(.07,engine.getDeltaTime()/1000);time+=dt;
    const running=hero.hp&&target&&move(hero,target.x,target.z,92,dt);
    if(!running)target=null;
    const distance=()=>Math.hypot(hero.x-npc.x,(hero.z-npc.z)*Math.SQRT1_2);
    const chasing=npc.hp&&hero.hp&&distance()<=100&&distance()>22&&move(npc,hero.x,hero.z,45,dt);
    if(npc.hp&&hero.hp&&distance()<=23){strike(hero,npc,14,time);if(npc.hp)strike(npc,hero,10,time);}
    for(const [a,moving] of [[hero,running],[npc,chasing]] as const){
      if(a.hp&&(a.action!=="cross-punch"||time-a.start>=.75))pose(a,moving?"running-6-frames":"idle",time);
      draw(a,time);
    }
    const blend=1-Math.exp(-9*dt);
    const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
    cx+=(limit(hero.x,camera.orthoRight!,640-camera.orthoRight!)-cx)*blend;
    cz+=(limit(hero.z,camera.orthoTop!*Math.SQRT2,depth(0)-camera.orthoTop!*Math.SQRT2)-cz)*blend;
    // Keep sampling just off texel boundaries while tracking in subpixel increments.
    const phase=(v:number)=>(Math.round(v*pixelsPerUnit*32)+.25)/(pixelsPerUnit*32);
    camera.position.set(phase(cx-camera.orthoRight!)+camera.orthoRight!,800,
      (phase(cz*Math.SQRT1_2-camera.orthoTop!)+camera.orthoTop!)*Math.SQRT2-800);
    // Keep the shadow projection stationary through small camera movements.
    sun.position.set(Math.round(cx/64)*64-480,800,Math.round(cz/64)*64-440);
    animateScenery(time,cx,cz);
    fire.update(time);scene.render();
  });
}
play().catch(e=>{output.hidden=false;output.textContent="Meadow could not load: "+e.message;console.error(e);});


