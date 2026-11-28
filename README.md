# Earth Journey

**▶ Live site: [real11real.github.io/Earth-Journey](https://real11real.github.io/Earth-Journey/)**

An interactive motion-graphic website that tells the life story of planet Earth — from the collapsing solar nebula 4.6 billion years ago to the Sun's white-dwarf ember about 8 billion years from now — following the mainstream scientific account.

Built with **Three.js / WebGL** (custom GLSL shaders, bloom post-processing) and **GSAP** (timelines, easing, UI motion). No build step.

## What it does

- **A living 3D globe** whose surface, atmosphere, clouds, Moon and Sun change continuously through 28 eras: the protoplanetary disk, a molten proto-Earth, the Theia impact and the Moon's birth, magma oceans, the first seas, Snowball Earth, the greening of the land, the Chicxulub impact, city lights today, the brightening Sun, the red giant and the planetary nebula.
- **Real continental drift.** Present-day coastlines (Natural Earth) are split into ten tectonic plates and rotated back with Euler-pole reconstructions, so you watch Pangaea assemble, break apart, and drift toward a future supercontinent.
- **The journey.** Press *Begin the journey* (or Play) for a ~3-minute cinematic run from the first to the last era. The time-warp easing lingers at each era and sweeps between them.
- **Step inside any era.** Click an era marker on the timeline, the globe, or *Step into this era* to open an animated scene of what the world looked like: lava seas under a giant Moon, meteor storms, hydrothermal vents, stromatolite shallows, Ediacaran fronds, Cambrian predators, coal-swamp dragonflies, sauropod herds, the Chicxulub fireball, mammoths beneath an aurora, a modern city at dusk, salt-crusted dead oceans, the red giant filling the sky.
- **Learn.** Each era has a description, key facts, "how we know" evidence, planet vitals (day length, oxygen, temperature, Sun brightness, Moon distance) and, for the future, a prediction-confidence note.
- **Generative sound.** An ambient Web Audio soundtrack (no audio files) shifts mood with each era; impacts get a low boom. Toggle with the speaker button or `M`.

### Controls

| Action | How |
| --- | --- |
| Play / pause the journey | Play button or `Space` |
| Scrub through time | Drag along the timeline |
| Previous / next era | `←` / `→` (also inside a scene, or swipe on touch screens) |
| Open the current era's scene | *Step into this era*, click the globe, or `Enter` |
| Close a scene | *Back to the globe* or `Esc` |
| Rotate / zoom the globe | Drag / scroll |
| Deep link to an era | `index.html#dinosaurs`, `#snowball`, `#redgiant`, … |

## Run it

The site is static, but ES modules need to be served over HTTP (opening `index.html` from disk won't work).

```bash
npm start          # zero-dependency Node server → http://localhost:5173
# or any static server, e.g.
python3 -m http.server 5173
```

Three.js and GSAP are vendored in `vendor/`, so it runs offline and on any static host (GitHub Pages, Netlify, S3…). Fonts load from Google Fonts with system fallbacks.

## Project layout

```
index.html              page shell, import map
css/style.css           design tokens, HUD, timeline, era panel, responsive rules
js/main.js              app state, journey playback, timeline, keyboard, render loop
js/data/stages.js       the 28 eras: text, facts, evidence, vitals, globe keyframes
js/globe/Globe.js       Three.js scene: planet, clouds, atmosphere, Sun, Moon, disk, impacts, post-processing
js/globe/shaders.js     GLSL for planet, clouds, atmosphere, Sun, nebulae, particles, final pass
js/globe/plates.js      plate-tectonic reconstruction (Euler rotations)
js/era/Era.js           era scene controller (transitions, text, SVG animation, scene scripts)
js/era/dioramaShader.js full-screen procedural landscape / underwater / space shader
js/era/scenes.js        per-era scene recipes (sky, terrain, weather, figures)
js/era/creatures.js     parametric SVG silhouettes (quadrupeds, theropod, plants, sea life…)
js/audio/Ambience.js    generative Web Audio soundtrack
assets/earth-plates.png land mask + continental shelf + plate IDs (generated)
tools/                  static server, vendoring script, map builder, plate debug view
tests/e2e.mjs           Playwright end-to-end checks
```

## Tests

```bash
npm start            # in one terminal
npm test             # in another — needs Playwright + Chromium (npm i -D playwright && npx playwright install chromium)
```

The suite checks the intro, journey playback, timeline scrubbing, keyboard navigation, opening all 28 era scenes, deep links, the About dialog, phone layout (no horizontal overflow) and that the console stays free of errors. Screenshots go to `test-results/`.

## Regenerating assets

```bash
npm run vendor       # copy three.js + GSAP runtime files from node_modules into vendor/
npm run build:maps   # rebuild assets/earth-plates.png from Natural Earth outlines (uses Playwright's Chromium)
```

`tools/debug-plates.html?f=1` renders the plate reconstruction as a flat map (`f=0` today, `f=1` Pangaea, negative values the future).

## About the science

Past dates follow radiometric dating and the International Commission on Stratigraphy time scale; the future draws on plate-motion models, long-term carbon-cycle models and stellar-evolution models (for example Farnsworth et al. 2023 on Pangaea Ultima, Ozaki & Reinhard 2021 on future deoxygenation, Schröder & Smith 2008 on the red-giant Sun). Many values — especially early temperatures, early Moon distances and future timings — are uncertain and are shown as approximations. The continental drift uses a simplified reconstruction for the last ~300 million years; older continent shapes are artistic. Era scenes are artistic impressions informed by fossil and geological evidence.

## Credits and licences

- Continent outlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain) via [world-atlas](https://github.com/topojson/world-atlas) (ISC).
- [Three.js](https://threejs.org/) (MIT) and [GSAP](https://gsap.com/) (GreenSock standard no-charge licence), vendored unmodified.
- Simplex noise GLSL by Ian McEwan and Stefan Gustavson (MIT).
