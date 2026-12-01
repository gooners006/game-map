// Pokémon Ruby/Sapphire/Emerald (Gen 3, Hoenn) overworld.
// Colors are taken verbatim from the game's own tileset palettes, via the
// pret/pokeemerald disassembly: data/tilesets/primary/general/palettes/NN.pal
// (palette number noted next to each value).
export default {
  name: 'Pokémon',
  land: '#83c562',            // 02 — grass ground
  park: '#398b31',            // 02 — tree canopy
  water: '#62acee',           // 00 — sea / pond surface
  building: '#de9473',        // 02 — soft orange roof (the saturated red #de6a62 overwhelmed the map)
  buildingOutline: '#a4625a', // 02 — brown roof edge
  roadCasing: '#cd9c52',      // 05 — darker sand at path edge
  roadMajor: '#decd83',       // 05 — sand path
  roadMid: '#eee6a4',         // 05 — light sand path
  roadMinor: '#eee6a4',       // 05
  label: '#414a6a',           // 00 — dark slate (text-like)
  labelHalo: '#ffffff',       // 00 — white
  uppercaseLabels: true,      // Gen 3 town signs are all-caps
  // The player sprite, as pixel art. Each string is one row; each character is one pixel, looked up in
  // `palette` ('.' or any unlisted character = transparent). Stays upright (a character doesn't spin
  // like an arrow does).
  // Front-facing trainer: red cap, face, blue shirt, dark trousers.
  markerRotates: false,
  markerAnchor: 'bottom', // feet on the GPS point, like a sprite standing on its tile
  markerPixels: {
    palette: { k: '#181818', r: '#e03a3a', s: '#f8c8a0', b: '#3868d8', p: '#384878' },
    rows: [
      '...kkkkkk...',
      '..krrrrrrk..',
      '.krrrrrrrrk.',
      'kkkkkkkkkkkk', // cap brim
      '.kssssssssk.',
      '.kskssssksk.', // eyes
      '.kssssssssk.',
      '..kksssskk..',
      '.kbbbbbbbbk.',
      'ksbbbbbbbbsk', // hands at the sides
      'kkbbbbbbbbkk',
      '.kppppppppk.',
      '.kppkkkkppk.',
      '.kkk....kkk.', // shoes
    ],
  },
  // Route: a dashed red path with a dark outline: chunky "steps" instead of a smooth line.
  route: { color: '#e03a3a', casing: '#181818', dash: [1.2, 1], cap: 'butt', width: 1 },
  font: 'VT323',              // pixel font; the only pixel font found with full Vietnamese coverage (Press Start 2P has none)
  labelScale: 1.4,            // VT323 has a small em, so it needs scaling up to match other fonts
};
