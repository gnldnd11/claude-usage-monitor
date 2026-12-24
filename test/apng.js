// Where the drawing actually IS inside an APNG, read out of the file.
//
// WHY A TEST NEEDS THIS. The mascot's six drawings are fitted into one fixed box (styles.js,
// .mascot-wrap) and the burn-rate bubble has a tail that points down at the crab's head, so where
// that bubble sits depends on where the ink starts. Until now the test computed that from the
// IHDR alone, which is the CANVAS, and a canvas is not a drawing: on 2026-11-19 two of the six were
// enlarged with transparent padding to bring the crab down to the size of the other four, and
// because the padding kept the ratio the canvas rendered at exactly the same size. The test saw
// nothing. The screen did: the bubble went on pointing at the top of the canvas, which is now empty
// space well above the crab.
//
// So this reads the PIXELS, and only what the question needs: the smallest rectangle outside which
// every frame is fully transparent. No image library is added for it (this repository has no
// dependencies and is not getting one), and none is needed: node's own zlib does the inflating and
// a PNG scanline filter is nine lines of arithmetic.
//
// WHAT IT HANDLES, and what it refuses rather than guesses at: 8-bit RGBA, non-interlaced, which is
// what all six of these files are (and what any export of them will be). Anything else throws,
// because a silently wrong answer here is a bubble pointing at nothing again.
'use strict';
const fs = require('fs');
const zlib = require('zlib');

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunksOf(buf) {
  const out = [];
  let p = 8;
  while (p + 12 <= buf.length) {
    const len = buf.readUInt32BE(p);
    out.push({ type: buf.toString('ascii', p + 4, p + 8), data: buf.subarray(p + 8, p + 8 + len) });
    p += 12 + len;
  }
  return out;
}

// The IHDR, which is the canvas every frame is composed onto
function header(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG');
  return {
    w: buf.readUInt32BE(16), h: buf.readUInt32BE(20),
    depth: buf[24], color: buf[25], interlace: buf[28]
  };
}

// One frame's scanlines, un-filtered in place. The five filters are the PNG spec's, and `a`, `b`
// and `c` are the pixel to the left, the one above and the one above-left, which read as zero
// outside the image rather than wrapping
function unfilter(raw, w, h) {
  const bpp = 4, stride = w * bpp;
  if (raw.length < h * (stride + 1)) throw new Error('short frame: ' + raw.length + ' for ' + w + 'x' + h);
  const out = Buffer.alloc(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[pos++];
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const o = y * stride, up = o - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0;
      const b = y > 0 ? out[up + x] : 0;
      const c = (x >= bpp && y > 0) ? out[up + x - bpp] : 0;
      let v = line[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      } else if (f !== 0) throw new Error('unknown PNG filter ' + f);
      out[o + x] = v & 0xff;
    }
  }
  return out;
}

// Every frame, as its own rectangle on the canvas plus its pixels. An APNG frame is announced by an
// fcTL; the FIRST one may be the IDAT (a file whose still image is also frame one, which all six of
// these are) and the rest arrive as fdAT chunks, each carrying a four-byte sequence number this
// does not need. One frame's zlib stream can be split across several chunks, so they are joined.
function framesOf(buf) {
  const ihdr = header(buf);
  if (ihdr.depth !== 8 || ihdr.color !== 6) throw new Error('expected 8-bit RGBA, got depth ' + ihdr.depth + ' colour type ' + ihdr.color);
  if (ihdr.interlace) throw new Error('interlaced PNGs are not read here');
  const out = [];
  const idat = [];
  let cur = null;
  let plays = null, delays = [];
  for (const c of chunksOf(buf)) {
    if (c.type === 'acTL') plays = c.data.readUInt32BE(4);   // 0 is "for ever"
    else if (c.type === 'fcTL') {
      // the frame's own delay, as the numerator and denominator the format stores it in
      delays.push({ num: c.data.readUInt16BE(20), den: c.data.readUInt16BE(22) || 100 });
    }
  }
  for (const c of chunksOf(buf)) {
    if (c.type === 'fcTL') {
      cur = {
        w: c.data.readUInt32BE(4), h: c.data.readUInt32BE(8),
        x: c.data.readUInt32BE(12), y: c.data.readUInt32BE(16), parts: [], still: false
      };
      out.push(cur);
    } else if (c.type === 'IDAT') {
      idat.push(c.data);
      if (cur) cur.still = true;            // this frame's data is the still image's
    } else if (c.type === 'fdAT') {
      if (cur) cur.parts.push(c.data.subarray(4));
    }
  }
  if (!out.length) throw new Error('no fcTL: this is not an animated PNG');
  for (const f of out) {
    const z = f.still ? Buffer.concat(idat) : Buffer.concat(f.parts);
    if (!z.length) throw new Error('a frame carried no data');
    f.px = unfilter(zlib.inflateSync(z), f.w, f.h);
  }
  return { ihdr, frames: out, plays, delays };
}

// --- a STILL png, and where its drawing sits on its canvas ---------------------------------------
//
// `read` above is for the mascot, which is animated; this is for the ones that are a single
// picture, and it answers one question: HOW MUCH OF THE CANVAS IS THE DRAWING. That matters
// wherever CSS fits a file with `object-fit: contain`, because contain fits the CANVAS -- a
// transparent margin baked into the file is spent out of the box before the drawing gets any, and
// the picture comes out small next to a neighbour that has none (styles.js, .cr-art).
//
// `minAlpha` IS A PARAMETER AND ITS DEFAULT IS NOT 0. These drawings were cut out of a background
// by something that left a ring of alpha 1..7 pixels out to the edge of the canvas: invisible at
// 0.4% opacity, and enough that a bound taken at alpha > 0 answers "the whole canvas" for every
// file, which is the answer that let a 64%-tall drawing ship (1.45.0)
function still(file, minAlpha) {
  const buf = fs.readFileSync(file);
  const ihdr = header(buf);
  if (ihdr.depth !== 8 || ihdr.color !== 6 || ihdr.interlace !== 0) {
    throw new Error(file + ': want a plain 8-bit RGBA PNG');
  }
  const idat = chunksOf(buf).filter((c) => c.type === 'IDAT').map((c) => c.data);
  const px = unfilter(zlib.inflateSync(Buffer.concat(idat)), ihdr.w, ihdr.h);
  const lo = minAlpha == null ? 8 : minAlpha;
  const ink = inkOf({ w: ihdr.w, h: ihdr.h, x: 0, y: 0, px, lo });
  if (!ink) throw new Error('every pixel is transparent: ' + file);
  return {
    w: ihdr.w,
    h: ihdr.h,
    ink,
    inkW: ink.right - ink.left + 1,
    inkH: ink.bottom - ink.top + 1,
    // the decoded pixels, RGBA row by row, for a caller whose question is not about alpha (an
    // opaque picture's margin is a colour, not a transparency: test/panel-css.test.js, 2c)
    px
  };
}

// The smallest rectangle on the canvas outside which a frame is wholly transparent, or null for a
// frame that is. Coordinates are the canvas's, which is what the frame's own offset is for.
// `f.lo` is the alpha a pixel has to reach to count, and absent it that is any alpha at all, which
// is what every animated caller means
function inkOf(f) {
  let top = Infinity, bottom = -1, left = Infinity, right = -1;
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      if (f.px[(y * f.w + x) * 4 + 3] < (f.lo || 1)) continue;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  if (bottom < 0) return null;
  return { top: top + f.y, bottom: bottom + f.y, left: left + f.x, right: right + f.x };
}

// What a caller asks for: the canvas, and where the ink is in it.
//
// `ink` is the UNION over every frame, which is the highest the drawing ever reaches. That is the
// bound the bubble needs: a tail placed against it can never cover the crab's head in any frame,
// where a tail placed against the average or the last frame would be buried in the ones where the
// crab stands taller. `spread` is how far the top of the ink travels over the animation, so a
// drawing that moves far enough for that choice to matter says so out loud instead of being
// quietly averaged.
function read(file) {
  const buf = fs.readFileSync(file);
  const { ihdr, frames, plays, delays } = framesOf(buf);
  const boxes = frames.map(inkOf).filter(Boolean);
  if (!boxes.length) throw new Error('every frame is transparent: ' + file);
  const ink = boxes.reduce((a, b) => ({
    top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom),
    left: Math.min(a.left, b.left), right: Math.max(a.right, b.right)
  }));
  const tops = boxes.map((b) => b.top);
  return {
    w: ihdr.w, h: ihdr.h,
    frames: frames.length,
    drawn: boxes.length,
    // 0 means it loops for ever, which is what a mascot has to do: a drawing that plays once and
    // stops is a still picture a few hundred milliseconds after the panel opens
    plays,
    // milliseconds per frame, as the file states them
    delays: delays.map((d) => Math.round((d.num / d.den) * 1000)),
    ink,
    spread: Math.max(...tops) - Math.min(...tops)
  };
}

// --- and whether the floor swallows any of it -------------------------------------------------
//
// THE SECOND TIME THIS TEST LOOKED AT THE RIGHT FILE AND ASKED THE WRONG QUESTION. The header
// above is about a bubble pointing at empty canvas, caught by reading the pixels instead of the
// IHDR. This is the same shape again one level down: the ink was found, and nobody asked what
// COLOUR it is. mascot-coding draws the crab's keystrokes in rgb(15..25) at full alpha. On the
// light card that is 18.6:1 and reads; on the dark card it is 1.21:1, which is not faint, it is
// the floor. Four of the six drawings have ink like it. Every geometry check passed throughout,
// because every one of them is about where the ink is.
//
// SO THIS ASKS ABOUT BRIGHTNESS, and it asks per MARK rather than per drawing. A dark outline
// hugging a bright body is readable, since the body draws the shape; a mark that is dark ALL OVER
// and has nothing bright touching it has nothing left to read. Those are the same pixels and
// different facts, and the thing that tells them apart is connectedness, so the unit here is a
// blob: 8-connected ink, and its PEAK contrast, which is the brightest the reader has to go on.
//
// WHAT IS LEFT OUT, on purpose: marks under `minPx` source pixels, which are dust at the size
// these are drawn, and marks that are mostly see-through (`minPx` of ink of which less than half
// is at least half opaque). mascot-stunned has a wisp at alpha 33..61 that measures 1.47:1 on the
// dark card and 1.97:1 on the white one. A mark that faint on white was drawn to be faint and is
// not what this is looking for.
const srgb = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
const luminance = (r, g, b) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
function contrast(a, b) { return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }

// Every mark in every frame, with the best contrast it reaches against `bg` ([r,g,b]). Frames are
// read as they are stored rather than composed onto one another: a mark that a frame draws is a
// mark the screen shows, and splitting one across two frames can only make this report it smaller
// and dimmer, which is the safe direction for a gate.
function marks(file, bg, minPx) {
  const { frames } = framesOf(fs.readFileSync(file));
  const bgl = luminance(bg[0], bg[1], bg[2]);
  const out = [];
  for (let fi = 0; fi < frames.length; fi++) {
    const f = frames[fi], seen = new Uint8Array(f.w * f.h), stack = [];
    for (let i = 0; i < f.w * f.h; i++) {
      if (seen[i] || f.px[i * 4 + 3] === 0) continue;
      stack.length = 0; stack.push(i); seen[i] = 1;
      let n = 0, solid = 0, peak = 1;
      while (stack.length) {
        const j = stack.pop(); n++;
        const k = j * 4, a = f.px[k + 3] / 255;
        if (f.px[k + 3] >= 128) solid++;
        const c = contrast(luminance(f.px[k] * a + bg[0] * (1 - a), f.px[k + 1] * a + bg[1] * (1 - a), f.px[k + 2] * a + bg[2] * (1 - a)), bgl);
        if (c > peak) peak = c;
        const x = j % f.w, y = (j - x) / f.w;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= f.w || ny >= f.h) continue;
            const m = ny * f.w + nx;
            if (!seen[m] && f.px[m * 4 + 3] !== 0) { seen[m] = 1; stack.push(m); }
          }
        }
      }
      if (n >= minPx && solid * 2 >= n) out.push({ frame: fi, px: n, peak: Math.round(peak * 100) / 100 });
    }
  }
  return out;
}

module.exports = { read, still, header, marks, luminance, contrast };
