import { decodePolyline, cumulativeDistances } from './geo.js';

// Public demo servers: free, no API key, fair-use only, no uptime guarantee. Fine for learning; for a
// real app, self-host Valhalla/Photon or pay for a provider. NOTE: every request sends coordinates
// (your position, your destination) to these third parties.
const VALHALLA = 'https://valhalla1.openstreetmap.de/route';
const PHOTON = 'https://photon.komoot.io/api/';

export const MODES = {
  walk: { icon: '🚶', label: 'Walk', costing: 'pedestrian' },
  bike: { icon: '🚲', label: 'Bike', costing: 'bicycle' },
  moto: { icon: '🛵', label: 'Moto', costing: 'motorcycle' },
  car: { icon: '🚗', label: 'Car', costing: 'auto' },
};

// Spoken-instruction language: Vietnamese if the browser is set to it, otherwise English.
const language = () => (navigator.language?.toLowerCase().startsWith('vi') ? 'vi-VN' : 'en-US');

/**
 * @param {[number, number]} from [lng, lat]
 * @param {[number, number]} to   [lng, lat]
 * @returns {Promise<{coords: number[][], cum: number[], steps: {text: string, type: number, startIndex: number}[], distance: number, duration: number}>}
 */
export async function fetchRoute(from, to, mode, { signal } = {}) {
  const res = await fetch(VALHALLA, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      locations: [{ lat: from[1], lon: from[0] }, { lat: to[1], lon: to[0] }],
      costing: MODES[mode].costing,
      directions_options: { units: 'kilometers', language: language() },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.trip) throw new Error(data.error ?? `Routing failed (HTTP ${res.status})`);

  const leg = data.trip.legs[0];
  const coords = decodePolyline(leg.shape, 6);
  return {
    coords,
    cum: cumulativeDistances(coords),
    // Each maneuver's instruction applies at its begin_shape_index ("turn left" happens there).
    steps: leg.maneuvers.map((m) => ({ text: m.instruction, type: m.type, startIndex: m.begin_shape_index })),
    distance: data.trip.summary.length * 1000,
    duration: data.trip.summary.time,
  };
}

/**
 * Place search. `near` ([lng, lat]) only biases ranking; it is rounded to ~1 km so a precise position
 * is not sent to the geocoder just for autocomplete.
 */
export async function geocode(query, near, { signal } = {}) {
  const url = new URL(PHOTON);
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '6');
  if (near) {
    url.searchParams.set('lon', near[0].toFixed(2));
    url.searchParams.set('lat', near[1].toFixed(2));
  }
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Search failed (HTTP ${res.status})`);
  const { features } = await res.json();
  return features.map((f) => {
    const p = f.properties;
    return {
      name: p.name ?? [p.street, p.housenumber].filter(Boolean).join(' ') ?? 'Unnamed place',
      detail: [p.street && p.name ? p.street : null, p.district, p.city ?? p.state, p.country].filter(Boolean).join(', '),
      lngLat: f.geometry.coordinates,
    };
  });
}
