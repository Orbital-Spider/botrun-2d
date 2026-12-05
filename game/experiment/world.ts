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
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import additions from "./library.json";
import woodland from "../woodland.json";
import placements from "./placements.json";
import footprints from "./footprints.json";
import shadowTable from "./shadows.json";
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
export const sun=new DirectionalLight("Daylight",new V(.36,-1,-.33),scene);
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
shadows.bias=-.002;shadows.normalBias=0;shadows.setDarkness(.22);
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
  // Light every card from its sun-facing side: the sun shines from behind the camera-facing
  // fronts, and painted sprites carry their own shading.
  m.setVerticesData(VertexBuffer.NormalKind,m.getVerticesData(VertexBuffer.NormalKind)!.map((n,i)=>i%3===2?-n:n));
  m.scaling.y=1/slope;m.material=mat;m.isPickable=false;m.receiveShadows=true;
  return m;
}
export function cast(m:Mesh|InstancedMesh){shadows.addShadowCaster(m,false)}
export function uncast(m:Mesh|InstancedMesh){shadows.removeShadowCaster(m,false)}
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

// A card stands at an object's front contact, but a rock or bush seen in three-quarter view
// has depth: its mass sits further back. Each solid object therefore casts through a hidden
// copy of its card, set back by the asset's shadow depth (sprite rows) and optionally
// shortened, so the shadow starts inside the footprint, behind the sprite. Humans and
// objects with depth 0 and full height cast from their visible card.
export const SHADOW_ONLY=0x10000000;
export type ShadowSpec={depth:number,height:number};
export const shadowSpecs=shadowTable as Record<string,ShadowSpec>;
export function defaultShadow(key:string):ShadowSpec{
  const p=props.find(q=>key.startsWith(q.id))!,f=p.family,size=p.size;
  if(p.kind==="log"&&diagonalLogs.has(key))return {depth:0,height:1};
  if(/tent/.test(f))return {depth:Math.round(size*.05),height:1};
  if(p.kind==="fence")return {depth:0,height:1};
  if(p.kind==="barricade")return {depth:2,height:1};
  if(p.kind==="rock"||/boulder|crumbling/.test(f))return {depth:Math.round(size*.2),height:.85};
  if(/bush|sap/.test(f))return {depth:Math.round(size*.15),height:1};
  if(p.kind==="firewood")return {depth:Math.round(size*.12),height:.9};
  if(p.kind==="log")return {depth:Math.round(size*.12),height:1};
  if(/twig|branch/.test(f))return {depth:2,height:1};
  return {depth:0,height:1};
}
export const shadowOf=(key:string)=>shadowSpecs[key]??defaultShadow(key);

// Fences, barricades, firewood stacks and tents run into depth: a diagonal fence's posts
// touch the ground along a slanted line on screen. Their caster is rebuilt from the sprite:
// every pixel column stands on the ground where the sprite's base line is under it, set
// back by how far that base sits above the front contact. The base line joins the columns
// that reach lowest locally (posts, stack bottoms) so gaps under rails are bridged.
const contourKind=(p:{kind:string,family:string})=>p.kind==="fence"||p.kind==="barricade"||p.kind==="firewood"||/tent/.test(p.family);
const contourMeshes=new Map<string,Mesh>();
function contourCaster(key:string,url:string,size:number,foot:number){
  const known=contourMeshes.get(key);if(known)return known;
  const mesh=new Mesh(key+" contour",scene);
  const blank=new VertexData();blank.positions=[0,0,0,0,0,0,0,0,0];blank.indices=[0,1,2];blank.uvs=[0,0,0,0,0,0];blank.normals=[0,0,1,0,0,1,0,0,1];
  blank.applyToMesh(mesh,true);
  const m=new PBRMaterial(key+" contour",scene);
  m.albedoTexture=texture(url);m.albedoTexture.hasAlpha=true;m.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHATEST;m.alphaCutOff=.45;
  m.backFaceCulling=false;m.unlit=true;
  mesh.material=m;mesh.layerMask=SHADOW_ONLY;mesh.receiveShadows=false;mesh.isPickable=false;mesh.position.y=-1000;
  contourMeshes.set(key,mesh);
  const img=new Image();img.src=url;
  img.decode().then(()=>{
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const g=c.getContext("2d")!;g.drawImage(img,0,0);
    const a=g.getImageData(0,0,c.width,c.height).data,W=c.width,H=c.height,k=size/W,footT=foot/k,R=Math.max(2,Math.round(W/16));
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
      const n=pos.length/3,b0=edge(x),b1=edge(x+1),l=-size/2+x*k,r=l+k;
      const z0=(footT-b0)*k/slope,z1=(footT-b1)*k/slope;
      pos.push(l,0,z0, r,0,z1, r,b1*k/slope,z1, l,b0*k/slope,z0);
      uv.push(x/W,1-b0/H, (x+1)/W,1-b1/H, (x+1)/W,1, x/W,1);
      nrm.push(0,0,1,0,0,1,0,0,1,0,0,1);
      idx.push(n,n+1,n+2,n,n+2,n+3);
    }
    const data=new VertexData();data.positions=pos;data.uvs=uv;data.indices=idx;data.normals=nrm;
    data.applyToMesh(mesh,true);mesh.refreshBoundingInfo();
  }).catch(()=>{});
  return mesh;
}

const diagonalLogs=new Set<string>(["0bd7dcfa-c160-4727-a42e-460d1cb0fc4e","45548c96-25d6-4c6c-9060-6e8aa02cc895","71b36549-5e94-4071-8ebc-f4c0f62b2625","9b5fdabc-2a15-4ad5-a45b-2d2b2ba85e78","93412b2a-6831-44bd-8ee3-541953814cac","a549ea7e-997b-490b-b8cb-46af2295ec24"]);
const rhythms={
  tree:[.42,12,30], grass:[.28,7,20], flowers:[.32,10,24],
  tent:[.38,60,150], campfire:[.14,0,0]
} as const;
export const props=[...woodland.scenery,...additions];
export type FireSpot={key:string,x:number,row:number,sx:number,sy:number};
export const litFire=(key:string)=>woodland.scenery.some(p=>p.id===key&&p.family.includes("campfire")&&!("abandoned" in p&&p.abandoned));
export const fires:FireSpot[]=(placements as Placement[]).flatMap(([key,x,row,sx=1,sy=1])=>litFire(key)?[{key,x,row,sx,sy}]:[]);
export const fireMaterials:PBRMaterial[]=[];
// Optional scaleX and scaleY follow the position. A missing scale is 1.
export type Placement=[string,number,number]|[string,number,number,number,number];
export const footOf=(key:string,size:number)=>(footprints as Record<string,number>)[key]??Math.round(size*.92);
// Live access for the dev-only map editor. Gameplay never calls these.
export const editable={add(_:Placement){},move(_i:number,_x:number,_row:number){},scale(_i:number,_sx:number,_sy:number){},remove(_i:number){},replace(_:Placement[]){},shadow(_key:string,_spec:ShadowSpec|null){}};
function scenery(){
  const sources=new Map<string,Mesh[]>();
  // Hidden casters need their own visible source: the shadow pass skips instances of the hidden frame meshes.
  const shadowSources=new Map<string,Mesh[]>();
  const shadowFrames=(key:string,frames:Mesh[])=>shadowSources.get(key)??shadowSources.set(key,frames.map((f,i)=>{
    const c=f.clone(key+" shadow frame "+i)!;c.isVisible=true;c.layerMask=SHADOW_ONLY;c.receiveShadows=false;c.position.set(0,-1000,0);return c;
  })).get(key)!;
  const makeItem=(entry:Placement,index:number)=>{
    const [key,x,row,sx=1,sy=1]=entry;
    const prop=props.find(p=>key.startsWith(p.id))!;
    const kind=prop.family.includes("tent")?"tent":prop.family.includes("campfire")&&!("abandoned" in prop && prop.abandoned)?"campfire":prop.kind;
    const leafy=/bush|sap/.test(prop.family);
    const rhythm=leafy?rhythms.tree:rhythms[kind as keyof typeof rhythms];
    let frames=sources.get(key);
    if(!frames){
      const file=prop.file.replace(".png",key.slice(prop.id.length)+(rhythm?"-ambient.png":".png"));
      const material=spriteMaterial(key,file);
      if(kind==="campfire"){
        material.emissiveTexture=texture(prop.file.replace(".png","-emission.png"));
        material.unlit=true;
        material.emissiveColor.set(.12,.10,.07);
        fireMaterials.push(material);
      }
      // Measured at the material's alpha cutoff across all five tree frames.
      // Log entries are the diagonal silhouettes, measured from their opaque pixels.
      const foot=(footprints as Record<string,number>)[key];
      frames=Array.from({length:rhythm?5:1},(_,frame)=>{
        const mesh=upright(key+" frame "+frame,prop.size,(foot??Math.round(prop.size*.92))-prop.size/2,material);
        if(kind==="campfire")mesh.receiveShadows=false;
        if((prop.kind==="log"&&diagonalLogs.has(key)) || kind==="tent"){
          // Lay the painted length along the ground. Trading height for depth
          // preserves the silhouette in this fixed 45-degree camera.
          const vertices=mesh.getVerticesData(VertexBuffer.PositionKind)!;
          const normals=mesh.getVerticesData(VertexBuffer.NormalKind)!;
          const flat=prop.kind==="log"?.90:kind==="tent"?.24:.12;
          // Normals face the sun side (+z) so painted fronts keep the same light as before the sun moved behind them.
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
    // A stable per-placement depth tiebreak keeps overlapping cards on the same row from z-fighting.
    const z=depth(row)+((index*0.6180339)%1)*.1;
    const start=rhythm?rhythm[1]+Math.random()*(rhythm[2]-rhythm[1]):0;
    const casts=kind!=="campfire"&&kind!=="grass"&&kind!=="flowers"&&!("abandoned" in prop&&prop.abandoned);
    const contour=casts&&contourKind(prop)?contourCaster(key,prop.file.replace(".png",key.slice(prop.id.length)+".png"),prop.size,footOf(key,prop.size)):null;
    return {key,x,row,sx,sy,index,z,contour,shadow:null as InstancedMesh|null,casts,y:height(x,z),frames,rhythm,start,phase:Math.floor(Math.random()*5),instance:null as InstancedMesh|null};
  };
  type Item=ReturnType<typeof makeItem>;
  let items=(placements as Placement[]).map(makeItem);
  // Scale about the foot, which sits at the mesh origin, so scaled sprites stay grounded.
  const grow=(m:InstancedMesh,item:Item)=>{m.scaling.x*=item.sx;m.scaling.y*=item.sy;m.scaling.z*=item.sy};
  let nextUpdate=0;
  const release=(item:Item)=>{
    if(item.instance){shadows.removeShadowCaster(item.instance,false);item.instance.dispose();item.instance=null;}
    if(item.shadow){shadows.removeShadowCaster(item.shadow,false);item.shadow.dispose();item.shadow=null;}
  };
  editable.add=entry=>{items.push(makeItem(entry,items.length));nextUpdate=0};
  editable.remove=i=>{release(items[i]);items.splice(i,1);nextUpdate=0};
  editable.move=(i,x,row)=>{const item=items[i];release(item);item.x=x;item.row=row;item.z=depth(row)+((item.index*0.6180339)%1)*.1;item.y=height(x,item.z);nextUpdate=0};
  editable.scale=(i,sx,sy)=>{const item=items[i];release(item);item.sx=sx;item.sy=sy;nextUpdate=0};
  editable.shadow=(key,spec)=>{if(spec)shadowSpecs[key]=spec;else delete shadowSpecs[key];items.forEach(i=>{if(i.key===key)release(i)});nextUpdate=0};
  editable.replace=list=>{items.forEach(release);items=list.map(makeItem);nextUpdate=0};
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
      if(item.instance&&(!nearby||item.instance.sourceMesh!==source))release(item);
      if(nearby&&!item.instance){
        const mesh=new InstancedMesh(item.key,source);
        mesh.position.set(item.x,item.y,item.z);grow(mesh,item);
        mesh.isPickable=false;mesh.freezeWorldMatrix();
        item.instance=mesh;
        if(item.casts){
          const spec=shadowOf(item.key);
          if(!item.contour&&!spec.depth&&spec.height===1)cast(mesh);
          else{
            const twin=new InstancedMesh(item.key+" shadow",item.contour??shadowFrames(item.key,item.frames)[item.frames.indexOf(source)]);
            twin.position.set(item.x,item.y,item.z+spec.depth*item.sy/slope);grow(twin,item);twin.scaling.y*=spec.height;
            twin.layerMask=SHADOW_ONLY;twin.isPickable=false;twin.freezeWorldMatrix();
            cast(twin);item.shadow=twin;
          }
        }
      }
    }
  };
}

