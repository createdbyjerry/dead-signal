# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-16

First tagged release. Brings the repo up to the createdbyjerry house standard. The game looks and plays as before.

### Added
- `.github/workflows/ci.yml` and `.github/workflows/pages.yml`: token check on pushes to `main` and pull requests, and deploys to GitHub Pages through GitHub Actions.
- `.editorconfig`, `.nvmrc` (Node 24), `LICENSE` (MIT) and this changelog.
- `docs/screenshot.png` and `docs/og-image.png`, plus theme-color, Open Graph tags and an SVG favicon on both pages.
- Motion tokens (`motion-`) that drop to 0s for `prefers-reduced-motion`; the 3D scene also stops its decorative pulses and flicker, and Reset View snaps instead of easing.
- Line-height (`lh-`), layout (`bp-`, `size-`) and a pixel spacing scale, so the CSS uses tokens instead of raw values.

### Changed
- Restored the dot files the web upload stripped: `github/` → `.github/`, `gitignore` → `.gitignore`, `nojekyll` → `.nojekyll`.
- `workflows/tokens.yml` → `ci.yml`: runs on pushes to `main` and on pull requests, with the Node version from `.nvmrc`.
- `design-system.html` → `design-system/index.html`, with paths updated. Image tokens still resolve from `assets/css/`.
- `package.json`: adds type, license, author, repository and homepage; Node `>=16` → `>=22`; scripts renamed to `tokens:build` and `tokens:check`, plus `tokens:watch`.
- `scripts/build-tokens.js` → `build-tokens.mjs`, the shared house compiler. `tokens.css` now starts with the standard header.
- `tokens/tokens.json`: standard group order and prefixes (for example `--accent` → `--color-accent`, `--btn-primary-bg` → `--color-btn-primary-bg`, `--sidebar-width` → `--size-sidebar`, `--panel-corner-image` → `--img-panel-corner`). The `meta` block is gone.
- `main.css` split into `base.css`, `components.css` and `app.css`; every value now comes from a token.
- Three.js: r128 global build from cdnjs and jsDelivr → 0.187.0 through an importmap, with GLTFLoader and OrbitControls from `three/addons/`. Light intensities and colour handling are adjusted so the scene renders as before.
- JavaScript: `game.js` → `main.js`; all scripts are ES modules with one entry per page.
- Keyboard play: the queue's remove control is a real button with a label, focus moves into each dialog when it opens, Esc closes level select, and nothing behind an open overlay can be reached with Tab.
- README rewritten to the house template, with real links and a screenshot.

### Removed
- The emoji favicons and the leftover `console.warn` for models that hadn't loaded yet.

[1.0.0]: https://github.com/createdbyjerry/dead-signal/releases/tag/v1.0.0
