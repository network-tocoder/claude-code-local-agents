// Car model for Traffic City (owner: w2).
// Plain ES module - no randomness, no clock, no browser APIs.
// Units: metres, seconds, radians. x grows right, y grows down.

export const LANE = 2.5;      // right-hand offset of the lane centre from the street centre line
export const STOP = 8;        // stop line distance before a crossing centre
export const BOX = 6;         // crossing box radius (judge: within 6 m of centre)
export const VMAX = 13.9;     // speed limit (m/s)
export const ACCEL = 3;       // max acceleration (m/s^2)
export const DECEL = 9;       // braking deceleration used for speed caps (allowed > 3)
export const MINGAP = 5.2;    // hard minimum centre-to-centre gap (judge crash limit is 4.0)
export const FOLLOW_DECEL = 9; // braking assumed by the following rule (m/s^2)
export const GAP = 7.5;       // comfortable following gap

// Right-hand unit normal of a unit direction (dx, dy): (-dy, dx).
// heading 0 (+x) -> (0, 1): offset +2.5 in y, as the contract requires.
export function rightNormal(dx, dy) { return [-dy, dx]; }

// Unit direction from node a to node b (grid neighbours, so axis aligned).
export function dirTo(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

// Axis of a direction on the straight street before a crossing:
// 'h' when |cos| >= |sin|, else 'v'.
export function axisOf(dx, dy) { return Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v'; }

// Build the waypoint polyline for a whole trip.
// path: [n0, n1, ..., nk] node ids from route().
// The trip starts 10 m past n0 on the right lane of the first street and
// ends at the stop line 8 m before the destination node (no last crossing).
export function buildPath(map, path) {
  const nodes = map.nodes;
  const wp = [];
  const marks = []; // { node, s } - s coordinate of each node's stop point
  const n0 = nodes[path[0]], n1 = nodes[path[1]];
  const d0 = dirTo(n0, n1);
  const r0 = rightNormal(d0[0], d0[1]);
  // spawn point: 10 m past the start node, on the right lane
  wp.push({ x: n0.x + 10 * d0[0] + LANE * r0[0], y: n0.y + 10 * d0[1] + LANE * r0[1] });
  let s = 0;
  const push = (x, y) => {
    const p = wp[wp.length - 1];
    s += Math.hypot(x - p.x, y - p.y);
    wp.push({ x, y });
    return s;
  };
  for (let i = 1; i < path.length; i++) {
    const node = nodes[path[i]];
    const prev = nodes[path[i - 1]];
    const din = dirTo(prev, node);
    const rin = rightNormal(din[0], din[1]);
    // stop line: 8 m before the crossing centre, on the incoming right lane
    const sx = node.x - STOP * din[0] + LANE * rin[0];
    const sy = node.y - STOP * din[1] + LANE * rin[1];
    push(sx, sy);
    marks.push({ node: node.id, s });
    if (i === path.length - 1) break; // destination: trip ends at the stop line
    const next = nodes[path[i + 1]];
    const dout = dirTo(node, next);
    const rout = rightNormal(dout[0], dout[1]);
    // exit point: 8 m past the centre on the outgoing right lane
    const ex = node.x + STOP * dout[0] + LANE * rout[0];
    const ey = node.y + STOP * dout[1] + LANE * rout[1];
    if (din[0] === dout[0] && din[1] === dout[1]) {
      push(ex, ey); // straight: stop line -> 8 m past the centre
    } else {
      // L-shaped turn: stop line -> corner point -> start of the next street.
      // corner = crossing centre + right offset of incoming lane + right offset of outgoing lane
      push(node.x + LANE * rin[0] + LANE * rout[0], node.y + LANE * rin[1] + LANE * rout[1]);
      push(ex, ey);
    }
  }
  return { wp, marks, total: s };
}

// Point and heading at arc length s along the polyline.
export function pointAt(wp, s) {
  let i = 0;
  while (i < wp.length - 2 && s > Math.hypot(wp[i + 1].x - wp[i].x, wp[i + 1].y - wp[i].y)) {
    s -= Math.hypot(wp[i + 1].x - wp[i].x, wp[i + 1].y - wp[i].y);
    i++;
  }
  const a = wp[i], b = wp[i + 1];
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const t = Math.min(Math.max(s / len, 0), 1);
  return { x: a.x + t * dx, y: a.y + t * dy, heading: Math.atan2(dy, dx) };
}