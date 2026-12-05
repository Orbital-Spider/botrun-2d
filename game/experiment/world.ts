import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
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
import {paint,road} from "./ground";

export const canvas=document.querySelector("canvas")!;
export const engine=new Engine(canvas,false,{stencil:true});
if(engine.webGLVersion<2) throw Error("WebGL 2 is required");
export const scene=new Scene(engine);
export const V=Vector3;
const slope=Math.SQRT1_2;
export const depth=(row:number)=>(3648-row)/slope;
export const camera=new FreeCamera("Meadow",new V(0,800,-800),scene);
camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
camera.rotation.x=Math.PI/4;
camera.minZ=1; camera.maxZ=2400;
export function resize(){
  engine.setHardwareScalingLevel(Math.max(1,canvas.clientHeight/480));
  engine.resize();
  camera.orthoTop=240; camera.orthoBottom=-240;
  camera.orthoRight=240*canvas.clientWidth/canvas.clientHeight;camera.orthoLeft=-camera.orthoRight;
}
resize();window.addEventListener("resize",resize);
export const sun=new DirectionalLight("Daylight",new V(.6,-1,.55),scene);
sun.intensity=1.35;sun.shadowFrustumSize=820;sun.shadowMinZ=1;sun.shadowMaxZ=1800;
export const sky=new HemisphericLight("Sky",V.Up(),scene);sky.intensity=.85;
const shadows=new ShadowGenerator(1024,sun);
shadows.bias=.00015;shadows.normalBias=.08;shadows.setDarkness(.22);
const textures=new Map<string,Texture>();
export function texture(url:string){
  if(!textures.has(url))textures.set(url,new Texture(url,scene,true,true,Texture.NEAREST_SAMPLINGMODE));
  return textures.get(url)!;
}
export function spriteMaterial(id:string,url:string,normal?:string){
  const m=new PBRMaterial(id,scene);
  m.albedoTexture=texture(url);m.albedoTexture.hasAlpha=true;
  m.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHATEST;m.alphaCutOff=.45;
  m.metallic=0;m.roughness=1;m.backFaceCulling=false;m.twoSidedLighting=true;
  if(normal)m.bumpTexture=texture(normal);
  return m;
}
export function upright(id:string,size:number,foot:number,mat:PBRMaterial){
  const m=MeshBuilder.CreatePlane(id,{size},scene);
  m.bakeTransformIntoVertices(Matrix.Translation(0,foot,0));
  m.scaling.y=1/slope;m.material=mat;m.isPickable=false;m.receiveShadows=true;
  return m;
}
export function cast(m:Mesh){shadows.addShadowCaster(m,false)}
export const terrain=MeshBuilder.CreateGround("Wildflower Meadow",{width:640,height:depth(0),subdivisionsX:40,subdivisionsY:228,updatable:true},scene);
terrain.position.set(320,0,depth(0)/2);
const points=terrain.getVerticesData(VertexBuffer.PositionKind)!;
for(let i=0;i<points.length;i+=3){
  const radius=Math.hypot((points[i]+320-road(3170))/110,(points[i+2]+terrain.position.z-depth(3170))/170);
  points[i+1]=radius<1?14*(1+Math.cos(Math.PI*radius)):0;
}
const normals:number[]=[];
VertexData.ComputeNormals(points,terrain.getIndices()!,normals);
terrain.updateVerticesData(VertexBuffer.PositionKind,points,true);
terrain.updateVerticesData(VertexBuffer.NormalKind,normals);
terrain.computeWorldMatrix(true);terrain.updateCoordinateHeights();terrain.receiveShadows=true;
export const height=(x:number,z:number)=>terrain.getHeightAtCoordinates(x,z);
export async function setupWorld(){
  const sheet=new Image();sheet.src="meadow/woodland/21940b27-4343-4eb1-b799-9497cd5b72a1.png";await sheet.decode();
  const surface=document.createElement("canvas");surface.width=640;surface.height=3648;
  paint(surface.getContext("2d")!,sheet);
  const ground=new PBRMaterial("Painted terrain",scene);
  const tex=new DynamicTexture("Road",surface,scene,false,Texture.NEAREST_SAMPLINGMODE);
  tex.update();ground.albedoTexture=tex;ground.roughness=1;ground.metallic=0;terrain.material=ground;
  const prototypes=new Map<string,Mesh>();
  for(const entry of placements){
    const [key,x,row]=entry as [string,number,number];
    const prop=woodland.scenery.find(p=>key.startsWith(p.id))!;
    let source=prototypes.get(key);
    if(!source){
      const file=prop.file.replace(".png",key.slice(prop.id.length)+".png");
      const normal=key==="8ff76fd8-641a-42c0-888c-8f12fcd9f764"?"tree":key==="d1d85d29-3ecf-4cf3-9d7b-a9e77ab5e1a0"?"rock":"";
      source=upright(key,prop.size,Math.round(prop.size*.92)-prop.size/2,spriteMaterial(key,file,normal&&"normals/"+normal+".png"));
      prototypes.set(key,source);source.isVisible=false;
      if(["tree","fence","prop"].includes(prop.kind)&&!prop.family.includes("campfire"))cast(source);
    }
    const m=source.createInstance(key);const z=depth(row);m.position.set(x,height(x,z),z);m.isPickable=false;m.freezeWorldMatrix();
  }
}


