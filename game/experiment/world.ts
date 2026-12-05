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
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import woodland from "../woodland.json";
import placements from "./placements.json";
import footprints from "./footprints.json";
import {paint} from "./ground";

export const canvas=document.querySelector("canvas")!;
export const engine=new Engine(canvas,false,{stencil:true});
if(engine.webGLVersion<2) throw Error("WebGL 2 is required");
export const scene=new Scene(engine);
scene.skipPointerMovePicking=true;
export const V=Vector3;
const slope=Math.SQRT1_2;
export const depth=(row:number)=>(3648-row)/slope;
export const camera=new FreeCamera("Meadow",new V(0,800,-800),scene);
camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
camera.rotation.x=Math.PI/4;
camera.minZ=1; camera.maxZ=2400;
export let pixelsPerUnit=1;
export const desktopPointer=matchMedia("(hover: hover) and (pointer: fine)");
let devicePixelsPerUnit=1;
export function resize(){
  const ratio=window.devicePixelRatio || 1;
  const bounds=canvas.parentElement!.getBoundingClientRect();
  const scale=Math.max(1,Math.round(bounds.height*ratio/480));
  devicePixelsPerUnit=scale;
  pixelsPerUnit=desktopPointer.matches?1:(scale%2===0?2:1);
  const border=desktopPointer.matches?1:0;
  const magnification=scale/pixelsPerUnit;
  const width=Math.max(1,Math.floor(bounds.width*ratio/magnification))+2*border;
  const height=Math.max(1,Math.floor(bounds.height*ratio/magnification))+2*border;
  // An odd window size or fractional desktop zoom must not stretch the last pixel row.
  canvas.style.width=width*magnification/ratio+"px";
  canvas.style.height=height*magnification/ratio+"px";
  canvas.style.left=((Math.ceil(bounds.left*ratio)-border*magnification)/ratio-bounds.left)+"px";
  canvas.style.top=((Math.ceil(bounds.top*ratio)-border*magnification)/ratio-bounds.top)+"px";
  canvas.style.transform="";
  engine.setHardwareScalingLevel(magnification/ratio);
  engine.setSize(width,height);
  camera.orthoTop=engine.getRenderHeight()/(2*pixelsPerUnit); camera.orthoBottom=-camera.orthoTop;
  camera.orthoRight=engine.getRenderWidth()/(2*pixelsPerUnit); camera.orthoLeft=-camera.orthoRight;
}
resize();window.addEventListener("resize",resize);
desktopPointer.addEventListener("change",resize);
export function followCamera(x:number,z:number){
  const left=x-camera.orthoRight!,bottom=z*slope-camera.orthoTop!;
  const snappedX=Math.round(left*pixelsPerUnit)/pixelsPerUnit;
  const snappedY=Math.round(bottom*pixelsPerUnit)/pixelsPerUnit;
  camera.position.set(snappedX+camera.orthoRight!,800,(snappedY+camera.orthoTop!)/slope-800);
  if(desktopPointer.matches){
    // Present the residual pan in physical display pixels while the scene stays texel-aligned.
    const dx=Math.round((snappedX-left)*devicePixelsPerUnit)/devicePixelRatio;
    const dy=Math.round((bottom-snappedY)*devicePixelsPerUnit)/devicePixelRatio;
    canvas.style.transform=`translate3d(${dx}px,${dy}px,0)`;
  }
}
export const sun=new DirectionalLight("Daylight",new V(.36,-1,.33),scene);
sun.intensity=1.35;sun.shadowFrustumSize=820;sun.shadowMinZ=1;sun.shadowMaxZ=1800;
export const sky=new HemisphericLight("Sky",V.Up(),scene);sky.intensity=.85;
const shadows=new ShadowGenerator(1024,sun);
shadows.usePercentageCloserFiltering=true;
shadows.filteringQuality=ShadowGenerator.QUALITY_LOW;
// Anchor the shadow texel grid in light space as its coverage follows the player.
const lightForward=sun.direction.normalizeToNew();
const lightRight=V.Cross(V.Up(),lightForward).normalize();
const lightUp=V.Cross(lightForward,lightRight);
export function trackSun(x:number,z:number){
  const texel=sun.shadowFrustumSize/1024;
  const u=Math.round((lightRight.x*x+lightRight.z*z)/texel)*texel;
  const v=Math.round((lightUp.x*x+lightUp.z*z)/texel)*texel;
  const d=lightForward.x*x+lightForward.z*z-900;
  sun.position.set(lightRight.x*u+lightUp.x*v+lightForward.x*d,
    lightRight.y*u+lightUp.y*v+lightForward.y*d,
    lightRight.z*u+lightUp.z*v+lightForward.z*d);
}
shadows.bias=.00015;shadows.normalBias=.08;shadows.setDarkness(.22);
const textures=new Map<string,Texture>();
export function texture(url:string){
  if(!textures.has(url))textures.set(url,new Texture(url,scene,true,true,Texture.NEAREST_SAMPLINGMODE));
  return textures.get(url)!;
}
export function spriteMaterial(id:string,url:string){
  const m=new PBRMaterial(id,scene);
  m.albedoTexture=texture(url);m.albedoTexture.hasAlpha=true;
  m.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHATEST;m.alphaCutOff=.45;
  m.metallic=0;m.roughness=1;m.backFaceCulling=false;m.twoSidedLighting=true;
  return m;
}
export function upright(id:string,size:number,foot:number,mat:PBRMaterial){
  const m=MeshBuilder.CreatePlane(id,{size},scene);
  m.bakeTransformIntoVertices(Matrix.Translation(0,foot,0));
  m.scaling.y=1/slope;m.material=mat;m.isPickable=false;m.receiveShadows=true;
  return m;
}
export function cast(m:Mesh|InstancedMesh){shadows.addShadowCaster(m,false)}
export const terrain=MeshBuilder.CreateGround("Wildflower Meadow",{width:640,height:depth(0),subdivisions:1},scene);
terrain.position.set(320,0,depth(0)/2);
terrain.computeWorldMatrix(true);
terrain.receiveShadows=true;
export const height=(x:number,z:number)=>terrain.getHeightAtCoordinates(x,z);
export async function setupWorld(){
  const sheet=new Image();sheet.src="meadow/woodland/21940b27-4343-4eb1-b799-9497cd5b72a1.png";await sheet.decode();
  const surface=document.createElement("canvas");surface.width=640;surface.height=3648;
  paint(surface.getContext("2d")!,sheet);
  const ground=new PBRMaterial("Painted terrain",scene);
  const tex=new DynamicTexture("Road",surface,scene,false,Texture.NEAREST_SAMPLINGMODE);
  tex.update();ground.albedoTexture=tex;ground.roughness=1;ground.metallic=0;terrain.material=ground;
  return scenery();
}

const rhythms={
  tree:[.42,12,30], grass:[.28,7,20], flowers:[.32,10,24],
  tent:[.38,60,150], campfire:[.14,0,0]
} as const;
function scenery(){
  const sources=new Map<string,Mesh[]>();
  const items=placements.map(entry=>{
    const [key,x,row]=entry as [string,number,number];
    const prop=woodland.scenery.find(p=>key.startsWith(p.id))!;
    const kind=prop.family.includes("tent")?"tent":prop.family.includes("campfire")&&!prop.abandoned?"campfire":prop.kind;
    const rhythm=rhythms[kind as keyof typeof rhythms];
    let frames=sources.get(key);
    if(!frames){
      const file=rhythm?prop.file.replace(".png","-ambient.png"):prop.file.replace(".png",key.slice(prop.id.length)+".png");
      const material=spriteMaterial(key,file);
      if(kind==="campfire"){
        material.emissiveTexture=texture(prop.file.replace(".png","-emission.png"));
        material.emissiveColor.set(1,.89,.73);
      }
      // Measured at the material's alpha cutoff across all five tree frames.
      // Log entries are the diagonal silhouettes, measured from their opaque pixels.
      const foot=(footprints as Record<string,number>)[key];
      frames=Array.from({length:rhythm?5:1},(_,frame)=>{
        const mesh=upright(key+" frame "+frame,prop.size,(foot??Math.round(prop.size*.92))-prop.size/2,material);
        if(prop.kind==="log"&&foot!==undefined){
          // Lay the painted length along the ground. Trading height for depth
          // preserves the silhouette in this fixed 45-degree camera.
          const vertices=mesh.getVerticesData(VertexBuffer.PositionKind)!;
          const normals=mesh.getVerticesData(VertexBuffer.NormalKind)!;
          const normal=new V(0,.90,-.10).normalize();
          for(let i=0;i<vertices.length;i+=3){
            const h=vertices[i+1];
            vertices[i+1]=h*.10+.15;
            vertices[i+2]=h*.90/slope;
            normals[i]=0;normals[i+1]=normal.y/slope;normals[i+2]=normal.z;
          }
          mesh.setVerticesData(VertexBuffer.PositionKind,vertices);
          mesh.setVerticesData(VertexBuffer.NormalKind,normals);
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
    }
    const z=depth(row);
    const start=rhythm?rhythm[1]+Math.random()*(rhythm[2]-rhythm[1]):0;
    return {key,x,z,casts:kind!=="grass"&&kind!=="flowers",y:height(x,z),frames,rhythm,start,phase:Math.floor(Math.random()*5),instance:null as InstancedMesh|null};
  });
  let nextUpdate=0;
  return (time:number,cx:number,cz:number)=>{
    if(time<nextUpdate)return;
    nextUpdate=time+.08;
    for(const item of items){
      // Include tall crowns and offscreen casters whose shadows reach into view.
      const nearby=Math.abs(item.x-cx)<camera.orthoRight!+300 && Math.abs(item.z-cz)*slope<camera.orthoTop!+360;
      let frame=0;
      if(item.rhythm){
        const [seconds,min,max]=item.rhythm;
        if(!max)frame=(Math.floor(time/seconds)+item.phase)%5;
        else if(time>=item.start){
          const step=Math.floor((time-item.start)/seconds);
          if(step>=8)item.start=time+min+Math.random()*(max-min);
          else frame=Math.min(step,8-step);
        }
      }
      const source=item.frames[frame];
      if(item.instance&&(!nearby||item.instance.sourceMesh!==source)){
        shadows.removeShadowCaster(item.instance,false);
        item.instance.dispose();
        item.instance=null;
      }
      if(nearby&&!item.instance){
        const mesh=new InstancedMesh(item.key,source);
        mesh.position.set(item.x,item.y,item.z);
        mesh.isPickable=false;
        mesh.freezeWorldMatrix();
        if(item.casts)cast(mesh);
        item.instance=mesh;
      }
    }
  };
}

