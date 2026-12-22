# Contract: Agent Monitor

Every worker codes against this contract. Do not change it. If something here is wrong,
stop and write the problem in NOTES.md for the orchestrator.

## 1. `GET /api/state` (served by the collector on port `MONITOR_PORT`, default 8090)

```json
{
  "ts": 1734500000.0,
  "gpu": {
    "name": "NVIDIA GeForce RTX 5060 Ti",
    "vram_used_mb": 15012,
    "vram_total_mb": 16311,
    "util_pct": 97,
    "power_w": 171.4,
    "temp_c": 66
  },
  "engine": { "requests_running": 3, "tok_s_total": 96.5 },
  "workers": [
    { "id": "w1", "status": "working", "task": "collector: sources.py",
      "tok_s": 31.2, "tokens_out": 18234, "started": 1734499800.0 }
  ],
  "events": [
    { "ts": 1734499990.0, "worker": "w2", "type": "test_passed", "msg": "charts render" }
  ]
}
```

Rules:
- `status` is one of `idle`, `working`, `done`, `failed`.
- `type` is one of `task_started`, `task_done`, `task_failed`, `test_passed`, `test_failed`, `note`.
- `events` newest first, at most 50.
- Numbers are numbers (not strings). Unknown values are `null`, never missing keys.
- `workers` is sorted by `id`.

## 2. Collector settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `MONITOR_PORT` | `8090` | port to listen on (bind `0.0.0.0`) |
| `MONITOR_MODE` | `live` | `live` or `fixture` |
| `MONITOR_FIXTURE` | - | in fixture mode: path of a JSON file returned as-is by `/api/state` |
| `MONITOR_LOGS` | `logs` | folder with `events.log`, `w*.pid`, `w*.log` |
| `ENGINE_STATS_URL` | - | optional engine stats URL |

Start: `python3 collector/server.py`. It serves `static/` at `/` and the state at `/api/state`.
`nvidia-smi` is called by name from `PATH` (the judge puts a fake one first on `PATH`).

## 3. Live-mode sources (collector)

- GPU: `nvidia-smi --query-gpu=name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu --format=csv,noheader,nounits`
- Events: `logs/events.log`, one event per line, written by `common/delegate.sh`:
  `2026-12-18T05:20:11Z worker=w2 type=task_started msg="charts: speed chart"`
- Worker status: `working` if `logs/<id>.pid` exists and that process is alive; `done`/`failed` from the
  worker's last `task_done`/`task_failed` event; otherwise `idle`. `task` = msg of its last `task_started`.
- Speed: engine stats from Basalt (`ENGINE_STATS_URL`, format to be confirmed on the pod).
  If per-worker speed is not available, `tok_s` per worker is `null` and the chart shows the total only.

## 4. Page elements the judge reads (`data-testid`)

| data-testid | Shows |
| --- | --- |
| `gpu-vram` | `15012 / 16311 MB` |
| `gpu-util` | `97%` |
| `gpu-power` | `171.4 W` |
| `gpu-temp` | `66 C` |
| `tok-total` | `96.5 tok/s` |
| `worker-card-<id>` | the card for that worker |
| `worker-status-<id>` | `working` / `idle` / `done` / `failed` |
| `worker-tok-<id>` | `31.2 tok/s` or `-` when null |
| `event-feed` | a `<ul>`; each event is one `<li>` |
| `alert-banner` | visible only when `vram_used_mb / vram_total_mb > 0.95` |

The page polls `/api/state` every 1000 ms and updates in place (no full reload).

Who renders what: w2 (`charts.js`) renders `gpu-*` and `tok-total` inside `#gpu-panel`, and the speed chart in `#chart-panel`.
w3 (`panels.js`) renders `worker-*` in `#workers-panel`, `event-feed` in `#events-panel`, and `alert-banner` in `#alert-slot`.

## 5. File ownership (only the owner edits a file)

| File | Owner |
| --- | --- |
| `collector/server.py`, `collector/sources.py` | w1 |
| `static/charts.js`, `static/charts.css` | w2 |
| `static/panels.js`, `static/panels.css` | w3 |
| `static/index.html`, `static/app.js` | given in the kit - do not edit |
| `judge/**`, `CONTRACT.md`, `PROJECT_BRIEF.md`, `CLAUDE.md`, `AGENTS.md` | nobody |

`static/app.js` (given) fetches the state and calls:
- `window.Charts.update(state)` - defined by w2 in `charts.js`
- `window.Panels.update(state)` - defined by w3 in `panels.js`
