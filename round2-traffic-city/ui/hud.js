// HUD: four big stat tiles (owner w3).
// mountHud(el) builds the DOM once; updateHud(state) refreshes the numbers
// every frame, only touching textContent when the text actually changed.

const refs = { active: null, done: null, avg: null, jam: null, jamFill: null };
const last = { active: null, done: null, avg: null, jam: null, fill: null };

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function setText(el, key, text) {
  if (last[key] !== text) {
    last[key] = text;
    el.textContent = text;
  }
}

export function mountHud(el) {
  const grid = document.createElement('div');
  grid.className = 'hud-grid';

  function addTile(label, testId, tileClass) {
    const tile = document.createElement('div');
    tile.className = 'hud-tile' + (tileClass ? ' ' + tileClass : '');
    const value = document.createElement('div');
    value.className = 'hud-value';
    value.setAttribute('data-testid', testId);
    value.textContent = '0';
    const name = document.createElement('div');
    name.className = 'hud-label';
    name.textContent = label;
    tile.appendChild(value);
    tile.appendChild(name);
    grid.appendChild(tile);
    return value;
  }

  refs.active = addTile('Cars on the road', 'hud-active');
  refs.done = addTile('Trips completed', 'hud-done', 'hud-tile-done');
  refs.avg = addTile('Avg trip time', 'hud-avg-trip');

  // Jam tile: big number plus a small horizontal bar filled to jam_pct.
  const jamTile = document.createElement('div');
  jamTile.className = 'hud-tile hud-tile-jam';
  const jamValue = document.createElement('div');
  jamValue.className = 'hud-value';
  jamValue.setAttribute('data-testid', 'hud-jam');
  jamValue.textContent = '0.0%';
  const jamLabel = document.createElement('div');
  jamLabel.className = 'hud-label';
  jamLabel.textContent = 'Jam meter';
  const bar = document.createElement('div');
  bar.className = 'hud-jam-bar';
  const fill = document.createElement('div');
  fill.className = 'hud-jam-fill';
  fill.style.width = '0%';
  bar.appendChild(fill);
  jamTile.appendChild(jamValue);
  jamTile.appendChild(jamLabel);
  jamTile.appendChild(bar);
  grid.appendChild(jamTile);

  refs.jam = jamValue;
  refs.jamFill = fill;

  el.innerHTML = '';
  el.appendChild(grid);
}

export function updateHud(state) {
  if (!refs.active || !refs.jam || !refs.jamFill) return;
  const stats = (state && state.stats) || {};

  const active = Math.round(num(stats.active));
  const done = Math.round(num(stats.done));
  const avg = num(stats.avg_trip_s).toFixed(1) + ' s';
  const jamRaw = num(stats.jam_pct);
  const jam = jamRaw.toFixed(1) + '%';

  setText(refs.active, 'active', String(active));
  setText(refs.done, 'done', String(done));
  setText(refs.avg, 'avg', avg);
  setText(refs.jam, 'jam', jam);

  const pct = Math.max(0, Math.min(100, jamRaw)).toFixed(1) + '%';
  if (last.fill !== pct) {
    last.fill = pct;
    refs.jamFill.style.width = pct;
  }
}
