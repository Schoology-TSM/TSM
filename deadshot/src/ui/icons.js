// Flat weapon silhouettes for the killfeed, class cards and locker.

const PATHS = {
  ar: 'M2 11h6l1-2h14l1-1h8v2h6v2h-6l-1 1h-4l-1 5h-3l1-5h-3l-2 5h-4l1-4H9l-1 2H2z',
  smg: 'M4 10h5l1-2h14v2h6v2h-6v1h-3v6h-3v-6h-3l-2 4h-4l1-4H8l-1 2H4z',
  shotgun: 'M1 13l7-3h26v1H10v2h24v1H12l-3 4H4l2-3H1z',
  sniper: 'M1 12h7l2-1h6V8h9v3h11v1.5H25v1h-3l-2 4h-3l1-4h-5l-3 3H4l2-3H1z',
  semisniper: 'M2 12h6l1-2h5V8h9v2h13v2H23v1h-2l-1 5h-3l1-5h-3l-2 4h-4l1-3H9l-1 2H2z',
};

export function weaponIcon(id, cls = 'wicon') {
  const d = PATHS[id] || PATHS.ar;
  return `<svg class="${cls}" viewBox="0 0 38 20" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

export function coinIcon() {
  return '<svg class="coin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#ffc23d"/><circle cx="10" cy="10" r="6.5" fill="none" stroke="#b87a00" stroke-width="1.6"/><path d="M8.5 6.5h3v7h-3z" fill="#b87a00"/></svg>';
}
