import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import {V,camera,fires,fireMaterials,height,scene,sky,sun,depth,footOf,props,type FireSpot} from "./world";

function fireLight(name:string,position:InstanceType<typeof V>,range:number,emitter:string){
  const light=new PointLight(name,position.clone(),scene);
  light.diffuse=new Color3(1,.38,.09);
  light.range=range;
  light.shadowMinZ=2;
  light.shadowMaxZ=range;
  const shadows=new ShadowGenerator(256,light);
  shadows.bias=.002;
  shadows.setDarkness(.325);
  const map=shadows.getShadowMap()!;
  map.refreshRate=2;
  map.renderList=sun.getShadowGenerator()!.getShadowMap()!.renderList;
  let nearby:AbstractMesh[]=[];
  map.getCustomRenderList=(face,casters)=>{
    if(face===0)nearby=(casters??[]).filter(mesh=>{
      if(mesh.name===emitter)return false;
      const bounds=mesh.getBoundingInfo().boundingSphere;
      return V.DistanceSquared(bounds.centerWorld,light.position)<(range+bounds.radiusWorld)**2;
    });
    return nearby;
  };
  return light;
}

export function campfire(){
  const dot=new DynamicTexture("Particle",{width:8,height:8},scene,false,Texture.NEAREST_SAMPLINGMODE);
  const ctx=dot.getContext();ctx.fillStyle="white";ctx.fillRect(2,1,4,6);ctx.fillRect(1,2,6,4);dot.update();
  function plume(origin:InstanceType<typeof V>,name:string,rate:number,life:number,colour:Color4,end:Color4){
    const p=new ParticleSystem(name,64,scene);p.particleTexture=dot;p.emitter=origin;
    p.direction1=new V(-.15,1,-.1);p.direction2=new V(.25,1,.1);p.updateSpeed=1/60;
    p.minLifeTime=life*.6;p.maxLifeTime=life;
    p.color1=p.color2=colour;p.colorDead=end;p.emitRate=rate;
    if(name==="Smoke")p.blendMode=ParticleSystem.BLENDMODE_STANDARD;
    p.start();return p;
  }
  // Each fire is placed from its placement alone: position, scale, and where its painted
  // flame sits in the sprite (measured from the emission mask).
  function build(spot:FireSpot){
    const embers=spot.key==="93630188-d917-47ba-8e0a-1092b6c8bbe2";
    const origin=new V(),smoke=new V();
    const light=fireLight(spot.key,origin.clone(),embers?145:225,spot.key);
    const sparks=plume(origin,"Sparks",embers?2:6,1.1,new Color4(1,.68,.13,.9),new Color4(1,.15,.01,0));
    const fume=plume(smoke,"Smoke",embers?3:5,1.7,new Color4(.45,.43,.4,.18),new Color4(.5,.5,.5,0));
    const flame=embers?null:plume(origin,"Flame",12,.45,new Color4(1,.56,.11,.7),new Color4(1,.22,.02,0));
    const source={light,embers,scale:1,spot,systems:[sparks,fume,flame].filter(Boolean) as ParticleSystem[],place(s:FireSpot){
      source.spot=s;const scale=source.scale=Math.sqrt(s.sx*s.sy);
      const size=64,foot=footOf(s.key,size),a=anchors.get(s.key)??{x:size/2,y:foot-(embers?9:21)};
      const z=depth(s.row),x=s.x+(a.x-size/2)*s.sx,ground=height(x,z);
      // Sprite rows above the foot become world height through the card's 1/slope stretch.
      const up=(foot-a.y)*s.sy/Math.SQRT1_2;
      origin.set(x,ground+up,z-1.5);
      smoke.set(x,ground+up+(embers?4:18)*s.sy,z-1.5);
      // The glow sits over the painted bed: a ground-level pit reads its embers as depth, not height.
      // Tall flames start lower, at the logs, so the lit fire moves back less.
      light.position.set(x,ground+(embers?12:30)*s.sy,z+(foot-a.y)*(embers?1:.4)*s.sy/Math.SQRT1_2);
      light.range=(embers?145:225)*scale;light.shadowMaxZ=light.range;
      for(const [p,size,speed] of [[sparks,2,embers?18:35],[fume,9,14],[flame,5,18]] as const){
        if(!p)continue;
        p.minEmitBox=new V(-4*s.sx,0,-2*scale);p.maxEmitBox=new V(4*s.sx,2*s.sy,2*scale);
        p.minEmitPower=speed*scale;p.maxEmitPower=speed*1.6*scale;p.minSize=size*.5*scale;p.maxSize=size*scale;
      }
    },dispose(){light.getShadowGenerator()?.dispose();light.dispose();source.systems.forEach(p=>p.dispose(false))}};
    source.place(spot);
    (light.getShadowGenerator() as ShadowGenerator).setDarkness(night?.05:.325);
    return source;
  }
  const anchors=new Map<string,{x:number,y:number}>();
  for(const key of new Set(fires.map(f=>f.key)))measure(key);
  function measure(key:string){
    if(anchors.has(key))return;
    const img=new Image();img.src=props.find(p=>p.id===key)!.file.replace(".png","-emission.png");
    img.decode().then(()=>{
      const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
      const g=c.getContext("2d")!;g.drawImage(img,0,0);
      const d=g.getImageData(0,0,c.width,c.height).data,frame=c.height;
      let w=0,sx=0,sy=0;
      for(let y=0;y<c.height;y++)for(let x=0;x<frame;x++){
        const i=4*(y*c.width+x),v=(d[i]+d[i+1]+d[i+2])/765*d[i+3]/255;
        if(v>.25){w+=v;sx+=v*x;sy+=v*y}
      }
      if(w){anchors.set(key,{x:sx/w,y:sy/w});sources.forEach(s=>s.place(s.spot))}
    }).catch(()=>{});
  }
  let night=false;
  let sources=fires.map(build);
  // The editor calls this after every change so fires follow moves, scaling and undo live.
  function sync(spots:FireSpot[]){
    spots.forEach(s=>measure(s.key));
    if(spots.length===sources.length&&spots.every((s,i)=>s.key===sources[i].spot.key)){spots.forEach((s,i)=>sources[i].place(s));return}
    sources.forEach(s=>s.dispose());sources=spots.map(build);
  }
  const bugs=new ParticleSystem("Fireflies",12,scene);
  bugs.particleTexture=dot;const swarm=new V();bugs.emitter=swarm;
  bugs.minEmitBox=new V(-25,0,-12);bugs.maxEmitBox=new V(25,6,12);
  bugs.direction1=new V(-1,.35,-.3);bugs.direction2=new V(1,.8,.3);
  bugs.minEmitPower=2;bugs.maxEmitPower=4;bugs.minSize=1.3;bugs.maxSize=2.2;
  bugs.minLifeTime=1.4;bugs.maxLifeTime=3;bugs.updateSpeed=1/60;
  bugs.addColorGradient(0,new Color4(.8,1,.28,0));bugs.addColorGradient(.45,new Color4(.88,1,.4,.9));
  bugs.addColorGradient(1,new Color4(.8,1,.28,0));bugs.emitRate=0;bugs.start();
  let nextSwarm=0,swarmEnd=0;
  const button=document.querySelector<HTMLButtonElement>("#night")!;
  button.onclick=()=>{
    night=!night;button.textContent=night?"Day":"Night";sun.intensity=night?.18:1.35;
    for(const {light} of sources)(light.getShadowGenerator() as ShadowGenerator).setDarkness(night?.05:.325);
    for(const material of fireMaterials){
      material.albedoColor.setAll(night?.90:1);
      material.emissiveColor.set(night?.55:.12,night?.46:.10,night?.31:.07);
    }
    if(!night){bugs.reset();bugs.emitRate=0;swarmEnd=0}
    sky.intensity=night?.30:.85;sky.diffuse=night?new Color3(.47,.57,.9):Color3.White();
  };
  function tint(color:Color3,x:number,z:number){
    const base=night?.48:1;
    color.set(base,night?.49:1,night?.59:1);
    for(const {light} of sources){
      const distance=Math.hypot(x-light.position.x,z-light.position.z);
      const warmth=Math.max(0,1-distance/light.range)**2*(night?.60:.12);
      color.r+=warmth;color.g+=warmth*.49;color.b+=warmth*.12;
    }
  }
  function update(time:number){
    for(const {light} of sources){
      const distance=Math.abs(light.position.z-camera.position.z-800)*Math.SQRT1_2;
      light.setEnabled(distance<camera.orthoTop!+light.range*Math.SQRT1_2+32);
    }
    for(const {light,embers,scale} of sources)light.intensity=scale*(embers?2300+180*Math.sin(time*8):6800+850*Math.sin(time*19)+650*Math.sin(time*8));
    if(night&&time>=nextSwarm){
      swarm.set(camera.position.x+(Math.random()-.5)*camera.orthoRight!*1.6,8,camera.position.z+800+(Math.random()-.5)*camera.orthoTop!);
      swarmEnd=time+3;nextSwarm=time+12+Math.random()*18;
    }
    bugs.emitRate=night&&time<swarmEnd?2:0;
  }
  return {update,tint,sync};
}
