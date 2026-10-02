/**
 * design-system.js
 * Fetches tokens/tokens.json and renders one table per token group.
 * Previews use the live CSS variables from tokens.css, so this page shows
 * exactly what the game uses.
 */
(function () {
  const TOKENS_URL = 'tokens/tokens.json';
  const statusEl = document.getElementById('ds-status');
  const groupsEl = document.getElementById('ds-token-groups');
  const rootStyles = getComputedStyle(document.documentElement);

  // Section copy shown under each group heading (keyed by group id).
  const GROUP_LEDES = {
    'palette-ui': 'Raw values. Components should not use these directly; reach for a semantic token instead. Tokens ending in -rgb are triplets for use inside rgba().',
    'palette-scene': 'Colors for the Three.js scene. game.js reads them from CSS with getComputedStyle, so the 3D world and the UI share one source.',
    semantic: 'What components actually use. Change a semantic token to re-theme every component that depends on it.',
    button: 'Colors and corner ornament for the two button variants.',
    container: 'Panel surface, sidebar sizing and the panel corner ornament.',
    effects: 'Shadows, glows and the overlay blur.',
    typography: 'One family, Courier New, across the whole interface.',
    spacing: 'The spacing scale used for gaps and padding.',
    radius: 'Panels and buttons are square. Radius is reserved for queue items and the toast.',
    'z-index': 'Stacking order from the 3D canvas up to modals.',
  };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const resolved = (name) => rootStyles.getPropertyValue(`--${name}`).trim();

  function preview(name, token) {
    const v = `var(--${name})`;
    switch (token.type) {
      case 'color':
      case 'rgb': {
        const swatch = el('div', 'ds-swatch');
        const fill = el('span');
        fill.style.background = token.type === 'rgb' ? `rgb(${v})` : v;
        swatch.appendChild(fill);
        return swatch;
      }
      case 'font-size': {
        const s = el('span', 'ds-type-sample', 'Rover 01');
        s.style.fontSize = v;
        return s;
      }
      case 'letter-spacing': {
        const s = el('span', 'ds-type-sample', 'SIGNAL');
        s.style.letterSpacing = v;
        return s;
      }
      case 'font-family': {
        const s = el('span', 'ds-type-sample', 'Aa 0123');
        s.style.fontFamily = v;
        return s;
      }
      case 'shadow': {
        const b = el('div', 'ds-shadow-box');
        b.style.boxShadow = v;
        return b;
      }
      case 'text-shadow': {
        const s = el('span', 'ds-glow-sample', 'SIGNAL');
        s.style.textShadow = v;
        return s;
      }
      case 'image':
        return el('div', `ds-image-box ds-image--${name}`);
      case 'dimension': {
        if (name.startsWith('radius') || name.endsWith('-radius')) {
          const b = el('div', 'ds-radius-box');
          b.style.borderRadius = v;
          return b;
        }
        const b = el('div', 'ds-bar');
        b.style.width = v;
        return b;
      }
      default:
        return el('span', 'ds-muted', '—');
    }
  }

  function tokenRow(name, token) {
    const tr = el('tr');

    const tdPreview = el('td');
    tdPreview.appendChild(preview(name, token));

    const tdName = el('td');
    tdName.appendChild(el('code', 'ds-token-name', `--${name}`));

    const tdValue = el('td', 'ds-token-value');
    tdValue.appendChild(el('span', null, token.value));
    const live = resolved(name);
    if (token.type !== 'override' && live && live !== token.value) tdValue.appendChild(el('span', 'ds-token-resolved', `→ ${live}`));

    const tdDesc = el('td', 'ds-token-desc', token.description || '');

    tr.append(tdPreview, tdName, tdValue, tdDesc);
    return tr;
  }

  function tokenTable(tokens) {
    const wrap = el('div', 'ds-token-table-wrap');
    const table = el('table', 'ds-token-table');
    const head = el('tr');
    ['Preview', 'Token', 'Value', 'Use'].forEach((h) => {
      const th = el('th', null, h);
      th.scope = 'col';
      head.appendChild(th);
    });
    const thead = el('thead');
    thead.appendChild(head);
    const tbody = el('tbody');
    Object.entries(tokens).forEach(([name, token]) => tbody.appendChild(tokenRow(name, token)));
    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function renderGroup(group) {
    const section = el('section', 'ds-section');
    section.id = `tokens-${group.id}`;
    // Strip the "1a. " numbering used in the CSS comments.
    section.appendChild(el('h2', 'ds-section-title', group.title.replace(/^\d+[a-z]?\.\s*/, '')));
    if (GROUP_LEDES[group.id]) section.appendChild(el('p', 'ds-lede', GROUP_LEDES[group.id]));
    section.appendChild(tokenTable(group.tokens));
    return section;
  }

  function renderMedia(blocks) {
    const section = el('section', 'ds-section');
    section.id = 'tokens-responsive';
    section.appendChild(el('h2', 'ds-section-title', 'Responsive overrides'));
    section.appendChild(el('p', 'ds-lede', 'These tokens are redefined inside a media query. Components keep using the same names and pick up the new values automatically.'));
    blocks.forEach((block) => {
      section.appendChild(el('h3', 'ds-sub', `@media ${block.query}`));
      if (block.title) section.appendChild(el('p', 'ds-lede', block.title));
      const tokens = {};
      Object.entries(block.tokens).forEach(([name, t]) => {
        tokens[name] = { ...t, type: 'override' };
      });
      section.appendChild(tokenTable(tokens));
    });
    return section;
  }

  async function init() {
    try {
      const res = await fetch(TOKENS_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const frag = document.createDocumentFragment();
      data.groups.forEach((g) => frag.appendChild(renderGroup(g)));
      // Components are static HTML; tokens go first, responsive overrides last.
      groupsEl.appendChild(frag);
      if (data.media && data.media.length) {
        document.querySelector('.ds-footer').before(renderMedia(data.media));
      }
      statusEl.textContent = '';
      // Re-jump to a hash target now that the sections exist.
      if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    } catch (err) {
      console.error(err);
      statusEl.classList.add('is-error');
      statusEl.textContent =
        `Couldn't load ${TOKENS_URL} (${err.message}). Browsers block fetch() on file:// pages, ` +
        'so open this page through a local server (npm start) or GitHub Pages.';
    }
  }

  init();
})();
