# Project brief: Agent Monitor

A live web dashboard that shows an AI agent team at work: GPU load, speed per worker,
what each worker is doing, and a feed of events. It runs on the same pod as the agents
and will be on screen during round 2.

## What it shows

1. GPU panel: VRAM used / total, GPU utilisation %, power (W), temperature (C).
2. Speed chart: tokens per second, one line per worker plus a total line, last 120 seconds.
3. Worker cards: one card per worker (w1, w2, w3) with status, current task and tok/s.
4. Event feed: newest first, last 50 events (task started, test passed or failed, task done).
5. Alert banner: shown when VRAM use is above 95%.

## How it is built

- `collector/` - a small Python server (standard library only, no pip installs).
  Serves the page and `GET /api/state` as JSON once per request.
  Two modes:
  - `MONITOR_MODE=fixture MONITOR_FIXTURE=<file>`: returns the fixture file's state. Used by the judge.
  - live (default): reads `nvidia-smi`, `logs/events.log`, `logs/w*.log` and the engine stats.
- `static/` - plain HTML, CSS and JavaScript. No build step, no npm. Charts are drawn with
  `<canvas>` or inline SVG by hand (no chart library), so it works offline.

## Done means

- `python3 judge/score.py` reports every check passing.
- Live mode runs while the agents work and the numbers match `nvidia-smi`.
- Dark theme, readable from across the room (big numbers), no console errors.

## Out of scope

Logins, databases, history beyond 120 seconds, mobile layout.
