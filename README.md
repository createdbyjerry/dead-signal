# Dead Signal

A browser game about programming a Mars rover under a transmission delay, plus Forge Core, the small design system it's built on.

[![CI](https://github.com/createdbyjerry/dead-signal/actions/workflows/ci.yml/badge.svg)](https://github.com/createdbyjerry/dead-signal/actions/workflows/ci.yml)
[![Pages](https://github.com/createdbyjerry/dead-signal/actions/workflows/pages.yml/badge.svg)](https://createdbyjerry.github.io/dead-signal/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![Dead Signal screenshot: level 1 mid-run, with the rover trailing cable toward the tower and six commands queued](docs/screenshot.png)

**Live demo:** https://createdbyjerry.github.io/dead-signal/
**Design system:** https://createdbyjerry.github.io/dead-signal/design-system/

## Features
- **Program, then watch.** A power failure has cut the Mars network. The orbital delay means you can't drive live: queue up to 10 commands (forward, turn left, turn right), press **Execute**, and watch the rover run the batch.
- **Every move leaves cable.** The rover lays wire behind it on its way to the dead tower. Reach the tower and the beacon lights up; hit a hazard or the grid edge and the run fails.
- **Two levels, unlocked in order.** Level 2 is a zig-zag through two walls. Remove a single command with ✕, wipe the queue with **Clear Queue**, or put the rover back with **Reset Rover**.
- **Isometric 3D board.** Drag to orbit the camera, **Reset View** to snap back. Every colour in the scene, from the sky dome to the sparks on the broken power source, comes from the design tokens.
- **Playable anywhere.** Works with keyboard alone, fits a 360px screen, and drops decorative motion when the reader prefers reduced motion.
- **Living design system.** `/design-system/` renders every token straight from `tokens/tokens.json` and shows each component with the game's own classes.

## Quick start
    git clone https://github.com/createdbyjerry/dead-signal.git
    cd dead-signal
    npm start        # http://localhost:8080

Open `/` for the game and `/design-system/` for the design system. Use a server rather than opening the files directly: browsers block ES modules and the token fetch on `file://`.

## Design tokens
Edit `tokens/tokens.json`, run `npm run tokens:build`, commit both files.
CI fails if `tokens.css` is stale. `npm run tokens:watch` rebuilds on every save.

136 tokens in ten groups: palette (`c-`), semantic colours (`color-`, buttons included), 3D scene (`scene-`), typography (`font-`, `fs-`, `lh-`, `ls-`), spacing (`space-`), radius (`radius-`), shadow and effects (`shadow-`, `glow-`, `blur-`), layout (`z-`, `bp-`, `size-`), motion (`motion-`) and images (`img-`). `{name}` references compile to `var(--name)` and work inside larger values, such as `rgba({c-rock-rgb}, 0.85)`. `space-N` is N pixels. Three media blocks shrink the sidebar below 760px, shrink the design system heading below 860px, and set every `motion-` duration to 0s for `prefers-reduced-motion`.

The 3D scene can't use CSS directly, so `assets/js/main.js` reads the `scene-` tokens with `getComputedStyle` at startup. The `img-` tokens hold `url()` values relative to `assets/css/`, so only use them from stylesheets in that folder.

## Project structure
```
dead-signal/
├── .github/
│   └── workflows/
│       ├── ci.yml                CI: npm run tokens:check on pushes to main and pull requests
│       └── pages.yml             Deploys main to GitHub Pages
├── assets/
│   ├── css/
│   │   ├── tokens.css            Generated from tokens/tokens.json. Don't edit
│   │   ├── base.css              Reset, page defaults, focus ring
│   │   ├── components.css        Buttons, panel, queue item, toast, overlay, modal
│   │   ├── app.css               Game layout: 3D view, sidebar, title screen, level select
│   │   └── design-system.css     Design system page layout
│   ├── images/
│   │   ├── favicon.svg
│   │   ├── forge-core-button-container-edge.png   Primary button corner ornament
│   │   └── forge-core-container-edge.png          Panel corner ornament
│   ├── js/
│   │   ├── main.js               Game entry: levels, Three.js scene, command queue
│   │   ├── panel-corners.js      Adds the corner ornaments to every .panel
│   │   └── design-system.js      Design system entry: renders tokens from tokens/tokens.json
│   └── models/
│       ├── battery-container-box.glb
│       ├── block-cube-1.glb      Hazard: rust
│       ├── block-cube-2.glb      Hazard: slate
│       ├── block-cube-3.glb      Hazard: crimson
│       ├── broken-power-source.glb
│       ├── main-cube.glb         Ground tile
│       ├── rover.glb
│       ├── tower.glb
│       ├── wire-forward.glb
│       ├── wire-left-turn.glb
│       └── wire-right-turn.glb
├── design-system/
│   └── index.html                The design system
├── docs/
│   ├── og-image.png              Link preview, 1200×630
│   └── screenshot.png            README screenshot, 1600×900
├── scripts/
│   └── build-tokens.mjs          Token compiler (--check, --watch), zero dependencies
├── tokens/
│   └── tokens.json               Design tokens: the single source of truth
├── .editorconfig
├── .gitignore
├── .nojekyll
├── .nvmrc
├── CHANGELOG.md
├── LICENSE
├── README.md
├── index.html                    The game
└── package.json
```

Levels live in the `LEVELS` array in `assets/js/main.js`. Each has a `size`, a `start` and `end` tile, and `hazards` built with `H(x, z, RUST | SLATE | CRIMSON)` or `wall(z, x0, x1)`. The tower sits on `end`, the broken power source on the tile north of it, and the battery prop one tile west of `start`. The level select and the "Level X of Y" label update on their own.

## Deploy
Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`.

## Tech stack
Plain HTML, CSS and JavaScript (ES modules, no framework, no bundler). [Three.js](https://threejs.org/) 0.187.0 through an importmap from jsDelivr, with GLTFLoader and OrbitControls from `three/addons/`. Node 24 (see `.nvmrc`) only to build tokens and run the local server.

## Credits
- [Three.js](https://threejs.org/) (MIT), served by [jsDelivr](https://www.jsdelivr.com/).
- Courier New, the system monospace font.
- 3D models, corner ornaments and game design by Jerry Borunda.

## License
Code: [MIT](LICENSE). Art, 3D models and images: © Jerry Borunda, all rights reserved.
