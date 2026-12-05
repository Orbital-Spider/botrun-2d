export function paint(ctx: CanvasRenderingContext2D,sheet: HTMLImageElement){
 const w=640,h=3648,size=64;
    // Frame 6 is meadow; frames 7 and 8 carry the two grass-to-dirt edges.
    for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
      ctx.drawImage(sheet,2*size,size,size,size,x,y,size,size);
    }
    for(let y=0;y<h;y++){
      const center=Math.round(road(y)),radius=pathRadius(y);
      const left=center-radius,right=center+radius,half=size/2,row=y%size;
      const span=Math.min(size,radius+half);
      ctx.drawImage(sheet,3*size,size+row,span,1,left-half,y,span,1);
      ctx.drawImage(sheet,size-span,2*size+row,span,1,right+half-span,y,span,1);
      if(radius>half)ctx.drawImage(sheet,0,row,2*(radius-half),1,left+half,y,2*(radius-half),1);
    }
    ctx.fillStyle="rgba(255,221,149,.09)";
    ctx.fillRect(0,0,w,h);
  }

export function road(y:number){    y-=2432;
    return 640/2+49*Math.sin(y/179+.7)+25*Math.sin(y/83)+13*Math.sin(y/49+1.4);
  }

function pathRadius(y:number){
    y-=2432;
    return Math.round(30+5*Math.sin(y/119+.3)+3*Math.sin(y/53)+2*Math.sin(y/17));
  }

function smoothRise(value:number){
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

// Elevations are in world units. The painted trail defines the ditch center and banks.
export function meadowHeight(x:number,row:number){
  const offset=Math.abs(x-road(row)), radius=pathRadius(row);
  const bank=smoothRise((offset-radius*.45)/(radius+28));
  const edge=smoothRise((offset-65)/230);
  let y=-7+bank*11+edge*(14+4*Math.sin(row/240));
  for(const [cx,cy,rx,ry,rise] of meadowHills){
    const d=Math.hypot((x-cx)/rx,(row-cy)/ry);
    if(d<1)y+=rise*(1+Math.cos(Math.PI*d))/2;
  }
  return y;
}
const meadowHills=[
  [road(3170),3170,130,165,14], [105,2840,120,190,17],
  [508,2130,135,210,21], [122,1430,150,200,20], [492,620,134,175,16]
];
