// Pure geometry helpers: no DOM, no network, so they can be unit-tested in Node (npm test).

/** Decodes an encoded polyline (Valhalla uses 6 decimal digits; Google/OSRM use 5) to [[lng, lat], ...]. */
export function decodePolyline(str, precision = 6) {
  const factor = 10 ** precision;
  const out = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (let axis = 0; axis < 2; axis++) {
      let shift = 0, result = 0, byte;
      do {
        byte = str.charCodeAt(i++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1; // zig-zag decode
      if (axis === 0) lat += delta; else lng += delta;
    }
    out.push([lng / factor, lat / factor]);
  }
  return out;
}

const R = 6371008.8; // mean Earth radius, metres

/** Great-circle distance in metres between two [lng, lat] points. */
export function haversine(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** cum[i] = metres along the line from coords[0] to coords[i]. */
export function cumulativeDistances(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversine(coords[i - 1], coords[i]));
  return cum;
}

/**
 * Finds the closest point on the route to `pos`.
 * Returns { dist: metres off the route, index: segment start, along: metres from route start }.
 * `minIndex` stops the match jumping backwards on routes that double back past themselves.
 */
export function snapToRoute(coords, cum, pos, minIndex = 0) {
  // Flat-earth approximation around `pos`: accurate to well under a metre over route-segment scales.
  const kx = Math.cos((pos[1] * Math.PI) / 180) * 111320;
  const ky = 110540;
  let best = { dist: Infinity, index: 0, along: 0 };
  for (let i = Math.max(0, minIndex); i < coords.length - 1; i++) {
    const ax = (coords[i][0] - pos[0]) * kx, ay = (coords[i][1] - pos[1]) * ky;
    const dx = (coords[i + 1][0] - pos[0]) * kx - ax, dy = (coords[i + 1][1] - pos[1]) * ky - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const dist = Math.hypot(ax + t * dx, ay + t * dy);
    if (dist < best.dist) best = { dist, index: i, along: cum[i] + t * (cum[i + 1] - cum[i]) };
  }
  return best;
}

export function formatDistance(m) {
  if (m < 1000) return `${m < 100 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatDuration(sec) {
  const min = Math.round(sec / 60);
  if (min < 1) return '< 1 min';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
