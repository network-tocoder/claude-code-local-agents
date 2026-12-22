# w1: map (sim/map.js) then drawing (render/draw.js)

You own ONLY: `sim/map.js`, `render/draw.js`. Do not edit any other file.
Follow CONTRACT.md sections 1 and 4 exactly.

## Part A - sim/map.js (do this FIRST and commit it right away: w2 imports it)

```js
export function createMap({ cols, rows, block })
// returns { cols, rows, block, nodes, edges }
//   nodes: [{ id, x, y }]   id = r * cols + c, x = c * block, y = r * block
//   edges: [{ from, to, len }]  every pair of grid neighbours, BOTH directions, len = block
export function route(map, fromId, toId)
// shortest path as an array of node ids, first = fromId, last = toId (BFS)
```
- 6x6 map must give 36 nodes and exactly 120 directed edges.
- route must be a shortest path (length = Manhattan distance in blocks) using only edges; route(a, a) = [a].
- No Math.random, Date, performance.now, window, document in sim/.
- Test: `node judge/sim_check.mjs 2>&1 | grep '"map'` -> all three map checks must say ok:true.
- Commit: `git add sim/map.js && git commit -m "w1: map"` (if index.lock, wait 5 s and retry).

## Part B - render/draw.js

```js
export function draw(ctx, map, state, { width, height })
```
- Scale and centre the map to fit width x height with a margin (~40 px). Compute scale = min(w, h) fit of
  the map extent ((cols-1)*block by (rows-1)*block) plus 20 m padding each side. Use ctx.setTransform
  each frame (reset it first, clear the whole canvas with a dark background #0b0e17).
- Streets: 12 m wide, dark grey (#2a3142) along every row and column line; thin dashed centre line (#4a5570).
- Crossings: slightly lighter square 12x12 m at each node.
- Buildings: in every block between streets, 2-4 small rectangles (muted blue/purple greys) inset at least
  8 m from street centre lines. Make them deterministic (derive sizes from block index, no Math.random,
  so they do not flicker). Best: build the static layer (background, streets, buildings) once into an
  offscreen canvas and redraw it only when width/height change (performance: 200 cars must stay smooth).
- Cars: every car whose state is not 'parked' and not 'done' -> rectangle 4.5 m long x 2 m wide,
  centred at (x, y), rotated by heading (0 = +x, PI/2 = +y). Colour from car id (a fixed bright palette,
  e.g. 8 colours, id % 8). Waiting cars may get a small red brake-light edge.
- Light dots: for each entry in state.lights ({node, h, v}) draw small dots (radius ~1.5 m) at the corners of
  the crossing: two dots for horizontal traffic (left and right side of the crossing) coloured by h, two for vertical
  (top and bottom) coloured by v. Green #3ddc84, red #ff4d4d.
- No exceptions if state.cars or state.lights is empty.
- Test in browser: `python3 -m http.server 8080` then open http://localhost:8080/index.html?seed=7&cars=120&speed=5
  (it only works once w2's sim/core.js and w3's ui exist; if they are missing, check your code by reading it carefully
  and with `node --check render/draw.js`).
- Commit: `git add render/draw.js && git commit -m "w1: draw"`.

Finish with a short summary: files changed, what works, what does not.
