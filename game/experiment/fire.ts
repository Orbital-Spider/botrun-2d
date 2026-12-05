import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import {V,camera,depth,height,scene,sky,sun} from "./world";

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
  const z=depth(2852),origin=new V(160,height(160,z)+33,z);
  const lamp=fireLight("Southern fire",origin,225,"93630188-d917-47ba-8e0a-1092b6c8bbe2");
  const northernZ=depth(773);
  const northern=fireLight("Northern fire",new V(97,height(97,northernZ)+33,northernZ),190,"cf68a6a9-b59d-4559-a5da-219afad286e7");
  const dot=new DynamicTexture("Particle",{width:8,height:8},scene,false,Texture.NEAREST_SAMPLINGMODE);
  const ctx=dot.getContext();ctx.fillStyle="white";ctx.fillRect(2,1,4,6);ctx.fillRect(1,2,6,4);dot.update();
  function plume(name:string,rate:number,size:number,life:number,speed:number,colour:Color4,end:Color4){
    const p=new ParticleSystem(name,64,scene);p.particleTexture=dot;p.emitter=origin;
    p.minEmitBox=new V(-4,0,-2);p.maxEmitBox=new V(4,2,2);
    p.direction1=new V(-.15,1,-.1);p.direction2=new V(.25,1,.1);
    p.minEmitPower=speed;p.maxEmitPower=speed*1.6;p.updateSpeed=1/60;
    p.minSize=size*.5;p.maxSize=size;p.minLifeTime=life*.6;p.maxLifeTime=life;
    p.color1=p.color2=colour;p.colorDead=end;p.emitRate=rate;
    if(name==="Smoke")p.blendMode=ParticleSystem.BLENDMODE_STANDARD;
    p.start();
  }
  plume("Flame",32,9,.55,29,new Color4(1,.38,.04,.95),new Color4(.9,.08,0,0));
  plume("Smoke",8,12,1.8,20,new Color4(.33,.31,.29,.45),new Color4(.4,.4,.4,0));
  plume("Sparks",7,2,1.1,47,new Color4(1,.68,.13,1),new Color4(1,.15,.01,0));
  let night=false;
  const button=document.querySelector<HTMLButtonElement>("#night")!;
  button.onclick=()=>{
    night=!night;button.textContent=night?"Day":"Night";sun.intensity=night?.18:1.35;
    for(const light of [lamp,northern])(light.getShadowGenerator() as ShadowGenerator).setDarkness(night?.05:.325);
    sky.intensity=night?.30:.85;sky.diffuse=night?new Color3(.47,.57,.9):Color3.White();
  };
  function tint(color:Color3,x:number,z:number){
    const base=night?.48:1;
    color.set(base,night?.49:1,night?.59:1);
    for(const light of [lamp,northern]){
      const distance=Math.hypot(x-light.position.x,z-light.position.z);
      const warmth=Math.max(0,1-distance/light.range)**2*(night?.60:.12);
      color.r+=warmth;color.g+=warmth*.49;color.b+=warmth*.12;
    }
  }
  function update(time:number){
    for(const light of [lamp,northern]){
      const distance=Math.abs(light.position.z-camera.position.z-800)*Math.SQRT1_2;
      light.setEnabled(distance<camera.orthoTop!+light.range*Math.SQRT1_2+32);
    }
    northern.intensity=4500+420*Math.sin(time*12.3);
    lamp.intensity=6800+850*Math.sin(time*19)+650*Math.sin(time*8);
  }
  return {update,tint};
}
