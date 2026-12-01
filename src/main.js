import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { buildStyle } from './buildStyle.js';
import { themes } from './themes/index.js';
import { createPlayerMarker } from './marker.js';
import { Navigator } from './navigator.js';
import { MODES, geocode } from './routing.js';
import { formatDistance, formatDuration, haversine } from './geo.js';

const FALLBACK = { center: [-0.1276, 51.5072], zoom: 12 }; // London: only used if location is unavailable
const PLAY_ZOOM = 16.5;
const NAV_ZOOM = 17;
const DRIVE_PITCH = 60; // degrees of tilt in heading-up mode

const $ = (id) => document.getElementById(id);
const status = $('status');
const select = $('theme');
const modeTabs = $('modes');
const followBtn = $('follow');
const driveBtn = $('drive');
for (const [key, t] of Object.entries(themes)) select.add(new Option(t.name, key));
for (const [key, m] of Object.entries(MODES)) {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.setAttribute('role', 'tab');
  tab.dataset.mode = key;
  tab.textContent = `${m.icon} ${m.label}`;
  modeTabs.append(tab);
}

// Dev option: ?sim=21.0285,105.8522 pretends you are at that spot and never asks the browser for your
// real location (handy for testing routes anywhere, and nothing real leaves the page).
const simParam = new URLSearchParams(location.search).get('sim');
const sim = simParam?.split(',').map(Number);
const simulated = sim?.length === 2 && sim.every(Number.isFinite) ? { ok: true, center: [sim[1], sim[0]], accuracy: 0 } : null;

// Custom fonts live in public/fonts (built by `npm run glyphs`). The absolute URL matters: MapLibre
// fetches glyphs from a web worker, where a relative URL would resolve against the wrong base.
// BASE_URL is '/' locally and '/<repo>/' on GitHub Pages.
const styleFor = (key) =>
  buildStyle(themes[key], { glyphs: `${location.origin}${import.meta.env.BASE_URL}fonts/{fontstack}/{range}.pbf` });

// Offline-capable + installable only in the production build: a service worker would fight Vite's
// hot reload during development.
// Escape hatch: open the app with ?nosw once to remove the worker and its cache (no devtools needed on a phone).
if ('serviceWorker' in navigator && new URLSearchParams(location.search).has('nosw')) {
  navigator.serviceWorker.getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .then(() => caches.keys())
    .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    .then(() => console.log('[gamemap] service worker and caches removed'));
} else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => console.warn(`[gamemap] service worker: ${err.message}`));
}

// Keeps the screen on while navigating. A web page cannot track your position once the phone locks,
// so this is what makes turn-by-turn usable. Released automatically when the tab is hidden.
let wakeLock = null;
async function setWakeLock(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (err) {
    console.warn(`[gamemap] wake lock: ${err.message}`); // e.g. denied on low battery
  }
}

// First fix, used to decide where to open the map. Always resolves (never rejects).
function locate() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({ ok: false, reason: 'not supported' });
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, center: [pos.coords.longitude, pos.coords.latitude], accuracy: pos.coords.accuracy }),
      (err) => resolve({ ok: false, reason: err.message }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

async function main() {
  let loc;
  if (simulated) {
    loc = simulated;
    status.textContent = 'Simulated position (?sim)';
  } else {
    status.textContent = 'Locating…';
    loc = await locate();
    if (loc.ok) {
      console.log(`[gamemap] located, accuracy ±${Math.round(loc.accuracy)} m`);
      status.textContent = '';
    } else {
      console.warn(`[gamemap] location unavailable (${loc.reason}); showing fallback`);
      status.textContent = `Location unavailable (${loc.reason}) — showing London`;
    }
  }

  const map = new maplibregl.Map({
    container: 'map',
    style: styleFor(select.value),
    center: loc.ok ? loc.center : FALLBACK.center,
    zoom: loc.ok ? PLAY_ZOOM : FALLBACK.zoom,
    maxPitch: 75,
  });
  map.addControl(new maplibregl.NavigationControl());

  // ---- player state -------------------------------------------------------------------------
  const state = {
    follow: true,   // camera tracks the player
    drive: false,   // heading-up + tilted ("driving") view
    pos: loc.ok ? loc.center : null, // [lng, lat] of the latest fix
    heading: 0,     // degrees clockwise from north; only updated when the device reports one
    hasFix: loc.ok,
  };
  let player = null; // { marker, rotates }

  function buildMarker() {
    player?.marker.remove();
    player = createPlayerMarker(themes[select.value]);
    if (state.pos) {
      player.marker.setLngLat(state.pos).addTo(map);
      if (player.rotates) player.marker.setRotation(state.heading);
    }
  }

  function setFollow(on) {
    state.follow = on;
    followBtn.setAttribute('aria-pressed', String(on));
    if (on) moveCamera();
  }

  function setDrive(on) {
    state.drive = on;
    driveBtn.setAttribute('aria-pressed', String(on));
    if (on) {
      state.follow = true; // heading-up only makes sense while following
      followBtn.setAttribute('aria-pressed', 'true');
    }
    if (state.follow) moveCamera();
    else map.easeTo({ bearing: on ? state.heading : 0, pitch: on ? DRIVE_PITCH : 0, duration: 600 });
  }

  // One place decides what the camera does. `offset` shifts the player toward the lower part of
  // the screen when tilted, so more of the road ahead is visible.
  function moveCamera(duration = 800) {
    if (!state.pos) return;
    map.easeTo({
      center: state.pos,
      bearing: state.drive ? state.heading : 0,
      pitch: state.drive ? DRIVE_PITCH : 0,
      offset: state.drive ? [0, Math.round(map.getContainer().clientHeight * 0.22)] : [0, 0],
      duration,
      essential: true,
    });
  }

  // ---- navigation ---------------------------------------------------------------------------
  let routeMeta = { previewOnly: false, originLabel: null }; // what renderNav needs to know about the request
  const nav = new Navigator(map, renderNav);
  map.on('style.load', () => nav.installLayers(themes[select.value]));

  let lastPhase = 'idle';
  function renderNav(info) {
    const panel = $('nav');
    panel.hidden = info.phase === 'idle';
    $('navStart').hidden = info.phase !== 'preview' || routeMeta.previewOnly;
    $('navCancel').textContent = { active: 'End', arrived: 'Done' }[info.phase] ?? 'Cancel';

    let title = '', sub = '';
    switch (info.phase) {
      case 'loading':
        title = info.message; sub = info.label ?? ''; break;
      case 'preview':
        title = info.label;
        sub = `${formatDistance(info.total)} · ${formatDuration(info.duration)}`;
        if (routeMeta.originLabel) sub += routeMeta.previewOnly ? ` · preview from ${routeMeta.originLabel}` : ` · from ${routeMeta.originLabel}`;
        break;
      case 'active':
        title = info.rerouting ? 'Rerouting…' : (info.instruction ?? 'Off route');
        sub = [
          info.distToNext != null && `in ${formatDistance(info.distToNext)}`,
          info.remaining != null && `${formatDistance(info.remaining)} left`,
          info.remaining != null && info.speed && formatDuration(info.remaining / info.speed),
        ].filter(Boolean).join(' · ');
        break;
      case 'arrived':
        title = 'You have arrived'; sub = info.label; break;
      case 'error':
        title = "Couldn't find a route"; sub = info.message; break;
    }
    $('navTitle').textContent = title; // textContent, not innerHTML: these strings come from web APIs
    $('navSub').textContent = sub;

    // First time a route is ready: stop following and zoom out to show the whole trip.
    if (info.phase === 'preview' && lastPhase !== 'preview') {
      state.follow = false;
      followBtn.setAttribute('aria-pressed', 'false');
      const bounds = new maplibregl.LngLatBounds();
      info.bounds.forEach((c) => bounds.extend(c));
      if (state.pos && !routeMeta.previewOnly) bounds.extend(state.pos);
      map.fitBounds(bounds, { padding: { top: 190, bottom: 200, left: 40, right: 40 }, duration: 800, pitch: 0, bearing: 0, maxZoom: 17 });
    }
    setWakeLock(info.phase === 'active');
    lastPhase = info.phase;
  }
  // The browser drops the lock when the tab is hidden; take it again when we come back mid-navigation.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') setWakeLock(nav.phase === 'active');
  });

  $('navStart').addEventListener('click', () => {
    nav.start();
    map.setZoom(NAV_ZOOM);
    setDrive(true);
  });
  $('navCancel').addEventListener('click', () => {
    nav.clear();
    $('search').value = '';
    if (state.drive) setDrive(false);
  });

  // ---- route request: start point (default: my location) + destination + travel mode ------------
  let origin = null; // { lngLat, label } when the user chose a start; null = my current position
  let mode = 'walk';

  function requestRoute(dest) {
    const from = origin?.lngLat ?? state.pos;
    if (!from) { status.textContent = 'No location yet: choose a start point or allow location'; return; }
    // You can only *navigate* from where you actually are; a route that starts elsewhere is a preview.
    const previewOnly = Boolean(origin) && (!state.pos || haversine(origin.lngLat, state.pos) > 100);
    routeMeta = { previewOnly, originLabel: origin?.label ?? null };
    nav.routeTo({ from, to: dest.lngLat, mode, label: dest.label, origin });
  }
  const rerouteIfDestination = () => nav.dest && requestRoute(nav.dest);

  function setOrigin(next) { // next: { lngLat, label } or null (= my location)
    origin = next;
    fromInput.value = next?.label ?? '';
    rerouteIfDestination();
  }

  function selectMode(key) {
    mode = key;
    for (const tab of modeTabs.children) {
      const on = tab.dataset.mode === key;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1; // roving tabindex: arrow keys move between tabs
    }
  }
  modeTabs.addEventListener('click', (e) => {
    const key = e.target.closest('[data-mode]')?.dataset.mode;
    if (!key || key === mode) return;
    selectMode(key);
    rerouteIfDestination();
  });
  modeTabs.addEventListener('keydown', (e) => {
    const keys = Object.keys(MODES);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = keys[(keys.indexOf(mode) + step + keys.length) % keys.length];
    selectMode(next);
    modeTabs.querySelector(`[data-mode="${next}"]`).focus();
    rerouteIfDestination();
  });
  selectMode(mode);

  // ---- place search: one reusable box for "From" and "Where to?" ----------------------------------
  // Debounced, and cancels stale requests. onPick({ lngLat, label }) fires when a result is chosen;
  // onClear fires when the box is emptied. `bias` says where to rank results near.
  const fromInput = $('fromInput'), searchInput = $('search');
  const mapCenter = () => [map.getCenter().lng, map.getCenter().lat];

  function attachSearch(input, list, { bias, onPick, onClear }) {
    let debounce, abort, found = [];
    const hide = () => { list.hidden = true; list.replaceChildren(); found = []; };
    const choose = (item) => { input.value = item.name; hide(); onPick({ lngLat: item.lngLat, label: item.name }); };

    function show(items) {
      found = items;
      list.replaceChildren(...items.map((item) => {
        const li = document.createElement('li');
        li.tabIndex = 0;
        li.append(item.name);
        const small = document.createElement('small');
        small.textContent = item.detail; // textContent, never innerHTML: these strings come from a web API
        li.append(small);
        li.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(item); }); // before the input's blur
        li.addEventListener('keydown', (e) => e.key === 'Enter' && choose(item));
        return li;
      }));
      list.hidden = items.length === 0;
    }

    async function run(q) {
      abort?.abort();
      abort = new AbortController();
      try {
        show(await geocode(q, bias(), { signal: abort.signal }));
      } catch (err) {
        if (err.name !== 'AbortError') { console.warn(`[gamemap] ${err.message}`); status.textContent = 'Search unavailable right now'; }
      }
    }

    input.addEventListener('input', () => {
      clearTimeout(debounce);
      const q = input.value.trim();
      if (q === '') { abort?.abort(); hide(); onClear?.(); return; }
      if (q.length < 3) return hide();
      debounce = setTimeout(() => run(q), 350); // Photon asks for no more than ~1 request/sec
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && found[0]) choose(found[0]);
      if (e.key === 'Escape') hide();
    });
    input.addEventListener('focus', () => input.select()); // so typing replaces a previously chosen place
  }

  attachSearch(fromInput, $('fromResults'), {
    bias: () => state.pos ?? mapCenter(),
    onPick: setOrigin,
    onClear: () => origin && setOrigin(null), // emptying the box goes back to "my location"
  });
  attachSearch(searchInput, $('results'), {
    bias: () => origin?.lngLat ?? state.pos ?? mapCenter(),
    onPick: requestRoute,
  });

  // ---- "pick on map" for either end ---------------------------------------------------------------
  const pickButtons = { from: $('pickFrom'), to: $('pickTo') };
  let picking = null; // 'from' | 'to' | null: which end the next map click will set
  function setPicking(target) {
    picking = target;
    for (const [key, btn] of Object.entries(pickButtons)) btn.setAttribute('aria-pressed', String(key === target));
    map.getCanvas().style.cursor = target ? 'crosshair' : '';
  }
  for (const [key, btn] of Object.entries(pickButtons)) btn.addEventListener('click', () => setPicking(picking === key ? null : key));
  map.on('click', (e) => {
    if (!picking) return;
    const spot = { lngLat: [e.lngLat.lng, e.lngLat.lat], label: 'Dropped pin' };
    const target = picking;
    setPicking(null);
    if (target === 'from') setOrigin(spot);
    else { searchInput.value = spot.label; requestRoute(spot); }
  });

  // ---- position updates ---------------------------------------------------------------------
  function onFix({ lng, lat, heading }) {
    const first = !state.hasFix;
    state.pos = [lng, lat];
    if (Number.isFinite(heading)) state.heading = heading; // null while standing still: keep the last one
    state.hasFix = true;
    if (first) {
      status.textContent = '';
      map.jumpTo({ center: state.pos, zoom: PLAY_ZOOM });
    }
    if (!player) buildMarker();
    player.marker.setLngLat(state.pos);
    if (!player.marker._map) player.marker.addTo(map);
    if (player.rotates) player.marker.setRotation(state.heading);
    if (state.follow && !first) moveCamera();
    nav.update(state.pos);
  }

  // A user drag means "let me look around": stop following (the Follow button turns it back on).
  // Programmatic easeTo calls have no originalEvent, so they never trigger this.
  map.on('dragstart', () => setFollow(false));
  map.on('rotatestart', (e) => e.originalEvent && setFollow(false));
  map.on('pitchstart', (e) => e.originalEvent && setFollow(false));

  followBtn.addEventListener('click', () => setFollow(!state.follow));
  driveBtn.addEventListener('click', () => setDrive(!state.drive));
  select.addEventListener('change', () => {
    map.setStyle(styleFor(select.value)); // 'style.load' then re-adds the route layers
    buildMarker();
  });

  if (!simulated && 'geolocation' in navigator) {
    navigator.geolocation.watchPosition(
      (p) => onFix({ lng: p.coords.longitude, lat: p.coords.latitude, heading: p.coords.heading }),
      (err) => console.warn(`[gamemap] watchPosition: ${err.message}`),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  }
  if (state.pos) buildMarker();

  Object.assign(window, { __map: map, __fix: onFix, __state: state, __nav: nav }); // devtools / test hooks
}

main();
