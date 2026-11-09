# 📡 Dead Signal

A browser game prototype about programming a Mars rover under a transmission delay, plus **Forge Core**, the small design system it's built on.

A power failure at the main communications tower has cut off the Mars network. Because of the orbital delay, you can't drive the rover live: you queue up to 10 commands (forward, turn left, turn right), broadcast the batch, and watch it play out. Reach the offline tower without hitting a hazard and the signal comes back.

| | Link |
|---|---|
| ▶ Play | `https://<your-username>.github.io/<repo-name>/` |
| 🛰️ Design system | `https://<your-username>.github.io/<repo-name>/design-system.html` |

> Replace `<your-username>` and `<repo-name>` once GitHub Pages is turned on (see [Deploying](#deploying-to-github-pages)).

---

## Contents

- [How to play](#how-to-play)
- [Project structure](#project-structure)
- [Running locally](#running-locally)
- [Design tokens](#design-tokens)
- [Design system page](#design-system-page)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [3D assets](#3d-assets)
- [Adding a level](#adding-a-level)
- [Tech notes](#tech-notes)

---

## How to play

1. Press **Start** and pick a level.
2. Queue commands with **Turn Left**, **Turn Right** and **Move Forward**. The queue holds 10.
3. Remove a command with ✕, or wipe the list with **Clear Queue**.
4. Press **Execute** to send the batch. The rover runs every command in order.
5. Hit a hazard or the edge of the grid and the run fails. Reach the tower and the signal is restored.
6. Click and drag the scene to rotate the camera; **Reset View** snaps it back.

Levels unlock in order. There are two right now.

---

## Project structure

```
dead-signal/
├── index.html                 # The game
├── design-system.html         # Forge Core design system (tokens + components)
├── tokens/
│   └── tokens.json            # ⭐ Source of truth for every token
├── scripts/
│   └── build-tokens.js        # tokens.json → assets/css/tokens.css
├── assets/
│   ├── css/
│   │   ├── tokens.css         # GENERATED — do not edit by hand
│   │   ├── main.css           # Components and layout (game + design system)
│   │   └── design-system.css  # Styles used only by design-system.html
│   ├── js/
│   │   ├── panel-corners.js   # Adds corner ornaments to every .panel (shared)
│   │   ├── game.js            # Three.js scene + gameplay
│   │   └── design-system.js   # Renders token tables on the design system page
│   ├── models/                # .glb models (rover, tower, tiles, wires, power parts)
│   └── images/
│       ├── forge-core-button-container-edge.png   # Primary button corner piece
│       └── forge-core-container-edge.png          # Panel corner piece
├── .github/workflows/
│   └── tokens.yml             # CI: fails if tokens.css is out of date
├── .nojekyll                  # Tells GitHub Pages to serve files as-is
├── package.json               # npm scripts (no dependencies)
└── README.md
```

**Load order matters.** Both pages load `tokens.css` before `main.css`, and `panel-corners.js` before the page script.

---

## Running locally

You need [Node.js](https://nodejs.org/) 16 or newer. There are no npm dependencies to install.

```bash
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>
npm start
```

`npm start` serves the folder at `http://localhost:8080` using `http-server` through `npx` (downloaded on first run).

Any static server works instead, for example:

```bash
python3 -m http.server 8080
```

Use a server rather than double-clicking `index.html`. The design system page loads `tokens/tokens.json` with `fetch()`, which browsers block on `file://` URLs.

### npm scripts

| Command | What it does |
|---|---|
| `npm run build:tokens` | Regenerates `assets/css/tokens.css` from `tokens/tokens.json` |
| `npm run check:tokens` | Exits with an error if `tokens.css` doesn't match `tokens.json` (used by CI) |
| `npm start` | Serves the site locally on port 8080 |

---

## Design tokens

Every color (UI **and** 3D scene), font size, spacing value, shadow and corner ornament lives in `tokens/tokens.json`. Nothing else in the repo hard-codes a color.

```
tokens/tokens.json ──(npm run build:tokens)──▶ assets/css/tokens.css ──▶ main.css
                                                                     └──▶ game.js (reads scene colors via getComputedStyle)
```

### Changing a token

1. Edit the value in `tokens/tokens.json`.
2. Run `npm run build:tokens`.
3. Commit **both** `tokens.json` and the regenerated `tokens.css`.

GitHub Pages serves files directly and doesn't run a build step, which is why the generated `tokens.css` is committed. The **Tokens check** GitHub Action fails if you forget step 2.

### File format

```jsonc
{
  "groups": [
    {
      "id": "semantic",                                   // used for the design system page anchor
      "title": "1c. Semantic colors (use these in components)",  // becomes the CSS comment
      "tokens": {
        "accent":      { "value": "{c-signal}", "type": "color" },
        "error-bg":    { "value": "rgba({c-rock-rgb}, 0.85)", "type": "color" },
        "c-signal":    { "value": "#fcf696", "type": "color", "description": "Signal yellow" }
      }
    }
  ],
  "media": [
    {
      "id": "mobile",
      "query": "(max-width: 760px)",
      "tokens": { "sidebar-width": { "value": "50vw" } }   // overrides an existing token
    }
  ]
}
```

| Field | Notes |
|---|---|
| token name (key) | Lowercase letters, digits and dashes. Becomes `--name` in CSS. Must be unique. |
| `value` | Any valid CSS value, as a string. |
| `{other-token}` | A reference. Becomes `var(--other-token)`. Works inside larger values: `rgba({c-rock-rgb}, 0.85)`. |
| `type` | Only used by the design system page to pick a preview: `color`, `rgb`, `dimension`, `font-size`, `font-family`, `letter-spacing`, `shadow`, `text-shadow`, `filter`, `image`, `number`. |
| `description` | Optional. Shown on the design system page. |
| `media` | Token overrides inside a media query. Can only override tokens that already exist. |

The build script fails with a clear message on duplicate names, unknown references, self-references, or media overrides of tokens that don't exist.

### Token groups

| Group | Prefix | Used by |
|---|---|---|
| UI palette | `c-` | Raw values. Feed the semantic tokens. |
| 3D scene palette | `scene-` | `game.js`: sky, ground, mountains, lights, sparks |
| Semantic colors | `bg`, `text`, `accent`, … | Components |
| Buttons | `btn-` | `.btn-primary`, `.btn-secondary` |
| Containers | `panel-`, `sidebar-` | `.panel`, `.sidebar` |
| Effects | `shadow-`, `glow-`, `blur-` | Panels, toast, headings |
| Typography | `font-`, `fs-`, `ls-` | Everything |
| Spacing / radius / z-index | `space-`, `radius-`, `z-` | Everything |

### Image paths in tokens

`url()` values in tokens are written **relative to `assets/css/`** (for example `url('../images/forge-core-container-edge.png')`), because that's where `tokens.css` lives.

Only use image tokens from stylesheets inside `assets/css/`. Browsers resolve a relative URL inside a CSS variable from the place the variable is *used*, so setting `background-image: var(--panel-corner-image)` in an inline `style=""` attribute or a stylesheet in a different folder will point at the wrong file.

---

## Design system page

`design-system.html` documents Forge Core:

- **Token tables** are generated from `tokens/tokens.json` at load time, with live previews driven by the real CSS variables. Each row shows the raw value and, for references, what it resolves to.
- **Component demos** (buttons, panels, modal card, queue items, toast) use the exact same classes as the game, so the page doubles as a visual regression check.

### Component rules

| Component | Classes | Rule |
|---|---|---|
| Button | `.btn` + `.btn-primary` or `.btn-secondary` | One primary per context. `.btn-lg` is the only size modifier. |
| Panel | `.panel` | The one surface. Corners added automatically; opt out with `.panel-no-corners`. |
| Panel title | `.panel-title` | Small uppercase label above a panel section. |
| Modal card | `.panel.panel-modal` inside `.overlay.overlay-dim` | Toggle `.visible` on the overlay. |
| Queue item | `.queue-item`, `.queue-item.active` | `.active` marks the command currently running. |
| Toast | `.panel.panel-no-corners.toast` | Toggle `.visible`; add `.error` for failures. |

If you add a panel to the page after load, call `window.ForgeCore.addPanelCorners(container)` to decorate it.

---

## Deploying to GitHub Pages

The site is plain static files, so no build step runs on GitHub.

1. Create a new repository on GitHub and upload the contents of this folder to the root of the `main` branch (or push with git).
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose **Branch: `main`** and folder **`/ (root)`**, then **Save**.
5. After a minute or two the site is live at `https://<your-username>.github.io/<repo-name>/`.

The `.nojekyll` file stops GitHub from running Jekyll over the repo, so every file is served exactly as committed.

All paths in the project are relative, so the site works at a project URL (`/<repo-name>/`) without changes.

---

## 3D assets

The `.glb` models live in `assets/models/` and are served by GitHub Pages with the rest of the site. The base path is set once near the top of `assets/js/game.js`:

```js
const MODEL_BASE = 'assets/models/';
```

| Key | File |
|---|---|
| `groundTile` | `main-cube.glb` |
| `hazard1` / `hazard2` / `hazard3` | `block-cube-1.glb` / `2` / `3` |
| `rover` | `rover.glb` |
| `tower` | `tower.glb` |
| `wireForward` / `wireLeftTurn` / `wireRightTurn` | `wire-forward.glb` / `wire-left-turn.glb` / `wire-right-turn.glb` |
| `brokenPowerSource` | `broken-power-source.glb` |
| `batteryContainer` | `battery-container-box.glb` |

If a model fails to load, the game logs the error and substitutes an empty group so the rest of the scene still renders.

Three.js **r128** and its `GLTFLoader` and `OrbitControls` examples load from cdnjs and jsDelivr.

---

## Adding a level

Levels live in the `LEVELS` array in `assets/js/game.js`:

```js
{
  name: 'Level 3',
  size: 8,                    // grid is size × size
  start: { x: 0, z: 0 },      // rover landing pad
  end: { x: 7, z: 7 },        // tower; the broken power source sits on the tile north of it
  hazards: [
    H(3, 1, RUST),            // single hazard at column 3, row 1
    ...wall(4, 0, 5),         // a row of hazards along row 4, columns 0–5
  ],
}
```

Hazard types are `RUST`, `SLATE` and `CRIMSON`; each maps to one of the three hazard models. The level select and "Level X of Y" label update automatically.

Keep `start.x - 1` in mind: the battery container prop is placed one tile west of the start.

---

## Tech notes

- No framework and no bundler: plain HTML, CSS and JavaScript.
- The camera is orthographic and shifted right so the board centers in the space beside the sidebar. The shift is recalculated on resize.
- Every color in the 3D scene is read from CSS custom properties at startup, so re-theming the scene only means editing `tokens.json`.
