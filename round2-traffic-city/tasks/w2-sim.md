# w2: traffic lights (sim/lights.js), cars (sim/cars.js) and simulation core (sim/core.js)

You own ONLY: `sim/lights.js`, `sim/cars.js`, `sim/core.js`. Do not edit any other file.
Follow CONTRACT.md sections 2 and 3 exactly. This is the hardest part: read the judge checks in
`judge/sim_check.mjs` (read only, never edit) so you know exactly what is measured.

## Step 1 - sim/lights.js (commit it first)
```js
export const ALL_RED = 3;
export function lightPhase(nodeId, t, cycle) {
  const half = cycle / 2, local = (t + (nodeId * 7) % cycle) % cycle;
  return { h: local < half - ALL_RED, v: local >= half && local < cycle - ALL_RED };
}
```
Commit: `git add sim/lights.js && git commit -m "w2: lights"`.

## Step 2 - sim/core.js + sim/cars.js
- `import { createMap, route } from './map.js'` (w1 is writing map.js right now; if the file does not exist yet,
  write lights/cars first and then wait with `sleep 30` until it appears. Do NOT write map.js yourself).
- `import { rng } from './rng.js'`; ALL randomness from `rng(seed)`. Never `Math.random`, `Date`, `performance.now`,
  `window`, `document`, `requestAnimationFrame` anywhere in sim/ (the judge greps the source text, even comments!).
- `createSim({ seed, cols = 6, rows = 6, block = 60, cars = 40, cycle = 20 })` returns
  `{ step(dt), getState(), addCars(n), setCycle(s), map }`. getState() must be plain JSON (see CONTRACT.md),
  with `t`, `cycle`, `cars` (id, x, y, heading, speed, state, from, to, depart, arrive), `lights` (every node,
  from lightPhase(node, t, cycle)), `stats` {active, done, avg_trip_s, jam_pct} computed exactly as the contract says.
- Car states: `parked` -> `driving`/`waiting` -> `done`. Random from != to. Departure times spread over the first
  30 s (addCars(n): over the next 30 s from current t). addCars must push the n cars into the list immediately
  (as parked) so `getState().cars.length` grows by n at once.
- Setting cycle: setCycle(s) clamps to 10..60 and getState().cycle returns it.

### Car rules the judge checks (all of them, every 0.1 s step)
1. Crashes: two active cars (driving or waiting) are NEVER closer than 4.0 m centre to centre.
2. Speed <= 13.9 m/s always; acceleration at most 3 m/s2. Move at most speed*dt per step (no teleporting:
   a car may never move more than 1.44 m in one 0.1 s step, including when turning or spawning).
3. Red lights: a car may only ENTER a crossing box (within 6 m of a node centre) when its direction is green.
   Direction = the axis of its heading on the straight street before the crossing (h if |cos| >= |sin|, else v).
4. Stay on streets: within 6 m of a street centre line at all times.
5. Every car arrives (all 40 cars done within 1500 s; 90 cars within 1800 s with addCars(50)). So NO gridlock.
6. Repeatable: same seed -> identical getState() JSON.
7. Performance: 200 cars, one step(0.1) under 5 ms.

### Hints that make these rules easy (use them)
- Drive on the right: car centre offset 2.5 m to the right of the street centre line. With y pointing down,
  the right-hand normal of heading h is (-sin h, cos h). E.g. heading 0 (+x) -> offset +2.5 in y.
- Stop line: about 8 m before the crossing centre (outside the 6 m box). A waiting car stands there.
- Enter a crossing only when: its axis is green NOW and still green 3 s later (check lightPhase(node, t+3, cycle)),
  the crossing box is empty (simplest: one car inside a crossing at a time, keep an `occupant` per node),
  and there is room on the next street (the car ahead on the exit lane is at least ~8 m past the box).
  Otherwise brake and wait at the stop line. Brake early enough: with 3 m/s2 decel you need v*v/6 metres;
  simpler is to cap speed so that you can always stop (e.g. target speed = min(13.9, sqrt(2*3*distToStop))).
  You MAY brake harder than 3 m/s2 (only acceleration is limited), but never move more than speed*dt.
- Turns: L-shaped path of points: stop line -> corner point (crossing centre + the right-hand offset of the
  incoming lane + the right-hand offset of the outgoing lane) -> start of the next street (8 m past the centre on
  the outgoing lane). Going straight: stop line -> 8 m past the centre. Represent the whole trip as a polyline of
  waypoints and move along it by distance s (speed*dt each step); heading = direction of the current segment.
- Following: keep about 6.5 m (centre to centre) to the car ahead. Look for the nearest active car in a cone ahead
  of you (e.g. within 20 m, angle to it < 30 deg from your heading, and with a similar heading), not only on your
  street. Limit your speed so the gap never drops under 6.5 m: target = min(vmax, (gap-6.5)/dt-ish); stop if gap < 6.5.
- Spawning: don't put a new car inside a crossing. Spawn it on the first street ~10 m after its start node (on the
  right lane, heading along the street), and only if no active car is within 8 m of that spot; otherwise keep it
  parked and try again next step.
- Arriving: a car becomes `done` (arrive = t) when it reaches the stop line ~8 m before its destination node
  (no need to enter the last crossing). Done cars are ignored for crashes.
- State: `waiting` when speed < 0.5 m/s and the car is held (by a light, a full crossing or the car ahead), else `driving`.
- Update order matters for determinism and safety: process cars in id order; compute each car's limits from the
  current positions, then move.
- Keep step() fast: prefer a spatial check by node/street for the car ahead; 200 x 200 distance checks is still ok.

## Test
Run `node judge/sim_check.mjs` after every change. It prints one JSON line per check; all must be ok:true.
Fix crashes / red lights / gridlock until clean. Then `python3 judge/score.py 2>/dev/null | tail -25`.
Commit: `git add sim/lights.js sim/cars.js sim/core.js && git commit -m "w2: sim"` (if index.lock, wait 5 s, retry).
Finish with a short summary: files changed, which checks pass, which fail.
