// Drawing: streets, crossings, buildings (static, cached per canvas size),
// cars and light dots (dynamic). Units are metres in world space.

const MARGIN = 40;      // px margin around the map
const PAD = 20;         // metres of padding around the map extent
const STREET_W = 12;    // street width in metres
const CAR_L = 4.5;
const CAR_W = 2;

const BG = '#0b0e17';
const STREET = '#2a3142';
const STREET_LINE = '#4a5570';
const CROSSING = '#343d52';
const BUILDING_COLORS = ['#3a4160', '#41405e', '#37475f', '#4a4468', '#323b57', '#454a6b'];
const CAR_COLORS = ['#ffd166', '#4cc9f0', '#f72585', '#80ed99', '#ff9f1c', '#c77dff', '#e8ebf3', '#ef476f'];
const LIGHT_GREEN = '#3ddc84';
const LIGHT_RED = '#ff4d4d';

// Deterministic PRNG (mulberry32) - seeded per block so buildings never flicker.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cached static layer (background + streets + crossings + buildings).
let staticLayer = null;
let staticW = 0, staticH = 0, staticKey = '';

function buildStaticLayer(map, width, height) {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const g = off.getContext('2d');

  const { cols, rows, block, nodes } = map;
  const extentW = (cols - 1) * block + 2 * PAD;
  const extentH = (rows - 1) * block + 2 * PAD;
  const scale = Math.min((width - 2 * MARGIN) / extentW, (height - 2 * MARGIN) / extentH);
  const ox = (width - extentW * scale) / 2 + PAD * scale;
  const oy = (height - extentH * scale) / 2 + PAD * scale;

  // Background (in device pixels, identity transform).
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = BG;
  g.fillRect(0, 0, width, height);

  // World transform: world (-PAD, -PAD) maps to the top-left of the fitted box.
  g.setTransform(scale, 0, 0, scale, ox, oy);

  const x0 = -PAD, y0 = -PAD;
  const x1 = (cols - 1) * block + PAD, y1 = (rows - 1) * block + PAD;

  // Streets: 12 m wide strips along every row and column line.
  g.fillStyle = STREET;
  for (let c = 0; c < cols; c++) {
    g.fillRect(c * block - STREET_W / 2, y0, STREET_W, y1 - y0);
  }
  for (let r = 0; r < rows; r++) {
    g.fillRect(x0, r * block - STREET_W / 2, x1 - x0, STREET_W);
  }

  // Thin dashed centre lines.
  g.strokeStyle = STREET_LINE;
  g.lineWidth = 0.5;
  g.setLineDash([4, 4]);
  g.beginPath();
  for (let c = 0; c < cols; c++) {
    g.moveTo(c * block, y0);
    g.lineTo(c * block, y1);
  }
  for (let r = 0; r < rows; r++) {
    g.moveTo(x0, r * block);
    g.lineTo(x1, r * block);
  }
  g.stroke();
  g.setLineDash([]);

  // Crossings: slightly lighter 12 x 12 m square at each node.
  g.fillStyle = CROSSING;
  for (const n of nodes) {
    g.fillRect(n.x - STREET_W / 2, n.y - STREET_W / 2, STREET_W, STREET_W);
  }

  // Buildings: 2-4 small deterministic rectangles per block, inset >= 8 m
  // from the street centre lines.
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const bi = r * cols + c;
      const rnd = mulberry32(bi * 2654435761 + 1013904223);
      // Block interior, inset 8 m from each street centre line.
      const left = c * block + 8, right = (c + 1) * block - 8;
      const top = r * block + 8, bottom = (r + 1) * block - 8;
      const count = 2 + Math.floor(rnd() * 3); // 2..4
      // Split the interior into a 2x2 grid of cells; one building per cell
      // (first `count` cells in shuffled-ish order) so they never overlap.
      const cw = (right - left) / 2, ch = (bottom - top) / 2;
      const cells = [0, 1, 2, 3];
      for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
      for (let k = 0; k < count; k++) {
        const cell = cells[k];
        const cx = left + (cell % 2) * cw, cy = top + Math.floor(cell / 2) * ch;
        const bw = cw * (0.55 + rnd() * 0.3);
        const bh = ch * (0.55 + rnd() * 0.3);
        const bx = cx + (cw - bw) * rnd();
        const by = cy + (ch - bh) * rnd();
        g.fillStyle = BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)];
        g.fillRect(bx, by, bw, bh);
      }
    }
  }

  return off;
}

export function draw(ctx, map, state, { width, height }) {
  const { cols, rows, block, nodes } = map;

  // Fit the map extent + 20 m padding each side into width x height.
  const extentW = (cols - 1) * block + 2 * PAD;
  const extentH = (rows - 1) * block + 2 * PAD;
  const scale = Math.min((width - 2 * MARGIN) / extentW, (height - 2 * MARGIN) / extentH);
  const ox = (width - extentW * scale) / 2 + PAD * scale;
  const oy = (height - extentH * scale) / 2 + PAD * scale;

  // Reset transform, then draw the cached static layer (or clear).
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const key = `${cols}x${rows}x${block}x${width}x${height}`;
  if (!staticLayer || staticKey !== key || staticW !== width || staticH !== height) {
    staticLayer = buildStaticLayer(map, width, height);
    staticW = width; staticH = height; staticKey = key;
  }
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(staticLayer, 0, 0);

  // World transform for the dynamic parts.
  ctx.setTransform(scale, 0, 0, scale, ox, oy);

  // Cars: every car that is not parked and not done.
  const cars = (state && state.cars) || [];
  for (const car of cars) {
    if (car.state === 'parked' || car.state === 'done') continue;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    ctx.fillStyle = CAR_COLORS[((car.id % 8) + 8) % 8];
    ctx.fillRect(-CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W);
    if (car.state === 'waiting') {
      // Small red brake-light edge at the rear.
      ctx.fillStyle = LIGHT_RED;
      ctx.fillRect(-CAR_L / 2, -CAR_W / 2, 0.6, CAR_W);
    }
    ctx.restore();
  }

  // Light dots: two per direction at the sides of each crossing.
  const lights = (state && state.lights) || [];
  for (const l of lights) {
    const n = nodes[l.node];
    if (!n) continue;
    ctx.fillStyle = l.h ? LIGHT_GREEN : LIGHT_RED;
    ctx.beginPath();
    ctx.arc(n.x - 8, n.y, 1.5, 0, Math.PI * 2);
    ctx.arc(n.x + 8, n.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = l.v ? LIGHT_GREEN : LIGHT_RED;
    ctx.beginPath();
    ctx.arc(n.x, n.y - 8, 1.5, 0, Math.PI * 2);
    ctx.arc(n.x, n.y + 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}