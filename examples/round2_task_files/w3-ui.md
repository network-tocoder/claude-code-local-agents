# w3: HUD and controls (ui/hud.js, ui/controls.js, ui/ui.css)

You own ONLY: `ui/hud.js`, `ui/controls.js`, `ui/ui.css`. Do not edit any other file.
Follow CONTRACT.md section 5 exactly. main.js (read only) shows how they are called.

```js
export function mountHud(el)            // builds the HUD inside el (once)
export function updateHud(state)        // called every frame with sim.getState()
export function mountControls(el, app)  // app = { sim, setSpeed(n), getSpeed(), togglePause() }
```

## HUD (ui/hud.js)
- Four big stat tiles with labels: "Cars on the road" (data-testid `hud-active`, state.stats.active),
  "Trips completed" (`hud-done`, state.stats.done), "Avg trip time" (`hud-avg-trip`, avg_trip_s.toFixed(1) + ' s', e.g. `74.2 s`),
  "Jam meter" (`hud-jam`, jam_pct.toFixed(1) + '%', e.g. `22.6%`) plus a small horizontal bar filled to jam_pct.
- The data-testid goes on the element that holds ONLY the number text (the judge parses the first number in it).
- updateHud runs every frame: keep references to the elements from mountHud, set textContent only when the text
  changed. Handle missing stats safely (show 0).

## Controls (ui/controls.js)
- `btn-add-cars` "+50 cars" -> app.sim.addCars(50)
- `btn-rush` "Rush hour (+150)" -> app.sim.addCars(150)
- `slider-cycle`: `<input type="range" min="10" max="60" step="1" value="20">` with a label showing the value
  ("Light cycle: 20 s"); on the 'input' event call app.sim.setCycle(Number(value)) and update the label.
- `btn-pause`: calls app.togglePause(); text toggles "Pause" / "Play" (togglePause returns true when paused).
- `btn-speed`: cycles app.setSpeed through 1 -> 5 -> 10 -> 1, starting from app.getSpeed() (current value);
  button text shows "Speed x1" / "x5" / "x10".

## Style (ui/ui.css)
- Dark theme matching the page (background #0b0e17, panel #131a2a, border #232a3d, text #e8ebf3).
- Big numbers (about 32px, bold, tabular-nums), small uppercase muted labels, rounded tiles, accent colours
  (green for done, amber/red jam bar). Buttons: full width, rounded, clear hover state, a highlighted rush-hour button.
- Scope all rules under classes you create (e.g. .hud-*, .ctl-*); do not restyle body/html/#wrap.

## Test
- `node --check ui/hud.js ui/controls.js`.
- Browser (works once w1/w2 files exist): `python3 -m http.server 8080`, open
  http://localhost:8080/index.html?seed=7&cars=120&speed=5 . The judge's page checks run with
  `python3 judge/score.py 2>/dev/null | tail -25` (page checks need Playwright; they may be skipped).
- Commit: `git add ui/hud.js ui/controls.js ui/ui.css && git commit -m "w3: ui"` (if index.lock, wait 5 s, retry).
Finish with a short summary: files changed, what works, what does not.
