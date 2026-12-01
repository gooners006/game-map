// Turns a small theme palette into a full MapLibre style JSON.
// This file is intentionally platform-agnostic: the same output works in
// maplibre-gl (web) and @maplibre/maplibre-react-native (Android) later.

const TILES = 'https://tiles.openfreemap.org/planet';
// Default glyph source (only has Noto Sans). Themes that set `font` need a glyph URL that
// serves it: the web app passes its own /fonts/ (see tools/build-glyphs.mjs).
const DEFAULT_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

// Relative road thickness per class. A theme can override any of these with `roadScale: { minor: 0.35 }`.
const DEFAULT_ROAD_SCALE = { major: 1.4, mid: 1.1, tertiary: 0.9, minor: 0.6 };
const classScale = (s) => [
  'match', ['get', 'class'],
  ['motorway', 'trunk'], s.major,
  ['primary', 'secondary'], s.mid,
  ['tertiary'], s.tertiary,
  s.minor, // minor, service, etc.
];

// Road width grows exponentially with zoom, scaled per road class.
// MapLibre rule: ['zoom'] may only appear as the input of a *top-level*
// interpolate/step, so the per-class multiplier goes inside each stop value.
const roadWidth = (byClass, scale) => [
  'interpolate', ['exponential', 1.5], ['zoom'],
  10, ['*', byClass, 0.5 * scale],
  18, ['*', byClass, 18 * scale],
];

export function buildStyle(t, { glyphs = DEFAULT_GLYPHS } = {}) {
  const src = { source: 'omt' };
  const font = [t.font ?? 'Noto Sans Bold'];
  const k = t.labelScale ?? 1; // wide fonts (pixel fonts) need smaller text
  const byClass = classScale({ ...DEFAULT_ROAD_SCALE, ...t.roadScale });
  const halo = t.labelHaloWidth ?? 2; // thicker outline = text stays readable on same-coloured roads

  return {
    version: 8,
    name: t.name,
    glyphs,
    sources: { omt: { type: 'vector', url: TILES } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': t.land } },

      {
        id: 'landcover-green', type: 'fill', ...src, 'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]],
        paint: { 'fill-color': t.park },
      },
      { id: 'park', type: 'fill', ...src, 'source-layer': 'park', paint: { 'fill-color': t.park } },
      { id: 'water', type: 'fill', ...src, 'source-layer': 'water', paint: { 'fill-color': t.water } },
      {
        id: 'waterway', type: 'line', ...src, 'source-layer': 'waterway',
        paint: { 'line-color': t.water, 'line-width': 2 },
      },
      {
        id: 'building', type: 'fill', ...src, 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-color': t.building, 'fill-outline-color': t.buildingOutline },
      },

      // Casing = a wider line drawn *under* the road to fake an outline.
      {
        id: 'road-casing', type: 'line', ...src, 'source-layer': 'transportation',
        filter: ['!', ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'path']]]],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: {
          'line-color': t.roadCasing,
          'line-width': roadWidth(byClass, 1.35),
        },
      },
      {
        id: 'road', type: 'line', ...src, 'source-layer': 'transportation',
        filter: ['!', ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'path']]]],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: {
          'line-color': [
            'match', ['get', 'class'],
            ['motorway', 'trunk'], t.roadMajor,
            ['primary', 'secondary'], t.roadMid,
            t.roadMinor,
          ],
          'line-width': roadWidth(byClass, 1),
        },
      },

      {
        id: 'road-label', type: 'symbol', ...src, 'source-layer': 'transportation_name',
        minzoom: 14,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': font, 'text-size': 15 * k,
        },
        paint: { 'text-color': t.label, 'text-halo-color': t.labelHalo, 'text-halo-width': halo },
      },
      {
        id: 'place-label', type: 'symbol', ...src, 'source-layer': 'place',
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': font,
          'text-size': ['match', ['get', 'class'], ['city'], 26 * k, ['town'], 20 * k, 16 * k],
          'text-transform': t.uppercaseLabels ? 'uppercase' : 'none',
        },
        paint: { 'text-color': t.label, 'text-halo-color': t.labelHalo, 'text-halo-width': halo },
      },
    ],
  };
}
