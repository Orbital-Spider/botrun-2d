/**
 * Pure RGB-only transparent-gutter dilation for 3D equipment atlases (Weapons, Capes, Wings, Quivers/Packs).
 *
 * Modifies ONLY completely transparent texels (`alpha === 0`) so hardware BILINEAR + sub-pixel fwidth Texel-AA
 * sampling blends clean edge colors instead of `(0,0,0)` black across silhouettes — without altering a single
 * opaque interior pixel of the original pixel art.
 */
export function dilateAtlasRgbOnly(
  ctx: CanvasRenderingContext2D,
  size: number,
  passes = 3
): void {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;

  for (let pass = 0; pass < passes; pass++) {
    const snap = new Uint8ClampedArray(data);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        if (snap[idx + 3] > 0) continue;
        // Skip transparent pixels already filled on an earlier pass
        if (pass > 0 && (snap[idx] | snap[idx + 1] | snap[idx + 2]) !== 0) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= size) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= size) continue;
            const nIdx = (ny * size + nx) * 4;
            const hasColor =
              snap[nIdx + 3] > 20 ||
              (pass > 0 && (snap[nIdx] | snap[nIdx + 1] | snap[nIdx + 2]) !== 0);
            if (hasColor) {
              sr += snap[nIdx];
              sg += snap[nIdx + 1];
              sb += snap[nIdx + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          data[idx] = Math.round(sr / cnt);
          data[idx + 1] = Math.round(sg / cnt);
          data[idx + 2] = Math.round(sb / cnt);
          data[idx + 3] = 0;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}
