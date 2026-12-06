export const CHUNK_HEIGHT = 3648;
export const MAP_CHUNKS = 3;
export const MAP_MIN_ROW = -(MAP_CHUNKS - 1) * CHUNK_HEIGHT; // -7296 (north forest)
export const MAP_MAX_ROW = CHUNK_HEIGHT;                     //  3648 (south meadow)

export function paint(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, rowOffset = 0, forestShade = 0) {
  const w = 640, h = CHUNK_HEIGHT, size = 64;
  // Frame 6 is meadow; frames 7 and 8 carry the two grass-to-dirt edges.
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    ctx.drawImage(sheet, 2 * size, size, size, size, x, y, size, size);
  }
  for (let y = 0; y < h; y++) {
    const worldY = rowOffset + y;
    const center = Math.round(road(worldY)), radius = pathRadius(worldY);
    const left = center - radius, right = center + radius, half = size / 2;
    const row = ((worldY % size) + size) % size;
    const span = Math.min(size, radius + half);
    ctx.drawImage(sheet, 3 * size, size + row, span, 1, left - half, y, span, 1);
    ctx.drawImage(sheet, size - span, 2 * size + row, span, 1, right + half - span, y, span, 1);
    if (radius > half) ctx.drawImage(sheet, 0, row, 2 * (radius - half), 1, left + half, y, 2 * (radius - half), 1);
  }
  ctx.fillStyle = "rgba(255,221,149,.09)";
  ctx.fillRect(0, 0, w, h);
  if (forestShade > 0) {
    // Gradually deepen canopy warmth/shade as the road heads north into the forest.
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(18,36,14,${(forestShade * 0.16).toFixed(3)})`);
    grad.addColorStop(1, `rgba(18,36,14,${(Math.max(0, forestShade - 0.5) * 0.16).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

export function road(y:number){    y-=2432;
    return 640/2+49*Math.sin(y/179+.7)+25*Math.sin(y/83)+13*Math.sin(y/49+1.4);
  }

export function pathRadius(y:number){
    y-=2432;
    return Math.round(30+5*Math.sin(y/119+.3)+3*Math.sin(y/53)+2*Math.sin(y/17));
  }
