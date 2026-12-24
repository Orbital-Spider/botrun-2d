import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import additions from "./library.json";
import woodland from "../woodland.json";
import placements from "./placements.json";
import footprints from "./footprints.json";
import shadowTable from "./shadows.json";
import appDefaults from "./data/app-defaults.json";
import {
  paint,
  paintChunkSlice,
  paintChunkSliceToRgbaFlipped,
  registerBiomeGroundTiles,
  registerWaterGroundTiles,
  biomeToGroundFamily,
  evalRiverCenterRow,
  evalWaterAt,
  type GroundBiomeFamily,
  CHUNK_HEIGHT,
  EDITOR_CHUNK_WIDTH,
  PLAY_CHUNK_HEIGHT,
  PLAY_CHUNK_WIDTH,
  PLAY_ROAD_CENTER_X,
  MAP_CHUNKS,
  MAP_MIN_ROW,
  MAP_MAX_ROW,
  road,
  pathRadius,
  setDynamicRoadSampler,
} from "./ground";
import type { BiomeId, ChunkPlan } from "./director";
import {attachWorldFog,worldFogState} from "./weather";
import {createDevBackdrop,type DevBackdrop} from "./dev-backdrop";
export {MAP_MIN_ROW,MAP_MAX_ROW,PLAY_CHUNK_HEIGHT,PLAY_CHUNK_WIDTH,PLAY_ROAD_CENTER_X,EDITOR_CHUNK_WIDTH};

export const canvas=document.querySelector("canvas")!;
export const engine=new Engine(canvas,false,{stencil:false,antialias:false,powerPreference:"high-performance"});
if(engine.webGLVersion<2) throw Error("WebGL 2 is required");
export const scene=new Scene(engine);
scene.skipPointerMovePicking=true;
scene.skipPointerDownPicking=true;
scene.skipPointerUpPicking=true;
export const V=Vector3;
const slope=Math.SQRT1_2;
let zOriginRow=3648;
export const depth=(row:number)=>(zOriginRow-row)/slope;
export const rowFromZ=(z:number)=>zOriginRow-z*slope;
export const camera=new FreeCamera("Meadow",new V(0,800,-800),scene);
camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
camera.rotation.x=Math.PI/4;
camera.minZ=1; camera.maxZ=2400;
const editorParams=new URLSearchParams(location.search);
export const isEditorMode=import.meta.env.DEV&&editorParams.has("editor");
export const isHavenEditorMode=isEditorMode&&editorParams.get("editor")==="haven";
const activeChunkWidth=isEditorMode&&!isHavenEditorMode?EDITOR_CHUNK_WIDTH:PLAY_CHUNK_WIDTH;
const activeCenterX=activeChunkWidth*0.5;
const activeChunkHeight=isEditorMode&&!isHavenEditorMode?CHUNK_HEIGHT:PLAY_CHUNK_HEIGHT;
const chunkDepth=activeChunkHeight/slope;
export let pixelsPerUnit=1;
export const desktopPointer=matchMedia("(hover: hover) and (pointer: fine)");
const DEFAULT_ART_W=360;
const DEFAULT_ART_H=675;
let devicePixelsPerUnit=1;
// Integer physical-pixel-per-art-pixel scale steps (descending scale = ascending game resolution).
let scaleSteps:number[]=[1];
let scaleIndex=-1;
let userPickedScale=false;
let devCustomScale:number|null=null;
let minDevScaleNow=1;
let maxDevScaleNow=8;
export type CreatureScaleScope="all"|"mobs";
let creaturePxOffset=0;
let creatureScaleScope:CreatureScaleScope="all";
function gcdInt(a:number,b:number):number{
  let x=Math.abs(a|0),y=Math.abs(b|0);
  while(y){const t=x%y;x=y;y=t;}
  return Math.max(1,x);
}
function buildScaleSteps(physW:number,physH:number):number[]{
  // Never zoom out wider than the 640-ref-px meadow map, and keep every step an exact integer scale.
  const minScale=Math.max(1,Math.ceil(physW/640));
  const maxScale=Math.max(minScale,Math.round(physH/480));
  const steps:number[]=[];
  for(let s=maxScale;s>=minScale;s--)steps.push(s);
  return steps;
}
function defaultScaleIndex(steps:number[],physW:number,physH:number):number{
  let bestIdx=0;
  let bestErr=Infinity;
  for(let i=0;i<steps.length;i++){
    const s=steps[i];
    const err=Math.abs(Math.log((physW/s)/DEFAULT_ART_W))+Math.abs(Math.log((physH/s)/DEFAULT_ART_H));
    if(err<bestErr){
      bestErr=err;
      bestIdx=i;
    }
  }
  return bestIdx;
}
export function getCreatureScaleInfo(){
  const worldTexelPx=Math.max(1,devicePixelsPerUnit);
  const maxTexelPx=Math.max(24,worldTexelPx*4);
  const effOffset=isEditorMode?0:creaturePxOffset;
  const creatureTexelPx=Math.max(1,Math.min(maxTexelPx,worldTexelPx+effOffset));
  return {
    worldTexelPx,
    creatureTexelPx,
    offsetPx:creatureTexelPx-worldTexelPx,
    scaleFactor:creatureTexelPx/worldTexelPx,
    minTexelPx:1,
    maxTexelPx,
    scope:creatureScaleScope,
  };
}
export const renderPresets = [0, 100, 75, 50] as const;
export type RenderPreset = typeof renderPresets[number];
const renderKey = "botrun.render3d.v1";
const defaultRenderPreset: RenderPreset =
  renderPresets.find(p => p === (appDefaults as { renderPreset?: number }).renderPreset) ?? 50;
let renderPreset: RenderPreset = defaultRenderPreset;
try {
  const raw = localStorage.getItem(renderKey);
  if (raw !== null && raw !== "") {
    const saved = Number(raw);
    const matched = renderPresets.find(p => p === saved);
    if (matched !== undefined) renderPreset = matched;
  }
} catch { /* Private browsing may disable storage. */ }
export function getRenderPreset(): RenderPreset { return renderPreset; }
let renderPercent = 100;
export function setRenderPreset(preset: RenderPreset){
  if(!maxResOverride || isEditorMode || !renderPresets.includes(preset)) return;
  renderPreset=preset;
  try {localStorage.setItem(renderKey,String(preset));} catch { /* Session only. */ }
  resize();
}
export function getResolutionInfo(){
  const artWidth=Math.round(camera.orthoRight!*2);
  const artHeight=Math.round(camera.orthoTop!*2);
  return {
    scale:devicePixelsPerUnit,
    renderPreset:maxResOverride?renderPreset:null,
    renderPercent,
    pixelsPerUnit,
    artWidth,
    artHeight,
    renderWidth:engine.getRenderWidth(),
    renderHeight:engine.getRenderHeight(),
    steps:scaleSteps,
    stepIndex:maxResOverride?scaleSteps.length-1:Math.max(0,scaleIndex),
    minDevScale:minDevScaleNow,
    maxDevScale:maxDevScaleNow,
  };
}
export function stepResolution(){
  if(maxResOverride){
    setRenderPreset(renderPresets[(renderPresets.indexOf(renderPreset)+1)%renderPresets.length]);
    return getResolutionInfo();
  }
  devCustomScale=null;
  if(scaleSteps.length>1){
    userPickedScale=true;
    scaleIndex=(scaleIndex+1)%scaleSteps.length;
    resize();
  }
  return getResolutionInfo();
}
export function stepDevZoom(delta:-1|0|1){
  if(delta===0){
    devCustomScale=null;
    userPickedScale=false;
    scaleIndex=-1;
  }else{
    const base=devCustomScale??devicePixelsPerUnit;
    devCustomScale=Math.max(minDevScaleNow,Math.min(maxDevScaleNow,base+delta));
    userPickedScale=true;
  }
  resize();
  return getResolutionInfo();
}
export function stepCreatureScale(delta:-1|0|1){
  if(delta===0){
    creaturePxOffset=0;
  }else{
    const cur=getCreatureScaleInfo();
    const nextPx=Math.max(cur.minTexelPx,Math.min(cur.maxTexelPx,cur.creatureTexelPx+delta));
    creaturePxOffset=nextPx-cur.worldTexelPx;
  }
  resize();
  return getCreatureScaleInfo();
}
export function toggleCreatureScaleScope(){
  creatureScaleScope=creatureScaleScope==="all"?"mobs":"all";
  return getCreatureScaleInfo();
}
let sunReady=false;
let maxResOverride=false;
/** Keep 3D world framing independent of render quality and Classic zoom. */
export function setMaxResOverride(on:boolean){
  if(maxResOverride===on)return;
  maxResOverride=on;
  resize();
}
export function resize(){
  const ratio=window.devicePixelRatio || 1;
  const bounds=canvas.parentElement!.getBoundingClientRect();
  const physW=Math.max(1,Math.round(bounds.width*ratio));
  const physH=Math.max(1,Math.round(bounds.height*ratio));
  minDevScaleNow=Math.max(1,Math.ceil(physW/activeChunkWidth));
  maxDevScaleNow=Math.max(minDevScaleNow,Math.min(16,Math.floor(physH/96)));
  const nextSteps=buildScaleSteps(physW,physH);
  const stepsChanged=nextSteps.length!==scaleSteps.length || nextSteps[0]!==scaleSteps[0] || nextSteps[nextSteps.length-1]!==scaleSteps[scaleSteps.length-1];
  if(stepsChanged || scaleIndex<0){
    const prevScale=scaleSteps[scaleIndex]??devicePixelsPerUnit;
    scaleSteps=nextSteps;
    if(scaleIndex<0 || !userPickedScale){
      // Default to the integer scale closest to 360x675.
      scaleIndex=defaultScaleIndex(nextSteps,physW,physH);
    }else{
      const exact=nextSteps.indexOf(prevScale);
      scaleIndex=exact>=0?exact:Math.min(scaleIndex,nextSteps.length-1);
    }
  }
  let scale=scaleSteps[Math.max(0,Math.min(scaleIndex,scaleSteps.length-1))];
  if(devCustomScale!==null){
    devCustomScale=Math.max(minDevScaleNow,Math.min(maxDevScaleNow,devCustomScale));
    scale=devCustomScale;
    const exact=scaleSteps.indexOf(scale);
    if(exact>=0)scaleIndex=exact;
  }
  if(maxResOverride){
    // Both 3D cameras use the widest integer art view.
    scale=scaleSteps[scaleSteps.length-1];
  }
  devicePixelsPerUnit=scale;
  const effOffset=isEditorMode?0:creaturePxOffset;
  const maxCpx=Math.max(24,scale*4);
  const creaturePx=Math.max(1,Math.min(maxCpx,scale+effOffset));
  if(!isEditorMode)creaturePxOffset=creaturePx-scale;

  // Render WebGL at native 1:1 art pixels when creature scale matches world scale (zero fillrate overhead);
  // when Dev creature scaling selects a distinct integer physical-px-per-texel K != M, render at physical resolution
  // so ground stays M×M and creatures render at exact K×K physical pixels per texel with zero pixel jumble.
  let nextPpu=1;
  let magnification=scale;
  if(creaturePx!==scale && scale>1){
    const maxBuf=Math.min(4096,engine.getCaps().maxTextureSize||4096);
    if(physW<=maxBuf && physH<=maxBuf){
      nextPpu=scale;
      magnification=1;
    }else{
      const g=gcdInt(scale,creaturePx);
      if(Math.ceil(physW/g)<=maxBuf && Math.ceil(physH/g)<=maxBuf){
        nextPpu=scale/g;
        magnification=g;
      }
    }
  }
  if(maxResOverride){
    // 3D has no sub-pixel CSS pan. Scale only the drawing buffer, never the
    // camera extents used by gameplay, labels and culling. Zero means Auto.
    const limit=Math.min(4096,engine.getCaps().maxTextureSize,engine.getCaps().maxRenderTextureSize);
    const fraction=Math.min(renderPreset ? renderPreset/100 : 1/magnification,limit/Math.max(physW,physH));
    const width=Math.max(1,Math.round(physW*fraction));
    const height=Math.max(1,Math.round(physH*fraction));
    pixelsPerUnit=scale*fraction;
    renderPercent=Math.round(100*fraction);
    canvas.style.width=canvas.style.height="100%";
    canvas.style.left=canvas.style.top="0px";
    canvas.style.transform="";
    engine.setHardwareScalingLevel(1/(ratio*fraction));
    engine.setSize(width,height);
    camera.orthoTop=physH/(2*scale); camera.orthoBottom=-camera.orthoTop;
    camera.orthoRight=physW/(2*scale); camera.orthoLeft=-camera.orthoRight;
    syncSunFrustum();
    return;
  }
  pixelsPerUnit=nextPpu;
  renderPercent=Math.round(100/magnification);
  const border=magnification>1?1:0;
  const width=Math.max(1,Math.floor(bounds.width*ratio/magnification))+2*border;
  const height=Math.max(1,Math.floor(bounds.height*ratio/magnification))+2*border;
  // An odd window size or fractional zoom must not stretch the last pixel row.
  canvas.style.width=width*magnification/ratio+"px";
  canvas.style.height=height*magnification/ratio+"px";
  canvas.style.left=((Math.ceil(bounds.left*ratio)-border*magnification)/ratio-bounds.left)+"px";
  canvas.style.top=((Math.ceil(bounds.top*ratio)-border*magnification)/ratio-bounds.top)+"px";
  canvas.style.transform="";
  engine.setHardwareScalingLevel(magnification/ratio);
  engine.setSize(width,height);
  camera.orthoTop=engine.getRenderHeight()/(2*pixelsPerUnit); camera.orthoBottom=-camera.orthoTop;
  camera.orthoRight=engine.getRenderWidth()/(2*pixelsPerUnit); camera.orthoLeft=-camera.orthoRight;
  syncSunFrustum();
}
function syncSunFrustum(){
  if(!sunReady)return;
  // Cover 100% of the visible ground rectangle + outer shadow margin from ANY 360° orbiting sun angle so shadows never pop on screen.
  const viewW=camera.orthoRight!*2;
  const viewGroundH=(camera.orthoTop!*2)/slope;
  sun.shadowFrustumSize=Math.max(1024,Math.ceil(Math.hypot(viewW,viewGroundH)+200));
}
resize();window.addEventListener("resize",resize);
desktopPointer.addEventListener("change",resize);
export function followCamera(x:number,z:number,focusX=x,focusZ=z,runVelocityX=0,runVelocityZ=0){
  const left=x-camera.orthoRight!,bottom=z*slope-camera.orthoTop!;
  const snappedX=Math.round(left*pixelsPerUnit)/pixelsPerUnit;
  const snappedY=Math.round(bottom*pixelsPerUnit)/pixelsPerUnit;
  camera.position.set(snappedX+camera.orthoRight!,800,(snappedY+camera.orthoTop!)/slope-800);
  if(devPersp.enabled){
    applyDevPersp(focusX,focusZ,runVelocityX,runVelocityZ*slope);
    if(canvas.style.transform)canvas.style.transform="";
    return;
  }
  if(devicePixelsPerUnit>pixelsPerUnit){
    // Present the residual pan in physical display pixels on both phone and desktop while the scene stays texel-aligned.
    const dx=Math.round((snappedX-left)*devicePixelsPerUnit)/devicePixelRatio;
    const dy=Math.round((bottom-snappedY)*devicePixelsPerUnit)/devicePixelRatio;
    canvas.style.transform=`translate3d(${dx}px,${dy}px,0)`;
  }else if(canvas.style.transform){
    canvas.style.transform="";
  }
}
// ── Player perspective camera experiment (third-person "HD-2D" fork test) ──
// Gameplay keeps the 45° ortho camera transform (camera.position / orthoTop stay valid for every system);
// only the GPU projection is swapped for a low perspective view in true 1:1 art-px proportions
// (world Y and Z are stretched by 1/slope for the ortho view, so the art-space scale undoes that).
export interface DevPerspSettings{
  enabled:boolean;fogBlack:boolean;followRoad:boolean;backdrop:boolean;
  pitchDeg:number;fovDeg:number;distance:number;height:number;lookAhead:number;fogStart:number;fogEnd:number;renderDist:number;
  smooth:number;
  turnDeg:number;orbitPercent:number;sideOffsetPercent:number;turnSpeedPercent:number;
}
export const devPersp:DevPerspSettings={
  enabled:false,fogBlack:true,followRoad:false,backdrop:true,
  pitchDeg:14,fovDeg:55,distance:230,height:40,lookAhead:70,fogStart:500,fogEnd:1600,renderDist:1800,
  smooth:35,
  turnDeg:20,orbitPercent:10,sideOffsetPercent:17,turnSpeedPercent:100,
};
const perspProj=Matrix.Identity();
const perspA=new Matrix(),perspB=new Matrix(),perspView=new Matrix(),perspLens=new Matrix();
const perspArtVP=new Matrix(); // art-space view · lens (for projecting art-px points)
const perspArtScale=Matrix.Scaling(1,slope,slope);
const perspEye=new V(),perspTarget=new V(),perspUp=new V(0,1,0),perspFwd=new V(0,0,1);
let perspFrozen=false;
let perspHalfTanX=1.8;
function effective3dDrawDist():number{
  const p=devPersp;
  if(!p.backdrop)return Math.min(p.renderDist,Math.max(420,p.fogEnd+240));
  return p.renderDist;
}
let perspSavedClear:[number,number,number,number]|null=null;
// Smoothed camera follow state (art space).
let camSmX=0,camSmZ=0,camSmYaw=0,camLastT=0,camHasState=false;
let runLead=0, runLeadVelocity=0, leadTarget=0, followLagCorrection=0;
let devBackdrop:DevBackdrop|null=null;
/** Set by the scenery system: re-mounts props so 3D-only size multipliers apply/revert. */
let sceneryRescaleHook:(()=>void)|null=null;
/** 3D camera mode: grass slightly smaller, trees slightly bigger (1 in classic mode). */
function propScale3d(scaleKind:"tree"|"grass"|"other"){
  if(!devPersp.enabled)return 1;
  return scaleKind==="tree"?1.25:scaleKind==="grass"?0.75:1;
}
export function setDevPerspEnabled(on:boolean){
  const was=devPersp.enabled;
  devPersp.enabled=on;
  if(was!==on)sceneryRescaleHook?.();
  if(on||!perspFrozen)return;
  camera.unfreezeProjectionMatrix();
  camera.getProjectionMatrix(true);
  perspFrozen=false;
  camHasState=false;
  if(perspSavedClear)scene.clearColor.set(...perspSavedClear);
  worldFogState.perspStrength=0;
  devBackdrop?.setEnabled(false);
  sun.shadowMaxZ=2200;
  syncSunFrustum();
}
/** Road heading (radians, art space: +x right, +z north) just ahead of the given art row position. */
function roadYawAt(artZ:number){
  const row=zOriginRow-artZ;
  const ahead=90,span=140;
  const x0=road(row-ahead),x1=road(row-ahead-span);
  if(!Number.isFinite(x0)||!Number.isFinite(x1))return 0;
  return Math.max(-0.7,Math.min(0.7,Math.atan2(x1-x0,span)));
}
function updateRunLead(vx:number,vz:number,heading:number,dt:number){
  const sideways=vx*Math.cos(heading)-vz*Math.sin(heading);
  const lateralFraction=sideways/Math.max(32,Math.hypot(vx,vz));
  const strength=Math.max(0,(Math.abs(lateralFraction)-0.12)/0.88);
  // Carry the current target through reversals. Even a brief tap only changes it gradually.
  const desired=Math.sign(sideways)*strength;
  const speed=devPersp.turnSpeedPercent/100;
  leadTarget+=(desired-leadTarget)*(1-Math.exp(-4*speed*dt));
  // Keep turn velocity continuous as the target moves.
  const rate=4.5*speed;
  const offset=runLead-leadTarget;
  const slopeTerm=runLeadVelocity+rate*offset;
  const decay=Math.exp(-rate*dt);
  runLead=leadTarget+(offset+slopeTerm*dt)*decay;
  runLeadVelocity=(runLeadVelocity-rate*slopeTerm*dt)*decay;
}
function applyDevPersp(fx:number,fz:number,vx:number,vz:number){
  if(!perspFrozen){
    const c=scene.clearColor;perspSavedClear=[c.r,c.g,c.b,c.a];
    camera.freezeProjectionMatrix(perspProj);
    perspFrozen=true;
  }
  const p=devPersp;
  const now=performance.now()/1000;
  const dt=camHasState?Math.min(.1,Math.max(0,now-camLastT)):0;
  camLastT=now;
  // Smoothed follow of the hero and (optionally) the road heading; snaps on teleports.
  const hx=fx,hz=fz*slope;
  const wantYaw=p.followRoad?roadYawAt(hz):0;
  if(!camHasState||Math.hypot(hx-camSmX,hz-camSmZ)>420){
    camSmX=hx;camSmZ=hz;camSmYaw=wantYaw;camHasState=true;
    runLead=0;runLeadVelocity=0;leadTarget=0;followLagCorrection=0;
  }else updateRunLead(vx,vz,wantYaw,dt);
  const rate=30+(2.2-30)*Math.min(1,Math.max(0,p.smooth/100));
  const a=dt>0?1-Math.exp(-dt*rate):1;
  const lateralA=dt>0?1-Math.exp(-dt*Math.min(rate,4.5)):a;
  const yawA=dt>0?1-Math.exp(-dt*Math.min(rate,6)):1;
  camSmYaw+=(wantYaw-camSmYaw)*yawA;
  const sy=Math.sin(camSmYaw),cy=Math.cos(camSmYaw);
  const dx=hx-camSmX,dz=hz-camSmZ;
  const sideStep=(dx*cy-dz*sy)*lateralA;
  const forwardStep=(dx*sy+dz*cy)*a;
  camSmX+=sideStep*cy+forwardStep*sy;
  camSmZ+=forwardStep*cy-sideStep*sy;
  // Limit the orbit of the pitched camera so scenery stays steady on quick reversals.
  const turn=runLead*p.turnDeg*Math.PI/180;
  const orbit=turn*p.orbitPercent/100;
  const rigYaw=camSmYaw+orbit;
  const viewSin=Math.sin(rigYaw),viewCos=Math.cos(rigYaw);
  const pitch=p.pitchDeg*Math.PI/180;
  const lensAngle=turn-orbit;
  const viewYaw=rigYaw+lensAngle;
  const lensOffset=Math.cos(pitch)*Math.tan(lensAngle);
  const aspect=engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
  const fov=p.fovDeg*Math.PI/180;
  // Frame the actual Bot even when the preset's follow pivot lags behind a fast run.
  const lagX=hx-camSmX,lagZ=hz-camSmZ;
  const forwardOffset=lagX*viewSin+lagZ*viewCos-p.lookAhead;
  const heroDepth=Math.max(0,p.distance+forwardOffset*Math.cos(pitch)+p.height*Math.sin(pitch));
  const lateralLag=lagX*viewCos-lagZ*viewSin;
  // Follow lateral motion continuously, including while the look direction passes through centre.
  followLagCorrection+=(lateralLag-followLagCorrection)*(1-Math.exp(-5.2*dt));
  const halfWidthAtUnitDepth=Math.tan(fov/2)*aspect;
  perspHalfTanX=halfWidthAtUnitDepth+Math.abs(lensOffset)+0.18;
  // Convert the chosen offset from screen-width percent to a fraction of the half-frustum.
  const sideShift=heroDepth*(halfWidthAtUnitDepth*runLead*p.sideOffsetPercent/50-lensOffset)+followLagCorrection;
  perspFwd.set(Math.sin(viewYaw),0,Math.cos(viewYaw));
  perspTarget.set(camSmX+viewSin*p.lookAhead+viewCos*sideShift,p.height,camSmZ+viewCos*p.lookAhead-viewSin*sideShift);
  const back=p.distance*Math.cos(pitch);
  perspEye.set(perspTarget.x-viewSin*back,p.height+p.distance*Math.sin(pitch),perspTarget.z-viewCos*back);
  Matrix.LookAtLHToRef(perspEye,perspTarget,perspUp,perspView);
  const far=Math.max(2000,Math.max(p.fogEnd,effective3dDrawDist())*1.3+p.distance);
  const reverse=engine.useReverseDepthBuffer;
  Matrix.PerspectiveFovLHToRef(fov,aspect,reverse?far:2,reverse?2:far,perspLens,true,engine.isNDCHalfZRange,0,reverse);
  // Move the centre ray horizontally for the rest of the turn, including picking and HUD projection.
  perspLens.addAtIndex(8,-lensOffset/halfWidthAtUnitDepth);
  perspView.multiplyToRef(perspLens,perspArtVP);
  // proj' = inverse(orthoView) · artScale · perspView · perspLens, so orthoView · proj' renders the perspective shot.
  camera.getViewMatrix(true).invertToRef(perspA);
  perspA.multiplyToRef(perspArtScale,perspB);
  perspB.multiplyToRef(perspView,perspA);
  perspA.multiplyToRef(perspLens,perspB);
  perspProj.copyFrom(perspB);
  // Distance haze (black by default, or sky-coloured) that also hides the end of the 3-chunk ring.
  const k=Math.max(.12,Math.min(1.1,(sun.intensity+sky.intensity)/1.02));
  const sr=.62*k,sg=.75*k,sb=.88*k;
  scene.clearColor.set(p.fogBlack?0:sr,p.fogBlack?0:sg,p.fogBlack?0:sb,1);
  const f=worldFogState;
  f.perspX=perspEye.x;f.perspY=perspEye.y/slope;f.perspZ=perspEye.z/slope;
  f.perspStart=p.fogStart;f.perspEnd=Math.max(p.fogStart+1,p.fogEnd);f.perspStrength=1;
  if(p.fogBlack){f.skyR=0;f.skyG=0;f.skyB=0;}else{f.skyR=sr;f.skyG=sg;f.skyB=sb;}
  // Horizon backdrop silhouettes.
  if(!devBackdrop)devBackdrop=createDevBackdrop(scene);
  if(p.backdrop)devBackdrop.update(p.pitchDeg,p.fovDeg,aspect,viewYaw*180/Math.PI,camSmX+viewCos*sideShift);
  else devBackdrop.setEnabled(false);
  // Wider sun-shadow coverage reaching ahead of the hero.
  sun.shadowFrustumSize=Math.max(1024,Math.min(2600,Math.ceil(Math.min(p.renderDist,p.fogEnd)*1.05+420)));
  sun.shadowMaxZ=3400;
}
export function isDevPerspActive(){return devPersp.enabled&&perspFrozen;}
export function cameraGroundHeading(){return isDevPerspActive()?Math.atan2(perspFwd.x,perspFwd.z):0;}
/** Dev 3D camera: project an art-space point (x, height, art rows) to NDC; null if behind the camera. */
function projectArtNdc(ax:number,ay:number,az:number):{x:number;y:number;w:number}|null{
  const m=perspArtVP.m;
  const w=ax*m[3]+ay*m[7]+az*m[11]+m[15];
  if(w<=1e-4)return null;
  return {x:(ax*m[0]+ay*m[4]+az*m[8]+m[12])/w,y:(ax*m[1]+ay*m[5]+az*m[9]+m[13])/w,w};
}
/** Dev 3D camera: project a ground point lifted `artLift` art px (upright-card height) into viewport CSS px; null if off-screen/behind. */
export function projectArtPointToViewport(wx:number,artLift:number,wz:number,vpW:number,vpH:number):{x:number;y:number}|null{
  const n=projectArtNdc(wx,artLift,wz*slope);
  if(!n||n.x<-1.2||n.x>1.2||n.y<-1.2||n.y>1.2)return null;
  return {x:(n.x*.5+.5)*vpW,y:(.5-n.y*.5)*vpH};
}
/**
 * Dev 3D camera: scale factor that keeps world-space overhead labels (HP bars, name tags) at their normal
 * ortho on-screen size regardless of distance. Returns 1 when the 3D camera is off. `wy` is world Y.
 */
export function labelScaleAt(wx:number,wy:number,wz:number):number{
  if(!devPersp.enabled||!perspFrozen)return 1;
  const dx=wx-perspEye.x,dy=wy*slope-perspEye.y,dz=wz*slope-perspEye.z;
  const fx=perspTarget.x-perspEye.x,fy=perspTarget.y-perspEye.y,fz=perspTarget.z-perspEye.z;
  const depth=(dx*fx+dy*fy+dz*fz)/Math.max(1e-3,Math.hypot(fx,fy,fz));
  const k=(depth*Math.tan(devPersp.fovDeg*Math.PI/360))/Math.max(1,camera.orthoTop!);
  return Math.max(.12,Math.min(4,k));
}
/** Dev 3D camera: actor visibility/simulation half-range in art-px rows (normal ortho view range when off). */
export function actorViewTop():number{
  const top=camera.orthoTop??340;
  return devPersp.enabled?Math.max(top,effective3dDrawDist()):top;
}
const SHADOW_MAP_SIZE=2048;
export const sun=new DirectionalLight("Daylight",new V(.36,-1,-.33),scene);
sun.intensity=.58;sun.shadowFrustumSize=1120;sun.shadowMinZ=200;sun.shadowMaxZ=2200;
sunReady=true;
syncSunFrustum();
export const sky=new HemisphericLight("Sky",V.Up(),scene);sky.intensity=.44;
sky.groundColor=new Color3(.68,.68,.70);
const shadows=new ShadowGenerator(SHADOW_MAP_SIZE,sun);
// Crisp 1-tap high-res pixel-art shadows rendered strictly onto flat ground (zero self-shadowing on sprites, zero PCF blur).
shadows.usePercentageCloserFiltering=false;
export const sunShadows=shadows;
// Anchor the shadow texel grid in light space as its coverage follows the player so shadow edges never crawl or flicker.
const lightForward=sun.direction.normalizeToNew();
const lightRight=V.Cross(V.Up(),lightForward).normalize();
const lightUp=V.Cross(lightForward,lightRight);
const worldUp=V.Up();
export function setSunDirection(dx:number,dy:number,dz:number){
  sun.direction.set(dx,dy,dz);
  lightForward.set(dx,dy,dz).normalize();
  V.CrossToRef(worldUp,lightForward,lightRight);
  lightRight.normalize();
  V.CrossToRef(lightForward,lightRight,lightUp);
}
export function trackSun(x:number,z:number){
  if(devPersp.enabled&&perspFrozen){
    // Dev 3D camera: centre the shadow map ahead of the hero along the camera heading.
    const ahead=sun.shadowFrustumSize*.32;
    x+=perspFwd.x*ahead;z+=(perspFwd.z*ahead)/slope;
  }
  const texel=sun.shadowFrustumSize/SHADOW_MAP_SIZE;
  const u=Math.round((lightRight.x*x+lightRight.z*z)/texel)*texel;
  const v=Math.round((lightUp.x*x+lightUp.z*z)/texel)*texel;
  const d=lightForward.x*x+lightForward.z*z-1150;
  sun.position.set(lightRight.x*u+lightUp.x*v+lightForward.x*d,
    lightRight.y*u+lightUp.y*v+lightForward.y*d,
    lightRight.z*u+lightUp.z*v+lightForward.z*d);
}
// Tiny positive bias is acne-free and grounded because only flat ground receives shadows (never self-casting).
shadows.bias=.0002;shadows.normalBias=0;shadows.setDarkness(.24);
const textures=new Map<string,Texture>();
export function texture(url:string){
  if(!textures.has(url))textures.set(url,new Texture(url,scene,true,true,Texture.NEAREST_SAMPLINGMODE));
  return textures.get(url)!;
}
export function spriteMaterial(id:string,url:string,withFog=true){
  const m=new StandardMaterial(id,scene);
  m.diffuseTexture=texture(url);m.diffuseTexture.hasAlpha=true;
  m.alphaCutOff=.45;
  m.specularColor=Color3.Black();m.backFaceCulling=false;m.twoSidedLighting=true;
  if(withFog)attachWorldFog(m);
  return m;
}
export function upright(id:string,size:number,foot:number,mat:StandardMaterial,height=size){
  const m=MeshBuilder.CreatePlane(id,{width:size,height},scene);
  m.bakeTransformIntoVertices(Matrix.Translation(0,foot,0));
  // Upward normals (0, 1, 0) keep painted sprites evenly lit across the 360° sun/moon orbit and around campfires.
  // Only the flat ground receives shadows (receiveShadows = false on all upright cards) to eliminate self-shadowing & flicker.
  const nrm=m.getVerticesData(VertexBuffer.NormalKind)!;
  for(let i=0;i<nrm.length;i+=3){nrm[i]=0;nrm[i+1]=1;nrm[i+2]=0;}
  m.setVerticesData(VertexBuffer.NormalKind,nrm);
  m.scaling.y=1/slope;m.material=mat;m.isPickable=false;m.receiveShadows=false;
  return m;
}
export function cast(m:Mesh|InstancedMesh){shadows.addShadowCaster(m,false)}
export function uncast(m:Mesh|InstancedMesh){shadows.removeShadowCaster(m,false)}
export const terrain=MeshBuilder.CreateGround("Wildflower Meadow",{width:activeChunkWidth,height:chunkDepth,subdivisions:1},scene);
terrain.position.set(activeCenterX,0,isHavenEditorMode?depth(1600+PLAY_CHUNK_HEIGHT*0.5):chunkDepth/2);
terrain.computeWorldMatrix(true);
terrain.receiveShadows=true;
export const terrains:Mesh[]=[terrain];
if(!isEditorMode){
  for(let c=1;c<MAP_CHUNKS;c++){
    const g=MeshBuilder.CreateGround("Wildflower Road "+c,{width:activeChunkWidth,height:chunkDepth,subdivisions:1},scene);
    g.position.set(activeCenterX,0,chunkDepth/2+c*chunkDepth);
    g.computeWorldMatrix(true);
    g.receiveShadows=true;
    terrains.push(g);
  }
}
export const height=(_x:number,_z:number)=>0;

let groundTileSheet:HTMLImageElement|null=null;
interface GroundRingSlot{
  readonly mesh:Mesh;
  readonly mat:StandardMaterial;
  readonly tex:DynamicTexture;
  readonly ctx:CanvasRenderingContext2D;
  plan:ChunkPlan|null;
  prevShade:number;
  prevBiome:BiomeId|undefined;
  paintNextRow:number;
  painting:boolean;
  placeCursor:number;
  mountingProps:boolean;
}
const groundRingSlots:GroundRingSlot[]=[];
let activeCrossroadChunkIdx=-1;
let activeCrossroadLane:"left"|"main"|"right"="main";

function evalActiveRoadX(row:number):number{
  let nearest:ChunkPlan|null=null;
  let bestDist=Infinity;
  for(let i=0;i<groundRingSlots.length;i++){
    const p=groundRingSlots[i].plan;
    if(!p)continue;
    if(row<=p.southRow&&row>=p.northRow){
      return p.chunkIndex===activeCrossroadChunkIdx?p.evalLaneX(activeCrossroadLane,row):p.evalRoadX(row);
    }
    const d=row>p.southRow?row-p.southRow:p.northRow-row;
    if(d<bestDist){bestDist=d;nearest=p;}
  }
  if(nearest){
    return nearest.chunkIndex===activeCrossroadChunkIdx
      ? nearest.evalLaneX(activeCrossroadLane,row)
      : nearest.evalRoadX(row);
  }
  return activeCenterX;
}

function evalActivePathRadius(row:number):number{
  for(let i=0;i<groundRingSlots.length;i++){
    const p=groundRingSlots[i].plan;
    if(p&&row<=p.southRow&&row>=p.northRow)return p.evalPathRadius(row);
  }
  return 30;
}

interface DockWalkRect{
  readonly chunkId:number;
  readonly x:number;
  readonly row:number;
  readonly halfW:number;
  readonly halfH:number;
}
const activeDockRects:DockWalkRect[]=[];

export function getBiomeAtWorldZ(wz:number):BiomeId{
  const row=rowFromZ(wz);
  for(let i=0;i<groundRingSlots.length;i++){
    const p=groundRingSlots[i].plan;
    if(p&&row<=p.southRow&&row>=p.northRow)return p.biome;
  }
  return groundRingSlots[0]?.plan?.biome??"grasslands";
}

function queryWaterAtRow(wx:number,row:number){
  for(let i=0;i<groundRingSlots.length;i++){
    const p=groundRingSlots[i].plan;
    if(!p)continue;
    if(row<=p.southRow+48&&row>=p.northRow-48){
      if(p.ponds.length===0&&!p.river)return null;
      return evalWaterAt(wx,row,p.ponds,p.river);
    }
  }
  return null;
}

/** True when `(wx, wz)` lies inside deep pond or river water outside walkable bridges, fords & wooden fishing docks. */
export function isWaterBlockedAt(wx:number,wz:number,pad=0):boolean{
  if(isEditorMode)return false;
  const row=rowFromZ(wz);
  for(let i=0;i<activeDockRects.length;i++){
    const d=activeDockRects[i];
    if(Math.abs(wx-d.x)<=d.halfW&&Math.abs(row-d.row)<=d.halfH)return false;
  }
  const w=queryWaterAtRow(wx,row);
  if(!w)return false;
  if(w.crossingKind==="bridge"||w.crossingKind==="ford")return false;
  return w.dWater<-1.5+pad;
}

function findWaterPlanAtRow(row:number):ChunkPlan|null{
  for(let i=0;i<groundRingSlots.length;i++){
    const p=groundRingSlots[i].plan;
    if(!p)continue;
    if(row<=p.southRow+48&&row>=p.northRow-48){
      if(p.ponds.length===0&&!p.river)return null;
      return p;
    }
  }
  return null;
}

/**
 * Smooth shoreline sliding collision for Hero & NPCs:
 * keeps actors gliding cleanly along pond/river banks while crossing bridges, cobble fords & wooden docks unimpeded.
 */
export function resolveWaterWalkable(prevX:number,prevZ:number,nextX:number,nextZ:number):{x:number,z:number}{
  if(isEditorMode||!isWaterBlockedAt(nextX,nextZ))return {x:nextX,z:nextZ};
  // Try axis-separated slides first so diagonal movement follows shorelines smoothly
  if(!isWaterBlockedAt(nextX,prevZ))return {x:nextX,z:prevZ};
  if(!isWaterBlockedAt(prevX,nextZ))return {x:prevX,z:nextZ};
  // If already inside deep water (e.g. unequipped 2★–3★ wings mid-flight), allow stepping toward shallower water / nearest bank.
  const prevRow=rowFromZ(prevZ);
  const nextRow=rowFromZ(nextZ);
  const prevW=queryWaterAtRow(prevX,prevRow);
  const w0=queryWaterAtRow(nextX,nextRow);
  if(prevW&&w0&&prevW.dWater<-1.5&&w0.dWater>prevW.dWater+0.05){
    return {x:nextX,z:nextZ};
  }
  // 2D SDF tangent slide: sample ±5px around next point to compute outward shoreline normal & glide along tangent.
  const wxp=queryWaterAtRow(nextX+5,nextRow);
  const wxm=queryWaterAtRow(nextX-5,nextRow);
  const wyp=queryWaterAtRow(nextX,nextRow+5);
  const wym=queryWaterAtRow(nextX,nextRow-5);
  if(w0&&wxp&&wxm&&wyp&&wym){
    const gx=wxp.dWater-wxm.dWater;
    const gy=wyp.dWater-wym.dWater;
    const gLen=Math.hypot(gx,gy);
    if(gLen>0.01){
      const nx=gx/gLen;
      const ny=gy/gLen;
      const mdx=nextX-prevX;
      const mdy=nextRow-prevRow;
      const moveLen=Math.hypot(mdx,mdy);
      if(moveLen>0.05){
        let tx=-ny;
        let ty=nx;
        const dot=mdx*tx+mdy*ty;
        if(Math.abs(dot)<moveLen*0.08){
          // Break dead-on head-first symmetry toward nearest river crossing or shorter pond arc
          const plan=findWaterPlanAtRow(nextRow);
          let biasSign=1;
          if(plan?.river&&plan.river.crossings.length>0){
            let bestCx=plan.river.crossings[0].x;
            let bestDx=Math.abs(nextX-bestCx);
            for(let c=1;c<plan.river.crossings.length;c++){
              const dcx=Math.abs(nextX-plan.river.crossings[c].x);
              if(dcx<bestDx){bestDx=dcx;bestCx=plan.river.crossings[c].x;}
            }
            const dirToCross=bestCx-nextX;
            if(tx*dirToCross<0)biasSign=-1;
          }else if(plan&&plan.ponds.length>0){
            let nearP=plan.ponds[0];
            let nearD=Math.hypot(nextX-nearP.x,nextRow-nearP.row);
            for(let pi=1;pi<plan.ponds.length;pi++){
              const pd=plan.ponds[pi];
              const dd=Math.hypot(nextX-pd.x,nextRow-pd.row);
              if(dd<nearD){nearD=dd;nearP=pd;}
            }
            const cross=(prevX-nearP.x)*mdy-(prevRow-nearP.row)*mdx;
            if(cross<0)biasSign=-1;
          }
          tx*=biasSign;
          ty*=biasSign;
        }else if(dot<0){
          tx=-tx;
          ty=-ty;
        }
        const stepX=Math.max(24,Math.min(activeChunkWidth-24,prevX+tx*moveLen*0.92+nx*1.4));
        const stepRow=prevRow+ty*moveLen*0.92+ny*1.4;
        const stepZ=depth(stepRow);
        if(!isWaterBlockedAt(stepX,stepZ))return {x:stepX,z:stepZ};
      }
      // Push gently along SDF gradient toward dry land if already inside water
      const push=Math.min(6,Math.max(1.6,-w0.dWater+2.5));
      const outX=Math.max(24,Math.min(activeChunkWidth-24,nextX+nx*push));
      const outRow=nextRow+ny*push;
      const outZ=depth(outRow);
      if(!isWaterBlockedAt(outX,outZ))return {x:outX,z:outZ};
      const outW=queryWaterAtRow(outX,outRow);
      if(prevW&&prevW.dWater<-1.5&&outW&&outW.dWater>prevW.dWater+0.05){
        return {x:outX,z:outZ};
      }
    }
  }
  return {x:prevX,z:prevZ};
}

/**
 * Water-aware lookahead waypoint router: when a straight line from `(fromX, fromZ)` to `(toX, toZ)`
 * crosses a pond or river, returns the next dry perimeter waypoint around the pond or through the nearest bridge/ford.
 */
export function steerWaypointAroundWater(
  fromX:number,
  fromZ:number,
  toX:number,
  toZ:number
):{x:number,z:number}{
  if(isEditorMode)return {x:toX,z:toZ};
  const dTotal=Math.hypot(toX-fromX,(toZ-fromZ)*Math.SQRT1_2);
  if(dTotal<18)return {x:toX,z:toZ};

  let hitX=0;
  let hitZ=0;
  let hitFound=false;
  const SAMPLES=7;
  for(let i=1;i<=SAMPLES;i++){
    const u=i/(SAMPLES+1);
    const sx=fromX+(toX-fromX)*u;
    const sz=fromZ+(toZ-fromZ)*u;
    if(isWaterBlockedAt(sx,sz,1.5)){
      hitX=sx;
      hitZ=sz;
      hitFound=true;
      break;
    }
  }
  if(!hitFound)return {x:toX,z:toZ};

  const hitRow=rowFromZ(hitZ);
  const fromRow=rowFromZ(fromZ);
  const toRow=rowFromZ(toZ);
  const plan=findWaterPlanAtRow(hitRow);
  if(!plan)return {x:toX,z:toZ};

  const wHit=evalWaterAt(hitX,hitRow,plan.ponds,plan.river);
  // 1) River obstacle: steer toward the nearest bridge or cobble ford crossing.
  if(wHit.isRiver&&plan.river&&plan.river.crossings.length>0){
    let bestCr=plan.river.crossings[0];
    let bestScore=Infinity;
    for(let i=0;i<plan.river.crossings.length;i++){
      const cr=plan.river.crossings[i];
      const sc=Math.abs(fromX-cr.x)+Math.abs(toX-cr.x)*0.65;
      if(sc<bestScore){bestScore=sc;bestCr=cr;}
    }
    const crossDistX=Math.abs(fromX-bestCr.x);
    if(crossDistX>bestCr.halfWidth*0.7){
      const sideSign=fromRow>=bestCr.row?1:-1;
      const bankRow=bestCr.row+sideSign*(plan.river.halfWidth+22);
      return {
        x:Math.max(28,Math.min(activeChunkWidth-28,bestCr.x)),
        z:depth(bankRow),
      };
    }
    return {
      x:Math.max(28,Math.min(activeChunkWidth-28,bestCr.x)),
      z:depth(bestCr.row+(toRow<bestCr.row?-plan.river.halfWidth-18:plan.river.halfWidth+18)),
    };
  }

  // 2) Pond obstacle: walk the shorter angular arc around the pond's dry perimeter ellipse.
  if(plan.ponds.length>0){
    let nearP=plan.ponds[0];
    let nearDist=Infinity;
    for(let i=0;i<plan.ponds.length;i++){
      const pd=plan.ponds[i];
      const d=Math.hypot((hitX-pd.x)/Math.max(1,pd.rx),(hitRow-pd.row)/Math.max(1,pd.ry));
      if(d<nearDist){nearDist=d;nearP=pd;}
    }
    const rx=nearP.rx*1.16+22;
    const ry=nearP.ry*1.16+20;
    const aFrom=Math.atan2((fromRow-nearP.row)/ry,(fromX-nearP.x)/rx);
    const aTo=Math.atan2((toRow-nearP.row)/ry,(toX-nearP.x)/rx);
    let diff=aTo-aFrom;
    while(diff>Math.PI)diff-=Math.PI*2;
    while(diff<-Math.PI)diff+=Math.PI*2;
    const dir=diff>=0?1:-1;
    const stepAng=dir*Math.min(Math.abs(diff),0.68);
    // Test chosen shorter arc; if blocked by map edge or tributary, try the opposite arc
    for(let attempt=0;attempt<2;attempt++){
      const ang=aFrom+(attempt===0?stepAng:-stepAng);
      const wx=Math.max(26,Math.min(activeChunkWidth-26,nearP.x+Math.cos(ang)*rx));
      const wRow=nearP.row+Math.sin(ang)*ry;
      const wz=depth(wRow);
      if(!isWaterBlockedAt(wx,wz,2)){
        return {x:wx,z:wz};
      }
    }
  }
  return {x:toX,z:toZ};
}

export function setActiveCrossroadLaneForRoad(chunkIndex:number,lane:"left"|"main"|"right"){
  activeCrossroadChunkIdx=chunkIndex;
  activeCrossroadLane=lane;
}

async function canvasToGpuTexture(name:string,surface:HTMLCanvasElement,hasAlpha:boolean):Promise<Texture>{
  const blob=await new Promise<Blob|null>(r=>surface.toBlob(r,"image/png"));
  if(blob){
    const url=URL.createObjectURL(blob);
    const t=new Texture(url,scene,true,true,Texture.NEAREST_SAMPLINGMODE);
    t.name=name;t.hasAlpha=hasAlpha;t.anisotropicFilteringLevel=1;
    t.wrapU=Texture.CLAMP_ADDRESSMODE;t.wrapV=Texture.CLAMP_ADDRESSMODE;
    textures.set(name,t);
    return t;
  }
  const dt=new DynamicTexture(name,surface,scene,false,Texture.NEAREST_SAMPLINGMODE);
  dt.hasAlpha=hasAlpha;dt.anisotropicFilteringLevel=1;
  dt.wrapU=Texture.CLAMP_ADDRESSMODE;dt.wrapV=Texture.CLAMP_ADDRESSMODE;
  dt.update();
  return dt;
}
export async function setupWorld(onProgress?:(pct:number,label:string)=>void){
  onProgress?.(0.08,"Loading biome ground tiles…");
  const loadOptImg=(src:string)=>new Promise<HTMLImageElement|null>(resolve=>{
    const im=new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>resolve(null);
    im.src=src;
  });
  const sheet=new Image();sheet.src="meadow/woodland/21940b27-4343-4eb1-b799-9497cd5b72a1.png";await sheet.decode();
  groundTileSheet=sheet;
  const [desertGround,desertRoad,snowGround,snowRoad,undeadGround]=await Promise.all([
    loadOptImg("meadow/woodland/tile-desert-sand.png"),
    loadOptImg("meadow/woodland/tile-desert-road.png"),
    loadOptImg("meadow/woodland/tile-snow-ground.png"),
    loadOptImg("meadow/woodland/tile-snow-road.png"),
    loadOptImg("meadow/woodland/tile-undead-soil.png"),
  ]);
  registerBiomeGroundTiles({desertGround,desertRoad,snowGround,snowRoad,undeadGround,baseSheet:sheet});
  const waterFiles=(fam:string)=>["a","b","c"].map(v=>`meadow/woodland/tileset-water-${fam}-${v}.png`);
  const [wtTemp,wtDes,wtSnow,wtUnd]=await Promise.all([
    Promise.all(waterFiles("temperate").map(loadOptImg)),
    Promise.all(waterFiles("desert").map(loadOptImg)),
    Promise.all(waterFiles("snow").map(loadOptImg)),
    Promise.all(waterFiles("undead").map(loadOptImg)),
  ]);
  registerWaterGroundTiles({temperate:wtTemp,desert:wtDes,snow:wtSnow,undead:wtUnd});
  if(isHavenEditorMode){
    const dt=new DynamicTexture(
      "HavenEditorGround",
      {width:PLAY_CHUNK_WIDTH,height:PLAY_CHUNK_HEIGHT},
      scene,
      false,
      Texture.NEAREST_SAMPLINGMODE
    );
    dt.hasAlpha=false;
    dt.anisotropicFilteringLevel=1;
    dt.wrapU=Texture.CLAMP_ADDRESSMODE;
    dt.wrapV=Texture.CLAMP_ADDRESSMODE;
    const hCtx=dt.getContext() as unknown as CanvasRenderingContext2D;
    hCtx.imageSmoothingEnabled=false;
    const evalHavenRoadX=()=>PLAY_ROAD_CENTER_X;
    const makeHavenPathRad=(deadEndOrigin:boolean)=>(row:number)=>{
      if(deadEndOrigin&&row>=3394)return 0;
      const clamped=31;
      if(deadEndOrigin&&row>3326){
        const t=Math.max(0,Math.min(1,(3394-row)/68));
        return Math.round(clamped*(t*t*(3-2*t)));
      }
      return clamped;
    };
    editable.repaintHavenGround=(dirtMasks,deadEndOrigin,minRow,maxRow)=>{
      if(!groundTileSheet)return;
      const evalPathRadius=makeHavenPathRad(deadEndOrigin);
      const y0=minRow!==undefined?Math.max(0,Math.floor(minRow-1600)):0;
      const y1=maxRow!==undefined?Math.min(PLAY_CHUNK_HEIGHT,Math.ceil(maxRow-1600)):PLAY_CHUNK_HEIGHT;
      if(y1<=y0)return;
      paintChunkSlice(
        hCtx,
        groundTileSheet,
        {
          width:PLAY_CHUNK_WIDTH,
          northRow:1600,
          height:PLAY_CHUNK_HEIGHT,
          forestShade:0.02,
          prevForestShade:0,
          biome:"grasslands",
          prevBiome:"grasslands",
          dirtMasks,
          evalRoadX:evalHavenRoadX,
          evalPathRadius,
          evalForkXs:row=>(deadEndOrigin&&evalPathRadius(row)<=1?[]:[PLAY_ROAD_CENTER_X]),
        },
        y0,
        y1
      );
      dt.update(true);
    };
    onProgress?.(0.18,"Painting Starter Haven ground…");
    await new Promise(r=>requestAnimationFrame(r));
    editable.repaintHavenGround([],true);
    const ground=new StandardMaterial("Haven Editor Terrain",scene);
    ground.diffuseTexture=dt;
    ground.specularColor=Color3.Black();
    attachWorldFog(ground);
    terrain.material=ground;
  }else if(isEditorMode){
    const surface=document.createElement("canvas");surface.width=640;surface.height=CHUNK_HEIGHT;
    const sCtx=surface.getContext("2d")!;
    onProgress?.(0.18,"Painting editor region…");
    await new Promise(r=>requestAnimationFrame(r));
    sCtx.clearRect(0,0,640,CHUNK_HEIGHT);
    paint(sCtx,sheet,0,0);
    const ground=new StandardMaterial("Painted terrain 0",scene);
    const tex=await canvasToGpuTexture("Road 0",surface,false);
    ground.diffuseTexture=tex;ground.specularColor=Color3.Black();attachWorldFog(ground);terrain.material=ground;
    surface.width=0;surface.height=0;
  }else{
    // Allocate 3 persistent reusable 1280x2048 DynamicTextures (~30 MB total VRAM forever, zero runtime texture alloc).
    groundRingSlots.length=0;
    for(let c=0;c<terrains.length;c++){
      onProgress?.(0.12+(c/terrains.length)*0.22,`Preparing road ring buffer ${c+1}/${terrains.length}…`);
      await new Promise(r=>requestAnimationFrame(r));
      const dt=new DynamicTexture(
        "RoadRingSlot_"+c,
        {width:PLAY_CHUNK_WIDTH,height:PLAY_CHUNK_HEIGHT},
        scene,
        false,
        Texture.NEAREST_SAMPLINGMODE
      );
      dt.hasAlpha=false;
      dt.anisotropicFilteringLevel=1;
      dt.wrapU=Texture.CLAMP_ADDRESSMODE;
      dt.wrapV=Texture.CLAMP_ADDRESSMODE;
      const ctx=dt.getContext() as unknown as CanvasRenderingContext2D;
      ctx.imageSmoothingEnabled=false;
      ctx.fillStyle="#4b692f";
      ctx.fillRect(0,0,PLAY_CHUNK_WIDTH,PLAY_CHUNK_HEIGHT);
      dt.update(true);
      const ground=new StandardMaterial("RoadRingMat_"+c,scene);
      ground.diffuseTexture=dt;
      ground.specularColor=Color3.Black();
      attachWorldFog(ground);
      terrains[c].material=ground;
      groundRingSlots.push({
        mesh:terrains[c],
        mat:ground,
        tex:dt,
        ctx,
        plan:null,
        prevShade:0,
        prevBiome:undefined,
        paintNextRow:PLAY_CHUNK_HEIGHT,
        painting:false,
        placeCursor:0,
        mountingProps:false,
      });
    }
    setDynamicRoadSampler(evalActiveRoadX,evalActivePathRadius);
  }
  onProgress?.(0.38,"Packing scenery atlas…");
  await new Promise(r=>requestAnimationFrame(r));
  return scenery();
}

/** Wait for all queued scenery/mob GPU textures and contour shadow casters so gameplay starts stutter-free. */
export async function waitForWorldReady(onProgress?:(pct:number,label:string)=>void){
  const texList=[...textures.values()];
  const total=texList.length+contourPromises.length;
  let done=0;
  const tick=()=>{
    done++;
    if(total>0)onProgress?.(0.42+(done/total)*0.26,`Loading textures & shadows (${done}/${total})…`);
  };
  const texWaiters=texList.map(t=>{
    if(t.isReady()){tick();return Promise.resolve();}
    return new Promise<void>(resolve=>{
      let finished=false;
      const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);tick();resolve();};
      const timer=window.setTimeout(finish,5000);
      t.onLoadObservable.addOnce(finish);
    });
  });
  const contourWaiters=contourPromises.map(p=>p.finally(tick));
  await Promise.all([...texWaiters,...contourWaiters]);
}

// A card stands at an object's front contact, but a rock or bush seen in three-quarter view
// has depth: its mass sits further back. Each solid object therefore casts through a hidden
// copy of its card, set back by the asset's shadow depth (sprite rows) and optionally
// shortened, so the shadow starts inside the footprint, behind the sprite. Humans and
// objects with depth 0 and full height cast from their visible card.
export const SHADOW_ONLY=0x10000000;
export type ShadowSpec={depth:number,height:number};
export const shadowSpecs=shadowTable as Record<string,ShadowSpec>;
const propWidth=(p:{size:number,width?:number})=>p.width??p.size;
const propHeight=(p:{size:number,height?:number})=>p.height??p.size;
export function defaultShadow(key:string):ShadowSpec{
  const p=resolveProp(key),f=p.family,size=propHeight(p);
  if(p.kind==="log"&&diagonalLogs.has(key))return {depth:0,height:1};
  if(/tent/.test(f))return {depth:Math.round(size*.05),height:1};
  if(p.kind==="fence"||p.kind==="wattle_fence"||p.kind==="trail_gate"||p.kind==="drying_rack")return {depth:0,height:1};
  if(p.kind==="leanto"||p.kind==="broken_cart")return {depth:Math.round(size*.05),height:1};
  if(p.kind==="hollow_log")return {depth:Math.round(size*.1),height:1};
  if(p.kind==="barricade")return {depth:2,height:1};
  if(p.kind==="crates_barrel"||p.kind==="hatchet_stump"||p.kind==="camp_stool")return {depth:Math.round(size*.12),height:.9};
  if(p.kind==="waystone"||p.kind==="stone_cairn"||p.kind==="pickaxe_rock"||p.kind==="gravestone")return {depth:Math.round(size*.12),height:.92};
  if(p.kind==="crypt_fence")return {depth:Math.round(size*.08),height:.92};
  if(p.kind==="bones")return {depth:Math.round(size*.10),height:.85};
  if(p.kind==="desert_agave")return {depth:Math.round(size*.14),height:.92};
  if(p.kind==="camp_forge"||p.kind==="camp_workbench")return {depth:Math.round(size*.10),height:.92};
  if(p.kind==="ore_vein"||p.kind==="ore_rubble"||p.kind==="rock"||/boulder|crumbling/.test(f))return {depth:Math.round(size*.2),height:.85};
  if(p.kind==="cactus")return {depth:Math.round(size*.12),height:.96};
  if(p.kind==="desert_scrub"||p.kind==="snow_bush"||p.kind==="undead_flora"||/bush|sap/.test(f))return {depth:Math.round(size*.15),height:1};
  if(p.kind==="firewood")return {depth:Math.round(size*.12),height:.9};
  if(p.kind==="log")return {depth:Math.round(size*.12),height:1};
  if(/twig|branch/.test(f))return {depth:2,height:1};
  return {depth:0,height:1};
}
const shadowSpecCache=new Map<string,ShadowSpec>();
export const shadowOf=(key:string)=>{
  const override=shadowSpecs[key];
  if(override)return override;
  let cached=shadowSpecCache.get(key);
  if(!cached){cached=defaultShadow(key);shadowSpecCache.set(key,cached);}
  return cached;
};

// Fences, barricades, firewood stacks and tents run into depth: a diagonal fence's posts
// touch the ground along a slanted line on screen. Their caster is rebuilt from the sprite:
// every pixel column stands on the ground where the sprite's base line is under it, set
// back by how far that base sits above the front contact. The base line joins the columns
// that reach lowest locally (posts, stack bottoms) so gaps under rails are bridged.
const contourKind=(p:{kind:string,family:string})=>
  p.kind==="fence"||p.kind==="wattle_fence"||p.kind==="barricade"||p.kind==="firewood"||
  p.kind==="leanto"||p.kind==="broken_cart"||p.kind==="hollow_log"||p.kind==="trail_gate"||p.kind==="drying_rack"||
  /tent/.test(p.family);
const contourMeshes=new Map<string,Mesh>();
const contourPromises:Promise<void>[]=[];
function contourCaster(key:string,url:string,width:number,foot:number,height=width){
  const known=contourMeshes.get(key);if(known)return known;
  const mesh=new Mesh(key+" contour",scene);
  const blank=new VertexData();blank.positions=[0,0,0,0,0,0,0,0,0];blank.indices=[0,1,2];blank.uvs=[0,0,0,0,0,0];blank.normals=[0,0,1,0,0,1,0,0,1];
  blank.applyToMesh(mesh,true);
  const m=new StandardMaterial(key+" contour",scene);
  m.diffuseTexture=texture(url);m.diffuseTexture.hasAlpha=true;m.alphaCutOff=.45;
  m.specularColor=Color3.Black();m.backFaceCulling=false;m.disableLighting=true;
  mesh.material=m;mesh.layerMask=SHADOW_ONLY;mesh.receiveShadows=false;mesh.isPickable=false;mesh.position.y=-1000;
  contourMeshes.set(key,mesh);
  const img=new Image();img.src=url;
  const p=img.decode().then(()=>{
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const g=c.getContext("2d")!;g.drawImage(img,0,0);
    const a=g.getImageData(0,0,c.width,c.height).data,W=c.width,H=c.height,kx=width/W,ky=height/H,footT=foot/ky,R=Math.max(2,Math.round(W/16));
    const low=Array.from({length:W},(_,x)=>{for(let y=H-1;y>=0;y--)if(a[4*(y*W+x)+3]>=115)return y;return -1});
    const feet:number[]=[];
    for(let x=0;x<W;x++){
      if(low[x]<0)continue;
      let top=true;for(let d=-R;d<=R&&top;d++)if(low[x+d]>low[x])top=false;
      if(top)feet.push(x);
    }
    const base=(x:number)=>{
      let i=feet.findIndex(f=>f>=x);
      if(i<0)return low[feet[feet.length-1]];if(i===0||feet[i]===x)return low[feet[i]];
      const l=feet[i-1],r=feet[i];return low[l]+(low[r]-low[l])*(x-l)/(r-l);
    };
    // One continuous ribbon: neighbouring columns share their edge, so no light leaks between them.
    const bottom=low.map((l,x)=>l<0?-1:Math.min(Math.max(base(x),l)+1,footT));
    const edge=(j:number)=>{const v=[bottom[j-1],bottom[j]].filter(b=>b!==undefined&&b>=0) as number[];return v.reduce((p,q)=>p+q,0)/v.length};
    const pos:number[]=[],uv:number[]=[],idx:number[]=[],nrm:number[]=[];
    for(let x=0;x<W;x++){
      if(bottom[x]<0)continue;
      const n=pos.length/3,b0=edge(x),b1=edge(x+1),l=-width/2+x*kx,r=l+kx;
      const z0=(footT-b0)*ky/slope,z1=(footT-b1)*ky/slope;
      pos.push(l,0,z0, r,0,z1, r,b1*ky/slope,z1, l,b0*ky/slope,z0);
      uv.push(x/W,1-b0/H, (x+1)/W,1-b1/H, (x+1)/W,1, x/W,1);
      nrm.push(0,0,1,0,0,1,0,0,1,0,0,1);
      idx.push(n,n+1,n+2,n,n+2,n+3);
    }
    const data=new VertexData();data.positions=pos;data.uvs=uv;data.indices=idx;data.normals=nrm;
    data.applyToMesh(mesh,true);mesh.refreshBoundingInfo();
  }).catch(()=>{});
  contourPromises.push(p);
  return mesh;
}

const diagonalLogs=new Set<string>(["0bd7dcfa-c160-4727-a42e-460d1cb0fc4e","45548c96-25d6-4c6c-9060-6e8aa02cc895","71b36549-5e94-4071-8ebc-f4c0f62b2625","9b5fdabc-2a15-4ad5-a45b-2d2b2ba85e78","93412b2a-6831-44bd-8ee3-541953814cac","a549ea7e-997b-490b-b8cb-46af2295ec24"]);
const rhythms={
  tree:[.42,12,30], grass:[.28,7,20], flowers:[.32,10,24],
  tent:[.38,60,150], campfire:[.14,0,0]
} as const;
export const props=[...woodland.scenery,...additions];
const propByIdMap=new Map<string,(typeof props)[number]>(props.map(p=>[p.id,p]));
function resolveProp(key:string):(typeof props)[number]{
  const exact=propByIdMap.get(key);
  if(exact)return exact;
  if(key.length>37&&key[36]==="-"){
    const base=propByIdMap.get(key.slice(0,36));
    if(base)return base;
  }
  return props.find(p=>key.startsWith(p.id))!;
}
export const FIRE_ROARING_KEY="cf68a6a9-b59d-4559-a5da-219afad286e7";
export const FIRE_EMBERS_KEY="93630188-d917-47ba-8e0a-1092b6c8bbe2";
export const FIRE_COLD_KEY="9286cb08-a7de-4d9e-bdc2-9af17c250a5d";
export const FIRE_MAX_BURN_SEC=300;
export const FIRE_WOOD_SEC=90;
export const FIRE_LOW_EMBER_SEC=35;
export type FireVisualState="roaring"|"embers"|"cold";
export type FireSpot={key:string,x:number,row:number,sx:number,sy:number,burnRemaining:number,visualState:FireVisualState,chunkId?:number,rx?:number,ry?:number,zoneX?:number,zoneRow?:number,northBoundRow?:number,campTier?:"small"|"medium"|"large",hasForge?:boolean,isOverrun?:boolean,isHidden?:boolean};
export const isCampfireKey=(key:string)=>key===FIRE_ROARING_KEY||key===FIRE_EMBERS_KEY||key===FIRE_COLD_KEY;
export const litFire=(key:string)=>woodland.scenery.some(p=>p.id===key&&p.family.includes("campfire")&&!("abandoned" in p&&p.abandoned));
function visualForBurn(burn:number):FireVisualState{
  if(burn<=0)return "cold";
  if(burn<=FIRE_LOW_EMBER_SEC)return "embers";
  return "roaring";
}
function keyForVisual(v:FireVisualState):string{
  return v==="cold"?FIRE_COLD_KEY:v==="embers"?FIRE_EMBERS_KEY:FIRE_ROARING_KEY;
}
// Optional scaleX and scaleY follow the position. A missing scale is 1.
export type Placement=[string,number,number]|[string,number,number,number,number];
export const footOf=(key:string,size:number)=>(footprints as Record<string,number>)[key]??Math.round(size*.92);

/** Deterministic natural forest extension north of placements.json (row -7296..0) for gameplay only. */
function buildNorthForestPlacements():Placement[]{
  if(isEditorMode)return [];
  let seed=0x5B07A123;
  const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
  const pick=<T>(arr:readonly T[])=>arr[Math.floor(rnd()*arr.length)];

  const trees=props.filter(p=>p.kind==="tree").map(p=>p.id);
  const bushes=props.filter(p=>/bush|sap/.test(p.family)).map(p=>p.id);
  const grasses=props.filter(p=>p.kind==="grass").map(p=>p.id);
  const flowers=props.filter(p=>p.kind==="flowers").map(p=>p.id);
  const rocks=props.filter(p=>p.kind==="rock"||/boulder/.test(p.family)).map(p=>p.id);
  const smallStones=[
    "6e222877-ff45-4a57-8efc-c8a750eeca86",
    "5876b3ab-4975-4533-b43a-cf86a35a9221",
    "5a991ac6-0126-4756-9d51-8762d39047f1",
    "a085f7cd-fdc6-434b-8db8-b7992c9b5ec1",
    "7dfc0ae7-b5c2-4084-9948-8d33c4e2e833",
    "1a8db47f-9b25-4592-849c-3492110d028e",
    "85be2807-22ba-40fd-a90e-bb63859b1310",
  ];
  const logs=props.filter(p=>p.kind==="log").map(p=>p.id);
  const firewood=props.filter(p=>p.kind==="firewood").map(p=>p.id);
  const tents=props.filter(p=>/tent/.test(p.family)).map(p=>p.id);
  const cookingFire=woodland.scenery.find(p=>p.family.includes("campfire")&&!("abandoned" in p&&p.abandoned))?.id;

  const extra:Placement[]=[];
  // Two extra roadside forest camps at row -1840 and row -5420
  const campSpots:[number,number][]=[[-1840,-1],[-5420,1]];
  const campClear=(x:number,row:number)=>campSpots.some(([cr,side])=>Math.hypot(x-(road(cr)+side*92),row-cr)<115);

  for(const [cr,side] of campSpots){
    const rx=road(cr);
    const fx=Math.max(84,Math.min(556,Math.round(rx+side*86)));
    if(cookingFire)extra.push([cookingFire,fx,cr]);
    if(tents.length)extra.push([pick(tents),Math.max(76,Math.min(564,fx+side*56)),cr-42]);
    if(firewood.length)extra.push([pick(firewood),Math.max(70,Math.min(570,fx-side*28)),cr+34]);
  }

  // Sweep row-by-row northward from row -40 to MAP_MIN_ROW + 40; tree & undergrowth density rises steadily.
  for(let row=-40;row>MAP_MIN_ROW+40;row-=34){
    const forestT=Math.max(0,Math.min(1,(-row)/(CHUNK_HEIGHT*2)));
    const rx=road(row);
    const rad=pathRadius(row);

    // Trees: gradually multiply from sparse meadow edge (forestT=0) into dense woodland canopy (forestT=1).
    const treeTries=Math.round(1+forestT*4.2);
    for(let i=0;i<treeTries;i++){
      if(rnd()>0.42+forestT*0.48)continue;
      const side=rnd()<0.5?-1:1;
      const margin=rad+52+(1-forestT)*28;
      const x=side<0?24+rnd()*Math.max(10,rx-margin-24):(rx+margin)+rnd()*Math.max(10,616-(rx+margin));
      if(x<20||x>620||Math.abs(x-rx)<rad+46||campClear(x,row))continue;
      const sc=+(0.88+rnd()*0.28).toFixed(2);
      extra.push([pick(trees),Math.round(x),Math.round(row+(rnd()-0.5)*24),sc,sc]);
    }

    // Bushes & saplings flanking the forest border
    const bushTries=Math.round(1+forestT*2.6);
    for(let i=0;i<bushTries;i++){
      if(!bushes.length||rnd()>0.45+forestT*0.35)continue;
      const x=20+rnd()*600;
      if(Math.abs(x-rx)<rad+32||campClear(x,row))continue;
      extra.push([pick(bushes),Math.round(x),Math.round(row+(rnd()-0.5)*22)]);
    }

    // Ground cover: grass tufts, occasional flowers (fewer deep in woods), rocks, and fallen logs
    const turfTries=4;
    for(let i=0;i<turfTries;i++){
      const x=16+rnd()*608;
      if(Math.abs(x-rx)<rad+20||campClear(x,row))continue;
      const r=rnd();
      if(r<0.62&&grasses.length){
        extra.push([pick(grasses),Math.round(x),Math.round(row+(rnd()-0.5)*28)]);
      }else if(r<0.78-forestT*0.12&&flowers.length){
        extra.push([pick(flowers),Math.round(x),Math.round(row+(rnd()-0.5)*28)]);
      }else if(r<0.85&&smallStones.length){
        extra.push([pick(smallStones),Math.round(x),Math.round(row+(rnd()-0.5)*24)]);
      }else if(r<0.92&&rocks.length&&Math.abs(x-rx)>=rad+32){
        extra.push([pick(rocks),Math.round(x),Math.round(row+(rnd()-0.5)*24)]);
      }else if(firewood.length&&i===0&&Math.abs(x-rx)>=rad+28&&Math.abs(x-rx)<=rad+86&&rnd()<0.075){
        extra.push([pick(firewood),Math.round(x),Math.round(row+(rnd()-0.5)*16)]);
      }else if(logs.length&&Math.abs(x-rx)>=rad+42&&rnd()<0.35+forestT*0.35){
        extra.push([pick(logs),Math.round(x),Math.round(row+(rnd()-0.5)*20)]);
      }
    }
  }
  return extra;
}

const initialPlacements:Placement[]=isEditorMode&&!isHavenEditorMode?(placements as Placement[]):[];
export const fires:FireSpot[]=initialPlacements.flatMap(([key,x,row,sx=1,sy=1])=>{
  if(isEditorMode){
    if(!litFire(key))return [];
    const vs:FireVisualState=key===FIRE_EMBERS_KEY?"embers":"roaring";
    return [{key,x,row,sx,sy,burnRemaining:999999,visualState:vs}];
  }
  return [];
});
/** Randomize lit/unlit state & remaining burn durations across all roadside camps (called on start, new Bot, and new stretch). */
export function randomizeCampfires(){
  if(isEditorMode||fires.length===0)return;
  let litCount=0;
  let coldCount=0;
  for(const f of fires){
    // ~60% chance a camp starts lit with a random duration inside the burn range (45s..240s), ~40% unlit cold pit.
    if(Math.random()<0.6){
      f.burnRemaining=45+Math.random()*195;
      litCount++;
    }else{
      f.burnRemaining=0;
      coldCount++;
    }
    f.visualState=visualForBurn(f.burnRemaining);
    f.key=keyForVisual(f.visualState);
  }
  // Guarantee at least one lit camp and one cold camp on every stretch when multiple camps exist.
  if(fires.length>=2){
    if(litCount===0){
      const pickFire=fires[Math.floor(Math.random()*fires.length)];
      pickFire.burnRemaining=75+Math.random()*140;
      pickFire.visualState=visualForBurn(pickFire.burnRemaining);
      pickFire.key=keyForVisual(pickFire.visualState);
    }else if(coldCount===0){
      const pickFire=fires[Math.floor(Math.random()*fires.length)];
      pickFire.burnRemaining=0;
      pickFire.visualState="cold";
      pickFire.key=FIRE_COLD_KEY;
    }
  }
}
/** Advance burn timers on all lit campfires; returns any campfires that just extinguished this tick. */
export function tickCampfires(dt:number):FireSpot[]{
  if(isEditorMode||dt<=0)return [];
  const burnedOut:FireSpot[]=[];
  for(const f of fires){
    if(f.burnRemaining<=0)continue;
    f.burnRemaining=Math.max(0,f.burnRemaining-dt);
    const nextState=visualForBurn(f.burnRemaining);
    if(nextState!==f.visualState){
      f.visualState=nextState;
      f.key=keyForVisual(nextState);
    }
    if(f.burnRemaining<=0)burnedOut.push(f);
  }
  return burnedOut;
}
/** Force a campfire cold/unlit (e.g. when overrun by a Bandit Chieftain garrison). */
export function setCampfireCold(spot:FireSpot){
  spot.burnRemaining=0;
  spot.visualState="cold";
  spot.key=FIRE_COLD_KEY;
}
/** Light a cold campfire with 1–3 firewood bundles (more wood = longer burn time). */
export function lightCampfire(spot:FireSpot,woodCount:number){
  if(spot.burnRemaining>0)return;
  const add=Math.max(1,Math.min(3,Math.round(woodCount)))*FIRE_WOOD_SEC;
  spot.burnRemaining=Math.min(FIRE_MAX_BURN_SEC,add);
  spot.visualState=visualForBurn(spot.burnRemaining);
  spot.key=keyForVisual(spot.visualState);
}
export const fireMaterials:StandardMaterial[]=[];
// Live access for the dev-only map editor. Gameplay never calls these.
export const editable={
  add(_:Placement){},
  move(_i:number,_x:number,_row:number){},
  scale(_i:number,_sx:number,_sy:number){},
  remove(_i:number){},
  replace(_:Placement[]){},
  shadow(_key:string,_spec:ShadowSpec|null){},
  repaintHavenGround(
    _dirtMasks:readonly {x:number,row:number,rx:number,ry:number,noTurnout?:boolean}[],
    _deadEndOrigin:boolean,
    _minRow?:number,
    _maxRow?:number
  ){},
};

// Guardrail #3: Chunk-local harvest node addressing `(chunkId, localNodeIdx)` (zero global indices or raw world Z).
export type OreVeinType="iron"|"bronze"|"gold";
export type HarvestKind="grass"|"herb"|"firewood"|"rock"|"tree"|"hatchet"|"pickaxe"|"ore_vein"|"shrine"|"fishing_rod"|"fishing_spot";
export interface HarvestNodeKey{
  readonly chunkId:number;
  readonly localNodeIdx:number;
}
export interface HarvestNodeView{
  readonly ref:HarvestNodeKey;
  readonly kind:HarvestKind;
  readonly treeShape:"pine"|"birch"|"broad";
  readonly veinType?:OreVeinType;
  readonly spotKind?:"normal"|"debris";
  readonly isRiverSpot?:boolean;
  readonly pondSize01?:number;
  readonly offRoad01?:number;
  readonly x:number;
  readonly z:number;
  readonly size:number;
  readonly foot:number;
  readonly sx:number;
  readonly sy:number;
  readonly charges:number;
  readonly maxCharges:number;
}
// Only small 32x32 loose stone & pebble clusters are hand-gatherable; 48px/64px boulders & outcrops are reserved for future Ore Mining.
const SMALL_STONE_PROP_IDS=new Set<string>([
  "6e222877-ff45-4a57-8efc-c8a750eeca86",
  "5876b3ab-4975-4533-b43a-cf86a35a9221",
  "5a991ac6-0126-4756-9d51-8762d39047f1",
  "a085f7cd-fdc6-434b-8db8-b7992c9b5ec1",
  "7dfc0ae7-b5c2-4084-9948-8d33c4e2e833",
  "1a8db47f-9b25-4592-849c-3492110d028e",
  "85be2807-22ba-40fd-a90e-bb63859b1310",
  "biome-desert-pebbles-a",
  "biome-desert-pebbles-b",
  "biome-desert-pebbles-c",
  "biome-snow-pebbles-a",
  "biome-snow-pebbles-b",
  "biome-snow-pebbles-c",
]);
// Only warm yellow / dry grass tufts are hand-gatherable for Dry Grass kindling (green grass tufts & wildflowers are excluded).
const YELLOW_DRY_GRASS_PROP_IDS=new Set<string>([
  "9a94b0c9-c0f1-491c-b75a-c259647c8a88",
  "e62d62dc-a213-4da9-bfdd-c5c031fa3685",
  "45f630e0-e65b-42eb-9889-0f233e0af622",
  "1344d0a6-3a8b-451e-81ed-0d195e76202d",
  "b818cb85-b21e-433f-acb1-5554de90b804",
  "528cb880-9f4c-4d1a-8286-e9d789337379",
  "ccb31212-e0e1-4d38-9c7c-a4799343c2d9",
  "e012ebdf-e740-46af-b51a-def2a2382515",
  "574bc8fc-660d-47af-909d-1cc2856d3ffe",
  "df7aacb3-0456-4585-a797-e844c65cedb7",
  "59f5ba99-5e88-4889-94b3-4b7a9409c946",
  "b0a91628-f19a-40cc-8160-0ca206c98d68",
  "6283e1f8-fc64-4778-8418-ca9ecca1643a",
  "c64f1b17-25c3-4465-87e9-917ec84f0688",
  "biome-desert-tuft-a",
  "biome-desert-tuft-b",
  "biome-desert-tuft-c",
  "biome-snow-tuft-a",
  "biome-snow-tuft-b",
  "biome-snow-tuft-c",
  "biome-undead-tuft-a",
  "biome-undead-tuft-c",
]);
function classifyHarvestKind(prop:{id:string,kind:string,family:string},sx=1,sy=1):HarvestKind|null{
  if(prop.kind==="stone_cairn")return "shrine";
  if(prop.kind==="hatchet_stump")return "hatchet";
  if(prop.kind==="pickaxe_rock")return "pickaxe";
  if(prop.kind==="rod_dock")return "fishing_rod";
  if(prop.kind==="fishing_spot")return "fishing_spot";
  if(prop.kind==="ore_vein")return "ore_vein";
  if(prop.kind==="tree")return "tree";
  if(prop.kind==="firewood")return "firewood";
  if(SMALL_STONE_PROP_IDS.has(prop.id)&&Math.max(sx,sy)<=1.2)return "rock";
  if(prop.kind==="grass"&&(YELLOW_DRY_GRASS_PROP_IDS.has(prop.id)||/yellow|dry/i.test(prop.family)))return "grass";
  return null;
}
const harvestApi={
  findAt(_wx:number,_wz:number,_allowTrees=true,_allowOreVeins=true,_allowFishingSpots=true):HarvestNodeView|null{return null;},
  listNearby(_camX:number,_camZ:number,_viewW:number,_viewH:number,_heroX:number,_heroZ:number,_maxCount?:number,_pinRef?:HarvestNodeKey|null,_allowTrees=true,_allowOreVeins=true,_allowFishingSpots=true):HarvestNodeView[]{return [];},
  get(_ref:HarvestNodeKey):HarvestNodeView|null{return null;},
  deplete(_ref:HarvestNodeKey,_amount=1):HarvestNodeView|null{return null;},
  toppleTree(_ref:HarvestNodeKey,_fallDir:number):boolean{return false;},
  swapVeinToRubble(_ref:HarvestNodeKey):boolean{return false;},
  resetChunk(_chunkId?:number):void{},
  recharge(_ref:HarvestNodeKey,_newCharges?:number):HarvestNodeView|null{return null;},
  spawnDevAltar(_wx:number,_wz:number):HarvestNodeView|null{return null;},
};
export const findHarvestNodeAt=(worldX:number,worldZ:number,allowTrees=true,allowOreVeins=true,allowFishingSpots=true)=>harvestApi.findAt(worldX,worldZ,allowTrees,allowOreVeins,allowFishingSpots);
export const listNearbyGatherNodes=(
  camX:number,
  camZ:number,
  viewHalfW:number,
  viewHalfH:number,
  heroX:number,
  heroZ:number,
  maxCount=3,
  pinRef?:HarvestNodeKey|null,
  allowTrees=true,
  allowOreVeins=true,
  allowFishingSpots=true
)=>harvestApi.listNearby(camX,camZ,viewHalfW,viewHalfH,heroX,heroZ,maxCount,pinRef,allowTrees,allowOreVeins,allowFishingSpots);
export const getHarvestNode=(ref:HarvestNodeKey)=>harvestApi.get(ref);
export const depleteHarvestNode=(ref:HarvestNodeKey,amount=1)=>harvestApi.deplete(ref,amount);
export const toppleTreeNode=(ref:HarvestNodeKey,fallDir:number)=>harvestApi.toppleTree(ref,fallDir);
export const swapVeinToRubble=(ref:HarvestNodeKey)=>harvestApi.swapVeinToRubble(ref);
export const resetChunkHarvestNodes=(chunkId?:number)=>harvestApi.resetChunk(chunkId);
export const rechargeHarvestNode=(ref:HarvestNodeKey,newCharges?:number)=>harvestApi.recharge(ref,newCharges);
export const spawnDevAltarNear=(worldX:number,worldZ:number)=>harvestApi.spawnDevAltar(worldX,worldZ);
const worldStreamApi={
  mountChunk(_slotIdx:number,_plan:ChunkPlan,_prevShade:number,_immediate:boolean,_prevBiome?:BiomeId):void{},
  tickPainter():void{},
  isBusy():boolean{return false;},
  rebaseZ(_shiftZ:number):void{},
  resetOrigin():void{},
};
export const mountProceduralChunk=(slotIdx:0|1|2,plan:ChunkPlan,prevForestShade=0,immediate=false,prevBiome?:BiomeId)=>
  worldStreamApi.mountChunk(slotIdx,plan,prevForestShade,immediate,prevBiome);
export const tickProceduralGroundPainter=()=>worldStreamApi.tickPainter();
export const isProceduralStreamerBusy=()=>worldStreamApi.isBusy();
export const rebaseWorldZ=(shiftZ:number)=>worldStreamApi.rebaseZ(shiftZ);
export const resetProceduralWorldOrigin=()=>worldStreamApi.resetOrigin();
async function scenery(){
  const sources=new Map<string,Mesh[]>();
  // Hidden casters need their own visible source: the shadow pass skips instances of the hidden frame meshes.
  const shadowSources=new Map<string,Mesh[]>();
  const shadowFrames=(key:string,frames:Mesh[])=>shadowSources.get(key)??shadowSources.set(key,frames.map((f,i)=>{
    const c=f.clone(key+" shadow frame "+i)!;c.isVisible=true;c.layerMask=SHADOW_ONLY;c.receiveShadows=false;c.position.set(0,-1000,0);return c;
  })).get(key)!;
  // Shared alpha-blended source meshes for trees temporarily fading when their canopy covers the player.
  const fadedSources=new Map<string,Mesh[]>();
  const fadedFrames=(key:string,frames:Mesh[])=>{
    let list=fadedSources.get(key);
    if(list)return list;
    const baseMat=frames[0].material as StandardMaterial;
    const fm=new StandardMaterial(key+" fade",scene);
    fm.diffuseTexture=baseMat.diffuseTexture;
    fm.useAlphaFromDiffuseTexture=true;
    fm.transparencyMode=Material.MATERIAL_ALPHABLEND;
    fm.alpha=1;
    fm.specularColor=Color3.Black();fm.backFaceCulling=false;fm.twoSidedLighting=true;
    fm.disableDepthWrite=true;
    attachWorldFog(fm);
    list=frames.map((f,i)=>{
      const c=f.clone(key+" fade frame "+i,null,true)!;
      c.material=fm;c.isVisible=false;c.isPickable=false;c.receiveShadows=false;
      return c;
    });
    fadedSources.set(key,list);
    return list;
  };

  // Persistent Dual-Slot Pre-Compiled SceneryAtlas Streamer (gameplay mode only; keeps ?editor unrestricted).
  // Caps resident GPU SceneryAtlas textures at <= 2 (persistent Slot 0 + Slot 1, pre-compiled at boot, never disposed mid-run),
  // pre-baking all 4 biome families' flipped RGBA buffers at boot and streaming biome swaps in 128-row texSubImage2D slices.
  type AtlasUV={u0:number,u1:number,vBot:number,vTop:number};
  type DecodedAtlasProp={key:string,prop:typeof props[number],frames:number,img:HTMLImageElement,biomeTag:GroundBiomeFamily|"shared"};
  interface BakedBiomeAtlas{
    family:GroundBiomeFamily;
    usedH:number;
    flippedRgba:Uint8Array;
    uvs:Map<string,AtlasUV[]>;
  }
  interface AtlasSlot{
    family:GroundBiomeFamily|null;
    tex:DynamicTexture;
    sceneryMat:StandardMaterial;
    shadowMat:StandardMaterial;
    sceneryBatch:SpriteBatch;
    shadowBatch:SpriteBatch;
    uvs:Map<string,AtlasUV[]>;
    lastUsedTick:number;
    ready:boolean;
    uploadNextRow:number;
    uploadTotalRows:number;
  }
  const MAX_RESIDENT_BIOME_ATLASES=2;
  const ATLAS_FAMILIES:readonly GroundBiomeFamily[]=["temperate","desert","snow","undead"];
  const ATLAS_W=2048;
  const ATLAS_UPLOAD_SLICE_ROWS=128;
  let sharedAtlasH=1024;
  const bakedBiomeAtlases=new Map<GroundBiomeFamily,BakedBiomeAtlas>();
  const atlasSlots:AtlasSlot[]=[];
  const decodedAtlasProps=new Map<string,DecodedAtlasProp>();
  let atlasUseSerial=1;

  const propHasNoAmbient=(p:typeof props[number])=>"noAmbient" in p && Boolean((p as {noAmbient?:boolean}).noAmbient);
  const propBiomeTag=(p:typeof props[number]):GroundBiomeFamily|"shared"=>{
    const b="biome" in p ? (p as {biome?:string}).biome : undefined;
    if(b==="desert"||b==="snow"||b==="undead")return b;
    if(
      p.kind==="ore_vein"||
      p.kind==="ore_rubble"||
      p.kind==="pickaxe_rock"||
      p.kind==="pile"||
      p.kind==="hatchet_stump"||
      p.kind==="camp_workbench"||
      p.kind==="waystone"||
      p.kind==="stone_cairn"||
      p.kind==="warning_stake"||
      p.kind==="forest_totem"||
      p.kind==="camp_forge"||
      p.kind==="crates_barrel"||
      p.kind==="camp_stool"||
      p.kind==="pond_reeds"||
      p.kind==="pond_lilypads"||
      p.kind==="pond_stones"||
      p.kind==="pond_log"||
      p.kind==="fishing_spot"||
      p.kind==="rod_dock"||
      (p.kind==="log"&&!diagonalLogs.has(p.id))||
      /twig|branch/i.test(p.family)||
      (!b&&(p.kind==="rock"||/boulder/i.test(p.family)))||
      SMALL_STONE_PROP_IDS.has(p.id)||
      YELLOW_DRY_GRASS_PROP_IDS.has(p.id)
    ){
      return "shared";
    }
    return "temperate";
  };

  const isAtlasEligible=(key:string,prop:typeof props[number],kind:string)=>
    !isEditorMode &&
    propWidth(prop)<=80 &&
    propHeight(prop)<=80 &&
    prop.kind!=="tree" &&
    !contourKind(prop) &&
    !isCampfireKey(key) &&
    !prop.family.includes("campfire") &&
    kind!=="campfire" &&
    kind!=="tent" &&
    kind!=="fence" &&
    kind!=="barricade" &&
    kind!=="firewood" &&
    kind!=="fishing_spot" &&
    !(prop.kind==="log"&&diagonalLogs.has(key));

  interface SpriteBatch{
    mesh:Mesh;
    begin():void;
    push(x0:number,x1:number,y0:number,y1:number,z:number,uv:AtlasUV,itemIdx:number,frame:number):void;
    commit():void;
  }
  const createSpriteBatch=(name:string,mat:StandardMaterial,receiveShadows:boolean,shadowOnly:boolean,initialCap:number):SpriteBatch=>{
    let cap=initialCap;
    let positions=new Float32Array(cap*12);
    let normals=new Float32Array(cap*12);
    let uvs=new Float32Array(cap*8);
    let indices:Uint16Array|Uint32Array=cap*4>65535?new Uint32Array(cap*6):new Uint16Array(cap*6);
    const fillStatic=(fromQuad:number,toQuad:number)=>{
      for(let q=fromQuad;q<toQuad;q++){
        const ni=q*12;
        for(let v=0;v<4;v++){normals[ni+v*3]=0;normals[ni+v*3+1]=1;normals[ni+v*3+2]=0;}
        const ii=q*6,vb=q*4;
        indices[ii]=vb;indices[ii+1]=vb+1;indices[ii+2]=vb+2;
        indices[ii+3]=vb;indices[ii+4]=vb+2;indices[ii+5]=vb+3;
      }
    };
    fillStatic(0,cap);
    const mesh=new Mesh(name,scene);
    const applyBuffer=()=>{
      const vd=new VertexData();
      vd.positions=positions;vd.normals=normals;vd.uvs=uvs;vd.indices=indices;
      vd.applyToMesh(mesh,true);
    };
    applyBuffer();
    mesh.material=mat;
    mesh.isPickable=false;
    mesh.receiveShadows=receiveShadows;
    if(shadowOnly)mesh.layerMask=SHADOW_ONLY;
    mesh.subMeshes[0].indexCount=0;
    mesh.subMeshes[0].verticesCount=0;
    mesh.setEnabled(false);

    let count=0,sig=0,lastCount=-1,lastSig=-1,grew=false;
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    const bMin=new V(),bMax=new V();
    const batchBounds=new BoundingInfo(new V(0,0,0),new V(1,1,1));
    mesh.setBoundingInfo(batchBounds);
    if(mesh.subMeshes[0])mesh.subMeshes[0].setBoundingInfo(batchBounds);
    const growCap=(need:number)=>{
      const oldCap=cap;
      while(cap<need)cap*=2;
      const np=new Float32Array(cap*12);np.set(positions);positions=np;
      const nn=new Float32Array(cap*12);nn.set(normals);normals=nn;
      const nu=new Float32Array(cap*8);nu.set(uvs);uvs=nu;
      const ni=cap*4>65535?new Uint32Array(cap*6):new Uint16Array(cap*6);ni.set(indices);indices=ni;
      fillStatic(oldCap,cap);
      grew=true;
    };
    return {
      mesh,
      begin(){
        count=0;sig=0;grew=false;
        minX=minY=minZ=Infinity;maxX=maxY=maxZ=-Infinity;
      },
      push(x0,x1,y0,y1,z,uv,itemIdx,frame){
        if(count>=cap)growCap(count+1);
        const pi=count*12,ui=count*8;
        positions[pi]=x0;positions[pi+1]=y0;positions[pi+2]=z;
        positions[pi+3]=x1;positions[pi+4]=y0;positions[pi+5]=z;
        positions[pi+6]=x1;positions[pi+7]=y1;positions[pi+8]=z;
        positions[pi+9]=x0;positions[pi+10]=y1;positions[pi+11]=z;
        uvs[ui]=uv.u0;uvs[ui+1]=uv.vBot;
        uvs[ui+2]=uv.u1;uvs[ui+3]=uv.vBot;
        uvs[ui+4]=uv.u1;uvs[ui+5]=uv.vTop;
        uvs[ui+6]=uv.u0;uvs[ui+7]=uv.vTop;
        if(x0<minX)minX=x0;if(x1>maxX)maxX=x1;
        if(y0<minY)minY=y0;if(y1>maxY)maxY=y1;
        if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;
        sig=(Math.imul(sig^(itemIdx*7+frame+1),2654435761)>>>0);
        count++;
      },
      commit(){
        if(count===lastCount&&sig===lastSig)return;
        lastCount=count;lastSig=sig;
        if(count===0){
          mesh.subMeshes[0].indexCount=0;
          mesh.subMeshes[0].verticesCount=0;
          mesh.setEnabled(false);
          return;
        }
        mesh.setEnabled(true);
        if(grew){
          applyBuffer();
        }else{
          const pVb=mesh.getVertexBuffer(VertexBuffer.PositionKind);
          const uVb=mesh.getVertexBuffer(VertexBuffer.UVKind);
          if(pVb)pVb.updateDirectly(positions.subarray(0,count*12),0);
          else mesh.updateVerticesData(VertexBuffer.PositionKind,positions,false,false);
          if(uVb)uVb.updateDirectly(uvs.subarray(0,count*8),0);
          else mesh.updateVerticesData(VertexBuffer.UVKind,uvs,false,false);
        }
        mesh.subMeshes[0].verticesCount=count*4;
        mesh.subMeshes[0].indexCount=count*6;
        batchBounds.reConstruct(bMin.set(minX,minY,minZ),bMax.set(maxX,maxY,maxZ),mesh.getWorldMatrix());
        mesh.setBoundingInfo(batchBounds);
        if(mesh.subMeshes[0])mesh.subMeshes[0].setBoundingInfo(batchBounds);
      },
    };
  };

  const uploadAtlasSlice=(slot:AtlasSlot,baked:BakedBiomeAtlas,r0:number,r1:number)=>{
    const sliceH=r1-r0;
    if(sliceH<=0)return;
    const rawEngine=engine as unknown as {
      _gl?:WebGL2RenderingContext;
      _bindTextureDirectly?:(target:number,texture:unknown,forTextureDataUpdate?:boolean,force?:boolean)=>boolean;
      _unpackFlipY?:(value:boolean)=>void;
    };
    const internalTex=slot.tex.getInternalTexture();
    if(rawEngine._gl&&rawEngine._bindTextureDirectly&&rawEngine._unpackFlipY&&internalTex?.isReady){
      const gl=rawEngine._gl;
      const byteOff=r0*ATLAS_W*4;
      const byteLen=sliceH*ATLAS_W*4;
      const wasBound=rawEngine._bindTextureDirectly(gl.TEXTURE_2D,internalTex,true,false);
      rawEngine._unpackFlipY(false);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        (sharedAtlasH-baked.usedH)+r0,
        ATLAS_W,
        sliceH,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        baked.flippedRgba.subarray(byteOff,byteOff+byteLen)
      );
      if(!wasBound){
        rawEngine._bindTextureDirectly(gl.TEXTURE_2D,null);
      }
      return;
    }
    const ctx=slot.tex.getContext() as unknown as CanvasRenderingContext2D;
    const imgData=ctx.createImageData(ATLAS_W,sliceH);
    const dst=imgData.data;
    const src=baked.flippedRgba;
    const rowBytes=ATLAS_W*4;
    for(let i=0;i<sliceH;i++){
      const srcOff=(r1-1-i)*rowBytes;
      dst.set(src.subarray(srcOff,srcOff+rowBytes),i*rowBytes);
    }
    ctx.putImageData(imgData,0,baked.usedH-r1);
    if(r1>=baked.usedH)slot.tex.update(true);
  };

  const ensureBiomeAtlasResident=(family:GroundBiomeFamily,keepFamily?:GroundBiomeFamily,immediate=false):AtlasSlot|null=>{
    if(isEditorMode||atlasSlots.length===0)return null;
    const baked=bakedBiomeAtlases.get(family);
    if(!baked)return null;

    for(let i=0;i<atlasSlots.length;i++){
      const s=atlasSlots[i];
      if(s.family===family){
        s.lastUsedTick=++atlasUseSerial;
        if(immediate&&!s.ready){
          uploadAtlasSlice(s,baked,s.uploadNextRow,s.uploadTotalRows);
          s.uploadNextRow=s.uploadTotalRows;
          s.ready=true;
        }
        return s;
      }
    }

    let target:AtlasSlot|null=null;
    for(let i=0;i<atlasSlots.length;i++){
      if(atlasSlots[i].family===null){
        target=atlasSlots[i];
        break;
      }
    }
    if(!target){
      let oldestTick=Infinity;
      for(let i=0;i<atlasSlots.length;i++){
        const s=atlasSlots[i];
        if(s.family===keepFamily)continue;
        if(s.lastUsedTick<oldestTick){
          oldestTick=s.lastUsedTick;
          target=s;
        }
      }
    }
    if(!target){
      let oldestTick=Infinity;
      for(let i=0;i<atlasSlots.length;i++){
        const s=atlasSlots[i];
        if(s.lastUsedTick<oldestTick){
          oldestTick=s.lastUsedTick;
          target=s;
        }
      }
    }
    if(!target)return null;

    if(target.family!==null){
      target.sceneryBatch.begin();
      target.sceneryBatch.commit();
      target.shadowBatch.begin();
      target.shadowBatch.commit();
    }
    target.family=family;
    target.uvs=baked.uvs;
    target.lastUsedTick=++atlasUseSerial;
    if(immediate){
      uploadAtlasSlice(target,baked,0,baked.usedH);
      target.uploadNextRow=baked.usedH;
      target.uploadTotalRows=baked.usedH;
      target.ready=true;
    }else{
      target.uploadNextRow=0;
      target.uploadTotalRows=baked.usedH;
      target.ready=false;
    }
    return target;
  };

  const resolveResidentAtlasHit=(key:string,preferredFamily:GroundBiomeFamily):{atlas:AtlasSlot,uvs:AtlasUV[]}|null=>{
    for(let i=0;i<atlasSlots.length;i++){
      const s=atlasSlots[i];
      if(s.family===preferredFamily&&s.ready){
        const u=s.uvs.get(key);
        if(u)return {atlas:s,uvs:u};
      }
    }
    for(let i=0;i<atlasSlots.length;i++){
      const s=atlasSlots[i];
      if(s.family!==null&&s.family!==preferredFamily&&s.ready){
        const u=s.uvs.get(key);
        if(u)return {atlas:s,uvs:u};
      }
    }
    return null;
  };

  if(!isEditorMode){
    const eligibleKeys=new Map<string,{prop:typeof props[number],file:string,frames:number,biomeTag:GroundBiomeFamily|"shared"}>();
    for(const prop of props){
      const key=prop.id;
      if(eligibleKeys.has(key))continue;
      const kind=prop.family.includes("tent")?"tent":prop.family.includes("campfire")&&!("abandoned" in prop && prop.abandoned)?"campfire":prop.kind;
      if(!isAtlasEligible(key,prop,kind))continue;
      const leafy=/bush|sap/.test(prop.family);
      const rhythm=propHasNoAmbient(prop)?undefined:(leafy?rhythms.tree:rhythms[kind as keyof typeof rhythms]);
      const file=prop.file.replace(".png",rhythm?"-ambient.png":".png");
      eligibleKeys.set(key,{prop,file,frames:rhythm?5:1,biomeTag:propBiomeTag(prop)});
    }
    const loaded=await Promise.all(
      Array.from(eligibleKeys.entries()).map(async([key,meta])=>{
        const img=new Image();
        img.src=meta.file;
        try{await img.decode();return {key,...meta,img};}
        catch{return null;}
      })
    );
    for(const e of loaded){
      if(e)decodedAtlasProps.set(e.key,e);
    }

    if(decodedAtlasProps.size>0){
      const PAD=2;
      type PackedCell={key:string,frame:number,frameCount:number,w:number,h:number,img:HTMLImageElement};
      const rawPacked:{family:GroundBiomeFamily,placed:{cell:PackedCell,px:number,py:number}[],usedH:number}[]=[];
      let maxUsedH=128;
      for(const family of ATLAS_FAMILIES){
        const cells:PackedCell[]=[];
        for(const e of decodedAtlasProps.values()){
          if(e.biomeTag!==family&&e.biomeTag!=="shared")continue;
          const cw=propWidth(e.prop),ch=propHeight(e.prop);
          for(let f=0;f<e.frames;f++){
            cells.push({key:e.key,frame:f,frameCount:e.frames,w:cw,h:ch,img:e.img});
          }
        }
        if(cells.length===0)continue;
        cells.sort((a,b)=>b.h-a.h||b.w-a.w||a.key.localeCompare(b.key)||a.frame-b.frame);
        const placed:{cell:PackedCell,px:number,py:number}[]=[];
        let ax=PAD,ay=PAD,rowH=0;
        for(const cell of cells){
          if(ax+cell.w+PAD>ATLAS_W){ax=PAD;ay+=rowH+PAD;rowH=0;}
          placed.push({cell,px:ax,py:ay});
          ax+=cell.w+PAD;
          if(cell.h>rowH)rowH=cell.h;
        }
        const neededH=ay+rowH+PAD;
        const usedH=Math.ceil(Math.max(128,neededH)/ATLAS_UPLOAD_SLICE_ROWS)*ATLAS_UPLOAD_SLICE_ROWS;
        if(usedH>maxUsedH)maxUsedH=usedH;
        rawPacked.push({family,placed,usedH});
      }
      sharedAtlasH=1<<Math.ceil(Math.log2(Math.max(1024,maxUsedH)));

      const tmpCanvas=document.createElement("canvas");
      tmpCanvas.width=ATLAS_W;
      tmpCanvas.height=maxUsedH;
      const tmpCtx=tmpCanvas.getContext("2d",{willReadFrequently:true})!;
      tmpCtx.imageSmoothingEnabled=false;
      const rowBytes=ATLAS_W*4;
      for(const pack of rawPacked){
        const {family,placed,usedH}=pack;
        tmpCtx.clearRect(0,0,ATLAS_W,usedH);
        const uvs=new Map<string,AtlasUV[]>();
        for(const {cell,px,py} of placed){
          const fw=cell.img.width/cell.frameCount;
          const fh=cell.img.height;
          tmpCtx.drawImage(cell.img,cell.frame*fw,0,fw,fh,px,py,cell.w,cell.h);
          let arr=uvs.get(cell.key);
          if(!arr){arr=new Array(cell.frameCount);uvs.set(cell.key,arr);}
          arr[cell.frame]={
            u0:px/ATLAS_W,
            u1:(px+cell.w)/ATLAS_W,
            vTop:1-py/sharedAtlasH,
            vBot:1-(py+cell.h)/sharedAtlasH,
          };
        }
        const src=tmpCtx.getImageData(0,0,ATLAS_W,usedH).data;
        const flippedRgba=new Uint8Array(usedH*rowBytes);
        for(let r=0;r<usedH;r++){
          const cy=usedH-1-r;
          flippedRgba.set(src.subarray(cy*rowBytes,(cy+1)*rowBytes),r*rowBytes);
        }
        bakedBiomeAtlases.set(family,{family,usedH,flippedRgba,uvs});
      }
      tmpCanvas.width=0;
      tmpCanvas.height=0;

      const makeAtlasMat=(name:string,tex:DynamicTexture,unlit:boolean)=>{
        const m=new StandardMaterial(name,scene);
        m.diffuseTexture=tex;
        m.diffuseTexture.hasAlpha=true;
        m.alphaCutOff=.45;
        m.specularColor=Color3.Black();
        m.backFaceCulling=false;
        if(unlit)m.disableLighting=true;
        else m.twoSidedLighting=true;
        attachWorldFog(m);
        return m;
      };
      for(let s=0;s<MAX_RESIDENT_BIOME_ATLASES;s++){
        const atlasTex=new DynamicTexture(
          `SceneryAtlasSlot_${s}`,
          {width:ATLAS_W,height:sharedAtlasH},
          scene,
          false,
          Texture.NEAREST_SAMPLINGMODE
        );
        atlasTex.hasAlpha=true;
        atlasTex.anisotropicFilteringLevel=1;
        atlasTex.wrapU=Texture.CLAMP_ADDRESSMODE;
        atlasTex.wrapV=Texture.CLAMP_ADDRESSMODE;
        atlasTex.update(true);
        const sceneryMat=makeAtlasMat(`AtlasSceneryMat_${s}`,atlasTex,false);
        const shadowMat=makeAtlasMat(`AtlasShadowMat_${s}`,atlasTex,true);
        const sceneryBatch=createSpriteBatch(`AtlasSceneryBatch_${s}`,sceneryMat,false,false,1024);
        const shadowBatch=createSpriteBatch(`AtlasShadowBatch_${s}`,shadowMat,false,true,256);
        cast(shadowBatch.mesh);
        contourPromises.push(sceneryMat.forceCompilationAsync(sceneryBatch.mesh).then(()=>{},()=>{}));
        contourPromises.push(shadowMat.forceCompilationAsync(shadowBatch.mesh).then(()=>{},()=>{}));
        atlasSlots.push({
          family:null,
          tex:atlasTex,
          sceneryMat,
          shadowMat,
          sceneryBatch,
          shadowBatch,
          uvs:new Map(),
          lastUsedTick:0,
          ready:false,
          uploadNextRow:0,
          uploadTotalRows:0,
        });
      }
      // Populate Slot 0 immediately at boot with Temperate; Slot 1 stays pre-compiled & ready for zero-hitch biome swaps.
      ensureBiomeAtlasResident("temperate",undefined,true);
    }
  }
  const ensureFrames=(key:string)=>{
    let frames=sources.get(key);
    if(frames)return frames;
    const prop=resolveProp(key);
    const kind=prop.family.includes("tent")?"tent":prop.family.includes("campfire")&&!("abandoned" in prop && prop.abandoned)?"campfire":prop.kind;
    const leafy=/bush|sap/.test(prop.family);
    const rhythm=propHasNoAmbient(prop)?undefined:(leafy?rhythms.tree:rhythms[kind as keyof typeof rhythms]);
    const file=prop.file.replace(".png",key.slice(prop.id.length)+(rhythm?"-ambient.png":".png"));
    // Keep burning campfire flame cards self-luminous (no world-fog dimming); cold unlit pits keep normal fog.
    const material=spriteMaterial(key,file,kind!=="campfire");
    if(kind==="campfire"){
      material.emissiveTexture=texture(prop.file.replace(".png","-emission.png"));
      material.disableLighting=true;
      material.emissiveColor.set(1,1,1);
      fireMaterials.push(material);
    }else if(kind==="fishing_spot"){
      // Owner confirmed: fishing indicator sprites render flat on water at 50% opacity.
      material.alphaCutOff=0;
      material.useAlphaFromDiffuseTexture=true;
      material.transparencyMode=Material.MATERIAL_ALPHABLEND;
      material.alpha=0.5;
      material.disableDepthWrite=true;
    }
    const pw=propWidth(prop),ph=propHeight(prop);
    const foot=(footprints as Record<string,number>)[key];
    const isFlatWaterDeck=kind==="river_bridge"||kind==="river_ford"||kind==="pond_dock"||kind==="fishing_spot";
    frames=Array.from({length:rhythm?5:1},(_,frame)=>{
      const mesh=upright(key+" frame "+frame,pw,(foot??Math.round(ph*.92))-ph/2,material,ph);
      if(isFlatWaterDeck){
        // Lay bridges, cobble fords, wooden docks & fishing spots flat on the water/ground plane.
        const vertices=mesh.getVerticesData(VertexBuffer.PositionKind)!;
        const normals=mesh.getVerticesData(VertexBuffer.NormalKind)!;
        const deckY=kind==="fishing_spot"?0.03:kind==="river_ford"?0.04:0.09;
        for(let i=0;i<vertices.length;i+=3){
          const vy=vertices[i+1];
          vertices[i+1]=deckY;
          vertices[i+2]=vy/slope;
          normals[i]=0;normals[i+1]=1;normals[i+2]=0;
        }
        mesh.setVerticesData(VertexBuffer.PositionKind,vertices);
        mesh.setVerticesData(VertexBuffer.NormalKind,normals);
        mesh.scaling.y=1;
        mesh.receiveShadows=kind==="river_bridge"||kind==="pond_dock";
      }else{
        if(kind==="campfire"||kind==="grass"||kind==="flowers")mesh.receiveShadows=false;
        if((prop.kind==="log"&&diagonalLogs.has(key)) || kind==="tent"){
          const vertices=mesh.getVerticesData(VertexBuffer.PositionKind)!;
          const normals=mesh.getVerticesData(VertexBuffer.NormalKind)!;
          const flat=prop.kind==="log"?.90:kind==="tent"?.24:.12;
          const normal=new V(0,flat,1-flat).normalize();
          for(let i=0;i<vertices.length;i+=3){
            const h=vertices[i+1];
            vertices[i+1]=h*(1-flat)+.15;
            vertices[i+2]=h*flat/slope;
            normals[i]=0;normals[i+1]=normal.y/slope;normals[i+2]=normal.z;
          }
          mesh.setVerticesData(VertexBuffer.PositionKind,vertices);
          mesh.setVerticesData(VertexBuffer.NormalKind,normals);
        }
      }
      if(rhythm){
        const uv=mesh.getVerticesData(VertexBuffer.UVKind)!;
        for(let i=0;i<uv.length;i+=2)uv[i]=(frame+uv[i])/5;
        mesh.setVerticesData(VertexBuffer.UVKind,uv);
      }
      mesh.isVisible=false;
      return mesh;
    });
    sources.set(key,frames);
    return frames;
  };
  // Preload all 3 campfire visual states (roaring, embers, cold pit) so dynamic lighting/burning swaps with zero hitch.
  if(!isEditorMode){
    ensureFrames(FIRE_ROARING_KEY);
    ensureFrames(FIRE_EMBERS_KEY);
    ensureFrames(FIRE_COLD_KEY);
  }
  let nextItemSerial=1;
  const chunkLocalCounts=new Map<number,number>();
  const chunkHarvestMap=new Map<number,Map<number,ReturnType<typeof makeItem>>>();
  const makeItem=(entry:Placement,index:number,explicitChunkId?:number,chunkBiome?:BiomeId)=>{
    const [key,x,row,sx=1,sy=1]=entry;
    const prop=resolveProp(key);
    const kind=prop.family.includes("tent")?"tent":prop.family.includes("campfire")&&!("abandoned" in prop && prop.abandoned)?"campfire":prop.kind;
    const leafy=/bush|sap/.test(prop.family);
    const isTree=prop.kind==="tree";
    const treeShape:"pine"|"birch"|"broad"=!isTree?"broad":prop.family.includes("pine")?"pine":prop.family.includes("birch")?"birch":"broad";
    const harvestKind=isEditorMode?null:classifyHarvestKind(prop,sx,sy);
    const veinType:OreVeinType|undefined=harvestKind==="ore_vein"?(prop.id.includes("gold")?"gold":prop.id.includes("bronze")?"bronze":"iron"):undefined;
    const chunkId=explicitChunkId!==undefined?explicitChunkId:Math.max(0,Math.floor((MAP_MAX_ROW-row)/activeChunkHeight));
    const localNodeIdx=chunkLocalCounts.get(chunkId)??0;
    chunkLocalCounts.set(chunkId,localNodeIdx+1);
    const pw=propWidth(prop),ph=propHeight(prop);
    const maxCharges=harvestKind==="fishing_spot"?3:harvestKind==="firewood"?2:harvestKind?1:0;
    const foot=footOf(key,ph);
    const rhythm=propHasNoAmbient(prop)?undefined:(leafy?rhythms.tree:rhythms[kind as keyof typeof rhythms]);
    const propTag=propBiomeTag(prop);
    const biomeFamily:GroundBiomeFamily=propTag==="shared"?biomeToGroundFamily(chunkBiome):propTag;
    let fireSpot:FireSpot|null=null;
    if(!isEditorMode&&isCampfireKey(key)){
      fireSpot=
        fires.find(f=>(f.chunkId===undefined||f.chunkId===chunkId)&&f.x===x&&f.row===row)??null;
      if(!fireSpot){
        let bestDist=64;
        for(let fi=0;fi<fires.length;fi++){
          const cand=fires[fi];
          if(cand.chunkId!==undefined&&cand.chunkId!==chunkId)continue;
          const d=Math.hypot(cand.x-x,cand.row-row);
          if(d<=bestDist){bestDist=d;fireSpot=cand;}
        }
        if(fireSpot){
          fireSpot.x=x;
          fireSpot.row=row;
        }
      }
    }
    const atlasEligible=!fireSpot&&!isCampfireKey(key)&&decodedAtlasProps.has(key);
    const frames=atlasEligible?([] as Mesh[]):ensureFrames(key);
    // A stable per-placement depth tiebreak keeps overlapping cards on the same row from z-fighting.
    const z=depth(row)+((index*0.6180339)%1)*.1;
    const start=rhythm?rhythm[1]+Math.random()*(rhythm[2]-rhythm[1]):0;
    const casts=
      kind!=="campfire"&&
      kind!=="grass"&&
      kind!=="flowers"&&
      kind!=="pebbles"&&
      kind!=="pond_lilypads"&&
      kind!=="fishing_spot"&&
      kind!=="river_bridge"&&
      kind!=="river_ford"&&
      kind!=="pond_dock"&&
      !SMALL_STONE_PROP_IDS.has(key)&&
      !/twig|branch/i.test(prop.family)&&
      !("abandoned" in prop&&prop.abandoned);
    const shadowSpec=atlasEligible&&casts?shadowOf(key):null;
    const contour=!atlasEligible&&casts&&contourKind(prop)?contourCaster(key,prop.file.replace(".png",key.slice(prop.id.length)+".png"),pw,foot,ph):null;
    return {
      key,origKey:key,x,row,sx,sy,baseSx:sx,baseSy:sy,index,z,contour,shadow:null as InstancedMesh|null,casts,y:height(x,z),frames,rhythm,start,phase:Math.floor(Math.random()*5),
      atlasEligible,biomeFamily,shadowSpec,
      scaleKind:(isTree?"tree":kind==="grass"||harvestKind==="grass"||harvestKind==="herb"?"grass":"other") as "tree"|"grass"|"other",
      instance:null as InstancedMesh|null,fireSpot,
      isTree,treeShape,veinType,spotKind:"normal" as "normal"|"debris",isRiverSpot:false,pondSize01:0.35,offRoad01:0,size:prop.size,width:pw,height:ph,foot,
      chunkId,localNodeIdx,harvestKind,origHarvestKind:harvestKind,isGatherSpot:false,charges:maxCharges,maxCharges,
      isFalling:false,fallProgress:0,fallDir:1,
      occluded:false,occludedTime:0,fadeAlpha:1,fadeFrame:-1,lastFrame:0,fadeMesh:null as Mesh|null,
    };
  };
  type Item=ReturnType<typeof makeItem>;
  let items=initialPlacements.map((e,idx)=>makeItem(e,idx));
  let gatherSpots:Item[]=[];
  const GATHER_BUCKET_Z=512;
  const gatherBuckets=new Map<number,Item[]>();
  const indexChunkItemsForHarvest=(subset:Item[])=>{
    const byCat:Record<HarvestKind,Item[]>={shrine:[],hatchet:[],pickaxe:[],fishing_rod:[],fishing_spot:[],ore_vein:[],firewood:[],rock:[],tree:[],herb:[],grass:[]};
    const subsetLogs:Item[]=[];
    for(const it of subset){
      if(it.key.includes("pond-log")||it.key.includes("driftwood"))subsetLogs.push(it);
    }
    for(const it of subset){
      it.isGatherSpot=false;
      if(!it.harvestKind)continue;
      if(it.harvestKind==="fishing_spot"){
        it.spotKind=subsetLogs.some(l=>Math.hypot(l.x-it.x,l.row-it.row)<=24)?"debris":"normal";
        let inRiver=false;
        let pondSize01=0.35;
        for(let s=0;s<groundRingSlots.length;s++){
          const p=groundRingSlots[s].plan;
          if(!p||p.chunkIndex!==it.chunkId)continue;
          if(p.river&&Math.abs(it.row-evalRiverCenterRow(p.river,it.x))<=p.river.halfWidth+28){
            inRiver=true;
            pondSize01=0.5;
          } else if(p.ponds&&p.ponds.length>0){
            let bestPond=p.ponds[0];
            let bestD=Infinity;
            for(let pi=0;pi<p.ponds.length;pi++){
              const pd=p.ponds[pi];
              const d=Math.hypot((it.x-pd.x)/Math.max(1,pd.rx),(it.row-pd.row)/Math.max(1,pd.ry));
              if(d<bestD){bestD=d;bestPond=pd;}
            }
            if(bestD<=1.65){
              const rad=Math.hypot(bestPond.rx,bestPond.ry);
              pondSize01=Math.max(0,Math.min(1,(rad-84)/(275-84)));
            }
          }
          break;
        }
        const offRoad01=Math.max(0,Math.min(1,(Math.abs(it.x-road(it.row))-60)/360));
        it.isRiverSpot=inRiver;
        it.pondSize01=pondSize01;
        it.offRoad01=offRoad01;
        const h01=(((Math.imul(it.chunkId*8191+it.localNodeIdx+53,2654435761))>>>0)%1000)/1000;
        const richBias=0.28+pondSize01*0.36+offRoad01*0.22;
        it.maxCharges=h01<richBias?3:2;
        it.charges=it.maxCharges;
      }
      if(it.x<36||it.x>activeChunkWidth-36||it.row>3560||(isEditorMode&&it.row<MAP_MIN_ROW+220))continue;
      const rx=road(it.row);
      const nearRoad=Math.abs(it.x-rx)<=265;
      const nearCamp=fires.some(f=>Math.hypot(it.x-f.x,it.row-f.row)<=185);
      if(
        it.harvestKind!=="hatchet"&&
        it.harvestKind!=="pickaxe"&&
        it.harvestKind!=="fishing_rod"&&
        it.harvestKind!=="fishing_spot"&&
        it.harvestKind!=="ore_vein"&&
        it.harvestKind!=="shrine"&&
        !nearRoad&&
        !nearCamp
      )continue;
      byCat[it.harvestKind].push(it);
    }
    const detHash=(it:Item)=>((Math.imul(it.chunkId*8191+it.localNodeIdx+17,2654435761))>>>0);
    const sortCandidates=(arr:Item[])=>arr.sort((a,b)=>{
      const aStart=a.row>=2920&&a.row<=3440?0:1;
      const bStart=b.row>=2920&&b.row<=3440?0:1;
      return aStart-bStart||detHash(a)-detHash(b);
    });
    const dist2d=(a:Item,b:Item)=>Math.hypot(a.x-b.x,(a.z-b.z)*slope);
    const pickedKindling:Item[]=[];
    const pickSparse=(candidates:Item[],minAny:number,minSame:number,samePool?:Item[])=>{
      sortCandidates(candidates);
      const pool=samePool??[];
      for(const cand of candidates){
        if(gatherSpots.some(o=>dist2d(cand,o)<minAny))continue;
        if(pool.some(o=>dist2d(cand,o)<minSame))continue;
        cand.isGatherSpot=true;
        gatherSpots.push(cand);
        const gb=Math.floor(cand.z/GATHER_BUCKET_Z);
        let glist=gatherBuckets.get(gb);
        if(!glist){glist=[];gatherBuckets.set(gb,glist);}
        glist.push(cand);
        pool.push(cand);
        let cmap=chunkHarvestMap.get(cand.chunkId);
        if(!cmap){cmap=new Map();chunkHarvestMap.set(cand.chunkId,cmap);}
        cmap.set(cand.localNodeIdx,cand);
      }
    };
    pickSparse(byCat.shrine,24,48);
    pickSparse(byCat.hatchet,24,42);
    pickSparse(byCat.pickaxe,24,42);
    pickSparse(byCat.fishing_rod,20,38);
    pickSparse(byCat.fishing_spot,26,46);
    pickSparse(byCat.ore_vein,54,145);
    pickSparse(byCat.firewood,42,82);
    pickSparse(byCat.tree,74,215);
    pickSparse(byCat.rock,76,220);
    pickSparse(byCat.grass,74,210,pickedKindling);
  };
  const indexHarvestNodes=()=>{
    chunkHarvestMap.clear();
    gatherBuckets.clear();
    gatherSpots=[];
    indexChunkItemsForHarvest(items);
  };
  indexHarvestNodes();
  // Pre-compile the shared alpha-blended faded-tree shader during startup loading so the first forest fade never hitches.
  if(!isEditorMode){
    const treeProp=props.find(p=>p.kind==="tree");
    if(treeProp){
      const warm=fadedFrames(treeProp.id,ensureFrames(treeProp.id));
      contourPromises.push((warm[0].material as StandardMaterial).forceCompilationAsync(warm[0]).catch(()=>{}));
    }
  }
  // Spatial row-band buckets so the 80ms scenery loop only inspects props near the camera instead of all 3,000+ items.
  const BUCKET_Z=512;
  const buckets=new Map<number,Item[]>();
  const activeItems=new Set<Item>();
  const fadingTrees=new Set<Item>();
  const fallingTrees=new Set<Item>();
  const TREE_FADE_ALPHA=0.24;
  const TREE_ENTER_DELAY=0.26;
  const TREE_FADE_IN_SPEED=4.2;
  const TREE_FADE_OUT_SPEED=9.0;
  const TREE_LENS_RADIUS=110; // art pixels, independent of the tuner's follow distance
  const shouldFadeTree=(item:Item,heroX?:number,heroZ?:number):boolean=>{
    if(isEditorMode)return false;
    if(devPersp.enabled){
      if(!perspFrozen)return false;
      // Measure from the smoothed lens to the upright canopy in art space.
      // A small exit margin avoids flickering when the camera rests on the boundary.
      const radius=TREE_LENS_RADIUS+(item.occluded?12:0);
      const dz=item.z*slope-perspEye.z;
      if(Math.abs(dz)>=radius)return false;
      const scale=propScale3d("tree");
      const halfW=item.width*Math.abs(item.sx)*scale*0.35;
      const dx=Math.max(0,Math.abs(item.x-perspEye.x)-halfW);
      const base=item.y*slope;
      const top=base+item.foot*item.sy*scale;
      const dy=Math.max(0,base-perspEye.y,perspEye.y-top);
      return dx*dx+dy*dy+dz*dz<radius*radius;
    }
    if(heroX===undefined||heroZ===undefined)return false;
    // Both cards are upright XY planes; a tree draws in front of the player iff item.z < heroZ.
    if(item.z>=heroZ-2)return false;
    const dy=(heroZ-item.z)*slope; // screen px from tree base up to player feet
    const treeH=item.foot*item.sy;
    if(dy>treeH-8)return false;
    const w=item.size*item.sx;
    let halfW:number;
    if(item.treeShape==="pine"){
      // Conical pine: broad lower skirt tapering cleanly toward the crown tip.
      const hFrac=Math.max(0,Math.min(1,dy/Math.max(1,treeH)));
      halfW=w*(0.35*(1-0.74*Math.max(0,hFrac-0.14)));
    }else if(item.treeShape==="birch"){
      halfW=w*0.26;
    }else{
      // Broad oak/leafy canopy: narrow around bare trunk below lowest branches, full width across crown.
      if(dy+48<treeH*0.30)halfW=w*0.18;
      else if(dy>treeH*0.80)halfW=w*0.30;
      else halfW=w*0.43;
    }
    return Math.abs(item.x-heroX)<halfW+6;
  };
  const rebuildBuckets=()=>{
    buckets.clear();
    for(const item of items){
      const b=Math.floor(item.z/BUCKET_Z);
      let list=buckets.get(b);
      if(!list){list=[];buckets.set(b,list);}
      list.push(item);
    }
  };
  rebuildBuckets();
  // Scale about the foot, which sits at the mesh origin, so scaled sprites stay grounded.
  const grow=(m:Mesh|InstancedMesh,item:Item)=>{const k=propScale3d(item.scaleKind);m.scaling.x*=item.sx*k;m.scaling.y*=item.sy*k;m.scaling.z*=item.sy*k};
  let nextUpdate=0;
  let lastFadeTime=0;
  const release=(item:Item)=>{
    if(item.instance){shadows.removeShadowCaster(item.instance,false);item.instance.dispose();item.instance=null;}
    if(item.fadeMesh){item.fadeMesh.dispose(false,false);item.fadeMesh=null;item.fadeFrame=-1;}
    if(item.shadow){shadows.removeShadowCaster(item.shadow,false);item.shadow.dispose();item.shadow=null;}
    item.occluded=false;
    item.occludedTime=0;
    item.fadeAlpha=1;
    fadingTrees.delete(item);
    fallingTrees.delete(item);
    activeItems.delete(item);
  };
  const attachShadowTwin=(item:Item,frame:number)=>{
    if(item.shadow){shadows.removeShadowCaster(item.shadow,false);item.shadow.dispose();item.shadow=null;}
    if(!item.casts)return;
    const spec=shadowOf(item.key);
    const twin=new InstancedMesh(item.key+" shadow",item.contour??shadowFrames(item.key,item.frames)[frame]);
    twin.position.set(item.x,item.y,item.z+spec.depth*item.sy/slope);grow(twin,item);twin.scaling.y*=spec.height;
    twin.layerMask=SHADOW_ONLY;twin.isPickable=false;twin.freezeWorldMatrix();
    cast(twin);item.shadow=twin;
  };
  const ensureFadedMesh=(item:Item,frame:number)=>{
    if(item.instance){
      shadows.removeShadowCaster(item.instance,false);
      item.instance.dispose();
      item.instance=null;
    }
    if(item.fadeMesh&&item.fadeFrame===frame){
      item.fadeMesh.visibility=item.fadeAlpha;
      return;
    }
    if(item.fadeMesh){
      item.fadeMesh.dispose(false,false);
      item.fadeMesh=null;
    }
    const fSource=fadedFrames(item.key,item.frames)[frame];
    const fm=fSource.clone(item.key+" fade",null,true)!;
    fm.isVisible=true;
    fm.position.set(item.x,item.y,item.z);grow(fm,item);
    fm.isPickable=false;fm.receiveShadows=false;
    fm.alphaIndex=Math.round(-item.z*10);
    fm.visibility=item.fadeAlpha;
    fm.freezeWorldMatrix();
    item.fadeMesh=fm;
    item.fadeFrame=frame;
    activeItems.add(item);
    // Keep crisp full-opacity silhouette shadows via SHADOW_ONLY twin while the tree canopy is translucent.
    attachShadowTwin(item,frame);
  };
  const ensureOpaqueMesh=(item:Item,activeFrames:Mesh[],frame:number)=>{
    if(item.fadeMesh){
      item.fadeMesh.dispose(false,false);
      item.fadeMesh=null;
      item.fadeFrame=-1;
      if(item.shadow){shadows.removeShadowCaster(item.shadow,false);item.shadow.dispose();item.shadow=null;}
    }
    const source=activeFrames[frame];
    if(item.instance&&item.instance.sourceMesh!==source){
      shadows.removeShadowCaster(item.instance,false);
      item.instance.dispose();
      item.instance=null;
      if(item.shadow){shadows.removeShadowCaster(item.shadow,false);item.shadow.dispose();item.shadow=null;}
    }
    if(!item.instance){
      const mesh=new InstancedMesh(item.key,source);
      mesh.position.set(item.x,item.y,item.z);grow(mesh,item);
      if(item.harvestKind==="fishing_spot")mesh.alphaIndex=Math.round(-item.z*10);
      mesh.isPickable=false;mesh.freezeWorldMatrix();
      item.instance=mesh;
      activeItems.add(item);
      if(item.casts){
        const spec=shadowOf(item.key);
        if(!item.contour&&!spec.depth&&spec.height===1)cast(mesh);
        else attachShadowTwin(item,frame);
      }
    }
  };
  editable.add=entry=>{items.push(makeItem(entry,items.length));rebuildBuckets();nextUpdate=0};
  editable.remove=i=>{release(items[i]);items.splice(i,1);rebuildBuckets();nextUpdate=0};
  editable.move=(i,x,row)=>{const item=items[i];release(item);item.x=x;item.row=row;item.z=depth(row)+((item.index*0.6180339)%1)*.1;item.y=height(x,item.z);rebuildBuckets();nextUpdate=0};
  editable.scale=(i,sx,sy)=>{const item=items[i];release(item);item.sx=sx;item.sy=sy;nextUpdate=0};
  editable.shadow=(key,spec)=>{if(spec)shadowSpecs[key]=spec;else delete shadowSpecs[key];shadowSpecCache.delete(key);items.forEach(i=>{if(i.key===key)release(i)});nextUpdate=0};
  editable.replace=list=>{chunkLocalCounts.clear();items.forEach(release);items=list.map((e,idx)=>makeItem(e,idx));indexHarvestNodes();rebuildBuckets();nextUpdate=0};
  sceneryRescaleHook=()=>{for(const it of items){if(!it.isFalling&&(it.instance||it.fadeMesh))release(it);}nextUpdate=0;};

  const rebuildGatherBuckets=()=>{
    gatherBuckets.clear();
    for(let i=0;i<gatherSpots.length;i++){
      const gs=gatherSpots[i];
      const gb=Math.floor(gs.z/GATHER_BUCKET_Z);
      let glist=gatherBuckets.get(gb);
      if(!glist){glist=[];gatherBuckets.set(gb,glist);}
      glist.push(gs);
    }
  };

  const evictChunkScenery=(evictIdA:number,evictIdB=-1)=>{
    const match=(id:number)=>id===evictIdA||(evictIdB>=0&&id===evictIdB);
    let kept=0;
    for(let i=0;i<items.length;i++){
      const it=items[i];
      if(match(it.chunkId)){
        release(it);
      }else{
        items[kept++]=it;
      }
    }
    items.length=kept;

    let gKept=0;
    for(let i=0;i<gatherSpots.length;i++){
      if(!match(gatherSpots[i].chunkId)){
        gatherSpots[gKept++]=gatherSpots[i];
      }
    }
    gatherSpots.length=gKept;

    for(const [b,list] of buckets){
      let w=0;
      for(let i=0;i<list.length;i++){
        if(!match(list[i].chunkId))list[w++]=list[i];
      }
      if(w===0)buckets.delete(b);
      else list.length=w;
    }
    for(const [b,list] of gatherBuckets){
      let w=0;
      for(let i=0;i<list.length;i++){
        if(!match(list[i].chunkId))list[w++]=list[i];
      }
      if(w===0)gatherBuckets.delete(b);
      else list.length=w;
    }

    chunkHarvestMap.delete(evictIdA);
    chunkLocalCounts.delete(evictIdA);
    if(evictIdB>=0&&evictIdB!==evictIdA){
      chunkHarvestMap.delete(evictIdB);
      chunkLocalCounts.delete(evictIdB);
    }

    for(let i=fires.length-1;i>=0;i--){
      const cid=fires[i].chunkId;
      if(cid!==undefined&&match(cid)){
        fires.splice(i,1);
      }
    }
    for(let i=activeDockRects.length-1;i>=0;i--){
      if(match(activeDockRects[i].chunkId))activeDockRects.splice(i,1);
    }
  };

  // Time-budgeted 8-row direct Uint8Array texSubImage2D ground streamer (1..2 slices <= 1.1ms/frame + 64 props/frame).
  const PAINT_SLICE_ROWS=8;
  const MAX_PAINT_SLICES_PER_FRAME=2;
  const PAINT_FRAME_BUDGET_MS=1.1;
  const MOUNT_PROPS_PER_FRAME=64;
  const sliceUploadU8=new Uint8Array(PLAY_CHUNK_WIDTH*PAINT_SLICE_ROWS*4);
  const sliceUploadU32=new Uint32Array(sliceUploadU8.buffer);

  const slotCreatedItems:Item[][]=[[],[],[]];
  const validPropPrefixSet=new Set<string>(props.map(p=>p.id));
  const hasCatalogProp=(key:string)=>validPropPrefixSet.has(key)||(key.length>37&&key[36]==="-"&&validPropPrefixSet.has(key.slice(0,36)));

  const paintAndUploadGroundSlice=(slot:GroundRingSlot,y0:number,y1:number)=>{
    const plan=slot.plan;
    if(!plan||!groundTileSheet)return;
    const sliceH=y1-y0;
    if(sliceH<=0)return;
    const spec={
      width:PLAY_CHUNK_WIDTH,
      northRow:plan.northRow,
      height:PLAY_CHUNK_HEIGHT,
      forestShade:plan.forestShade,
      prevForestShade:slot.prevShade,
      biome:plan.biome,
      prevBiome:slot.prevBiome,
      dirtMasks:plan.dirtMasks,
      ponds:plan.ponds,
      river:plan.river,
      evalRoadX:plan.evalRoadX,
      evalPathRadius:plan.evalPathRadius,
      evalForkXs:plan.evalForkXs,
      evalStubRoads:plan.evalStubRoads,
    };
    const rawEngine=engine as unknown as {
      _gl?:WebGL2RenderingContext;
      _bindTextureDirectly?:(target:number,texture:unknown,forTextureDataUpdate?:boolean,force?:boolean)=>boolean;
      _unpackFlipY?:(value:boolean)=>void;
    };
    const internalTex=slot.tex.getInternalTexture();
    if(rawEngine._gl&&rawEngine._bindTextureDirectly&&rawEngine._unpackFlipY&&internalTex?.isReady){
      const paintedRows=paintChunkSliceToRgbaFlipped(groundTileSheet,spec,y0,y1,sliceUploadU32);
      if(paintedRows<=0)return;
      const gl=rawEngine._gl;
      const wasBound=rawEngine._bindTextureDirectly(gl.TEXTURE_2D,internalTex,true,false);
      rawEngine._unpackFlipY(false);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        PLAY_CHUNK_HEIGHT-y1,
        PLAY_CHUNK_WIDTH,
        paintedRows,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        sliceUploadU8.subarray(0,paintedRows*PLAY_CHUNK_WIDTH*4)
      );
      if(!wasBound){
        rawEngine._bindTextureDirectly(gl.TEXTURE_2D,null);
      }
      return;
    }
    paintChunkSlice(slot.ctx,groundTileSheet,spec,y0,y1);
    if(y1>=PLAY_CHUNK_HEIGHT){
      slot.tex.update(true);
    }
  };

  const mountPropsStep=(slotIdx:number,slot:GroundRingSlot,limit:number)=>{
    const plan=slot.plan;
    if(!plan)return;
    const created=slotCreatedItems[slotIdx];
    const end=Math.min(plan.placements.length,slot.placeCursor+limit);
    for(let i=slot.placeCursor;i<end;i++){
      const entry=plan.placements[i];
      if(!hasCatalogProp(entry[0]))continue;
      if(resolveProp(entry[0])?.kind==="pond_dock"){
        activeDockRects.push({chunkId:plan.chunkIndex,x:entry[1],row:entry[2],halfW:44,halfH:32});
      }
      const item=makeItem(entry,nextItemSerial++,plan.chunkIndex,plan.biome);
      items.push(item);
      created.push(item);
      const b=Math.floor(item.z/BUCKET_Z);
      let list=buckets.get(b);
      if(!list){list=[];buckets.set(b,list);}
      list.push(item);
    }
    slot.placeCursor=end;
    if(slot.placeCursor>=plan.placements.length){
      slot.mountingProps=false;
      indexChunkItemsForHarvest(created);
      created.length=0;
      nextUpdate=0;
    }
  };

  worldStreamApi.mountChunk=(slotIdx,plan,prevShade,immediate,prevBiome)=>{
    if(isEditorMode)return;
    const slot=groundRingSlots[slotIdx];
    if(!slot)return;
    const oldChunkId=slot.plan?slot.plan.chunkIndex:-1;
    if(oldChunkId>=0||items.length>0){
      evictChunkScenery(plan.chunkIndex,oldChunkId);
    }

    const incomingFamily=biomeToGroundFamily(plan.biome);
    const keepFamily=prevBiome?biomeToGroundFamily(prevBiome):undefined;
    ensureBiomeAtlasResident(incomingFamily,keepFamily,immediate);

    slot.plan=plan;
    slot.prevShade=prevShade;
    slot.prevBiome=prevBiome??plan.biome;
    slot.placeCursor=0;
    slotCreatedItems[slotIdx].length=0;
    const centerRow=plan.northRow+PLAY_CHUNK_HEIGHT*0.5;
    slot.mesh.position.set(activeCenterX,0,depth(centerRow));
    slot.mesh.computeWorldMatrix(true);

    for(let i=0;i<plan.camps.length;i++){
      const c=plan.camps[i];
      const burn=c.startLit?c.burnSec:0;
      const vs=visualForBurn(burn);
      fires.push({
        key:keyForVisual(vs),
        x:c.x,
        row:c.row,
        sx:1,
        sy:1,
        burnRemaining:burn,
        visualState:vs,
        chunkId:plan.chunkIndex,
        rx:c.rx,
        ry:c.ry,
        zoneX:c.zoneX,
        zoneRow:c.zoneRow,
        northBoundRow:c.northBoundRow,
        campTier:c.campTier,
        hasForge:c.hasForge,
        isOverrun:c.isOverrun,
        isHidden:c.isHidden,
      });
    }

    chunkLocalCounts.set(plan.chunkIndex,0);
    if(immediate){
      slot.mountingProps=true;
      mountPropsStep(slotIdx,slot,plan.placements.length+1);
      nextUpdate=0;
    }else{
      slot.mountingProps=plan.placements.length>0;
    }

    if(!groundTileSheet)return;
    if(immediate){
      paintChunkSlice(
        slot.ctx,
        groundTileSheet,
        {
          width:PLAY_CHUNK_WIDTH,
          northRow:plan.northRow,
          height:PLAY_CHUNK_HEIGHT,
          forestShade:plan.forestShade,
          prevForestShade:prevShade,
          biome:plan.biome,
          prevBiome:slot.prevBiome,
          dirtMasks:plan.dirtMasks,
          ponds:plan.ponds,
          river:plan.river,
          evalRoadX:plan.evalRoadX,
          evalPathRadius:plan.evalPathRadius,
          evalForkXs:plan.evalForkXs,
          evalStubRoads:plan.evalStubRoads,
        },
        0,
        PLAY_CHUNK_HEIGHT
      );
      slot.paintNextRow=PLAY_CHUNK_HEIGHT;
      slot.painting=false;
      slot.tex.update(true);
    }else{
      slot.paintNextRow=0;
      slot.painting=true;
    }
  };

  worldStreamApi.isBusy=()=>{
    if(isEditorMode)return false;
    for(let a=0;a<atlasSlots.length;a++){
      if(atlasSlots[a].family&&atlasSlots[a].uploadNextRow<atlasSlots[a].uploadTotalRows)return true;
    }
    for(let s=0;s<groundRingSlots.length;s++){
      if(groundRingSlots[s].painting||groundRingSlots[s].mountingProps)return true;
    }
    return false;
  };

  worldStreamApi.tickPainter=()=>{
    if(isEditorMode||!groundTileSheet)return;
    // Priority 1: stream reassigned biome SceneryAtlas in 128-row texSubImage2D slices (never stack with ground slices).
    for(let a=0;a<atlasSlots.length;a++){
      const as=atlasSlots[a];
      if(as.family&&as.uploadNextRow<as.uploadTotalRows){
        const baked=bakedBiomeAtlases.get(as.family);
        if(baked){
          const r0=as.uploadNextRow;
          const r1=Math.min(as.uploadTotalRows,r0+ATLAS_UPLOAD_SLICE_ROWS);
          uploadAtlasSlice(as,baked,r0,r1);
          as.uploadNextRow=r1;
          if(r1>=as.uploadTotalRows){
            as.ready=true;
            nextUpdate=0;
          }
          return;
        }
      }
    }
    // Priority 2: pick the lowest chunkIndex active streaming slot ([Current] before [Ahead]) & time-budget 8-row slices.
    let targetIdx=-1;
    let lowestChunk=Infinity;
    for(let s=0;s<groundRingSlots.length;s++){
      const slot=groundRingSlots[s];
      if(!slot.plan||(!slot.mountingProps&&!slot.painting))continue;
      if(slot.plan.chunkIndex<lowestChunk){
        lowestChunk=slot.plan.chunkIndex;
        targetIdx=s;
      }
    }
    if(targetIdx<0)return;
    const slot=groundRingSlots[targetIdx];
    const t0=performance.now();
    if(slot.mountingProps){
      mountPropsStep(targetIdx,slot,MOUNT_PROPS_PER_FRAME);
    }
    if(slot.painting){
      for(let k=0;k<MAX_PAINT_SLICES_PER_FRAME&&slot.painting;k++){
        const y0=slot.paintNextRow;
        const y1=Math.min(PLAY_CHUNK_HEIGHT,y0+PAINT_SLICE_ROWS);
        paintAndUploadGroundSlice(slot,y0,y1);
        slot.paintNextRow=y1;
        if(y1>=PLAY_CHUNK_HEIGHT){
          slot.painting=false;
          break;
        }
        if(performance.now()-t0>=PAINT_FRAME_BUDGET_MS)break;
      }
    }
  };

  worldStreamApi.rebaseZ=shiftZ=>{
    if(isEditorMode||shiftZ===0)return;
    if(camHasState)camSmZ+=shiftZ*slope;
    zOriginRow+=shiftZ*slope;
    for(let s=0;s<groundRingSlots.length;s++){
      const slot=groundRingSlots[s];
      if(slot.plan){
        slot.mesh.position.set(activeCenterX,0,depth(slot.plan.northRow+PLAY_CHUNK_HEIGHT*0.5));
      }else{
        slot.mesh.position.z+=shiftZ;
      }
      slot.mesh.computeWorldMatrix(true);
    }
    for(let i=0;i<items.length;i++){
      const it=items[i];
      it.z+=shiftZ;
      if(it.instance){
        it.instance.unfreezeWorldMatrix();
        it.instance.position.z+=shiftZ;
        it.instance.freezeWorldMatrix();
      }
      if(it.shadow){
        it.shadow.unfreezeWorldMatrix();
        it.shadow.position.z+=shiftZ;
        it.shadow.freezeWorldMatrix();
      }
      if(it.fadeMesh){
        if(!it.isFalling)it.fadeMesh.unfreezeWorldMatrix();
        it.fadeMesh.position.z+=shiftZ;
        if(!it.isFalling)it.fadeMesh.freezeWorldMatrix();
      }
    }
    rebuildBuckets();
    rebuildGatherBuckets();
    nextUpdate=0;
  };

  worldStreamApi.resetOrigin=()=>{
    if(isEditorMode)return;
    zOriginRow=3648;
    activeCrossroadChunkIdx=-1;
    activeCrossroadLane="main";
    for(let i=0;i<items.length;i++)release(items[i]);
    items=[];
    gatherSpots=[];
    buckets.clear();
    gatherBuckets.clear();
    chunkHarvestMap.clear();
    chunkLocalCounts.clear();
    fires.length=0;
    activeDockRects.length=0;
    for(let s=0;s<groundRingSlots.length;s++){
      groundRingSlots[s].plan=null;
      groundRingSlots[s].painting=false;
      groundRingSlots[s].paintNextRow=PLAY_CHUNK_HEIGHT;
      groundRingSlots[s].placeCursor=0;
      groundRingSlots[s].mountingProps=false;
      slotCreatedItems[s].length=0;
    }
    nextUpdate=0;
  };

  const toHarvestView=(it:Item):HarvestNodeView=>({
    ref:{chunkId:it.chunkId,localNodeIdx:it.localNodeIdx},
    kind:it.harvestKind!,
    treeShape:it.treeShape,
    veinType:it.veinType,
    spotKind:it.harvestKind==="fishing_spot"?it.spotKind:undefined,
    isRiverSpot:it.harvestKind==="fishing_spot"?it.isRiverSpot:undefined,
    pondSize01:it.harvestKind==="fishing_spot"?it.pondSize01:undefined,
    offRoad01:it.harvestKind==="fishing_spot"?it.offRoad01:undefined,
    x:it.x,
    z:it.z,
    size:it.size,
    foot:it.foot,
    sx:it.sx,
    sy:it.sy,
    charges:it.charges,
    maxCharges:it.maxCharges,
  });
  const lookupHarvestItem=(ref:HarvestNodeKey):Item|null=>{
    const it=chunkHarvestMap.get(ref.chunkId)?.get(ref.localNodeIdx)??null;
    if(!it||!it.harvestKind)return null;
    return it;
  };
  harvestApi.get=ref=>{
    const it=lookupHarvestItem(ref);
    return it&&it.isGatherSpot&&it.charges>0&&!it.isFalling?toHarvestView(it):null;
  };
  harvestApi.listNearby=(camX,camZ,viewHalfW,viewHalfH,heroX,heroZ,maxCount=3,pinRef=null,allowTrees=true,allowOreVeins=true,allowFishingSpots=true)=>{
    const scored:{it:Item,dHero:number,pinned:boolean}[]=[];
    const zRadius=Math.max(290/slope,(viewHalfH+48)/slope);
    const minB=Math.floor((Math.min(heroZ,camZ)-zRadius)/GATHER_BUCKET_Z);
    const maxB=Math.floor((Math.max(heroZ,camZ)+zRadius)/GATHER_BUCKET_Z);
    const rawPinned=pinRef?lookupHarvestItem(pinRef):null;
    const pinnedItem=
      rawPinned&&
      !(!allowTrees&&rawPinned.harvestKind==="tree")&&
      !(!allowOreVeins&&rawPinned.harvestKind==="ore_vein")&&
      !(!allowFishingSpots&&rawPinned.harvestKind==="fishing_spot")
        ?rawPinned
        :null;
    let sawPinned=false;
    for(let b=minB;b<=maxB;b++){
      const bucket=gatherBuckets.get(b);
      if(!bucket)continue;
      for(let i=0;i<bucket.length;i++){
        const it=bucket[i];
        if(!it.isGatherSpot||it.charges<=0||it.isFalling)continue;
        if(!allowTrees&&it.harvestKind==="tree")continue;
        if(!allowOreVeins&&it.harvestKind==="ore_vein")continue;
        if(!allowFishingSpots&&it.harvestKind==="fishing_spot")continue;
        const pinned=it===pinnedItem;
        if(pinned)sawPinned=true;
        const dHero=Math.hypot(it.x-heroX,(it.z-heroZ)*slope);
        const maxHeroDist=it.harvestKind==="tree"?285:it.harvestKind==="ore_vein"?265:it.harvestKind==="fishing_spot"?260:it.harvestKind==="shrine"?175:245;
        if(!pinned&&dHero>maxHeroDist)continue;
        const liftPx=it.harvestKind==="tree"?34:it.harvestKind==="shrine"?32:it.harvestKind==="ore_vein"?28:it.harvestKind==="fishing_spot"?20:22;
        const dxCam=Math.abs(it.x-camX);
        const dyCam=(it.z-camZ)*slope+liftPx;
        if(!pinned&&(dxCam>viewHalfW-20||dyCam<-viewHalfH+106||dyCam>viewHalfH-34))continue;
        scored.push({it,dHero,pinned});
      }
    }
    if(pinnedItem&&!sawPinned&&pinnedItem.isGatherSpot&&pinnedItem.charges>0&&!pinnedItem.isFalling){
      scored.push({it:pinnedItem,dHero:Math.hypot(pinnedItem.x-heroX,(pinnedItem.z-heroZ)*slope),pinned:true});
    }
    const isPriority=(k:HarvestKind|null)=>k==="shrine"||k==="hatchet"||k==="pickaxe"||k==="fishing_rod"||k==="fishing_spot";
    scored.sort((a,b)=>(a.pinned===b.pinned?0:a.pinned?-1:1)||(isPriority(a.it.harvestKind)===isPriority(b.it.harvestKind)?0:isPriority(a.it.harvestKind)?-1:1)||a.dHero-b.dHero);
    const limit=Math.max(1,maxCount);
    const picked=new Set<Item>();
    const seenBuckets=new Set<string>();
    const bucketOf=(k:HarvestKind)=>k==="herb"||k==="grass"?"kindling":k;
    const out:HarvestNodeView[]=[];
    // Pass 1: pinned target + category diversity so nearby choppable trees, veins & distinct resources always appear
    for(let i=0;i<scored.length&&out.length<limit;i++){
      const s=scored[i];
      const b=bucketOf(s.it.harvestKind!);
      if(!s.pinned&&seenBuckets.has(b))continue;
      picked.add(s.it);
      seenBuckets.add(b);
      out.push(toHarvestView(s.it));
    }
    // Pass 2: fill any remaining slots by proximity
    for(let i=0;i<scored.length&&out.length<limit;i++){
      const s=scored[i];
      if(picked.has(s.it))continue;
      picked.add(s.it);
      out.push(toHarvestView(s.it));
    }
    return out;
  };
  harvestApi.findAt=(wx,wz,allowTrees=true,allowOreVeins=true,allowFishingSpots=true)=>{
    let best:Item|null=null;
    let bestDist=Infinity;
    const minB=Math.floor((wz-360)/GATHER_BUCKET_Z);
    const maxB=Math.floor((wz+120)/GATHER_BUCKET_Z);
    for(let b=minB;b<=maxB;b++){
      const bucket=gatherBuckets.get(b);
      if(!bucket)continue;
      for(let i=0;i<bucket.length;i++){
        const it=bucket[i];
        if(!it.isGatherSpot||!it.harvestKind||it.charges<=0||it.isFalling)continue;
        if(!allowTrees&&it.harvestKind==="tree")continue;
        if(!allowOreVeins&&it.harvestKind==="ore_vein")continue;
        if(!allowFishingSpots&&it.harvestKind==="fishing_spot")continue;
        const dx=Math.abs(wx-it.x);
        const dy=(wz-it.z)*slope;
        const h=it.foot*it.sy;
        const w=it.size*it.sx;
        const halfW=it.harvestKind==="tree"?Math.max(28,w*0.28):Math.max(24,w*0.48+10);
        const maxH=it.harvestKind==="tree"?Math.max(46,h*0.72):Math.max(32,h+14);
        if(dy>=-16&&dy<=maxH&&dx<=halfW){
          const d=Math.hypot(dx/halfW,(dy-maxH*0.35)/(maxH*0.65));
          if(d<bestDist){
            bestDist=d;
            best=it;
          }
        }
      }
    }
    return best?toHarvestView(best):null;
  };
  harvestApi.deplete=(ref,amount=1)=>{
    const it=lookupHarvestItem(ref);
    if(!it||it.charges<=0||it.isFalling)return null;
    it.charges=Math.max(0,it.charges-Math.max(1,Math.floor(amount)));
    if(it.harvestKind==="firewood"&&it.charges>0){
      const ratio=it.charges/Math.max(1,it.maxCharges);
      it.sx=+(it.baseSx*(0.68+0.32*ratio)).toFixed(2);
      it.sy=+(it.baseSy*(0.46+0.54*ratio)).toFixed(2);
    }
    if(it.harvestKind!=="shrine"&&it.charges<=0){
      release(it);
    }
    nextUpdate=0;
    return toHarvestView(it);
  };
  harvestApi.toppleTree=(ref,fallDir)=>{
    const it=lookupHarvestItem(ref);
    if(!it||it.harvestKind!=="tree"||it.charges<=0||it.isFalling)return false;
    it.charges=0;
    it.isFalling=true;
    it.fallProgress=0;
    it.fallDir=fallDir>=0?1:-1;
    itemToFallingMesh(it);
    nextUpdate=0;
    return true;
  };
  harvestApi.swapVeinToRubble=ref=>{
    const it=lookupHarvestItem(ref);
    if(!it||it.harvestKind!=="ore_vein"||it.charges<=0)return false;
    const rubbleKeys=["prop-vein-rubble-a","prop-vein-rubble-b","prop-vein-rubble-c"] as const;
    const rubbleKey=rubbleKeys[(Math.abs(it.chunkId*7+it.localNodeIdx))%rubbleKeys.length];
    const rProp=props.find(p=>p.id===rubbleKey);
    release(it);
    it.charges=0;
    it.isGatherSpot=false;
    it.harvestKind=null;
    if(rProp){
      it.key=rubbleKey;
      it.foot=footOf(rubbleKey,propHeight(rProp));
      it.atlasEligible=decodedAtlasProps.has(rubbleKey);
      it.frames=it.atlasEligible?([] as Mesh[]):ensureFrames(rubbleKey);
      it.shadowSpec=it.atlasEligible&&it.casts?shadowOf(rubbleKey):null;
    }
    nextUpdate=0;
    return true;
  };
  harvestApi.resetChunk=chunkId=>{
    for(const [cid,cmap] of chunkHarvestMap){
      if(chunkId!==undefined&&cid!==chunkId)continue;
      for(const it of cmap.values()){
        if(it.charges!==it.maxCharges||it.isFalling||it.sx!==it.baseSx||it.sy!==it.baseSy||it.key!==it.origKey){
          release(it);
          if(it.key!==it.origKey){
            it.key=it.origKey;
            it.harvestKind=it.origHarvestKind;
            it.isGatherSpot=Boolean(it.origHarvestKind);
            const oProp=props.find(p=>p.id===it.origKey);
            if(oProp){
              it.foot=footOf(it.origKey,propHeight(oProp));
              it.atlasEligible=decodedAtlasProps.has(it.origKey);
              it.frames=it.atlasEligible?([] as Mesh[]):ensureFrames(it.origKey);
            }
          }
          it.charges=it.maxCharges;
          it.isFalling=false;
          it.fallProgress=0;
          it.sx=it.baseSx;
          it.sy=it.baseSy;
        }
      }
    }
    nextUpdate=0;
  };
  harvestApi.recharge=(ref,newCharges)=>{
    const it=lookupHarvestItem(ref);
    if(!it||!it.harvestKind)return null;
    if(newCharges!==undefined&&newCharges>=1){
      it.maxCharges=Math.floor(newCharges);
    }
    it.charges=Math.max(1,it.maxCharges);
    it.isFalling=false;
    it.fallProgress=0;
    it.sx=it.baseSx;
    it.sy=it.baseSy;
    nextUpdate=0;
    return toHarvestView(it);
  };
  let devAltarVariantIdx=0;
  harvestApi.spawnDevAltar=(wx,wz)=>{
    const shrines=props.filter(p=>p.kind==="stone_cairn");
    if(!shrines.length)return null;
    for(let i=0;i<gatherSpots.length;i++){
      const g=gatherSpots[i];
      if(g.harvestKind==="shrine"&&g.charges>0&&Math.hypot(g.x-wx,(g.z-wz)*slope)<=190){
        return toHarvestView(g);
      }
    }
    const prop=shrines[devAltarVariantIdx++%shrines.length];
    const clampedX=Math.round(Math.max(58,Math.min(activeChunkWidth-58,wx)));
    const row=Math.round(rowFromZ(wz));
    const chunkId=99900;
    const it=makeItem([prop.id,clampedX,row,1,1],nextItemSerial++,chunkId);
    it.harvestKind="shrine";
    it.isGatherSpot=true;
    it.charges=1;
    it.maxCharges=1;
    items.push(it);
    const b=Math.floor(it.z/BUCKET_Z);
    let blist=buckets.get(b);
    if(!blist){blist=[];buckets.set(b,blist);}
    blist.push(it);
    gatherSpots.push(it);
    const gb=Math.floor(it.z/GATHER_BUCKET_Z);
    let glist=gatherBuckets.get(gb);
    if(!glist){glist=[];gatherBuckets.set(gb,glist);}
    glist.push(it);
    let cmap=chunkHarvestMap.get(it.chunkId);
    if(!cmap){cmap=new Map();chunkHarvestMap.set(it.chunkId,cmap);}
    cmap.set(it.localNodeIdx,it);
    nextUpdate=0;
    return toHarvestView(it);
  };
  const itemToFallingMesh=(item:Item)=>{
    const frame=Math.max(0,item.lastFrame);
    if(item.instance){
      shadows.removeShadowCaster(item.instance,false);
      item.instance.dispose();
      item.instance=null;
    }
    if(item.shadow){
      shadows.removeShadowCaster(item.shadow,false);
      item.shadow.dispose();
      item.shadow=null;
    }
    if(item.fadeMesh){
      item.fadeMesh.dispose(false,false);
      item.fadeMesh=null;
    }
    fadingTrees.delete(item);
    const fSource=fadedFrames(item.key,item.frames)[frame];
    const fm=fSource.clone(item.key+" falling",null,true)!;
    fm.isVisible=true;
    fm.position.set(item.x,item.y,item.z);
    grow(fm,item);
    fm.isPickable=false;
    fm.receiveShadows=false;
    fm.alphaIndex=Math.round(-item.z*10);
    fm.visibility=1;
    fm.unfreezeWorldMatrix();
    item.fadeMesh=fm;
    item.fadeFrame=frame;
    activeItems.add(item);
    fallingTrees.add(item);
  };
  const updateItem=(item:Item,time:number,cx:number,cz:number,viewX:number,viewZ:number,heroX?:number,heroZ?:number,cull3d=false,fogCap=4000)=>{
    if(item.harvestKind&&item.harvestKind!=="shrine"&&item.charges<=0){
      if(!item.isFalling&&(item.instance||item.fadeMesh))release(item);
      return;
    }
    if(cull3d){
      const rx=item.x-perspEye.x;
      const rz=item.z*slope-perspEye.z;
      const fwd=rx*perspFwd.x+rz*perspFwd.z;
      if(fwd<(item.casts?-320:-72)){
        if(item.instance||item.fadeMesh)release(item);
        return;
      }
      const maxR=fogCap+(item.casts?220:96);
      if(rx*rx+rz*rz>maxR*maxR){
        if(item.instance||item.fadeMesh)release(item);
        return;
      }
      if(!item.casts&&fwd>64){
        const side=Math.abs(rx*perspFwd.z-rz*perspFwd.x);
        if(side>fwd*perspHalfTanX+120){
          if(item.instance||item.fadeMesh)release(item);
          return;
        }
      }
    }
    // Generous shadow-caster margin so long rotating shadows from tall trees/rocks never pop in or out on camera.
    const padX=item.casts?280:64;
    const padZ=item.casts?320:80;
    const nearby=Math.abs(item.x-cx)<viewX+padX && Math.abs(item.z-cz)*slope<viewZ+padZ;
    if(!nearby){
      if(item.instance||item.fadeMesh)release(item);
      return;
    }
    let frame=0;
    let activeFrames=item.frames;
    if(item.fireSpot){
      const vs=item.fireSpot.visualState;
      const dynKey=keyForVisual(vs);
      activeFrames=ensureFrames(dynKey);
      frame=vs==="cold"?0:(Math.floor(time/rhythms.campfire[0])+item.phase)%activeFrames.length;
    }else if(item.rhythm){
      const [seconds,min,max]=item.rhythm;
      if(!max)frame=(Math.floor(time/seconds)+item.phase)%5;
      else if(time>=item.start){
        const step=Math.floor((time-item.start)/seconds);
        if(step>=8)item.start=time+min+Math.random()*(max-min);
        else frame=Math.min(step,8-step);
      }
    }
    item.lastFrame=frame;
    if(!item.fireSpot&&item.atlasEligible){
      const hit=resolveResidentAtlasHit(item.key,item.biomeFamily);
      if(hit){
        const uv=hit.uvs[Math.min(frame,hit.uvs.length-1)];
        const k3=propScale3d(item.scaleKind),isx=item.sx*k3,isy=item.sy*k3;
        const halfW=item.width*0.5*isx;
        const x0=item.x-halfW,x1=item.x+halfW;
        const y0=item.y+((item.foot-item.height)*isy)/slope;
        const y1=item.y+(item.foot*isy)/slope;
        hit.atlas.sceneryBatch.push(x0,x1,y0,y1,item.z,uv,item.index,frame);
        if(item.casts){
          const spec=item.shadowSpec;
          const shH=spec?spec.height:1;
          const shD=spec?spec.depth:0;
          const ys0=item.y+((item.foot-item.height)*isy*shH)/slope;
          const ys1=item.y+(item.foot*isy*shH)/slope;
          const zS=item.z+(shD*isy)/slope;
          hit.atlas.shadowBatch.push(x0,x1,ys0,ys1,zS,uv,item.index,frame);
        }
        return;
      }
      if(activeFrames.length===0){
        item.frames=ensureFrames(item.key);
        activeFrames=item.frames;
      }
    }
    if(item.isTree){
      const nextOccluded=shouldFadeTree(item,heroX,heroZ);
      if(nextOccluded){
        item.occluded=true;
        fadingTrees.add(item);
      }else if(item.fadeAlpha<0.995){
        item.occluded=false;
        item.occludedTime=0;
        fadingTrees.add(item);
      }else{
        item.occluded=false;
        item.occludedTime=0;
      }
      if(item.fadeAlpha<0.995){
        ensureFadedMesh(item,frame);
        return;
      }
    }
    ensureOpaqueMesh(item,activeFrames,frame);
  };
  // Slice 11: 1-draw-call animated pixel-art water shimmer glints & concentric fishing-spot ripples (matte StandardMaterial).
  const waterFxTex=new DynamicTexture("WaterShimmerTex",{width:64,height:32},scene,false,Texture.NEAREST_SAMPLINGMODE);
  waterFxTex.hasAlpha=true;
  {
    const g=waterFxTex.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0,0,64,32);
    // Left 32×32 half: soft semi-realistic horizontal water shimmer glint bar
    g.fillStyle="rgba(222,238,236,0.30)";
    g.fillRect(4,14,24,3);
    g.fillStyle="rgba(248,252,246,0.46)";
    g.fillRect(9,15,14,1);
    // Right 32×32 half: soft translucent concentric fishing-spot ripple ring
    g.strokeStyle="rgba(228,242,238,0.26)";
    g.lineWidth=2;
    g.beginPath();
    g.ellipse(48,16,13,9,0,0,Math.PI*2);
    g.stroke();
    g.strokeStyle="rgba(248,252,248,0.16)";
    g.lineWidth=1;
    g.beginPath();
    g.ellipse(48,16,7,5,0,0,Math.PI*2);
    g.stroke();
    waterFxTex.update(true);
  }
  const waterFxMat=new StandardMaterial("WaterShimmerMat",scene);
  waterFxMat.diffuseTexture=waterFxTex;
  waterFxMat.diffuseTexture.hasAlpha=true;
  waterFxMat.useAlphaFromDiffuseTexture=true;
  waterFxMat.transparencyMode=Material.MATERIAL_ALPHABLEND;
  waterFxMat.emissiveColor=Color3.White();
  waterFxMat.specularColor=Color3.Black();
  waterFxMat.disableLighting=true;
  waterFxMat.disableDepthWrite=true;
  waterFxMat.backFaceCulling=false;
  attachWorldFog(waterFxMat);
  const waterFxCap=192;
  const waterFxPos=new Float32Array(waterFxCap*12);
  const waterFxNrm=new Float32Array(waterFxCap*12);
  const waterFxUvs=new Float32Array(waterFxCap*8);
  const waterFxIdx=new Uint16Array(waterFxCap*6);
  for(let q=0;q<waterFxCap;q++){
    for(let v=0;v<4;v++){waterFxNrm[q*12+v*3]=0;waterFxNrm[q*12+v*3+1]=1;waterFxNrm[q*12+v*3+2]=0;}
    const ii=q*6,vb=q*4;
    waterFxIdx[ii]=vb;waterFxIdx[ii+1]=vb+1;waterFxIdx[ii+2]=vb+2;
    waterFxIdx[ii+3]=vb;waterFxIdx[ii+4]=vb+2;waterFxIdx[ii+5]=vb+3;
  }
  const waterFxMesh=new Mesh("WaterShimmerBatch",scene);
  {
    const vd=new VertexData();
    vd.positions=waterFxPos;vd.normals=waterFxNrm;vd.uvs=waterFxUvs;vd.indices=waterFxIdx;
    vd.applyToMesh(waterFxMesh,true);
  }
  waterFxMesh.material=waterFxMat;
  waterFxMesh.isPickable=false;
  waterFxMesh.receiveShadows=false;
  waterFxMesh.subMeshes[0].indexCount=0;
  waterFxMesh.subMeshes[0].verticesCount=0;
  waterFxMesh.setEnabled(false);
  const waterFxBounds=new BoundingInfo(new V(0,0,0),new V(1,1,1));
  const waterFxMin=new V(),waterFxMax=new V();
  let lastWaterFxTime=-1;

  const updateWaterShimmer=(time:number,cx:number,cz:number,viewX:number,viewZ:number)=>{
    if(isEditorMode||time-lastWaterFxTime<0.075)return;
    lastWaterFxTime=time;
    let count=0;
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    const pushFlat=(x:number,z:number,hw:number,hd:number,u0:number,u1:number)=>{
      if(count>=waterFxCap)return;
      const pi=count*12,ui=count*8;
      const y=0.06;
      waterFxPos[pi]=x-hw;waterFxPos[pi+1]=y;waterFxPos[pi+2]=z-hd;
      waterFxPos[pi+3]=x+hw;waterFxPos[pi+4]=y;waterFxPos[pi+5]=z-hd;
      waterFxPos[pi+6]=x+hw;waterFxPos[pi+7]=y;waterFxPos[pi+8]=z+hd;
      waterFxPos[pi+9]=x-hw;waterFxPos[pi+10]=y;waterFxPos[pi+11]=z+hd;
      waterFxUvs[ui]=u0;waterFxUvs[ui+1]=0;
      waterFxUvs[ui+2]=u1;waterFxUvs[ui+3]=0;
      waterFxUvs[ui+4]=u1;waterFxUvs[ui+5]=1;
      waterFxUvs[ui+6]=u0;waterFxUvs[ui+7]=1;
      if(x-hw<minX)minX=x-hw;if(x+hw>maxX)maxX=x+hw;
      if(z-hd<minZ)minZ=z-hd;if(z+hd>maxZ)maxZ=z+hd;
      count++;
    };
    for(let s=0;s<groundRingSlots.length;s++){
      const p=groundRingSlots[s].plan;
      if(!p)continue;
      if(p.river){
        const r=p.river;
        const rCenterZ=depth(r.baseRow);
        if(Math.abs(rCenterZ-cz)*slope<viewZ+160){
          const xStart=Math.max(40,Math.floor((cx-viewX-40)/56)*56);
          const xEnd=Math.min(activeChunkWidth-40,cx+viewX+40);
          for(let gx=xStart;gx<=xEnd;gx+=56){
            const phase=(gx*0.037+time*1.35)%1;
            const sx=gx+Math.sin(time*1.1+gx)*9;
            const sRow=evalRiverCenterRow(r,sx)+Math.sin(gx*0.19+time*0.7)*r.halfWidth*0.52;
            const sz=depth(sRow);
            const hw=5+Math.sin(phase*Math.PI)*7;
            pushFlat(sx,sz,hw,2.6,0,0.5);
          }
        }
      }
      for(let i=0;i<p.ponds.length;i++){
        const pd=p.ponds[i];
        const pz=depth(pd.row);
        if(Math.abs(pd.x-cx)<=viewX+pd.rx+36&&Math.abs(pz-cz)*slope<=viewZ+pd.ry+36){
          const glintCount=pd.sizeClass==="lake"?12:pd.sizeClass==="large"?9:6;
          for(let k=0;k<glintCount;k++){
            const ph=(time*0.55+k*0.17+pd.seed)%1;
            const ang=k*(Math.PI*2/glintCount)+pd.seed;
            const rad=0.20+0.52*((k*0.37)%1);
            const gx=pd.x+Math.cos(ang)*pd.rx*rad+Math.sin(time+k)*4;
            const gRow=pd.row+Math.sin(ang)*pd.ry*rad;
            const hw=4+Math.sin(ph*Math.PI)*6.5;
            pushFlat(gx,depth(gRow),hw,2.4,0,0.5);
          }
        }
        if(pd.tributary){
          const tb=pd.tributary;
          for(let k=0;k<3;k++){
            const u=0.24+k*0.26;
            const inv=1-u;
            const tx=inv*inv*tb.fromX+2*inv*u*tb.ctrlX+u*u*tb.toX;
            const tRow=inv*inv*tb.fromRow+2*inv*u*tb.ctrlRow+u*u*tb.toRow;
            const tz=depth(tRow);
            if(Math.abs(tx-cx)>viewX+24||Math.abs(tz-cz)*slope>viewZ+24)continue;
            const ph=(time*0.95+k*0.33+tb.seed)%1;
            const hw=3.5+Math.sin(ph*Math.PI)*4.5;
            pushFlat(tx,tz,hw,2.1,0,0.5);
          }
        }
      }
    }
    // Pulsing concentric ripples on every visible active fishing spot (plus subtle debris glint)!
    for(let i=0;i<gatherSpots.length;i++){
      const g=gatherSpots[i];
      if(g.harvestKind!=="fishing_spot"||g.charges<=0)continue;
      if(Math.abs(g.x-cx)>viewX+40||Math.abs(g.z-cz)*slope>viewZ+40)continue;
      const pulse=(time*0.85+(g.localNodeIdx*0.31))%1;
      const rad=7+pulse*15;
      pushFlat(g.x,g.z,rad,rad*0.75/slope,0.5,1);
      if(g.spotKind==="debris"){
        const glintPhase=(time*1.4+g.localNodeIdx*0.57)%1;
        const gOffX=Math.sin(time*1.9+g.localNodeIdx)*7;
        const gOffZ=Math.cos(time*1.5+g.localNodeIdx)*4;
        pushFlat(g.x+gOffX,g.z+gOffZ,2.4+Math.sin(glintPhase*Math.PI)*3.6,1.8,0,0.5);
      }
    }
    if(count===0){
      if(waterFxMesh.isEnabled()){
        waterFxMesh.subMeshes[0].indexCount=0;
        waterFxMesh.subMeshes[0].verticesCount=0;
        waterFxMesh.setEnabled(false);
      }
      return;
    }
    waterFxMesh.setEnabled(true);
    const pVb=waterFxMesh.getVertexBuffer(VertexBuffer.PositionKind);
    const uVb=waterFxMesh.getVertexBuffer(VertexBuffer.UVKind);
    if(pVb)pVb.updateDirectly(waterFxPos.subarray(0,count*12),0);
    if(uVb)uVb.updateDirectly(waterFxUvs.subarray(0,count*8),0);
    waterFxMesh.subMeshes[0].verticesCount=count*4;
    waterFxMesh.subMeshes[0].indexCount=count*6;
    waterFxBounds.reConstruct(waterFxMin.set(minX-4,0,minZ-4),waterFxMax.set(maxX+4,1,maxZ+4),waterFxMesh.getWorldMatrix());
    waterFxMesh.setBoundingInfo(waterFxBounds);
    if(waterFxMesh.subMeshes[0])waterFxMesh.subMeshes[0].setBoundingInfo(waterFxBounds);
  };

  return (time:number,cx:number,cz:number,heroX?:number,heroZ?:number)=>{
    const fadeDt=Math.min(0.05,Math.max(0,time-lastFadeTime));
    lastFadeTime=time;
    updateWaterShimmer(time,cx,cz,camera.orthoRight!,camera.orthoTop!);
    if(fallingTrees.size>0&&fadeDt>0){
      for(const item of fallingTrees){
        item.fallProgress+=fadeDt/0.68;
        if(item.fallProgress>=1){
          item.isFalling=false;
          release(item);
          nextUpdate=0;
        }else if(item.fadeMesh){
          const p=item.fallProgress;
          const ease=p*p;
          item.fadeMesh.rotation.z=-item.fallDir*ease*1.42;
          item.fadeMesh.visibility=p<0.68?1:Math.max(0,1-(p-0.68)/0.32);
        }
      }
    }
    if(fadingTrees.size>0&&fadeDt>0){
      // 3D camera: blocking trees vanish fast (to 0) and return quickly once the camera has passed.
      const is3dFade=devPersp.enabled&&perspFrozen;
      const fadeMin=is3dFade?0:TREE_FADE_ALPHA;
      for(const item of fadingTrees){
        // Re-check occlusion every frame for active/pending trees so exit restores immediately with zero 80ms lag.
        const stillCovered=shouldFadeTree(item,heroX,heroZ);
        item.occluded=stillCovered;
        if(stillCovered){
          item.occludedTime+=fadeDt;
          if(item.occludedTime>=(is3dFade?0.04:TREE_ENTER_DELAY)){
            if(item.fadeAlpha>fadeMin){
              item.fadeAlpha=Math.max(fadeMin,item.fadeAlpha-(is3dFade?10:TREE_FADE_IN_SPEED)*fadeDt);
            }
            if(item.fadeAlpha<0.995){
              if(!item.fadeMesh)ensureFadedMesh(item,item.lastFrame);
              else item.fadeMesh.visibility=item.fadeAlpha;
            }
          }
        }else{
          item.occludedTime=0;
          if(item.fadeAlpha>=0.995){
            fadingTrees.delete(item);
          }else{
            item.fadeAlpha=Math.min(1,item.fadeAlpha+TREE_FADE_OUT_SPEED*fadeDt);
            if(item.fadeAlpha>=0.995){
              item.fadeAlpha=1;
              fadingTrees.delete(item);
              ensureOpaqueMesh(item,item.frames,Math.max(0,item.fadeFrame));
            }else if(item.fadeMesh){
              item.fadeMesh.visibility=item.fadeAlpha;
            }
          }
        }
      }
    }
    if(time<nextUpdate)return;
    nextUpdate=time+.08;
    let viewX=camera.orthoRight!;
    let viewZ=camera.orthoTop!;
    const cull3d=devPersp.enabled&&perspFrozen;
    const fogCap=devPersp.backdrop?devPersp.renderDist:Math.min(devPersp.renderDist,Math.max(420,devPersp.fogEnd));
    if(devPersp.enabled){
      // Dev 3D camera: mount scenery out to the effective visible distance (capped by solid fog when backdrop is off).
      const ahead=Math.max(viewZ,effective3dDrawDist()),behind=viewZ;
      viewZ=(ahead+behind)*.5;
      cz+=((ahead-behind)*.5)/slope;
      viewX=Math.max(viewX,Math.min(activeCenterX+64,ahead*.8));
    }
    const zSpan=(viewZ+340)/slope;
    const minB=Math.floor((cz-zSpan)/BUCKET_Z);
    const maxB=Math.floor((cz+zSpan)/BUCKET_Z);
    for(const item of activeItems){
      const padX=item.casts?280:64;
      const padZ=item.casts?320:80;
      if(Math.abs(item.x-cx)>=viewX+padX || Math.abs(item.z-cz)*slope>=viewZ+padZ)release(item);
    }
    for(let a=0;a<atlasSlots.length;a++){
      atlasSlots[a].sceneryBatch.begin();
      atlasSlots[a].shadowBatch.begin();
    }
    for(let b=minB;b<=maxB;b++){
      const list=buckets.get(b);
      if(!list)continue;
      for(let i=0;i<list.length;i++)updateItem(list[i],time,cx,cz,viewX,viewZ,heroX,heroZ,cull3d,fogCap);
    }
    for(let a=0;a<atlasSlots.length;a++){
      atlasSlots[a].sceneryBatch.commit();
      atlasSlots[a].shadowBatch.commit();
    }
  };
}

