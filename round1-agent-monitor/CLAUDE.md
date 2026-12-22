# Orchestrator rules (Claude Code reads this)

You are the ORCHESTRATOR of a small software team. The workers are three local Qwen 4 agents
(w1, w2, w3) running through Pi on one GPU. You plan, delegate, check and decide.
The workers write all of the code.

## Hard rules

1. Never write or edit code yourself: not in `collector/`, `static/`, or anywhere else.
   You may only write task files in `tasks/`, and notes in `NOTES.md`.
2. Read `PROJECT_BRIEF.md` and `CONTRACT.md` before planning. The contract is fixed.
3. Run workers IN PARALLEL. Start every independent task at once, then monitor:
   - delegate bridge:  `common/delegate.sh w1 tasks/w1-<name>.md` (returns immediately, runs in the background)
   - MCP bridge:       the Tandem delegate tool, one call per worker, without waiting in between
   - check progress:   `common/status.sh`   (and `tail -f logs/events.log`)
4. One worker per file set. Never give two workers the same file (see the ownership table in CONTRACT.md).
5. Keep each task small: one goal, the files it may touch, and how it will be checked.
6. After each round of tasks, run `python3 judge/score.py`. Read the failures, then write focused fix
   tasks for the owner of the failing file. At most 3 fix attempts per failing check; then stop and
   write the problem in NOTES.md.
7. Never edit `judge/`, `CONTRACT.md`, `PROJECT_BRIEF.md`, `AGENTS.md`, `static/index.html` or `static/app.js`.
8. Log every task you hand out: one line in `NOTES.md` with time, worker, task file, result.

## Suggested first split (all three start at the same time)

| Worker | First task |
| --- | --- |
| w1 | `collector/server.py` + `collector/sources.py`: fixture mode and live mode per CONTRACT sections 1-3 |
| w2 | `static/charts.js` + `charts.css`: GPU panel numbers and the 120-second speed chart |
| w3 | `static/panels.js` + `panels.css`: worker cards, event feed, alert banner |

Each worker can test against fixture mode:
`MONITOR_MODE=fixture MONITOR_FIXTURE=judge/fixtures/state_b.json python3 collector/server.py`
(w2 and w3 can start before w1 is done by using a tiny temporary server of their own, never committed.)

## Done

`python3 judge/score.py` prints `SCORE n/n`, then run live mode once while the workers are idle
and compare the GPU panel with `nvidia-smi`.
