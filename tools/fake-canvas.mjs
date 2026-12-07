// Canvas 2D de software mínimo (só o que a arte procedural usa). Permite renderizar
// sprites em PNG no Node, sem navegador, para inspeção visual e testes de fumaça.
import zlib from 'node:zlib';

function parseColor(s) {
  s = String(s).trim();
  let m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; }
  m = /^#([0-9a-f]{8})$/i.exec(s);
  if (m) { const n = parseInt(m[1], 16); return [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, (n & 255) / 255]; }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) { const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  throw new Error('cor não suportada: ' + s);
}

class Ctx {
  constructor(canvas) { this.canvas = canvas; this.fillStyle = '#000000'; this.imageSmoothingEnabled = true; }
  _blend(px, py, r, g, b, a) {
    const c = this.canvas;
    if (px < 0 || py < 0 || px >= c.width || py >= c.height || a <= 0) return;
    const i = (py * c.width + px) * 4, d = c.data;
    const sa = a, da = d[i + 3] / 255, oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    d[i] = Math.round((r * sa + d[i] * da * (1 - sa)) / oa);
    d[i + 1] = Math.round((g * sa + d[i + 1] * da * (1 - sa)) / oa);
    d[i + 2] = Math.round((b * sa + d[i + 2] * da * (1 - sa)) / oa);
    d[i + 3] = Math.round(oa * 255);
  }
  fillRect(x, y, w, h) {
    if (!(w > 0 && h > 0)) return;
    if ([x, y, w, h].some((v) => !Number.isFinite(v))) throw new Error('fillRect com NaN/Infinity');
    const [r, g, b, a] = parseColor(this.fillStyle);
    for (let yy = Math.round(y); yy < Math.round(y) + Math.round(h); yy++)
      for (let xx = Math.round(x); xx < Math.round(x) + Math.round(w); xx++) this._blend(xx, yy, r, g, b, a);
  }
  clearRect(x, y, w, h) {
    const c = this.canvas;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (xx < 0 || yy < 0 || xx >= c.width || yy >= c.height) continue;
      const i = (yy * c.width + xx) * 4; c.data[i] = c.data[i + 1] = c.data[i + 2] = c.data[i + 3] = 0;
    }
  }
  getImageData(x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4), c = this.canvas;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const sx = x + xx, sy = y + yy;
      if (sx < 0 || sy < 0 || sx >= c.width || sy >= c.height) continue;
      const si = (sy * c.width + sx) * 4, di = (yy * w + xx) * 4;
      out[di] = c.data[si]; out[di + 1] = c.data[si + 1]; out[di + 2] = c.data[si + 2]; out[di + 3] = c.data[si + 3];
    }
    return { data: out, width: w, height: h };
  }
  putImageData(img, x, y) {
    const c = this.canvas;
    for (let yy = 0; yy < img.height; yy++) for (let xx = 0; xx < img.width; xx++) {
      const dx = x + xx, dy = y + yy;
      if (dx < 0 || dy < 0 || dx >= c.width || dy >= c.height) continue;
      const si = (yy * img.width + xx) * 4, di = (dy * c.width + dx) * 4;
      for (let k = 0; k < 4; k++) c.data[di + k] = img.data[si + k];
    }
  }
  drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (arguments.length === 3) { dx = sx; dy = sy; sx = 0; sy = 0; sw = src.width; sh = src.height; dw = sw; dh = sh; }
    for (let yy = 0; yy < dh; yy++) for (let xx = 0; xx < dw; xx++) {
      const px = sx + Math.floor((xx * sw) / dw), py = sy + Math.floor((yy * sh) / dh);
      if (px < 0 || py < 0 || px >= src.width || py >= src.height) continue;
      const i = (py * src.width + px) * 4;
      this._blend(dx + xx, dy + yy, src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3] / 255);
    }
  }
}

export class FakeCanvas {
  constructor() { this._w = 0; this._h = 0; this.data = new Uint8ClampedArray(0); this._ctx = null; }
  set width(v) { this._w = v; this.data = new Uint8ClampedArray(this._w * this._h * 4); }
  get width() { return this._w; }
  set height(v) { this._h = v; this.data = new Uint8ClampedArray(this._w * this._h * 4); }
  get height() { return this._h; }
  getContext() { return (this._ctx ??= new Ctx(this)); }
  toDataURL() { return 'data:image/png;base64,'; }
}

export function installFakeDom() {
  globalThis.document = { createElement: (tag) => { if (tag !== 'canvas') throw new Error('só canvas'); return new FakeCanvas(); } };
}

// ---------- PNG ----------
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function toPNG(canvas) {
  const { width: w, height: h, data } = canvas;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(data.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
