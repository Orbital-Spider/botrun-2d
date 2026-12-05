import Phaser from "phaser";
import woodland from "./woodland.json";

const directions = ["east","south-east","south","south-west","west","north-west","north","north-east"];
const directionOf = (dx,dy) => directions[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
const walk = /walk|move/i;
const attack = /attack|punch|slash|strike|kick|swing|thrust|jab|combat/i;
const idle = /idle|breath/i;
const ambientTiming={
  tree:{frameMs:420,minRest:12000,maxRest:30000},
  flowers:{frameMs:320,minRest:10000,maxRest:24000},
  grass:{frameMs:280,minRest:7000,maxRest:20000},
  campfire:{frameMs:140,continuous:true},
  tent:{frameMs:380,minRest:60000,maxRest:150000}
};
function timingFor(prop){
  if(prop.family.includes("campfire"))return prop.abandoned?null:ambientTiming.campfire;
  if(prop.family.includes("tent"))return ambientTiming.tent;
  return ambientTiming[prop.kind];
}

// Project sprite height down and right from its ground anchor.
const sunlight={castX:.42,castY:.26};

function contactShadow(frame,cache,startRow=0){
  if(cache.has(frame))return cache.get(frame);
  const mask=document.createElement("canvas");
  mask.width=frame.cutWidth;
  mask.height=frame.cutHeight;
  const ctx=mask.getContext("2d");
  const rows=mask.height-startRow;
  ctx.drawImage(frame.source.image,frame.cutX,frame.cutY+startRow,mask.width,rows,0,startRow,mask.width,rows);
  ctx.globalCompositeOperation="source-in";
  ctx.fillStyle="rgba(0,0,0,.24)";
  ctx.fillRect(0,0,mask.width,mask.height);
  cache.set(frame,mask);
  return mask;
}

// A rock cluster can have several ground contacts even in one pixel column.
// Project each solid span from its own lower edge. Fence rails instead share
// the sloping ground line between the feet of the posts.
function projectProp(textures,key,w,h,alpha,fence){
  const width=w+Math.ceil(h*sunlight.castX)+1;
  const height=h+Math.ceil(h*sunlight.castY)+1;
  const texture=textures.createCanvas(key,width,height);
  const ctx=texture.context;
  const output=ctx.createImageData(width,height);
  const feet=new Int16Array(w).fill(-1);
  if(fence){
    for(let x=0;x<w;x++){
      for(let y=h-1;y>=0;y--){
        if(alpha[4*(y*w+x)+3]>=128){feet[x]=y;break;}
      }
    }
    // Interpolate across elevated rail spans using the lower convex hull.
    const posts=[];
    for(let x=0;x<w;x++){
      if(feet[x]<0)continue;
      while(posts.length>=2){
        const a=posts[posts.length-2],b=posts[posts.length-1];
        if((feet[b]-feet[a])*(x-b)>(feet[x]-feet[b])*(b-a))break;
        posts.pop();
      }
      posts.push(x);
    }
    for(let i=1;i<posts.length;i++){
      const a=posts[i-1],b=posts[i];
      for(let x=a+1;x<b;x++)feet[x]=Math.round(feet[a]+(feet[b]-feet[a])*(x-a)/(b-a));
    }
  }
  for(let x=0;x<w;x++){
    let base=-1;
    for(let y=h-1;y>=0;y--){
      if(alpha[4*(y*w+x)+3]<128){base=-1;continue;}
      if(base<0)base=fence?feet[x]:y;
      const rise=base-y;
      const sx=x+Math.round(rise*sunlight.castX),sy=base+Math.round(rise*sunlight.castY);
      output.data[4*(sy*width+sx)+3]=97;
    }
  }
  ctx.putImageData(output,0,0);
  texture.refresh();
  texture.offsetX=0;
  texture.offsetY=0;
  return texture;
}

function projectFrame(textures,key,frame,footprintInset){
  const w=frame.cutWidth,h=frame.cutHeight;
  const mask=document.createElement("canvas");
  mask.width=w;
  mask.height=h;
  const ink=mask.getContext("2d");
  ink.drawImage(frame.source.image,frame.cutX,frame.cutY,w,h,0,0,w,h);
  const alpha=ink.getImageData(0,0,w,h).data;
  if(footprintInset==="contour" || footprintInset==="posts"){
    return projectProp(textures,key,w,h,alpha,footprintInset==="posts");
  }
  let first=3,last=alpha.length-1;
  while(first<last && alpha[first]<128)first+=4;
  while(last>first && alpha[last]<128)last-=4;
  const top=Math.floor(first/(4*w)),base=Math.floor(last/(4*w));
  ink.globalCompositeOperation="source-in";
  ink.fillStyle="#000";
  ink.fillRect(0,0,w,h);
  const margin=Math.ceil(h*sunlight.castX)+1;
  const texture=textures.createCanvas(key,w+margin*2,Math.ceil(h*sunlight.castY)+3);
  const ctx=texture.context;
  const baseline=1+Math.ceil((h-1-base)*sunlight.castY);
  ctx.imageSmoothingEnabled=false;
  ctx.globalAlpha=.38;
  ctx.transform(1,0,-sunlight.castX,-sunlight.castY,margin,baseline);
  ctx.drawImage(mask,0,-base);
  texture.refresh();
  texture.offsetX=-margin;
  texture.offsetY=base-baseline-Math.round((base-top)*footprintInset);
  return texture;
}

export class Meadow extends Phaser.Scene {
  preload() {
    for(const prop of woodland.scenery){
      if(timingFor(prop)){
        this.load.spritesheet(prop.id,prop.file.replace(".png","-ambient.png"),{frameWidth:prop.size,frameHeight:prop.size});
      }else this.load.image(prop.id,prop.file);
      if(prop.kind==="fence")for(const dir of directions){
        if(dir!=="south")this.load.image(prop.id+"-"+dir,prop.file.replace(".png","-"+dir+".png"));
      }
    }
    for(const chest of woodland.chests)for(const file of Object.values(chest.frames))this.load.image(file,file);
    this.load.image("wildflower-meadow","meadow/woodland/21940b27-4343-4eb1-b799-9497cd5b72a1.png");
    const loadCandidates = () => {
      this.load.json("candidates","walks/models.json");
      this.load.once("filecomplete-json-candidates",(_key,_type,models)=>{
        for(const m of models) for(let i=0;i<m.frames;i++){
          const file="walks/"+m.key+"/"+i+".png";
          this.load.image(file,file);
        }
      });
    };
    const catalogFailed = file => {
      if(file.key !== "catalog") return;
      this.load.off("loaderror",catalogFailed);
      this.load.off("filecomplete-json-catalog",catalogLoaded);
      loadCandidates();
    };
    const catalogLoaded = (_key,_type,catalog) => {
      this.load.off("loaderror",catalogFailed);
      if(!catalog.models.length) loadCandidates();
      for(const model of catalog.models) for(const clip of model.clips) {
        for (const file of clip.files) this.load.image(file,file);
      }
    };
    this.load.once("filecomplete-json-catalog",catalogLoaded);
    this.load.on("loaderror",catalogFailed);
    this.load.json("catalog","meadow/catalog.json");
  }
  create(){
    const catalog=this.cache.json.get("catalog");
    const imported=(catalog?.models ?? []).slice().sort((a,b)=>b.clips.length-a.clips.length);
    this.models=imported.length ? imported : this.cache.json.get("candidates").map(m=>({
      id:m.key, clips:[{action:"walking",direction:"south",files:Array.from({length:m.frames},(_,i)=>"walks/"+m.key+"/"+i+".png")}]
    }));
    for(const model of this.models) for(const clip of model.clips){
      clip.key=clip.files.join("|");
      if(!this.anims.exists(clip.key)) this.anims.create({key:clip.key,frames:clip.files.map(key=>({key})),frameRate:8,repeat:/death|kick|jab|punch/.test(clip.action)?0:-1});
    }
    for(const chest of woodland.chests){
      if(!this.anims.exists(chest.id))this.anims.create({key:chest.id,
        frames:directions.map(dir=>({key:chest.frames[dir]})),frameRate:4,repeat:-1});
    }
    this.drops=[];
    this.scenery=this.add.group();
    this.hero=this.actor(this.models[0]);
    this.enemies=Array.from({length:7},()=>this.actor(this.models[1]||this.models[0]));
    this.target=null;
    this.worldWidth=0;
    this.worldHeight=0;
    this.layout();
    this.hud(this.hero);
    this.cameras.main.startFollow(this.hero.sprite,true);
    this.events.once("shutdown",()=>this.textures.remove("meadow-ground"));
    this.scale.on("resize",this.layout,this);
    this.events.once("shutdown",()=>this.scale.off("resize",this.layout,this));
    this.input.on("pointerdown",p=>{
      if(!this.hero.hp)return;
      this.target={x:Phaser.Math.Clamp(p.worldX,12,this.worldWidth-12),y:Phaser.Math.Clamp(p.worldY,58,this.worldHeight-3)};
    });
  }
  actor(model){
    const sprite=this.add.sprite(0,0,model.clips[0].files[0]).setOrigin(.5,.90);
    const standing=model.clips.find(c=>c.action==="idle") ?? model.clips[0];
    const bodySize=this.textures.getFrame(standing.files[0]).realHeight;
    this.movingShadow(sprite);
    return {model,sprite,bodySize,position:new Phaser.Math.Vector2(),hp:100,face:"south",nextHit:0,poseUntil:0,
      bar:this.add.graphics(),level:this.add.text(0,0,"Lv 1",{fontFamily:"monospace",fontSize:"8px",color:"#fff5d7",stroke:"#211c17",strokeThickness:2}).setOrigin(.5,1)};
  }
  movingShadow(sprite){
    const sync=this.objectShadow(sprite,0);
    this.events.on("postupdate",sync);
    sprite.once("destroy",()=>this.events.off("postupdate",sync));
  }
  objectShadow(sprite,footprintInset=.12){
    const shadow=this.add.image(sprite.x,sprite.y,sprite.texture.key).setOrigin(0).setDepth(-.5);
    const sync=()=>{
      const frame=sprite.frame;
      const key="ground-shadow:"+footprintInset+":"+frame.texture.key+":"+frame.name;
      if(shadow.texture.key!==key){
        if(!this.textures.exists(key))projectFrame(this.textures,key,frame,footprintInset);
        shadow.setTexture(key);
      }
      shadow.setPosition(Math.round(sprite.x-sprite.displayOriginX)+shadow.texture.offsetX,
        Math.round(sprite.y-sprite.displayOriginY)+shadow.texture.offsetY);
    };
    sync();
    sprite.once("destroy",()=>shadow.destroy());
    return sync;
  }
  layout(){
    const w=Math.max(640,Math.ceil(this.scale.width/64)*64,this.worldWidth);
    const h=Math.max(3648,Math.ceil(this.scale.height/64)*64,this.worldHeight);
    if(w===this.worldWidth && h===this.worldHeight)return;
    const first=this.worldWidth===0;
    this.worldWidth=w;
    this.worldHeight=h;
    this.cameras.main.setBounds(0,0,w,h);
    if(first){
      const y=h-320;
      this.hero.position.set(this.road(y),y);
      this.enemies.forEach((enemy,i)=>{
        const base=y-160-i*490;
        enemy.position.set(this.road(base),base);
      });
    }
    this.paintGround();
    this.plant();
  }
  road(y){
    y-=2432;
    return this.worldWidth/2+49*Math.sin(y/179+.7)+25*Math.sin(y/83)+13*Math.sin(y/49+1.4);
  }
  pathRadius(y){
    y-=2432;
    return Math.round(30+5*Math.sin(y/119+.3)+3*Math.sin(y/53)+2*Math.sin(y/17));
  }
  paintGround(){
    const size=64;
    const w=this.worldWidth,h=this.worldHeight;
    let texture=this.textures.exists("meadow-ground") && this.textures.get("meadow-ground");
    if(!texture){
      texture=this.textures.createCanvas("meadow-ground",w,h);
      this.add.image(0,0,"meadow-ground").setOrigin(0).setDepth(-1);
    }else if(texture.width!==w || texture.height!==h)texture.setSize(w,h);
    const ctx=texture.context,sheet=this.textures.get("wildflower-meadow").getSourceImage();
    // Frame 6 is meadow; frames 7 and 8 carry the two grass-to-dirt edges.
    for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
      ctx.drawImage(sheet,2*size,size,size,size,x,y,size,size);
    }
    for(let y=0;y<h;y++){
      const center=Math.round(this.road(y)),radius=this.pathRadius(y);
      const left=center-radius,right=center+radius,half=size/2,row=y%size;
      const span=Math.min(size,radius+half);
      ctx.drawImage(sheet,3*size,size+row,span,1,left-half,y,span,1);
      ctx.drawImage(sheet,size-span,2*size+row,span,1,right+half-span,y,span,1);
      if(radius>half)ctx.drawImage(sheet,0,row,2*(radius-half),1,left+half,y,2*(radius-half),1);
    }
    ctx.fillStyle="rgba(255,221,149,.09)";
    ctx.fillRect(0,0,w,h);
  }
  plant(){
    const ground=this.textures.get("meadow-ground");
    const contactMasks=new Map();
    this.scenery.clear(true,true);
    this.ambient=[];
    this.nextAmbientUpdate=0;
    const rng=new Phaser.Math.RandomDataGenerator(["botrun-forest-edge"]);
    const occupied=[];
    const place=(prop,x,y,key=prop.id)=>{
      const size=prop.size,width=size;
      const left=x-width/2,right=left+width,top=y-Math.round(size*.92),bottom=top+width;
      const edgeMargin=prop.kind==="tree"?size/2:0;
      if(left < -edgeMargin || right>this.worldWidth+edgeMargin || top < -edgeMargin || bottom>this.worldHeight+edgeMargin)return;
      // Keep the entire crown clear of the winding trail and leave space around each silhouette.
      for(let row=top;row<=bottom+8;row+=8){
        const clearance=this.pathRadius(row)+8;
        if(left<this.road(row)+clearance && right>this.road(row)-clearance)return;
      }
      const crownInset=prop.kind==="tree" && y<this.worldHeight/3?Math.round(size*.12):0;
      const inset=prop.kind==="grass"?Math.floor(size/4):crownInset;
      const bounds={left:left+inset,right:right-inset,top:top+inset,bottom:bottom-inset};
      if(occupied.some(box=>bounds.left<box.right+2 && bounds.right>box.left-2 && bounds.top<box.bottom+2 && bounds.bottom>box.top-2))return;
      occupied.push(bounds);
      const timing=timingFor(prop);
      const sprite=this.add.image(x,y,key,timing?0:undefined).setDisplayOrigin(size/2,Math.round(size*.92)).setDepth(y);
      let syncShadow;
      const firepit=prop.family.includes("campfire");
      if(prop.kind==="log" || prop.family.includes("rocks") || (firepit && !prop.abandoned)){
        // The bottom third of each active fire frame contains the solid rim.
        const startRow=firepit?Math.ceil(size*2/3):0;
        ground.context.drawImage(contactShadow(sprite.frame,contactMasks,startRow),Math.round(left),Math.round(top)+1);
      }else if(!firepit && prop.kind!=="grass" && prop.kind!=="flowers" && !/twig|branch/.test(prop.family)){
        const projection=prop.kind==="fence"?"posts":prop.family.includes("boulder")?"contour":
          prop.family.includes("tent")?.20:.12;
        syncShadow=this.objectShadow(sprite,projection);
      }
      this.scenery.add(sprite);
      if(timing)this.ambient.push({sprite,size,timing,syncShadow,startAt:null});
      return true;
    };
    const pool=kind=>woodland.scenery.filter(p=>p.kind===kind);
    const trees=pool("tree"),grass=pool("grass"),flowers=pool("flowers");
    const pines=trees.filter(p=>p.family.includes("pine"));
    const allProps=pool("prop");
    const tents=allProps.filter(p=>p.family.includes("tent"));
    const fires=allProps.filter(p=>p.family.includes("campfire"));
    const stones=allProps.filter(p=>p.family.includes("rocks"));
    const boulders=allProps.filter(p=>p.family.includes("boulder"));
    const bushes=allProps.filter(p=>p.family.includes("bush"));
    const props=allProps.filter(p=>!tents.includes(p) && !fires.includes(p) && !stones.includes(p) && !boulders.includes(p) && !bushes.includes(p));
    const fences=pool("fence");
    // Keep alternating stretches of the verge open for grass and wildflowers.
    const clearing=(x,y)=>Math.floor(y/240)%3===(x<this.road(y)?1:2);
    const camps=[.19,.47,.76];
    for(const [i,fraction] of camps.entries()){
      const side=i===1?1:-1;
      const y=Math.round(this.worldHeight*fraction);
      const x=Math.round(this.road(y))+side*200;
      if(place(tents[i%tents.length],x,y))place(fires[i%fires.length],x-side*24,y+80);
    }
    for(let y=95,run=0;y<this.worldHeight-50;y+=rng.between(195,275),run++){
      const side=run%2===0?1:-1,fence=rng.pick(fences);
      for(let j=0;j<2;j++){
        const base=y+j*38;
        const verge=y=>this.road(y)+side*(this.pathRadius(y)+43);
        const slope=(verge(base)-verge(base-32))/32;
        // The rotation names describe facing; the rails run perpendicular to it.
        const dir=directionOf(-side,side*slope*1.6);
        place(fence,Math.round(verge(base-16)),base,dir==="south"?fence.id:fence.id+"-"+dir);
      }
    }
    const large=trees.filter(p=>p.size===256);
    const broadleaf=trees.filter(p=>p.size<256 && !pines.includes(p));
    for(let y=96,grove=0;y<this.worldHeight;grove++){
      const north=1-y/this.worldHeight;
      for(const side of [-1,1]){
        const family=north>.55 && (grove+(side===1?1:0))%3===0?large:
          side===1 && grove%2===0?broadleaf:pines;
        const tree=rng.pick(family);
        for(let i=0;i<6+Math.round(20*north);i++){
          const base=y+rng.between(-130,180);
          const x=Math.round(this.road(base))+side*rng.between(145,310);
          if(north>.6 || !clearing(x,base))place(tree,x,base);
        }
      }
      y+=Math.round(440-300*north);
    }
    const logs=pool("log");
    for(let y=64;y<this.worldHeight;y+=85){
      for(let attempt=0;attempt<6;attempt++){
        const base=y+rng.between(-22,22);
        const x=Math.round(this.road(base))+rng.pick([-1,1])*rng.between(85,240);
        if(place(rng.pick(logs),x,base))break;
      }
    }
    for(let i=0;i<bushes.length*5;i++){
      const y=rng.between(48,this.worldHeight-40);
      const x=Math.round(this.road(y))+rng.pick([-1,1])*rng.between(70,170);
      if(clearing(x,y))continue;
      for(let j=0;j<5;j++)place(bushes[i%bushes.length],x+rng.between(-40,40),y+rng.between(-32,32));
    }
    for(let i=0;i<this.worldWidth*this.worldHeight/6200;i++){
      const x=rng.between(20,this.worldWidth-20),y=rng.between(45,this.worldHeight-25);
      if(clearing(x,y))continue;
      place(rng.pick(boulders),x,y);
      for(let j=0;j<3;j++)place(rng.pick(stones),x+rng.between(-55,55),y+rng.between(-45,45));
    }
    for(let i=0;i<this.worldWidth*this.worldHeight/5200;i++){
      const y=rng.between(10,this.worldHeight-4);
      const x=rng.between(12,this.worldWidth-12);
      if(i%4===0){
        const flower=rng.pick(flowers);
        for(let j=0;j<6;j++)place(flower,x+rng.between(-30,30),y+rng.between(-22,22));
      }
      if(i%2===0 && !clearing(x,y))place(rng.pick(props),x,y);
    }
    // Grow neighboring bunches around one dominant grass, with occasional related tufts.
    for(let i=0;i<this.worldWidth*this.worldHeight/3600;i++){
      const x=rng.between(0,this.worldWidth),y=rng.between(0,this.worldHeight);
      if(Math.abs(x-this.road(y))<this.pathRadius(y)+16)continue;
      const dominant=rng.pick(grass);
      const related=grass.filter(g=>g.family===dominant.family && g.id!==dominant.id);
      const accent=related.length?rng.pick(related):dominant;
      for(let bunch=0;bunch<6;bunch++){
        const bx=x+rng.between(-55,55),by=y+rng.between(-38,38);
        for(let tuft=0;tuft<12;tuft++){
          place(rng.frac()<.14?accent:dominant,bx+rng.between(-23,23),by+rng.between(-18,18));
        }
      }
    }
    ground.refresh();
  }
  animateScenery(time){
    if(time<this.nextAmbientUpdate)return;
    this.nextAmbientUpdate=time+80;
    const view=this.cameras.main.worldView;
    for(const item of this.ambient){
      const {sprite,size,timing}=item;
      if(sprite.x+size<view.left || sprite.x-size>view.right || sprite.y+size<view.top || sprite.y-size>view.bottom)continue;
      const count=sprite.texture.frameTotal-1;
      if(count<2)continue;
      if(timing.continuous){
        const frame=Math.floor(time/timing.frameMs)%count;
        if(sprite.frame.name!==frame){sprite.setFrame(frame);item.syncShadow?.();}
        continue;
      }
      const period=2*(count-1);
      if(item.startAt===null || time>=item.startAt+period*timing.frameMs){
        item.startAt=time+Phaser.Math.Between(timing.minRest,timing.maxRest);
        if(sprite.frame.name!==0){sprite.setFrame(0);item.syncShadow?.();}
      }
      if(time<item.startAt)continue;
      const step=Math.floor((time-item.startAt)/timing.frameMs);
      const frame=step<count?step:period-step;
      if(sprite.frame.name!==frame){sprite.setFrame(frame);item.syncShadow?.();}
    }
  }
  pose(a,kind){
    const clips=a.model.clips;
    const pattern=kind==="run"?/run/i:kind==="walk"?walk:kind==="fight"?/fight-stance/:idle;
    let choices=clips.filter(c=>pattern.test(c.action));
    if(!choices.length && kind==="run") choices=clips.filter(c=>walk.test(c.action));
    if(kind==="fight")choices=choices.slice(-8);
    const available=choices.length>0;
    if(!available) choices=clips.filter(c=>idle.test(c.action));
    if(!choices.length) choices=clips;
    const wanted=directions.indexOf(a.face);
    const distance=c=>{const d=Math.abs(wanted-directions.indexOf(c.direction));return Math.min(d,8-d);};
    let clip=choices.reduce((best,c)=>distance(c)<distance(best)?c:best);
    if(distance(clip)>1) clip=clips.find(c=>c.direction===a.face && idle.test(c.action)) || clip;
    if(clip.files.length>1 && (available || kind==="walk")) a.sprite.play(clip.key,true);
    else {a.sprite.stop();a.sprite.setTexture(clip.files[0]);}
  }
  move(a,x,y,speed,dt){
    const dx=x-a.position.x,dy=y-a.position.y,d=Math.hypot(dx,dy);
    if(d===0)return false;
    const step=Math.min(speed*dt,d);
    if(step===d) a.position.set(x,y);
    else a.position.set(a.position.x+dx/d*step,a.position.y+dy/d*step);
    a.face=directionOf(dx,dy);
    return true;
  }
  strike(a,b,time,damage){
    if(time<a.nextHit)return;
    a.face=directionOf(b.position.x-a.position.x,b.position.y-a.position.y);
    const moves=a.model.clips.filter(c=>attack.test(c.action) && c.direction===a.face);
    const clip=Phaser.Utils.Array.GetRandom(moves);
    a.nextHit=time+900;
    a.poseUntil=time+(clip?clip.files.length*125:420);
    if(clip)a.sprite.play(clip.key);
    b.hp=Math.max(0,b.hp-damage);b.sprite.setTint(0xff9990);
    this.time.delayedCall(120,()=>b.sprite.clearTint());
    if(!b.hp)this.die(b);
  }
  die(actor){
    const clip=actor.model.clips.find(c=>c.action.includes("death") && c.direction===actor.face);
    if(clip)actor.sprite.play(clip.key);
    else actor.sprite.stop();
    if(actor!==this.hero){
      const chest=Phaser.Utils.Array.GetRandom(woodland.chests);
      const {x,y}=actor.position;
      const drop=this.add.sprite(Math.round(x),Math.round(y),chest.frames.south)
        .setOrigin(.5,.85).setDepth(y+1).play(chest.id);
      drop.on("animationupdate",this.objectShadow(drop));
      this.drops.push(drop);
    }else this.replay();
  }
  replay(){
    const button=this.add.text(this.scale.width/2,this.scale.height-25,"Replay",{fontFamily:"monospace",fontSize:"12px",backgroundColor:"#243728",padding:{x:8,y:4}})
      .setOrigin(.5).setScrollFactor(0).setDepth(11000).setInteractive();
    button.once("pointerdown",()=>this.scene.restart());
  }
  hud(a){
    const x=Math.round(a.position.x),y=Math.round(a.position.y);
    // The animation exporter pads each side of the standing canvas equally.
    const footOffset=Math.round(a.bodySize*.46);
    a.sprite.setPosition(x,y).setDisplayOrigin(a.sprite.width/2,a.sprite.height/2+footOffset);
    const top=y-footOffset-Math.round(a.bodySize/2)-6,left=x-12;
    a.sprite.setDepth(y);a.level.setPosition(Math.round(x),top-1).setDepth(10000);
    a.bar.clear().setDepth(10000).fillStyle(0x221f1c).fillRect(left,top,24,5)
      .fillStyle(0x563d32).fillRect(left+1,top+1,22,3);
    const fill=Math.ceil(22*a.hp/100);
    if(fill)a.bar.fillStyle(0x489e39).fillRect(left+1,top+1,fill,3).fillStyle(0x99dc56).fillRect(left+1,top+1,fill,1);
  }
  update(time,delta){
    const p=this.hero;
    if(!p)return;
    this.animateScenery(time);
    const dt=Math.min(delta,70)/1000;
    let moving=false;
    if(p.hp && this.target){
      moving=this.move(p,this.target.x,this.target.y,92,dt);
      if(!moving)this.target=null;
    }
    let fighting=false;
    for(const n of this.enemies){
      if(!p.hp || !n.hp){this.hud(n);continue;}
      const d=Phaser.Math.Distance.BetweenPoints(p.position,n.position);
      const chasing=d<=100 && d>22;
      if(chasing)this.move(n,p.position.x,p.position.y,45,dt);
      const melee=Phaser.Math.Distance.BetweenPoints(p.position,n.position)<=23;
      if(melee){
        fighting=true;
        this.strike(p,n,time,14);
        if(n.hp)this.strike(n,p,time,10);
      }
      if(n.hp && time>=n.poseUntil)this.pose(n,chasing?"run":melee?"fight":"idle");
      this.hud(n);
    }
    if(p.hp && time>=p.poseUntil)this.pose(p,moving?"run":fighting?"fight":"idle");
    if(p.hp && moving){
      for(let i=this.drops.length-1;i>=0;i--){
        const drop=this.drops[i];
        if(Phaser.Math.Distance.BetweenPoints(p.position,drop)>12)continue;
        drop.destroy();
        this.drops.splice(i,1);
        if(!this.drops.length && this.enemies.every(n=>!n.hp))this.replay();
      }
    }
    this.hud(p);
  }
}
