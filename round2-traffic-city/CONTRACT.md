# Contract: Traffic City

Every worker codes against this contract. Do not change it. If something here is wrong,
stop and write the problem in NOTES.md for the orchestrator.

Units: metres, seconds, radians. x grows to the right, y grows downwards (canvas style).

## 1. Map - `sim/map.js` (owner w1)

```js
export function createMap({ cols, rows, block })
// returns { cols, rows, block, nodes, edges }
//   nodes: [{ id, x, y }]            id = r * cols + c, x = c * block, y = r * block
//   edges: [{ from, to, len }]       every pair of grid neighbours, BOTH directions, len = block
export function route(map, fromId, toId)
// shortest path as an array of node ids, first = fromId, last = toId (BFS is fine)
```

## 2. Traffic lights - `sim/lights.js` (owner w2)

```js
export const ALL_RED = 3                       // seconds of all-red between phases
export function lightPhase(nodeId, t, cycle)   // returns { h: true|false, v: true|false }  (true = green)
```
- Each crossing runs: horizontal green for `cycle/2 - ALL_RED`, all red for `ALL_RED`,
  vertical green for `cycle/2 - ALL_RED`, all red for `ALL_RED`, then repeats.
- Exact rule, with `half = cycle / 2` and `local = (t + (nodeId * 7) % cycle) % cycle`:
  `h` is green when `local < half - ALL_RED`; `v` is green when `half <= local < cycle - ALL_RED`; otherwise red.
  (The per-crossing offset keeps the city from switching all at once.)
- `h` and `v` are never both green.

## 3. Simulation - `sim/core.js` and `sim/cars.js` (owner w2)

```js
export function createSim({ seed, cols = 6, rows = 6, block = 60, cars = 40, cycle = 20 })
// returns an object with:
//   step(dt)          advance the simulation by dt seconds (the judge uses dt = 0.1)
//   getState()        see below; must be a plain JSON-safe object
//   addCars(n)        add n new cars (they depart over the next 30 s)
//   setCycle(s)       change the light cycle (10-60 s)
//   map               the map object from createMap
```

`getState()` returns:
```json
{
  "t": 123.4,
  "cycle": 20,
  "cars": [
    { "id": 0, "x": 61.2, "y": 120.0, "heading": 0.0, "speed": 8.4,
      "state": "driving", "from": 3, "to": 27, "depart": 4.5, "arrive": null }
  ],
  "lights": [ { "node": 7, "h": true, "v": false } ],
  "stats": { "active": 31, "done": 9, "avg_trip_s": 74.2, "jam_pct": 22.6 }
}
```

Rules every car must follow (the judge checks all of them):
- `state` is `parked` (not departed yet), `driving`, `waiting` (stopped in traffic or at a light) or `done`.
- Cars depart from a node at their `depart` time, follow `route(map, from, to)` and become `done` on arrival.
  `from != to`. Departures are spread so cars never start on top of each other.
- Drive on the right: the car centre is offset 2.5 m to the right of the street centre line
  (relative to its heading).
- Car length 4.5 m. Two active cars (`driving` or `waiting`) are never closer than 4.0 m (centre to centre).
- Speed never above 13.9 m/s (50 km/h). Accelerate at most 3 m/s2.
- A car may only ENTER a crossing box (within 6 m of the crossing centre) when its direction is green.
  Direction = the heading it had just before entering: horizontal if `|cos(heading)| >= |sin(heading)|`, else vertical.
  A car already inside may finish crossing. Left turns cross oncoming traffic, so do not let two cars
  collide inside a crossing (simplest safe rule: one car inside a crossing box at a time).
- Hints that make the rules easy to meet (not checked directly):
  - Stop line about 8 m before the crossing centre, so a waiting car is clear of cross traffic.
  - Only enter a crossing when it is green now AND still green 2-3 s later, the crossing is empty,
    and there is room on the next street; otherwise wait at the stop line.
  - Turn with an L-shaped path: stop line, then the corner point (crossing centre + both lanes' right-hand
    offsets), then the start of the next street. A straight diagonal cuts too close to cars waiting at the
    other stop lines.
  - Following: keep about 6.5 m to the car ahead in your lane; look for it in a cone ahead, not only on your street.
- Active cars stay on the street network: within 6 m of a street centre line (streets are 12 m wide).
- `heading` is the driving direction: 0 = right (+x), PI/2 = down (+y).
- `lights` lists every crossing with its current phase from `lightPhase(node, t, cycle)`.
- `stats.active` = cars driving + waiting; `stats.done` = cars done; `avg_trip_s` = mean (arrive - depart)
  of done cars (0 when none); `jam_pct` = 100 * waiting / active (0 when none).
- Repeatable: no `Math.random()` and no clock time inside `sim/`. Use `rng(seed)` from `sim/rng.js`.
- No browser APIs inside `sim/` (no `window`, `document`, `requestAnimationFrame`).

## 4. Drawing - `render/draw.js` (owner w1)

```js
export function draw(ctx, map, state, { width, height })
```
Draws streets, crossings, small buildings in each block, every non-parked, non-done car as a
rotated rectangle (4.5 x 2 m), and the light dots, scaled to fit `width x height`.

## 5. HUD and controls - `ui/hud.js`, `ui/controls.js`, `ui/ui.css` (owner w3)

```js
export function mountHud(el)               // builds the HUD inside el (once)
export function updateHud(state)           // updates the numbers (every frame)
export function mountControls(el, app)     // app = { sim, setSpeed(n), togglePause() }
```

Page elements the judge reads (`data-testid`):

| data-testid | Shows |
| --- | --- |
| `hud-active` | number of active cars |
| `hud-done` | trips completed |
| `hud-avg-trip` | average trip time, e.g. `74.2 s` |
| `hud-jam` | jam meter, e.g. `22.6%` |
| `btn-add-cars` | button: calls `app.sim.addCars(50)` |
| `btn-rush` | button: calls `app.sim.addCars(150)` |
| `slider-cycle` | `<input type=range min=10 max=60>`: calls `app.sim.setCycle(value)` |
| `btn-pause` | button: calls `app.togglePause()` |
| `btn-speed` | button: cycles `app.setSpeed` through 1, 5, 10 |

## 6. File ownership (only the owner edits a file)

| File | Owner |
| --- | --- |
| `sim/map.js`, `render/draw.js` | w1 |
| `sim/lights.js`, `sim/cars.js`, `sim/core.js` | w2 |
| `ui/hud.js`, `ui/controls.js`, `ui/ui.css` | w3 |
| `sim/rng.js`, `index.html`, `main.js` | given in the kit - do not edit |
| `judge/**`, `CONTRACT.md`, `PROJECT_BRIEF.md`, `CLAUDE.md`, `AGENTS.md` | nobody |
