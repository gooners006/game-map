# Game Map

A navigation map reskinned as **Pokémon (Gen 3)**, **GTA V**, **Skyrim** or **Cyberpunk**: your position,
a follow-camera, search, and turn-by-turn routing for walking, cycling, motorbike and car. A learning
project: a web app (MapLibre GL JS + Vite) that installs to a phone's home screen as a PWA.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for the route geometry
npm run build      # production build into dist/
```

Testing without moving: open `http://localhost:5173/?sim=21.0285,105.8522` to pretend you are at that
spot (it never asks the browser for your real location). In the console, `__fix({lng, lat, heading})`
moves you.

## How it fits together

| File | Job |
|---|---|
| `src/buildStyle.js` | Turns a small theme palette into a full MapLibre style |
| `src/themes/*.js` | One file per look: colors, font, marker sprite, route line style |
| `src/marker.js` | The per-theme player marker (pixel art or SVG) |
| `src/navigator.js` | Route line, progress along it, rerouting |
| `src/routing.js` | Valhalla (routes) and Photon (place search) calls |
| `src/geo.js` | Pure geometry: polyline decoding, snapping to the route |
| `tools/build-glyphs.mjs` | TTF -> MapLibre glyph (SDF) files in `public/fonts` (`npm run glyphs`) |
| `tools/make-icons.mjs` | The app icons (`npm run icons`) |

## Deploying

Pushing to `main` builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`).

## Privacy

There is no backend. The app calls three public services directly from the browser, which see:
**OpenFreeMap** (which map tiles you view), **Valhalla** (your exact start and destination when you
request a route) and **Photon** (the text you search, plus your position rounded to about 1 km). They
are free demo servers with no guarantees. Your position is never sent to anything else.

## Credits and licenses

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles by
  [OpenFreeMap](https://openfreemap.org), routing by [Valhalla](https://github.com/valhalla/valhalla),
  search by [Photon](https://photon.komoot.io).
- Fonts (SIL Open Font License 1.1, texts in `tools/fonts/licenses/`): VT323, Anton, Cormorant SC,
  Chakra Petch. Characters a font lacks are borrowed from Noto Sans (also OFL) via OpenFreeMap.
- Pokémon theme colors come from the community decompilation
  [pret/pokeemerald](https://github.com/pret/pokeemerald); GTA V theme colors were sampled from public
  map tiles ([CreepPork/GTAV-Maps](https://github.com/CreepPork/GTAV-Maps)). Only color values are
  used, no game artwork.
- Pokémon, GTA, The Elder Scrolls and Cyberpunk are trademarks of their respective owners. This is an
  unofficial fan project, not affiliated with or endorsed by them.
- Code: no license chosen yet (all rights reserved by default). Add a `LICENSE` file if you want others
  to be able to reuse it.
