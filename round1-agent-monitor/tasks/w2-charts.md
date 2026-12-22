w2 charts: GPU panel + 120 s speed chart (charts.js, charts.css)

## Files you own (edit ONLY these)
- static/charts.js
- static/charts.css
Do NOT edit static/index.html or static/app.js. They are given (read them).

## Goal
Plain browser JavaScript, no libraries, no CDN. charts.js defines `window.Charts = { update(state) { ... } }`.
static/app.js calls Charts.update(state) every 1000 ms with the /api/state JSON (CONTRACT section 1).
On the first call, build the DOM once inside #gpu-panel and #chart-panel. On later calls, update text in place.
Never throw an error: any field may be null (show "-" for null numbers).

### #gpu-panel (big numbers, dark theme, readable from across the room)
Elements with these exact data-testid values and this exact text format:
- data-testid="gpu-vram":  `15012 / 16311 MB`   (gpu.vram_used_mb / gpu.vram_total_mb)
- data-testid="gpu-util":  `97%`
- data-testid="gpu-power": `171.4 W`            (show the number as given; do not round 165.25 to 165)
- data-testid="gpu-temp":  `66 C`
- data-testid="tok-total": `96.5 tok/s`         (engine.tok_s_total)
Also show gpu.name small, and a small label above each big number (VRAM, GPU, Power, Temp, Total speed).
A VRAM bar is welcome. Use plain text for numbers: no extra digits next to them (the judge reads the numbers from the text).

### #chart-panel: speed chart, last 120 seconds
- A <canvas> drawn by hand. Keep a history array of {t: state.ts, total, per-worker tok_s}, and drop points older than 120 s
  (compare with the newest state.ts).
- One line for the total (engine.tok_s_total) plus one line per worker whose tok_s is not null. Skip null points.
- Y axis from 0 to max(10, max value * 1.1), a few grid lines with labels, legend with the worker colours.
- Handle devicePixelRatio and resizing. Do not throw if the history has only 1 point.

## How to check
Run a fixture server (w1 may still be writing it; if collector/server.py does not run yet, use a tiny temporary
server of your own in /tmp; never commit it):
  MONITOR_MODE=fixture MONITOR_FIXTURE=judge/fixtures/state_b.json MONITOR_PORT=8093 python3 collector/server.py
Then run `python3 judge/score.py 2>/dev/null | grep -E "page|SCORE"`. Checks for VRAM, util, power, temp and total tok/s
must PASS for state_a and state_b, and so must "no JavaScript errors". Checks for worker cards, events and the alert belong to w3.
Also check syntax with: node --check static/charts.js (if node exists).
Kill every server you start. Commit only static/charts.js and static/charts.css.
