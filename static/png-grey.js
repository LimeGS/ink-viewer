/* Decode an 8-bit greyscale PNG (colour type 0, not interlaced) straight from its bytes, without a canvas.
   Canvas readback is noised by browser fingerprinting protection (Brave, Firefox resistFingerprinting), which turns
   exact label classes into near values. Shared by the raster worker (importScripts) and the static viewer. */
async function decodeGreyPng(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 33 || ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) throw Error('Not a PNG');
  let w = 0, h = 0, at = 8;
  const idat = [];
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at), type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      w = view.getUint32(at + 8); h = view.getUint32(at + 12);
      const [depth, colour, , , interlace] = body.subarray(8, 13);
      if (depth !== 8 || colour !== 0 || interlace !== 0) throw Error('Only 8-bit greyscale, non-interlaced PNGs');
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  if (!(w > 0 && h > 0) || !idat.length) throw Error('Incomplete PNG');
  const stream = new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  if (raw.length !== (w + 1) * h) throw Error('Unexpected PNG data size');
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (w + 1)], line = raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
    const row = out.subarray(y * w, (y + 1) * w), up = y ? out.subarray((y - 1) * w, y * w) : null;
    for (let x = 0; x < w; x++) {
      const a = x ? row[x - 1] : 0, b = up ? up[x] : 0, c = x && up ? up[x - 1] : 0;
      let p;
      if (filter === 0) p = 0;
      else if (filter === 1) p = a;
      else if (filter === 2) p = b;
      else if (filter === 3) p = (a + b) >> 1;
      else if (filter === 4) {
        const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw Error('Bad PNG filter');
      row[x] = (line[x] + p) & 255;
    }
  }
  return {w, h, data: out};
}
if (typeof module === 'object' && module.exports) module.exports = {decodeGreyPng};
