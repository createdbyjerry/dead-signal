/**
 * panel-corners.js
 * Adds the four corner ornament spans to every .panel (skip with .panel-no-corners).
 * Shared by the game and the design system page. Call addPanelCorners(root) again
 * for panels created after load.
 */
export function addPanelCorners(root = document) {
  root.querySelectorAll('.panel:not(.panel-no-corners)').forEach((panel) => {
    if (panel.querySelector(':scope > .panel-corner')) return; // already decorated
    ['tl', 'tr', 'bl', 'br'].forEach((pos) => {
      const corner = document.createElement('span');
      corner.className = `panel-corner panel-corner-${pos}`;
      corner.setAttribute('aria-hidden', 'true');
      panel.appendChild(corner);
    });
  });
}
