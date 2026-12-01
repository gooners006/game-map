// Cyberpunk 2077: near-black ground, neon-yellow arteries, cyan side streets, magenta accents.
// The accent hexes (#fcee09 yellow, #00f0ff cyan, #ff2079 magenta) are community / unofficial
// palettes, not values extracted from the game. CD Projekt RED has said yellow is the key colour.
export default {
  name: 'Cyberpunk',
  land: '#08080f',            // near black with a blue cast
  park: '#0d1a1a',            // faint teal; parks should recede, not glow
  water: '#04141f',           // deep navy
  building: '#14142a',        // dark violet slabs
  buildingOutline: '#ff2079', // neon magenta edge lights
  roadCasing: '#08080f',      // same as ground: roads read as light strips, not outlined lines
  roadMajor: '#fcee09',       // neon yellow
  roadMid: '#00f0ff',         // cyan
  roadMinor: '#2b4a5a',       // dim steel-teal so side streets don't compete
  label: '#fcee09',
  labelHalo: '#08080f',
  uppercaseLabels: true,
  // Neon chevron with a magenta/yellow glow.
  markerSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="36" height="36"><path d="M16 3 L28 27 L16 20 L4 27 Z" fill="#fcee09" stroke="#ff2079" stroke-width="2" stroke-linejoin="round"/></svg>',
  markerGlow: 'drop-shadow(0 0 3px #fcee09) drop-shadow(0 0 8px #ff2079)',
  // Hot-magenta neon route with a soft glow, so it stands out from the cyan/yellow roads.
  route: { color: '#ff2079', casing: '#08080f', glow: true, width: 0.9 },
  labelHaloWidth: 3.5,        // yellow labels on yellow roads need a thick dark outline to stay readable
  font: 'Chakra Petch Bold',  // squared techno sans with full Vietnamese (Rajdhani has none)
  labelScale: 1.15,
};
