import maplibregl from 'maplibre-gl';
import { fetchRoute } from './routing.js';
import { snapToRoute, haversine } from './geo.js';

const OFF_ROUTE_M = 40;          // further than this from the route line => reroute
const REROUTE_COOLDOWN_MS = 10000;
const ARRIVE_M = 25;
const FIRST_STEP_M = 15;         // within this of the start we still show the opening instruction

const EMPTY = { type: 'FeatureCollection', features: [] };
const DEFAULT_ROUTE_STYLE = { color: '#1a73e8', casing: '#ffffff', width: 1, cap: 'round' };

/**
 * Owns everything about "a route exists": the line on the map, the destination pin, progress along it,
 * and rerouting. It does NOT touch the camera or the DOM panel: it reports via `onChange(info)` and
 * main.js decides what to do.
 *
 * Phases: idle -> loading -> preview -> active -> arrived   (error from loading)
 */
export class Navigator {
  constructor(map, onChange) {
    this.map = map;
    this.onChange = onChange;
    this.theme = null;
    this.phase = 'idle';
    this.route = null;
    this.dest = null;       // { lngLat, label }
    this.origin = null;     // { lngLat, label } when the route starts somewhere other than "my location"
    this.mode = 'walk';
    this.pin = null;
    this.originDot = null;
    this.lastPos = null;
    this.minIndex = 0;      // route segment we have already passed (stops the snap jumping backwards)
    this.lastReroute = 0;
    this.rerouting = false;
    this.requestId = 0;
    this.abort = null;
  }

  // ---- map layers --------------------------------------------------------------------------------

  /** (Re)adds the route layers. Call on every map 'style.load': setStyle() wipes custom layers. */
  installLayers(theme) {
    this.theme = theme;
    const { map } = this;
    const r = { ...DEFAULT_ROUTE_STYLE, ...theme.route };
    const before = map.getLayer('road-label') ? 'road-label' : undefined; // keep street names above the line

    map.addSource('route', { type: 'geojson', data: this.route ? this.#feature() : EMPTY });
    const width = (a, b) => ['interpolate', ['exponential', 1.5], ['zoom'], 10, a * r.width, 18, b * r.width];
    const base = { type: 'line', source: 'route', layout: { 'line-cap': r.cap, 'line-join': 'round' } };

    if (r.glow) {
      map.addLayer({ ...base, id: 'route-glow', paint: { 'line-color': r.color, 'line-opacity': 0.35, 'line-blur': 6, 'line-width': width(8, 44) } }, before);
    }
    if (r.casing) {
      map.addLayer({ ...base, id: 'route-casing', layout: { ...base.layout, 'line-cap': 'butt' }, paint: { 'line-color': r.casing, 'line-width': width(5, 24) } }, before);
    }
    const paint = { 'line-color': r.color, 'line-width': width(3, 16) };
    if (r.dash) paint['line-dasharray'] = r.dash;
    map.addLayer({ ...base, id: 'route-line', paint }, before);

    this.#updatePin();
  }

  #feature() {
    return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: this.route.coords } };
  }

  #draw() {
    this.map.getSource('route')?.setData(this.route ? this.#feature() : EMPTY);
  }

  #updatePin() {
    this.pin?.remove();
    this.originDot?.remove();
    this.pin = this.originDot = null;
    const color = { ...DEFAULT_ROUTE_STYLE, ...this.theme?.route }.color;
    if (this.origin) { // a plain dot marks a custom start point; the pin marks the destination
      const dot = document.createElement('div');
      dot.style.cssText = `width:16px;height:16px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 2px #181818;`;
      this.originDot = new maplibregl.Marker({ element: dot }).setLngLat(this.origin.lngLat).addTo(this.map);
    }
    if (!this.dest) return;
    const el = document.createElement('div');
    el.style.lineHeight = '0';
    el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 34" width="30" height="42"><path d="M12 1C6 1 2 5.500 2 11c0 7.500 10 22 10 22s10-14.500 10-22C22 5.500 18 1 12 1z" fill="${color}" stroke="#181818" stroke-width="2"/><circle cx="12" cy="11" r="4" fill="#fff" stroke="#181818" stroke-width="1.500"/></svg>`;
    this.pin = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(this.dest.lngLat).addTo(this.map);
  }

  // ---- lifecycle ---------------------------------------------------------------------------------

  /** `origin` ({lngLat, label}) is only set when starting somewhere other than the player's position. */
  async routeTo({ from, to, mode, label, origin = null }) {
    this.abort?.abort();
    this.abort = new AbortController();
    const id = ++this.requestId;
    this.dest = { lngLat: to, label };
    this.origin = origin;
    this.mode = mode;
    this.phase = 'loading';
    this.#updatePin();
    this.onChange(this.#info({ message: 'Finding route…' }));
    try {
      const route = await fetchRoute(from, to, mode, { signal: this.abort.signal });
      if (id !== this.requestId) return; // a newer request superseded this one
      this.route = route;
      this.minIndex = 0;
      this.phase = 'preview';
      this.#draw();
      this.onChange(this.#info());
    } catch (err) {
      if (err.name === 'AbortError' || id !== this.requestId) return;
      this.phase = 'error';
      this.onChange(this.#info({ message: err.message }));
    }
  }

  start() {
    if (this.phase !== 'preview') return;
    this.phase = 'active';
    this.lastReroute = Date.now();
    this.update(this.lastPos);
  }

  clear() {
    this.abort?.abort();
    this.requestId++;
    this.route = null;
    this.dest = null;
    this.origin = null;
    this.phase = 'idle';
    this.rerouting = false;
    this.#draw();
    this.#updatePin();
    this.onChange(this.#info());
  }

  /** Call on every position fix. */
  update(pos) {
    this.lastPos = pos;
    if (this.phase !== 'active' || !this.route || !pos) return;

    const { coords, cum, steps, distance } = this.route;
    // Normally only look near where we already are (so a route that doubles back can't match its other
    // half). If that finds nothing close, search the whole route: we may have jumped back onto it.
    let snap = snapToRoute(coords, cum, pos, Math.max(0, this.minIndex - 3));
    if (snap.dist > OFF_ROUTE_M) {
      const whole = snapToRoute(coords, cum, pos);
      if (whole.dist <= OFF_ROUTE_M) snap = whole;
    }
    const remaining = Math.max(0, distance - snap.along);

    // "Arrived" needs BOTH little route left AND actually being near it: a far-away position that
    // happens to snap to the last segment must not count.
    const nearDest = haversine(pos, this.dest.lngLat) < ARRIVE_M;
    if (nearDest || (remaining < ARRIVE_M && snap.dist <= OFF_ROUTE_M)) {
      this.phase = 'arrived';
      this.onChange(this.#info());
      return;
    }
    if (snap.dist > OFF_ROUTE_M) {
      this.#maybeReroute(pos);
      this.onChange(this.#info({ remaining, rerouting: this.rerouting }));
      return;
    }
    this.minIndex = snap.index;

    // The step we are on = the last one that started at or before our segment.
    let i = 0;
    while (i + 1 < steps.length && steps[i + 1].startIndex <= snap.index) i++;
    const upcoming = steps[i + 1];
    const showOpening = i === 0 && snap.along < FIRST_STEP_M && upcoming;
    const instruction = showOpening ? steps[0].text : (upcoming ?? steps[i]).text;
    const distToNext = upcoming ? Math.max(0, cum[upcoming.startIndex] - snap.along) : remaining;
    this.onChange(this.#info({ instruction, distToNext, remaining }));
  }

  async #maybeReroute(pos) {
    if (this.rerouting || Date.now() - this.lastReroute < REROUTE_COOLDOWN_MS) return;
    this.rerouting = true;
    this.lastReroute = Date.now();
    const id = ++this.requestId;
    try {
      const route = await fetchRoute(pos, this.dest.lngLat, this.mode);
      if (id !== this.requestId || this.phase !== 'active') return;
      this.route = route;
      this.minIndex = 0;
      this.#draw();
    } catch (err) {
      console.warn(`[gamemap] reroute failed: ${err.message}`);
    } finally {
      this.rerouting = false;
    }
  }

  #info(extra = {}) {
    return {
      phase: this.phase,
      label: this.dest?.label,
      total: this.route?.distance,
      duration: this.route?.duration,
      speed: this.route ? this.route.distance / this.route.duration : 0, // m/s, to estimate time left
      bounds: this.route?.coords,
      ...extra,
    };
  }
}
