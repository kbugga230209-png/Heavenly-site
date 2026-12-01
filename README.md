# HEAVENLY — Tactical Combat Dossier

> *You won't lose to mechanics. You'll lose to assumption.*

The crimson-and-obsidian tactical dossier (`Alias: Heavenly` · `Kush Bugga` · `Discord: itz_crime_9`) — *Pressure, Control, Fluid Adaptation, Identity*.

**Live:** https://kbugga230209-png.github.io/Heavenly-site/

## 2026 Modernization Highlights

- **3D Crimson Tactical Wave Field:** Three.js animated wireframe topology behind the frosted dossier card, pixel-ratio capped at 2 for 60 FPS, with `prefers-reduced-motion` compliance (a still silhouette instead of travel).
- **Interactive Tactical Entry & Spacing Sandbox:** Live pointer/touch duel arena demonstrating real-time counter-strafe angle dominance — *"You step forward. He steps sideways."* Heavenly holds a rigid off-axis spacing lock (the ring scales to the arena; 132u at full size), so over-extending your entry is punished in the readout. The readout is measured from the drawn geometry, so the number on screen is always literally true.
- **Responsive 3-Pillar Dossier Grid + Portal Navigation:** Crisp mobile/tablet/desktop glass dossier, one-tap Discord copy with a secure-context fallback, and direct entry into the 3D `Heavenly-` Realm.

## Integration notes

- **Three.js r170 is vendored** at `vendor/three.module.min.js` (MIT, unmodified npm build) and wired through an import map, so the 3D field is offline-first and never depends on a third-party CDN or CSP allowlist.
- **Fonts are progressive enhancement:** Inter / JetBrains Mono load from Google Fonts with `display=swap`; the system sans stack in `--sans`/`--mono` takes over if the network is unavailable.
- **No-JS degradation:** `<noscript>` hides the two WebGL/canvas surfaces (which can never paint without JS) and shows a static spacing readout instead of an empty black panel. All dossier copy and navigation remain readable with JavaScript disabled.
- **Copy button tells the truth:** if the Clipboard API is blocked, it falls back to `execCommand` and only reports "Copied" on real success.
- **Canvas is crisp on retina:** the duel arena renders at device pixel ratio (capped at 2) and re-measures on resize/orientation change.

## Files

| File | Purpose |
|---|---|
| `index.html` | Dossier markup, meta/OG tags, import map, `<noscript>` fallback |
| `styles.css` | Crimson/obsidian design system, 3-column → 1-column responsive grid |
| `app.js` | Story module: 3D vector field, spacing sandbox, copy + cross-links |
| `vendor/three.module.min.js` | Vendored Three.js r170 (MIT) |
| `og.jpg` | Social share card |

## Run Locally

`app.js` is an ES module, so it needs to be served over HTTP (opening `index.html` from the filesystem blocks module + import-map loading):

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Verify

```bash
node --check app.js          # JS syntax
python3 -m py_compile *.py   # (no Python in this repo)
```

Layout is verified at 1440×900 (desktop) and 390×844 (mobile) with a headless Chromium pass that asserts zero console errors, non-overlapping pillar grid columns, and correct responsive stacking.
