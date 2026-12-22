w3 panels: worker cards, event feed, alert banner (panels.js, panels.css)

## Files you own (edit ONLY these)
- static/panels.js
- static/panels.css
Do NOT edit static/index.html or static/app.js. They are given (read them).

## Goal
Plain browser JavaScript, no libraries, no CDN. panels.js defines `window.Panels = { update(state) { ... } }`.
static/app.js calls Panels.update(state) every 1000 ms with the /api/state JSON (CONTRACT section 1).
Update in place (no page reload). Never throw an error: any field may be null or missing.
Dark theme, big readable text.

### #workers-panel: one card per worker in state.workers (keep the order given)
- card element: data-testid="worker-card-<id>" (e.g. worker-card-w1); show the id big.
- data-testid="worker-status-<id>": its text is EXACTLY the status string: `working`, `idle`, `done` or `failed`
  (no extra words or icons inside this element; colour it with a CSS class per status).
- data-testid="worker-tok-<id>": `31.2 tok/s`, or exactly `-` when tok_s is null.
- also show the task (or "-" if null), and tokens_out if it is not null.
- Use textContent, never innerHTML with state data.

### #events-panel: event feed
- A <ul data-testid="event-feed">. Each event in state.events is exactly ONE <li>, in the given order (already newest first),
  at most 50. Rebuild the list on each update so the <li> count always equals state.events.length.
  No other <li> elements inside this <ul>.
- Each item: time as HH:MM:SS (from ts, an epoch in seconds), worker, type (with colour by type), msg.

### #alert-slot: alert banner
- An element with data-testid="alert-banner", text like "VRAM above 95%: 15012 / 16311 MB".
- VISIBLE only when gpu.vram_used_mb / gpu.vram_total_mb > 0.95, otherwise hidden (style.display = "none").
  Hidden too when either value is null or the total is 0.

## How to check
Run a fixture server (w1 may still be writing it; if collector/server.py does not run yet, use a tiny temporary
server of your own in /tmp; never commit it):
  MONITOR_MODE=fixture MONITOR_FIXTURE=judge/fixtures/state_b.json MONITOR_PORT=8094 python3 collector/server.py
Then run `python3 judge/score.py 2>/dev/null | grep -E "page|SCORE"`. These checks are yours and must PASS for
state_a and state_b: w1/w2/w3 status, w1/w2/w3 tok/s, event feed item count, alert banner shown/hidden, and no JavaScript errors.
The checks for gpu-* and tok-total belong to w2.
Also check syntax with: node --check static/panels.js (if node exists).
Kill every server you start. Commit only static/panels.js and static/panels.css.
