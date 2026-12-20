// Native-resolution pixel-art UI frames and tileable enchant textures. No generation credits.
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';

const out = new URL('../game/public/hud/', import.meta.url);
const crc32 = b => { let c = 0xffffffff; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
function chunk(name, data) {
  const type = Buffer.from(name), n = Buffer.alloc(4), crc = Buffer.alloc(4);
  n.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([n, type, data, crc]);
}
function png(name, w, h, pixel) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rgba = pixel(x,y); if (rgba) raw.set(rgba, y * (w * 4 + 1) + 1 + x * 4);
  }
  fs.writeFileSync(new URL(name, out), Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR',ihdr), chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
const rgb = h => [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),255];
const framePalettes = [
  ['1a2023','38444a','566368','78898d','9baaad','c0cdca','354248'], // dark, worn silver
  ['20282d','49565e','87959d','b8c5cb','e4edef','f8ffff','65757f'], // polished bright silver
  ['33220e','684019','a97225','ce9b3b','f2ce6b','fff1ad','86521b'], // burnished gold
];
for (let q = 2; q <= 4; q++) {
  const p = framePalettes[q-2].map(rgb);
  png(`quality-metal-${q}.png`,48,48,(x,y) => {
    const a = Math.min(x,47-x), b = Math.min(y,47-y), d = Math.min(a,b);
    if (a+b<2) return null; // clipped, stepped corners
    const corner = a<9 && b<9;
    if (d>=5 && !(corner && a+b<12)) return null;
    const lit = y<=x && y<47-y || x<y && x<47-x;
    const noise = ((x*31+y*47+x*y*7) % 17);
    let c = d===0 ? 0 : d===1 ? (lit?4:2) : d===2 ? (lit?3:2) : d===3 ? (lit?2:3) : (lit?1:4);
    // Hammered/brushed facets rather than a flat stripe; bevel stays readable at native pixels.
    if (d===2 && noise<3) c=Math.min(5,c+1);
    if (d===3 && noise>13) c=Math.max(1,c-1);
    if (d===1 && (x+y)%11===0) c=lit?5:3;
    if (corner) {
      // Angled corner plates, tiny inset fasteners and relief catchlights.
      if (a+b===3 || a===1&&b<7 || b===1&&a<7) c=lit?5:3;
      if (a+b===10 && a>=3 && b>=3) c=1;
      if (a===4&&b===4) c=5;
      if (a===5&&b===4 || a===4&&b===5) c=2;
      if (a===5&&b===5) c=0;
      if (d>=5 && a+b>=11) return null;
    }
    return p[c];
  });
}

const clamp = x => Math.max(0,Math.min(1,x));
const tau = Math.PI*2;
// Every icon uses the tier-selected animated texture, masked by its actual sprite alpha.
// The larger ember pockets have deliberately different radii and brightness.
const emberRadii = [4,9,6,11,3,7,10,5,8];
png('enchant-icon-1.png',96,96,(x,y)=>{
  const cx=Math.floor(x/32),cy=Math.floor(y/32),k=cx+cy*3;
  const dx=x%32-16+(k%3-1)*3,dy=y%32-16+((k*7)%5-2)*2;
  const r=emberRadii[k],v=clamp(1-Math.hypot(dx,dy)/r);
  return [255,Math.round(54+v*80),Math.round(115+v*65),Math.round(v*0.67*245)];
});
png('enchant-icon-2.png',64,64,(x,y)=>{
  const a=Math.pow(0.5+0.5*Math.sin((x+y)*tau/32),7),b=Math.pow(0.5+0.5*Math.sin((x-y)*tau/32),7);
  return [194,100,255,Math.round(Math.max(a,b)*0.67*205)];
});
png('enchant-icon-3.png',64,64,(x,y)=>{
  const w=y*tau/32+1.6*Math.sin(x*tau/64);
  const a=Math.pow(.5+.5*Math.sin(w),5),b=Math.pow(.5+.5*Math.sin(w+2.2),5);
  return [255,Math.round(110+120*b),Math.round(183-103*b),Math.round(Math.max(a,b)*.67*230)];
});
console.log('Wrote three metal frames and three enchant textures.');
