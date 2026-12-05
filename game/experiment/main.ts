import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import {canvas,scene,engine,V,camera,depth,height,terrain,cast,upright,spriteMaterial,texture,sun,setupWorld} from "./world";
import {road} from "./ground";
import {campfire} from "./fire";
type Clip={action:string,direction:string,files:string[]};
const directions=["east","south-east","south","south-west","west","north-west","north","north-east"];
const face=(x:number,z:number)=>directions[(Math.round(Math.atan2(-z*Math.SQRT1_2,x)/(Math.PI/4))+8)%8];
const output=document.querySelector("output")!;
async function play(){
  const animateScenery=await setupWorld();
  const catalog=await (await fetch("meadow/catalog.json")).json();
  const clips:Clip[]=catalog.models[0].clips;
  for(const clip of clips.filter(c=>["idle","running-6-frames","cross-punch","falling-back-death"].includes(c.action))) for(const file of clip.files) texture(file).hasAlpha=true;
  function actor(name:string,row:number){
    const mat=spriteMaterial(name,clips[0].files[0]);
    const mesh=upright(name,1,0,mat);cast(mesh);
    const bar=MeshBuilder.CreatePlane(name+" HP",{width:26,height:5},scene);
    const fill=MeshBuilder.CreatePlane(name+" health",{width:24,height:3},scene);
    for(const [part,color] of [[bar,"#141611"],[fill,"#67dc72"]] as const){
      const m=new StandardMaterial("HP",scene);m.disableLighting=true;m.emissiveColor=Color3.FromHexString(color);part.material=m;part.isPickable=false;
    }
    return {name,mat,mesh,bar,fill,x:road(row),z:depth(row),hp:100,dir:"south",action:"idle",start:0,next:0};
  }
  type Actor=ReturnType<typeof actor>;
  const hero=actor("Player",3328),npc=actor("Bandit",3168);
  const flicker=campfire();let target:{x:number,z:number}|null=null;
  canvas.addEventListener("pointerdown",e=>{
    const rect=canvas.getBoundingClientRect();
    const pick=scene.pick(e.clientX-rect.left,e.clientY-rect.top,m=>m===terrain);
    if(pick?.pickedPoint&&hero.hp)target=pick.pickedPoint.clone();
  });
  const pose=(a:Actor,action:string,t:number)=>{if(a.action!==action){a.action=action;a.start=t;}};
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
    const clip=clips.find(c=>c.action===a.action&&c.direction===a.dir)!;
    const step=Math.floor((t-a.start)*8);
    const frame=a.hp?step%clip.files.length:Math.min(step,clip.files.length-1);
    const tex=texture(clip.files[frame]);tex.hasAlpha=true;a.mat.albedoTexture=tex;
    const size=a.action==="idle"?64:96,y=height(a.x,a.z);
    a.mesh.scaling.set(size,size*Math.SQRT2,1);
    const x=Math.round(a.x),z=Math.round(a.z*Math.SQRT1_2)*Math.SQRT2;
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
    camera.position.set(Math.round(cx),800,Math.round(cz*Math.SQRT1_2)*Math.SQRT2-800);
    // Keep the shadow projection stationary through small camera movements.
    sun.position.set(Math.round(cx/64)*64-480,800,Math.round(cz/64)*64-440);
    animateScenery(time,cx,cz);
    flicker(time);scene.render();
  });
}
play().catch(e=>{output.hidden=false;output.textContent="Meadow could not load: "+e.message;console.error(e);});


