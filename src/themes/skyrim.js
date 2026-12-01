// Skyrim: cold, desaturated Nordic palette — slate sea, snow-grey stone, muted pine, dirt roads.
// DESIGNED, not measured: there is no published palette for Skyrim's map (the shipped map art is
// near-greyscale), so these are chosen to evoke it. Compare against a real screenshot and adjust.
export default {
  name: 'Skyrim',
  land: '#b3ab98',            // weathered tundra / stone
  park: '#6f7d62',            // muted pine green
  water: '#5f7f8f',           // cold slate-blue sea
  building: '#7a6a58',        // timber and stone, darker than ground
  buildingOutline: '#4d4136',
  roadCasing: '#8a7d68',      // faint worn-edge to the dirt road
  roadMajor: '#d9cfb8',       // pale cobbled/pack road
  roadMid: '#cbbf9f',
  roadMinor: '#bfb08c',       // dirt track
  label: '#2b2620',
  labelHalo: '#e6dcc3',       // parchment
  uppercaseLabels: true,      // in-game location names are small caps
  // Compass rose with a red north point: the point toward your heading.
  markerSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="38" height="38"><path d="M16 2 L20 12 L30 16 L20 20 L16 30 L12 20 L2 16 L12 12 Z" fill="#e6dcc3" stroke="#2b2620" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 2 L20 12 L12 12 Z" fill="#9a2f2a" stroke="#2b2620" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  // A dotted red trail across the parchment, like a travel route drawn on an old map.
  route: { color: '#9a2f2a', casing: null, dash: [0.1, 1.8], cap: 'round', width: 1.1 },
  font: 'Cormorant SC Bold',  // classical small-caps serif with full Vietnamese (Cinzel has none)
  labelScale: 1.4,
};
