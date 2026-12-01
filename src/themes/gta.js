// GTA V in-game pause-menu "road" map.
// Measured: most common pixel colors in GTA V road-map tiles of Los Santos
// (CreepPork/GTAV-Maps, road/5-5_8, 5-5_9, 5-8_5).
// Estimated (not sampled directly): building, buildingOutline.
export default {
  name: 'GTA V',
  land: '#b6b9c2',            // measured — grey ground (most common pixel)
  park: '#adbeae',            // measured — sage green
  water: '#c3d9e4',           // measured — pale inshore water (deep sea is #1862ad)
  building: '#c4c7cf',        // estimated — slightly lighter than ground
  buildingOutline: '#9a9ea8', // estimated
  roadCasing: '#282828',      // GTA roads have no outline: casing = road color
  roadMajor: '#232323',       // measured
  roadMid: '#282828',         // measured — the road color
  roadMinor: '#282828',
  label: '#ffffff',           // white: dark text vanished on the near-black roads
  labelHalo: '#282828',       // dark halo keeps white text readable on the light grey ground too
  uppercaseLabels: true,      // e.g. "PORT OF SOUTH LOS SANTOS"
  // The classic radar blip: white arrow with a dark outline, pointing where you face.
  markerSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="34" height="34"><path d="M16 3 L28 28 L16 22 L4 28 Z" fill="#fff" stroke="#282828" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  // GPS route: magenta on the near-black roads, as in the in-game waypoint route.
  route: { color: '#d45ac0', casing: '#282828', width: 1.3 },
  // GTA's pause map draws side streets as thin lines and keeps only the big roads heavy.
  roadScale: { major: 1.3, mid: 0.95, tertiary: 0.6, minor: 0.35 },
  font: 'Anton',              // condensed heavy sans; GTA's own Pricedown is not freely licensed
  labelScale: 0.95,
};
