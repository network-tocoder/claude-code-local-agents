# Notes (orchestrator and workers write here)

## Round 0 (2026-12-18)
- 06:53 w1 tasks/w1-map-draw.md started (map.js then draw.js)
- 06:53 w2 tasks/w2-sim.md started (lights, cars, core with contract hints)
- 06:53 w3 tasks/w3-ui.md started (hud, controls, css)
- 06:54 w1 done: map checks 3/3 pass, draw.js committed (browser test pending)
- 06:56 w3 done: ui committed
- 07:00 w2 done (did not commit). Judge round 0: SCORE 43/47. Fails: all-cars-arrive seeds 1-3 + addCars(50) = gridlock.
  Diagnosis: exit-room check counts oncoming cars 5 m away (mutual block); done cars act as permanent obstacles.

## Fix round 1
- 07:00 w2 tasks/w2-fix1-gridlock.md started (fix 1 of 3 for arrival checks)
- 07:02 w2 fix 1 done, committed 6991c09. Judge: SCORE 47/47.
- 07:02 Browser check (headless Chromium, seed=7 cars=200 speed=1, after 20 s): 60.2 fps, worst frame 16.8 ms, no JS errors. Done.
