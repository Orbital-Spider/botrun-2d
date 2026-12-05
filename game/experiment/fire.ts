import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import {V,depth,height,scene,sky,sun} from "./world";

export function campfire(){
  const z=depth(2852),origin=new V(160,height(160,z)+33,z);
  const lamp=new PointLight("Cooking fire",origin.clone(),scene);
  lamp.diffuse=new Color3(1,.38,.09);lamp.range=225;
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
    sky.intensity=night?.30:.85;sky.diffuse=night?new Color3(.47,.57,.9):Color3.White();
  };
  return (time:number)=>{
    lamp.position.x=origin.x+3*Math.sin(time*5);
    lamp.intensity=6800+850*Math.sin(time*19)+650*Math.sin(time*8);
  };
}

