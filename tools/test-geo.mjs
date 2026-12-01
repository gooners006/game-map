// npm test: unit tests for src/geo.js (no test framework: node:assert is enough here).
import assert from 'node:assert/strict';
import { decodePolyline, haversine, cumulativeDistances, snapToRoute, formatDistance, formatDuration } from '../src/geo.js';

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: got ${actual}, expected ${expected} ±${tol}`);

// decodePolyline: the canonical example from Google's polyline docs (precision 5).
const g = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5);
assert.deepEqual(g.map(([lng, lat]) => [lat, lng]), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);

// ...and the start of a real Valhalla (precision 6) response: Hoan Kiem Lake, Hanoi.
const [first] = decodePolyline('klnbg@qdt{hEjAFIvCpAN|Ep@l@Hn@HrBXPB|@NI', 6);
near(first[1], 21.0285, 0.001, 'valhalla lat');
near(first[0], 105.8522, 0.001, 'valhalla lng');

// haversine: Hoan Kiem Lake -> Temple of Literature is about 1.4-1.7 km as the crow flies.
const d = haversine([105.8522, 21.0285], [105.8355, 21.0287]);
assert.ok(d > 1500 && d < 2000, `haversine ${d}`);
near(haversine([0, 0], [0, 1]), 111195, 100, 'one degree of latitude');

// snapToRoute on an L-shaped route (east 1 km, then north 1 km), near the equator.
const route = [[0, 0], [0.009, 0], [0.009, 0.009]];
const cum = cumulativeDistances(route);
near(cum[2], 2000, 20, 'route length');
let s = snapToRoute(route, cum, [0.0045, 0.0001]); // 11 m north of the first leg's midpoint
near(s.dist, 11, 2, 'off-route distance'); near(s.along, 500, 10, 'along first leg'); assert.equal(s.index, 0);
s = snapToRoute(route, cum, [0.0091, 0.0045]); // on the second leg, 500 m up
assert.equal(s.index, 1); near(s.along, 1500, 15, 'along second leg');
// minIndex prevents matching an earlier segment when the route doubles back
s = snapToRoute(route, cum, [0.0045, 0.0], 1); assert.equal(s.index, 1);

assert.equal(formatDistance(42), '40 m'); assert.equal(formatDistance(430), '430 m');
assert.equal(formatDistance(1234), '1.2 km'); assert.equal(formatDistance(15400), '15 km');
assert.equal(formatDuration(20), '< 1 min'); assert.equal(formatDuration(1558), '26 min');
assert.equal(formatDuration(5400), '1 h 30 min');

console.log('geo.js: all tests passed');
