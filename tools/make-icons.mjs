// npm run icons -> public/icons/*.png  (a map pin with a dashed route, drawn with canvas; no image assets)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

// `pad` shrinks the artwork: maskable icons may be cropped to a circle, so the important part must
// stay inside the central ~80% "safe zone".
function draw(size, { pad, rounded }) {
  const c = createCanvas(size, size), g = c.getContext('2d'), s = size;
  g.fillStyle = '#08080f';
  if (rounded) { g.beginPath(); g.roundRect(0, 0, s, s, s * 0.22); g.fill(); } else g.fillRect(0, 0, s, s);

  g.save();
  g.translate(s / 2, s / 2);
  g.scale(1 - pad * 2, 1 - pad * 2);
  g.translate(-s / 2, -s / 2);

  // dashed neon route
  g.strokeStyle = '#00f0ff'; g.lineWidth = s * 0.045; g.lineCap = 'round'; g.setLineDash([s * 0.001, s * 0.075]);
  g.beginPath(); g.moveTo(s * 0.16, s * 0.84); g.bezierCurveTo(s * 0.3, s * 0.55, s * 0.62, s * 0.78, s * 0.5, s * 0.5); g.stroke();
  g.setLineDash([]);

  // pin
  const cx = s * 0.5, top = s * 0.12, r = s * 0.2;
  g.fillStyle = '#ff2079'; g.strokeStyle = '#fcee09'; g.lineWidth = s * 0.03; g.lineJoin = 'round';
  g.beginPath(); g.arc(cx, top + r, r, Math.PI, 0); g.lineTo(cx, s * 0.62); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#08080f'; g.beginPath(); g.arc(cx, top + r, r * 0.4, 0, Math.PI * 2); g.fill();

  g.restore();
  return c.toBuffer('image/png');
}

for (const [name, size, opts] of [
  ['icon-192.png', 192, { pad: 0.04, rounded: true }],
  ['icon-512.png', 512, { pad: 0.04, rounded: true }],
  ['icon-maskable-512.png', 512, { pad: 0.14, rounded: false }],
  ['apple-touch-icon.png', 180, { pad: 0.04, rounded: false }],
]) {
  fs.writeFileSync(path.join(OUT, name), draw(size, opts));
  console.log(`wrote public/icons/${name}`);
}
