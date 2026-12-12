import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import {V,camera,fires,fireMaterials,FIRE_ROARING_KEY,FIRE_EMBERS_KEY,height,scene,sky,sun,sunShadows,setSunDirection,depth,footOf,props,type FireSpot} from "./world";

export type TimePhase = "Day" | "Dusk" | "Night" | "Dawn";

// Natural 10-minute cycle: 4m Day, 1m Dusk (Golden Hour), 4m Night, 1m Dawn (Golden Hour)
// (5 min day-half + 5 min night-half with romantic golden hour transitions)
const CYCLE_DURATION = 600;
const PHASE_JUMPS: { phase: TimePhase; sec: number }[] = [
  { phase: "Day", sec: 20 },
  { phase: "Dusk", sec: 258 },
  { phase: "Night", sec: 320 },
  { phase: "Dawn", sec: 562 },
];

interface Keyframe {
  t: number; // 0..600
  sunDx: number; sunDy: number; sunDz: number; // 3D sun angle (low Y = long romantic shadows!)
  sunI: number;
  sunR: number; sunG: number; sunB: number;
  skyI: number;
  skyR: number; skyG: number; skyB: number;
  tintR: number; tintG: number; tintB: number;
  shadowDark: number; // 0 = deepest shadows, 1 = no shadow
  night: number;  // 0 = brightest noon, 1 = deepest night
  dusk: number;   // 0..1 evening golden orange
  dawn: number;   // 0..1 morning romantic blue
  fireWarmth: number;
}

const KEYFRAMES: Keyframe[] = [
  // Calibrated for fast matte StandardMaterial Lambert lighting (with ground-only shadows)
  // Bright summer day (0..230s): sun arcs gently from morning -> high noon -> warm afternoon
  { t: 0,   sunDx:  0.18, sunDy: -0.92, sunDz: -0.33, sunI: 0.56, sunR: 0.98, sunG: 0.98, sunB: 0.95, skyI: 0.44, skyR: 0.96, skyG: 0.99, skyB: 1.00, tintR: 0.99, tintG: 1.00, tintB: 1.00, shadowDark: 0.25, night: 0.04, dusk: 0.00, dawn: 0.08, fireWarmth: 0.12 },
  { t: 120, sunDx:  0.36, sunDy: -1.00, sunDz: -0.33, sunI: 0.58, sunR: 1.00, sunG: 0.98, sunB: 0.92, skyI: 0.45, skyR: 1.00, skyG: 1.00, skyB: 1.00, tintR: 1.00, tintG: 1.00, tintB: 1.00, shadowDark: 0.25, night: 0.00, dusk: 0.00, dawn: 0.00, fireWarmth: 0.12 },
  { t: 228, sunDx:  0.54, sunDy: -0.80, sunDz: -0.34, sunI: 0.64, sunR: 1.00, sunG: 0.90, sunB: 0.74, skyI: 0.40, skyR: 0.94, skyG: 0.90, skyB: 0.96, tintR: 1.00, tintG: 0.94, tintB: 0.86, shadowDark: 0.36, night: 0.08, dusk: 0.20, dawn: 0.00, fireWarmth: 0.18 },
  // Dusk Golden Hour (240..300s): warm low orange sun + softened half-opacity sunset shadows + violet-blue sky fill
  { t: 256, sunDx:  0.88, sunDy: -0.34, sunDz: -0.36, sunI: 1.18, sunR: 1.00, sunG: 0.48, sunB: 0.14, skyI: 0.34, skyR: 0.42, skyG: 0.36, skyB: 0.76, tintR: 1.00, tintG: 0.78, tintB: 0.58, shadowDark: 0.56, night: 0.42, dusk: 1.00, dawn: 0.00, fireWarmth: 0.38 },
  { t: 280, sunDx:  0.94, sunDy: -0.26, sunDz: -0.34, sunI: 0.80, sunR: 1.00, sunG: 0.34, sunB: 0.16, skyI: 0.28, skyR: 0.32, skyG: 0.28, skyB: 0.68, tintR: 0.84, tintG: 0.60, tintB: 0.64, shadowDark: 0.55, night: 0.76, dusk: 0.75, dawn: 0.00, fireWarmth: 0.56 },
  // Deep Diablo-2 Moonlit Night (300..540s): moon arcs gently, deepest darkness at midnight (420s)
  { t: 306, sunDx:  0.42, sunDy: -0.78, sunDz: -0.32, sunI: 0.18, sunR: 0.48, sunG: 0.62, sunB: 1.00, skyI: 0.26, skyR: 0.28, skyG: 0.38, skyB: 0.74, tintR: 0.48, tintG: 0.52, tintB: 0.68, shadowDark: 0.32, night: 0.94, dusk: 0.00, dawn: 0.00, fireWarmth: 0.65 },
  { t: 420, sunDx:  0.00, sunDy: -0.88, sunDz: -0.32, sunI: 0.15, sunR: 0.44, sunG: 0.58, sunB: 1.00, skyI: 0.22, skyR: 0.24, skyG: 0.34, skyB: 0.68, tintR: 0.44, tintG: 0.48, tintB: 0.64, shadowDark: 0.30, night: 1.00, dusk: 0.00, dawn: 0.00, fireWarmth: 0.72 },
  { t: 534, sunDx: -0.45, sunDy: -0.75, sunDz: -0.32, sunI: 0.18, sunR: 0.48, sunG: 0.62, sunB: 1.00, skyI: 0.26, skyR: 0.28, skyG: 0.38, skyB: 0.74, tintR: 0.48, tintG: 0.52, tintB: 0.68, shadowDark: 0.36, night: 0.92, dusk: 0.00, dawn: 0.00, fireWarmth: 0.65 },
  // Dawn Blue Hour -> Crisp Morning (540..600s): cool-blue morning sun + softened half-opacity sunrise shadows
  { t: 558, sunDx: -0.90, sunDy: -0.30, sunDz: -0.34, sunI: 0.95, sunR: 0.60, sunG: 0.80, sunB: 1.00, skyI: 0.36, skyR: 0.36, skyG: 0.56, skyB: 0.96, tintR: 0.74, tintG: 0.86, tintB: 1.00, shadowDark: 0.57, night: 0.58, dusk: 0.00, dawn: 1.00, fireWarmth: 0.44 },
  { t: 580, sunDx: -0.72, sunDy: -0.44, sunDz: -0.34, sunI: 0.82, sunR: 0.84, sunG: 0.92, sunB: 1.00, skyI: 0.42, skyR: 0.64, skyG: 0.80, skyB: 1.00, tintR: 0.92, tintG: 0.97, tintB: 1.00, shadowDark: 0.59, night: 0.24, dusk: 0.00, dawn: 0.70, fireWarmth: 0.24 },
  { t: 600, sunDx:  0.18, sunDy: -0.92, sunDz: -0.33, sunI: 0.56, sunR: 0.98, sunG: 0.98, sunB: 0.95, skyI: 0.44, skyR: 0.96, skyG: 0.99, skyB: 1.00, tintR: 0.99, tintG: 1.00, tintB: 1.00, shadowDark: 0.25, night: 0.04, dusk: 0.00, dawn: 0.08, fireWarmth: 0.12 },
];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function sampleSky(sec: number) {
  const t = ((sec % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;
  let i = 0;
  while (i < KEYFRAMES.length - 2 && KEYFRAMES[i + 1].t < t) i++;
  const a = KEYFRAMES[i];
  const b = KEYFRAMES[i + 1];
  const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  const s = k * k * (3 - 2 * k); // smoothstep for silky lighting transitions
  const phase: TimePhase = t < 240 ? "Day" : t < 300 ? "Dusk" : t < 540 ? "Night" : "Dawn";
  return {
    phase,
    sunDx: lerp(a.sunDx, b.sunDx, s),
    sunDy: lerp(a.sunDy, b.sunDy, s),
    sunDz: lerp(a.sunDz, b.sunDz, s),
    sunI: lerp(a.sunI, b.sunI, s),
    sunR: lerp(a.sunR, b.sunR, s),
    sunG: lerp(a.sunG, b.sunG, s),
    sunB: lerp(a.sunB, b.sunB, s),
    skyI: lerp(a.skyI, b.skyI, s),
    skyR: lerp(a.skyR, b.skyR, s),
    skyG: lerp(a.skyG, b.skyG, s),
    skyB: lerp(a.skyB, b.skyB, s),
    tintR: lerp(a.tintR, b.tintR, s),
    tintG: lerp(a.tintG, b.tintG, s),
    tintB: lerp(a.tintB, b.tintB, s),
    shadowDark: lerp(a.shadowDark, b.shadowDark, s),
    night: lerp(a.night, b.night, s),
    dusk: lerp(a.dusk, b.dusk, s),
    dawn: lerp(a.dawn, b.dawn, s),
    fireWarmth: lerp(a.fireWarmth, b.fireWarmth, s),
  };
}

export function campfire(){
  const dot=new DynamicTexture("Particle",{width:8,height:8},scene,false,Texture.NEAREST_SAMPLINGMODE);
  const ctx=dot.getContext();ctx.fillStyle="white";ctx.fillRect(2,1,4,6);ctx.fillRect(1,2,6,4);dot.update();

  // Single always-enabled shared campfire PointLight so Babylon NEVER recompiles shaders mid-run!
  const sharedLight = new PointLight("CampfireLight", new V(320, 30, 0), scene);
  sharedLight.diffuse = new Color3(1, 0.44, 0.12);
  sharedLight.range = 225;
  sharedLight.intensity = 0;
  sharedLight.shadowMinZ = 2;
  sharedLight.shadowMaxZ = 225;

  // Dedicated shadowless Improvised Lantern PointLight (always enabled at 0 during day => zero shader recompile).
  const lanternLight = new PointLight("LanternLight", new V(640, 26, 0), scene);
  lanternLight.diffuse = new Color3(1.0, 0.72, 0.34);
  lanternLight.range = 138;
  lanternLight.intensity = 0;
  const lanternState = { active: false, x: 640, z: 0, range: 138, glow: 0 };
  // Crisp 128×128 6-face cube shadow map (4× less night cubemap fillrate, matching pixel-art shadows).
  const sharedShadows = new ShadowGenerator(128, sharedLight);
  sharedShadows.bias = 0.002;
  sharedShadows.setDarkness(0.08);
  const shadowMap = sharedShadows.getShadowMap()!;
  shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  shadowMap.renderList = sun.getShadowGenerator()!.getShadowMap()!.renderList;
  let activeEmitterKey = "";
  let shadowsEnabledNow = false;
  let nearbyCasters: AbstractMesh[] = [];
  shadowMap.getCustomRenderList = (face, casters) => {
    if (!shadowsEnabledNow) return [];
    if (face === 0) {
      const range = sharedLight.range;
      nearbyCasters = (casters ?? []).filter(mesh => {
        if (!mesh.isEnabled() || !mesh.isVisible || mesh.name === activeEmitterKey) return false;
        const bounds = mesh.getBoundingInfo().boundingSphere;
        return V.DistanceSquared(bounds.centerWorld, sharedLight.position) < (range + bounds.radiusWorld) ** 2;
      });
    }
    return nearbyCasters;
  };

  function plume(origin:InstanceType<typeof V>,name:string,rate:number,life:number,colour:Color4,end:Color4){
    const p=new ParticleSystem(name,64,scene);p.particleTexture=dot;p.emitter=origin;
    p.direction1=new V(-.15,1,-.1);p.direction2=new V(.25,1,.1);p.updateSpeed=1/60;
    p.minLifeTime=life*.6;p.maxLifeTime=life;
    p.color1=p.color2=colour;p.colorDead=end;p.emitRate=rate;
    if(name==="Smoke")p.blendMode=ParticleSystem.BLENDMODE_STANDARD;
    p.start();return p;
  }

  // Each fire owns its particles & computed light anchor; the single shared PointLight hops to the closest visible lit fire.
  function build(spot:FireSpot){
    const origin=new V(),smoke=new V(),lightPos=new V();
    const sparks=plume(origin,"Sparks",6,1.1,new Color4(1,.68,.13,.9),new Color4(1,.15,.01,0));
    const fume=plume(smoke,"Smoke",5,1.7,new Color4(.45,.43,.4,.18),new Color4(.5,.5,.5,0));
    const flame=plume(origin,"Flame",12,.45,new Color4(1,.56,.11,.7),new Color4(1,.22,.02,0));
    const source={
      embers:spot.visualState==="embers",
      lastVisual:spot.visualState,
      scale:1,
      range:spot.visualState==="embers"?145:225,
      lightPos,
      origin,
      spot,
      active:false,
      sparks,
      fume,
      flame,
      systems:[sparks,fume,flame],
      place(s:FireSpot){
        source.spot=s;const scale=source.scale=Math.sqrt(s.sx*s.sy);
        const isEmbers=s.visualState==="embers";
        source.embers=isEmbers;
        const anchorKey=isEmbers?FIRE_EMBERS_KEY:FIRE_ROARING_KEY;
        const size=64,foot=footOf(anchorKey,size),a=anchors.get(anchorKey)??{x:size/2,y:foot-(isEmbers?9:21)};
        const z=depth(s.row),x=s.x+(a.x-size/2)*s.sx,ground=height(x,z);
        const up=(foot-a.y)*s.sy/Math.SQRT1_2;
        origin.set(x,ground+up,z-1.5);
        smoke.set(x,ground+up+(isEmbers?4:18)*s.sy,z-1.5);
        lightPos.set(x,ground+(isEmbers?12:30)*s.sy,z+(foot-a.y)*(isEmbers?1:.4)*s.sy/Math.SQRT1_2);
        source.range=(isEmbers?145:225)*scale;
        for(const [p,pSize,speed] of [[sparks,2,isEmbers?18:35],[fume,9,14],[flame,5,18]] as const){
          p.minEmitBox=new V(-4*s.sx,0,-2*scale);p.maxEmitBox=new V(4*s.sx,2*s.sy,2*scale);
          p.minEmitPower=speed*scale;p.maxEmitPower=speed*1.6*scale;p.minSize=pSize*.5*scale;p.maxSize=pSize*scale;
        }
      },
      applyRates(active:boolean){
        if(!active||source.spot.burnRemaining<=0){
          sparks.emitRate=0;fume.emitRate=0;flame.emitRate=0;
          sparks.reset();fume.reset();flame.reset();
          return;
        }
        if(source.spot.visualState==="embers"){
          sparks.emitRate=2;fume.emitRate=3;flame.emitRate=0;
          flame.reset();
        }else{
          sparks.emitRate=6;fume.emitRate=5;flame.emitRate=12;
        }
      },
      dispose(){source.systems.forEach(p=>p.dispose(false))}
    };
    source.place(spot);
    source.applyRates(false);
    return source;
  }

  const anchors=new Map<string,{x:number,y:number}>();
  measure(FIRE_ROARING_KEY);
  measure(FIRE_EMBERS_KEY);
  function measure(key:string){
    if(anchors.has(key))return;
    const prop=props.find(p=>p.id===key);
    if(!prop||("abandoned" in prop&&prop.abandoned))return;
    const img=new Image();img.src=prop.file.replace(".png","-emission.png");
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

  let sources=fires.map(build);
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

  // Natural 10-minute cycle offset; Menu button jumps directly between Day -> Dusk -> Night -> Dawn
  let cycleOffset = 0;
  let lastTime = 0;
  let nextSkyApply = -1;
  let skyState = sampleSky(0);
  let lastPhaseLabel: TimePhase | "" = "";

  const button=document.querySelector<HTMLButtonElement>("#night");
  if (button) {
    button.textContent = "Time: Day";
    button.onclick = () => {
      const curIdx = PHASE_JUMPS.findIndex(p => p.phase === skyState.phase);
      const next = PHASE_JUMPS[(curIdx + 1) % PHASE_JUMPS.length];
      cycleOffset = next.sec - lastTime;
      nextSkyApply = -1;
      applySky(next.sec);
    };
  }

  let weatherCloud = 0;
  let weatherRain = 0;
  let weatherLightning = 0;

  function applySky(cycleSec: number) {
    skyState = sampleSky(cycleSec);
    setSunDirection(skyState.sunDx, skyState.sunDy, skyState.sunDz);
    const cloud = weatherCloud;
    const flash = weatherLightning;
    // Overcast clouds diffuse direct sunlight, soften shadows, and cool daylight slightly; storm lightning flashes brightly.
    sun.intensity = skyState.sunI * (1 - cloud * 0.44) + flash * 0.55;
    sun.diffuse.set(
      Math.min(1, lerp(skyState.sunR, 0.78, cloud * 0.5) + flash * 0.35),
      Math.min(1, lerp(skyState.sunG, 0.86, cloud * 0.5) + flash * 0.38),
      Math.min(1, lerp(skyState.sunB, 0.98, cloud * 0.5) + flash * 0.45)
    );
    sunShadows.setDarkness(Math.min(0.88, lerp(skyState.shadowDark, 0.70, cloud * 0.68)));
    sky.intensity = skyState.skyI * (1 - cloud * 0.10) + flash * 0.72;
    const sR = Math.min(1, lerp(skyState.skyR, 0.74, cloud * 0.45) + flash * 0.35);
    const sG = Math.min(1, lerp(skyState.skyG, 0.84, cloud * 0.45) + flash * 0.38);
    const sB = Math.min(1, lerp(skyState.skyB, 0.98, cloud * 0.45) + flash * 0.45);
    sky.diffuse.set(sR, sG, sB);
    sky.groundColor.set(sR * 0.68, sG * 0.68, sB * 0.72);

    const n = skyState.night;
    sharedShadows.setDarkness(lerp(0.32, 0.08, n));
    for (const material of fireMaterials) {
      const rim = lerp(1.0, 0.56, n);
      material.emissiveColor.set(rim, rim * lerp(1, 0.96, n), rim * lerp(1, 0.90, n));
      if (material.emissiveTexture) {
        material.emissiveTexture.level = lerp(0.10, 0.90, n);
      }
    }
    if (n < 0.25) {
      bugs.reset();
      bugs.emitRate = 0;
      swarmEnd = 0;
    }
    if (button && skyState.phase !== lastPhaseLabel) {
      lastPhaseLabel = skyState.phase;
      button.textContent = `Time: ${skyState.phase}`;
    }
  }

  function tint(color:Color3,x:number,z:number){
    const c = weatherCloud * 0.16;
    const fl = weatherLightning * 0.35;
    color.set(
      Math.min(1, skyState.tintR * (1 - c) + fl),
      Math.min(1, skyState.tintG * (1 - c * 0.7) + fl),
      Math.min(1, skyState.tintB * (1 - c * 0.25) + fl * 1.15)
    );
    for(const s of sources){
      if (!s.active) continue;
      const distance=Math.hypot(x-s.lightPos.x,z-s.lightPos.z);
      if (distance >= s.range) continue;
      const warmth=Math.max(0,1-distance/s.range)**2 * skyState.fireWarmth;
      color.r+=warmth;color.g+=warmth*.49;color.b+=warmth*.12;
    }
    if (lanternState.active && lanternState.glow > 0.01) {
      const ld = Math.hypot(x - lanternState.x, (z - lanternState.z) * Math.SQRT1_2);
      if (ld < lanternState.range) {
        const lw = Math.max(0, 1 - ld / lanternState.range) ** 1.75 * 0.94 * lanternState.glow;
        color.r = Math.min(1.26, color.r + lw);
        color.g = Math.min(1.18, color.g + lw * 0.78);
        color.b = Math.min(1.08, color.b + lw * 0.42);
      }
    }
  }

  function update(
    time:number,
    weather?: { cloudCover: number; rainIntensity: number; lightningFlash: number },
    lantern?: { lit: boolean; x: number; z: number; radius: number }
  ){
    lastTime = time;
    const prevFlash = weatherLightning;
    weatherCloud = weather?.cloudCover ?? 0;
    weatherRain = weather?.rainIntensity ?? 0;
    weatherLightning = weather?.lightningFlash ?? 0;
    if (time >= nextSkyApply || nextSkyApply < 0 || weatherLightning > 0.01 || prevFlash > 0.01) {
      nextSkyApply = time + 0.2;
      applySky(time + cycleOffset);
    }

    const camZ=camera.position.z+800;
    const viewHalfH=camera.orthoTop!;
    let nearestFire: (typeof sources)[number] | null = null;
    let nearestDist = Infinity;

    for(const s of sources){
      const visualChanged=s.spot.visualState!==s.lastVisual;
      if(visualChanged){
        s.lastVisual=s.spot.visualState;
        s.place(s.spot);
      }
      const isLit=s.spot.burnRemaining>0;
      const distance=Math.abs(s.lightPos.z-camZ)*Math.SQRT1_2;
      const active=isLit && distance<viewHalfH+s.range*Math.SQRT1_2+32;
      if(active!==s.active||visualChanged){
        s.active=active;
        s.applyRates(active);
      }
      if(active && distance < nearestDist){
        nearestDist = distance;
        nearestFire = s;
      }
    }

    if (nearestFire) {
      sharedLight.position.copyFrom(nearestFire.lightPos);
      sharedLight.range = nearestFire.range;
      sharedLight.shadowMaxZ = nearestFire.range;
      activeEmitterKey = nearestFire.spot.key;
      const flicker = nearestFire.embers
        ? 0.66 + 0.07 * Math.sin(time * 8)
        : 1.28 + 0.16 * Math.sin(time * 19) + 0.11 * Math.sin(time * 8);
      // Warmer, brighter firelight at Dusk/Night/Dawn; gentler glow by Day (linear range attenuation on StandardMaterial)
      sharedLight.intensity = Math.min(1.85, nearestFire.scale * flicker * lerp(0.50, 1.22, skyState.night));
      // Only render 6-face campfire cube shadows when dusk/night/dawn (saves huge GPU work in bright daylight!)
      const wantShadows = skyState.night > 0.25;
      if (wantShadows !== shadowsEnabledNow) {
        shadowsEnabledNow = wantShadows;
        shadowMap.refreshRate = wantShadows ? 4 : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      }
    } else {
      sharedLight.intensity = 0;
      if (shadowsEnabledNow) {
        shadowsEnabledNow = false;
        shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      }
    }

    // Warm, distance-fading Improvised Lantern light sphere around the Bot at Dusk/Night (2x brighter).
    const nightVis = Math.max(0, Math.min(1, (skyState.night - 0.14) / 0.48));
    if (lantern?.lit && nightVis > 0.01) {
      const lx = lantern.x;
      const lz = lantern.z;
      const lr = Math.max(108, lantern.radius);
      const lFlicker = 1.52 + 0.08 * Math.sin(time * 9.5) + 0.05 * Math.sin(time * 16.3);
      lanternLight.position.set(lx, height(lx, lz) + 28, lz);
      lanternLight.range = lr;
      lanternLight.intensity = lFlicker * nightVis;
      lanternState.active = true;
      lanternState.x = lx;
      lanternState.z = lz;
      lanternState.range = lr;
      lanternState.glow = nightVis;
    } else {
      lanternLight.intensity = 0;
      lanternState.active = false;
      lanternState.glow = 0;
    }

    const dryNight = skyState.night >= 0.35 && weatherRain < 0.25;
    if(dryNight && time >= nextSwarm){
      swarm.set(camera.position.x+(Math.random()-.5)*camera.orthoRight!*1.6,8,camZ+(Math.random()-.5)*viewHalfH);
      swarmEnd=time+3;nextSwarm=time+12+Math.random()*18;
    }
    bugs.emitRate=dryNight && time < swarmEnd ? 2 : 0;
  }

  function getSkyState() {
    const activeFires = sources
      .filter(s => s.active)
      .map(s => ({ x: s.origin.x, z: s.origin.z, range: s.range, embers: s.embers }));
    if (lanternState.active && lanternState.glow > 0.1) {
      activeFires.push({
        x: lanternState.x,
        z: lanternState.z,
        range: lanternState.range * 1.05,
        embers: false,
      });
    }
    return {
      phase: skyState.phase,
      nightFactor: skyState.night,
      duskFactor: skyState.dusk,
      dawnFactor: skyState.dawn,
      activeFires,
    };
  }

  applySky(0);
  return {update,tint,sync,getSkyState};
}
