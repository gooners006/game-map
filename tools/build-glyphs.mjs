// Generates MapLibre glyph (SDF) .pbf files from TTF fonts -> public/fonts/<Font Name>/<start>-<end>.pbf
//
//   npm run glyphs
//
// Why this exists: MapLibre can't use TTFs directly. It wants signed-distance-field glyphs,
// 256 codepoints per file, in a protobuf format. `fontnik` is the usual tool but needs a native
// C++ build (fails on Windows), so this reproduces its output with pure-JS parts.
//
// Format facts were checked against a real OpenFreeMap glyph file (Noto Sans Bold, range 0-255):
//   - bitmap is (width+6) x (height+6): a 3px SDF buffer on every side
//   - `top` = (pixels the glyph rises above the baseline) - 26   (26 = Noto's ascender at 24px)
//   - left/top are sint32, everything else is uint32
//
// Characters a font does not contain (accents are the usual gap) are copied from OpenFreeMap's
// Noto Sans Bold, so labels degrade to a mismatched letter instead of a blank gap.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import TinySDF from '@mapbox/tiny-sdf';
import Pbf from 'pbf';
import opentype from 'opentype.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'fonts');

// `name` is what a theme puts in text-font, and the folder name under public/fonts.
const FONTS = [
  { name: 'VT323', file: 'VT323-Regular.ttf' },
  { name: 'Anton', file: 'Anton-Regular.ttf' },
  { name: 'Cormorant SC Bold', file: 'CormorantSC-Bold.ttf' },
  { name: 'Chakra Petch Bold', file: 'ChakraPetch-Bold.ttf' },
];
// Every font here must cover Vietnamese (U+1EA0-1EF9 etc.): Vietnamese street names (Ngõ, Phố, Đường)
// are the main labels in Hanoi. Checked with opentype.js: 134/134 Vietnamese letters present.

const ASCENDER = 26;     // see header comment
const MAX_RANGE = 48;    // ranges 0..47 = U+0000..U+2FFF: Latin, Vietnamese, Greek, Cyrillic, punctuation, symbols.
                         // (96 ranges / U+5FFF was ~50 MB because of the CJK-adjacent fallback glyphs.)
const FALLBACK = 'Noto Sans Bold';

class NodeTinySDF extends TinySDF {
  _createCanvas(size) { return createCanvas(size, size); }
}

const readGlyphs = (buf) => {
  const glyphs = [];
  new Pbf(buf).readFields((tag, _, pbf) => {
    if (tag !== 1) return;
    pbf.readMessage((t, __, p) => {
      if (t !== 3) return;
      glyphs.push(p.readMessage((gt, g, gp) => {
        if (gt === 1) g.id = gp.readVarint();
        else if (gt === 2) g.bitmap = gp.readBytes();
        else if (gt === 3) g.width = gp.readVarint();
        else if (gt === 4) g.height = gp.readVarint();
        else if (gt === 5) g.left = gp.readSVarint();
        else if (gt === 6) g.top = gp.readSVarint();
        else if (gt === 7) g.advance = gp.readVarint();
      }, { id: 0, width: 0, height: 0, left: 0, top: 0, advance: 0 }));
    }, null);
  }, null);
  return glyphs;
};

const writeStack = (name, range, glyphs) => {
  const pbf = new Pbf();
  pbf.writeMessage(1, (_, p) => {
    p.writeStringField(1, name);
    p.writeStringField(2, range);
    for (const g of glyphs) {
      p.writeMessage(3, (gg, gp) => {
        gp.writeVarintField(1, gg.id);
        if (gg.bitmap) gp.writeBytesField(2, gg.bitmap);
        gp.writeVarintField(3, gg.width);
        gp.writeVarintField(4, gg.height);
        gp.writeSVarintField(5, gg.left);
        gp.writeSVarintField(6, gg.top);
        gp.writeVarintField(7, gg.advance);
      }, g);
    }
  }, null);
  return Buffer.from(pbf.finish());
};

const fallbackCache = new Map();
const fallbackRange = async (range) => {
  if (!fallbackCache.has(range)) {
    const res = await fetch(`https://tiles.openfreemap.org/fonts/${encodeURIComponent(FALLBACK)}/${range}.pbf`);
    fallbackCache.set(range, res.ok ? readGlyphs(Buffer.from(await res.arrayBuffer())) : []);
  }
  return fallbackCache.get(range);
};

for (const font of FONTS) {
  const file = path.join(ROOT, 'tools', 'fonts', font.file);
  const family = `glyphgen-${font.name}`;
  GlobalFonts.registerFromPath(file, family);
  const parsed = opentype.parse(fs.readFileSync(file).buffer.slice(0)); // used only to ask "does the font have this char?"
  const sdf = new NodeTinySDF({ fontSize: 24, buffer: 3, radius: 8, cutoff: 0.25, fontFamily: `"${family}"`, fontWeight: font.weight ?? 'normal' });
  const dir = path.join(OUT, font.name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  let files = 0, own = 0, borrowed = 0;
  for (let r = 0; r < MAX_RANGE; r++) {
    const start = r * 256, end = start + 255, range = `${start}-${end}`;
    const glyphs = [];
    const have = new Set();
    for (let cp = start; cp <= end; cp++) {
      if (cp === 0xFFFE || cp === 0xFFFF) continue;
      const ch = String.fromCodePoint(cp);
      if (cp >= 0x20 && parsed.charToGlyphIndex(ch) > 0) {
        const g = sdf.draw(ch);
        const hasInk = g.glyphWidth > 0 && g.glyphHeight > 0;
        glyphs.push({
          id: cp,
          bitmap: hasInk ? Buffer.from(g.data.buffer, g.data.byteOffset, g.data.byteLength) : undefined,
          width: g.glyphWidth, height: g.glyphHeight, left: g.glyphLeft,
          top: g.glyphTop - ASCENDER, advance: g.glyphAdvance,
        });
        have.add(cp); own++;
      }
    }
    for (const g of await fallbackRange(range)) {
      if (!have.has(g.id)) { glyphs.push(g); borrowed++; }
    }
    if (!glyphs.length) continue;
    glyphs.sort((a, b) => a.id - b.id);
    fs.writeFileSync(path.join(dir, `${range}.pbf`), writeStack(font.name, range, glyphs));
    files++;
  }
  console.log(`${font.name}: ${files} files, ${own} own glyphs, ${borrowed} borrowed from ${FALLBACK}`);
}
