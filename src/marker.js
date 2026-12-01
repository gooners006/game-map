import maplibregl from 'maplibre-gl';

// Builds the "player" marker for a theme. Themes supply ONE of:
//   markerPixels: { rows: ['..kk..', ...], palette: { k: '#000', ... } }   (pixel-art sprite)
//   markerSvg:    '<svg ...>...</svg>'                                       (vector sprite)
// plus optional:
//   markerGlow:    CSS filter string (e.g. neon drop-shadow)
//   markerRotates: false for sprites that must stay upright (a trainer sprite); default true.
//   markerAnchor:  which part of the sprite sits on your position ('center' default, 'bottom' for feet).

function pixelSvg({ rows, palette, cell = 3 }) {
  const h = rows.length, w = rows[0].length;
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (palette[ch]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${palette[ch]}"/>`;
  }));
  // crispEdges keeps pixel art sharp instead of anti-aliasing the cell boundaries.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * cell}" height="${h * cell}" shape-rendering="crispEdges">${rects}</svg>`;
}

export function createPlayerMarker(theme) {
  const el = document.createElement('div');
  el.className = 'player';
  el.innerHTML = theme.markerPixels ? pixelSvg(theme.markerPixels) : theme.markerSvg;
  if (theme.markerGlow) el.style.filter = theme.markerGlow;

  const rotates = theme.markerRotates !== false;
  // 'map' alignment: the sprite lies on the map, so it turns with the map and flattens when tilted
  // (right for arrows). 'viewport': it stays upright like a billboard (right for character sprites).
  const align = rotates ? 'map' : 'viewport';
  const marker = new maplibregl.Marker({
    element: el,
    anchor: theme.markerAnchor ?? 'center', // which point of the sprite sits on the GPS position
    rotationAlignment: align,
    pitchAlignment: align,
  });
  return { marker, rotates };
}
