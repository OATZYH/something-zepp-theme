// Tiny PNG writer for generated assets: no dependencies, RGBA via zlib, shapes anti-aliased by 4×4 supersampling.
import { deflateSync } from 'node:zlib'

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }

// raw: h rows of (filter byte 0 + w RGBA pixels)
export function encodePNG(w, h, raw) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

// Rasterise on a transparent w×h canvas. inside(x, y) → 0xRRGGBB colour at that point, or null for nothing
export function rasterPNG(w, h, inside) {
  const N = 4
  const raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let hit = 0, r = 0, g = 0, b = 0
      for (let i = 0; i < N * N; i++) {
        const c = inside(x + ((i % N) + 0.5) / N, y + (Math.floor(i / N) + 0.5) / N)
        if (c == null) continue
        hit++, r += c >> 16, g += (c >> 8) & 255, b += c & 255
      }
      const o = y * (w * 4 + 1) + 1 + x * 4
      if (hit) raw[o] = Math.round(r / hit), raw[o + 1] = Math.round(g / hit), raw[o + 2] = Math.round(b / hit)
      raw[o + 3] = Math.round((hit / (N * N)) * 255)
    }
  return encodePNG(w, h, raw)
}

// Decode an 8-bit, non-interlaced RGB or RGBA PNG (what Quick Look and sips write) to { w, h, rgba }
import { inflateSync } from 'node:zlib'
export function decodePNG(buf) {
  let pos = 8, w, h, type, idat = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), name = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len)
    if (name === 'IHDR') {
      w = data.readUInt32BE(0), h = data.readUInt32BE(4), type = data[9]
      if (data[8] !== 8 || ![2, 6].includes(type) || data[12]) throw new Error('only 8-bit non-interlaced RGB/RGBA PNGs')
    }
    if (name === 'IDAT') idat.push(data)
    pos += 12 + len
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat))
  const px = Buffer.alloc(h * stride), rgba = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[y * stride + i - bpp] : 0, b = y ? px[(y - 1) * stride + i] : 0
      const c = i >= bpp && y ? px[(y - 1) * stride + i - bpp] : 0
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]
      px[y * stride + i] = (line[i] + pred) & 255
    }
  }
  for (let k = 0; k < w * h; k++) {
    rgba[k * 4] = px[k * bpp], rgba[k * 4 + 1] = px[k * bpp + 1], rgba[k * 4 + 2] = px[k * bpp + 2]
    rgba[k * 4 + 3] = bpp === 4 ? px[k * bpp + 3] : 255
  }
  return { w, h, rgba }
}

// Re-encode RGBA pixels, multiplying alpha by mask(x + .5, y + .5) in 0..1
export function maskedPNG({ w, h, rgba }, mask) {
  const raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, o = y * (w * 4 + 1) + 1 + x * 4
      raw[o] = rgba[i], raw[o + 1] = rgba[i + 1], raw[o + 2] = rgba[i + 2]
      raw[o + 3] = Math.round(rgba[i + 3] * mask(x + 0.5, y + 0.5))
    }
  return encodePNG(w, h, raw)
}
