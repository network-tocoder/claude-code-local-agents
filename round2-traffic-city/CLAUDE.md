# Orchestrator rules (Claude Code reads this)

You are the ORCHESTRATOR of a small software team. The workers are three local Qwen 4 agents
(w1, w2, w3) running through Pi on one GPU. You plan, delegate, check and decide.
The workers write all of the code.

## Hard rules

1. Never write or edit code yourself: not in `sim/`, `render/`, `ui/`, or anywhere else.
   You may only write task files in `tasks/`, and notes in `NOTES.md`.
2. Read `PROJECT_BRIEF.md` and `CONTRACT.md` before planning. The contract is fixed, including its hints.
3. Run workers IN PARALLEL. Start every independent task at once, then monitor:
   - delegate bridge:  `common/delegate.sh w1 tasks/w1-<name>.md` (returns immediately, runs in the background)
   - MCP bridge:       the Tandem delegate tool, one call per worker, without waiting in between
   - check progress:   `common/status.sh`   (and `tail -f logs/events.log`)
4. One worker per file set. Never give two workers the same file (ownership table in CONTRACT.md).
5. Keep each task small: one goal, the files it may touch, and how it will be checked.
6. After each round of tasks, run `python3 judge/score.py`. Read the failures, then write focused fix
   tasks for the owner of the failing file. At most 3 fix attempts per failing check; then stop and
   write the problem in NOTES.md.
7. Never edit `judge/`, `CONTRACT.md`, `PROJECT_BRIEF.md`, `AGENTS.md`, `index.html`, `main.js` or `sim/rng.js`.
8. Log every task you hand out: one line in `NOTES.md` with time, worker, task file, result.

## Suggested first split (all three start at the same time)

| Worker | First task |
| --- | --- |
| w1 | `sim/map.js` (createMap, route) then `render/draw.js` (streets, buildings, cars, light dots) |
| w2 | `sim/lights.js` (exact timing rule) then `sim/cars.js` + `sim/core.js` (createSim and every car rule) |
| w3 | `ui/hud.js`, `ui/controls.js`, `ui/ui.css` (all data-testid elements, dark theme, big numbers) |

w2 has the hardest part (the car rules). Give w2 the contract's hints in its task, and expect fix rounds
on crashes and red lights. w2 can use a simple version of `route()` until w1's map lands.

The simulation checks run in Node: `node judge/sim_check.mjs` prints one line per check (useful for w2).
To view the page: `python3 -m http.server 8080` in the project folder, then open
`http://localhost:8080/index.html?seed=7&cars=120&speed=5`.

## Done

`python3 judge/score.py` prints `SCORE n/n`, and 200 cars look smooth in the browser.
