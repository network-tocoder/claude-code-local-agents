// Simulation core for Traffic City (owner: w2).
// Plain ES module - no randomness, no clock, no browser APIs.
// All randomness comes from rng(seed); identical seeds give identical runs.

import { createMap, route } from './map.js';
import { lightPhase } from './lights.js';
import { rng } from './rng.js';
import {
  buildPath, pointAt, axisOf, dirTo, rightNormal,
  LANE, STOP, VMAX, ACCEL, DECEL, FOLLOW_DECEL, MINGAP, GAP,
} from './cars.js';

const SPAWN_CLEAR = 8;   // no active car may be within this distance of a spawn point
const LOOKAHEAD = 3;     // a crossing must stay green this long after the line is passed
const EXIT_BLOCK_MAX = 16; // a blocker must be within this far along the outgoing direction
const CONE = 26;         // following search range (m)
const CONE_COS = Math.cos(30 * Math.PI / 180); // following cone half-angle
const HEAD_COS = Math.cos(45 * Math.PI / 180); // similar-heading threshold

export function createSim({ seed, cols = 6, rows = 6, block = 60, cars = 40, cycle = 20 }) {
  const map = createMap({ cols, rows, block });
  const rand = rng(seed);
  let t = 0;
  let cyc = Math.min(60, Math.max(10, cycle));
  let nextId = 0;
  const list = []; // all cars, in id order
  const occ = new Int32Array(map.nodes.length).fill(-1); // crossing box occupant per node

  function makeCar(from, to, depart) {
    const path = route(map, from, to);
    const { wp, marks, total } = buildPath(map, path);
    const start = pointAt(wp, 0);
    return {
      id: nextId++, from, to, path, depart, arrive: null,
      state: 'parked',
      wp, marks, total,
      s: 0, mi: 0,
      x: start.x, y: start.y, heading: start.heading, speed: 0,
      committed: false,  // passed the current stop line with room to enter
      held: false,
    };
  }

  function addCars(n) {
    for (let i = 0; i < n; i++) {
      let from = -1, to = -1;
      for (let tries = 0; tries < 50; tries++) {
        const a = Math.floor(rand() * map.nodes.length);
        const b = Math.floor(rand() * map.nodes.length);
        if (a !== b) { from = a; to = b; break; }
      }
      if (from < 0) { from = 0; to = 1; }
      // departures spread over the next 30 s from the current time
      const depart = t + 30 * (i + rand()) / n;
      list.push(makeCar(from, to, depart));
    }
  }

  // initial fleet: departures spread over the first 30 s
  addCars(cars);

  function trySpawn(car) {
    // spawn on the first street ~10 m after the start node, on the right lane,
    // only if no active car is within SPAWN_CLEAR of that spot
    const p = car.wp[0];
    for (const o of list) {
      if (o === car || o.state === 'done' || o.state === 'parked') continue;
      if (Math.hypot(o.x - p.x, o.y - p.y) < SPAWN_CLEAR) return false;
    }
    car.state = 'driving';
    return true;
  }

  function step(dt) {
    t += dt;
    // departures
    for (const c of list) {
      if (c.state === 'parked' && t >= c.depart) trySpawn(c);
    }
    // move cars in id order; limits come from the current positions
    for (const c of list) {
      if (c.state === 'done' || c.state === 'parked') continue;
      let vTarget = VMAX;
      c.held = false;
      const m = c.marks[c.mi];
      const isLast = c.mi === c.marks.length - 1;
      let room = false; // may the car pass the stop line of m this step?

      // --- constraint 1: the next crossing (stop line, light, box, exit room) ---
      if (m && !isLast && !c.committed) {
        const dStop = m.s - c.s;
        if (dStop > -0.001) {
          // before the stop line: only pass when green now, still green LOOKAHEAD s
          // later, the crossing box is empty and the exit street has room
          const node = map.nodes[m.node];
          const phNow = lightPhase(m.node, t, cyc);
          const phAfter = lightPhase(m.node, t + LOOKAHEAD, cyc);
          const prevNode = map.nodes[c.path[c.mi]]; // node we came from
          const din = dirTo(prevNode, node);
          const axis = axisOf(din[0], din[1]);
          room = phNow[axis] && phAfter[axis] && occ[m.node] === -1;
          if (room) {
            // Room on the outgoing street: only cars going the SAME way as the
            // outgoing direction, ahead of the centre (0..16 m along it) and in
            // the outgoing lane block the entry. Oncoming cars (e.g. waiting at
            // the opposite stop line, ~5 m from the exit point) must NOT block,
            // or two facing cars deadlock forever. Cars inside the box are
            // covered by occ (one car per crossing).
            const nextNode = map.nodes[c.path[c.mi + 1]];
            const dout = dirTo(node, nextNode);
            const rout = rightNormal(dout[0], dout[1]);
            for (const o of list) {
              if (o === c || o.state === 'done' || o.state === 'parked') continue;
              const ohx = Math.cos(o.heading), ohy = Math.sin(o.heading);
              if (ohx * dout[0] + ohy * dout[1] <= 0.7) continue; // not same direction
              const rx = o.x - node.x, ry = o.y - node.y;
              const along = rx * dout[0] + ry * dout[1];         // along the outgoing direction
              const lat = rx * rout[0] + ry * rout[1];           // lateral offset from the centre line
              if (along < 0 || along > EXIT_BLOCK_MAX) continue;
              if (Math.abs(lat - LANE) > 1.5) continue;         // not the outgoing lane
              room = false; break;
            }
          }
          if (!room) {
            // brake early enough to stand at the stop line
            const d = Math.max(0, dStop);
            vTarget = Math.min(vTarget, Math.sqrt(2 * DECEL * d));
            c.held = true;
          }
        }
      } else if (m && !isLast && c.committed) {
        room = true; // already through the line: finish the crossing
      }

      // --- constraint 2: the nearest vehicle in a cone ahead (following) ---
      // done cars are ignored: they stand at their destination stop line forever
      // and would block every car that later drives through that lane. Parked
      // cars are ignored too - they are not on the road yet and must not block
      // other spawn spots.
      let bestD = Infinity, bestV = 0;
      const hx = Math.cos(c.heading), hy = Math.sin(c.heading);
      for (const o of list) {
        if (o === c || o.state === 'parked' || o.state === 'done') continue;
        const dx = o.x - c.x, dy = o.y - c.y;
        const d = Math.hypot(dx, dy);
        if (d > CONE || d < 0.001 || d >= bestD) continue;
        if ((dx * hx + dy * hy) / d < CONE_COS) continue;   // outside the 30 deg cone
        const ohx = Math.cos(o.heading), ohy = Math.sin(o.heading);
        if (hx * ohx + hy * ohy < HEAD_COS) continue;       // not a similar heading
        bestD = d; bestV = o.speed;
      }
      let followClamp = Infinity; // max movement this step keeping gap >= MINGAP
      if (bestD < Infinity) {
        const gap = bestD;
        // be able to stop for a leader that brakes hard, and to match its speed
        const vStop = Math.sqrt(2 * FOLLOW_DECEL * Math.max(0, gap - MINGAP));
        vTarget = Math.min(vTarget, Math.max(bestV, vStop));
        followClamp = Math.max(0, gap - MINGAP);
        if (gap < GAP + 1) c.held = true;
      }

      // --- speed update: accelerate at most ACCEL, brake at most DECEL ---
      let vNew;
      if (c.speed < vTarget) vNew = Math.min(vTarget, c.speed + ACCEL * dt);
      else vNew = Math.max(vTarget, c.speed - DECEL * dt);
      if (vNew > VMAX) vNew = VMAX;
      if (vNew < 0) vNew = 0;

      // --- move along the polyline (never more than speed*dt) ---
      let ds = Math.min(vNew * dt, c.total - c.s);
      // hard limits: no passing a stop line without room, and never closer to
      // the leader than MINGAP after this step
      if (m && !isLast && !c.committed && !room) ds = Math.min(ds, Math.max(0, m.s - c.s));
      ds = Math.min(ds, followClamp);
      if (ds < vNew * dt) vNew = Math.max(0, ds / dt); // report the speed actually used
      c.speed = vNew;
      c.s += ds;
      const p = pointAt(c.wp, c.s);
      c.x = p.x; c.y = p.y; c.heading = p.heading;

      // --- passing the stop line / arrival ---
      if (m && c.s >= m.s - 0.001) {
        if (isLast) {
          // arrival: only when nearly stopped at the destination stop line, so a
          // fast car cannot run over a done car standing there
          if (c.speed <= 1.5) {
            c.state = 'done';
            c.arrive = t;
            c.speed = 0;
          }
        } else if (!c.committed && room) {
          c.committed = true;
          occ[m.node] = c.id; // claim the crossing box
          c.mi++;
        }
      }
      // release the crossing box once the car has passed its exit point
      // (8 m past the centre): the conflict point with cross traffic then lies
      // behind the car and the gap can only grow
      if (c.committed && c.mi > 0) {
        const pm = c.marks[c.mi - 1];
        if (c.s > pm.s + 2 * STOP + 2) {
          if (occ[pm.node] === c.id) occ[pm.node] = -1;
          c.committed = false;
        }
      }

      // --- state ---
      if (c.state !== 'done') {
        c.state = (c.speed < 0.5 && c.held) ? 'waiting' : 'driving';
      }
    }
  }

  function getState() {
    const cars = list.map(c => ({
      id: c.id,
      x: c.x, y: c.y,
      heading: c.heading,
      speed: c.speed,
      state: c.state,
      from: c.from, to: c.to,
      depart: c.depart,
      arrive: c.arrive,
    }));
    let active = 0, waiting = 0, done = 0, tripSum = 0;
    for (const c of cars) {
      if (c.state === 'driving' || c.state === 'waiting') active++;
      if (c.state === 'waiting') waiting++;
      if (c.state === 'done') { done++; tripSum += c.arrive - c.depart; }
    }
    const lights = map.nodes.map(n => {
      const ph = lightPhase(n.id, t, cyc);
      return { node: n.id, h: ph.h, v: ph.v };
    });
    return {
      t,
      cycle: cyc,
      cars,
      lights,
      stats: {
        active,
        done,
        avg_trip_s: done ? tripSum / done : 0,
        jam_pct: active ? 100 * waiting / active : 0,
      },
    };
  }

  return {
    step,
    getState,
    addCars,
    setCycle(s) { cyc = Math.min(60, Math.max(10, s)); },
    map,
  };
}