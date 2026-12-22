# w2 fix 1: gridlock - cars never all arrive

You own ONLY `sim/lights.js`, `sim/cars.js`, `sim/core.js`. Your sim work is NOT committed yet; commit it in this task.

## Judge failures (python3 judge/score.py, 43/47)
```
FAIL seed 1: every car arrives within 1500 s  -- cars=40 allDone=false
FAIL seed 2: every car arrives within 1500 s  -- cars=40 allDone=false
FAIL seed 3: every car arrives within 1500 s  -- cars=40 allDone=false
FAIL addCars(50): 90 cars all arrive within 1800 s, no crashes  -- cars=90 done=false crashes=0 red=0
```
Everything else passes (no crashes, no red lights, speed, stats, repeatable, performance). Keep it that way.

## Diagnosis (orchestrator ran seed 1)
By t=150 s the city is frozen: 15 done, 25 waiting, nothing moves until t=1500. Examples: at node 12 (0,120)
car 0 waits at the south stop line (2.5,128) heading up, car 18 waits at the north stop line (-2.5,112)
heading down. Both are green at times but neither ever enters. Same at node 21: cars 6, 11, 12 wait at three stop lines.

Two causes in sim/core.js:
1. **Exit-room check blocks on oncoming cars.** In step(), the loop that sets `room = false` when any active car is
   within EXIT_CLEAR (12 m) of the exit point counts EVERY active car. A car waiting at the stop line of the
   opposite lane on the outgoing street stands only 5 m from your exit point (other side of the centre line),
   so two cars facing each other block each other forever. Fix: only count a car as blocking the exit if it is
   in the outgoing lane going the SAME way (its heading . dout > 0.7) and it is ahead of the stop line... simplest:
   same direction as dout, and its distance ALONG dout from the node centre is between 0 and ~16 m, and its
   lateral offset matches the outgoing lane (within 1.5 m). Cars inside the box are already covered by `occ`.
2. **Done cars block traffic forever.** The following-cone loop says "done cars count as standing obstacles".
   A done car stays at its destination stop line forever, so any car that later drives through that lane is stuck
   behind it. Done cars are not drawn and the judge ignores them: skip `o.state === 'done'` in the following loop
   (and anywhere else they could block, including spawning).

After fixing, check that no other mutual-wait exists: run 1500 s for seeds 1, 2, 3 and seed 4 with addCars(50)
(1800 s) and confirm all cars arrive. If cars still freeze, print the waiting cars at the end (id, x, y, heading,
current target node, occ[] of that node, why held: light / occ / exit-room / follow) and fix that reason.
Do not break the other rules: one car per crossing box, green now and at t+3, stop line 8 m, gap >= 4 m.

## Test and finish
- `node judge/sim_check.mjs` - every line ok:true.
- `python3 judge/score.py 2>/dev/null | tail -25`.
- Delete your scratch files `probe.mjs` and `probe2.mjs` in the project root.
- `git add sim/lights.js sim/cars.js sim/core.js && git commit -m "w2: sim + gridlock fix"` (if index.lock, wait 5 s, retry).
Finish with a short summary: what you changed, which checks pass/fail.
