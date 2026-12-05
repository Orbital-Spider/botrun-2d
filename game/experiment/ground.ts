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

export function pathRadius(y:number){
    y-=2432;
    return Math.round(30+5*Math.sin(y/119+.3)+3*Math.sin(y/53)+2*Math.sin(y/17));
  }
