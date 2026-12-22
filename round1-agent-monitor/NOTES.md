# Notes (orchestrator and workers write here)

## Orchestrator log

### Decisions
- Engine stats (ENGINE_STATS_URL=http://127.0.0.1:8080/metrics, JSON): engine.requests_running <- live.slots.active
  (fallback engine.running); engine.tok_s_total <- live.tok_s (0.0 when live.state == "idle"; null if the URL fails).
  Per-request entries have `slot` but no worker id, so per-worker tok_s = null (CONTRACT 3 allows this; the chart shows the total only).
- The split follows CONTRACT section 5: w1 collector, w2 charts, w3 panels. Playwright is installed, so the judge runs the page checks.

### Tasks
| time (UTC) | worker | task file | result |
| --- | --- | --- | --- |
| 06:06 | w1 | tasks/w1-collector.md | done 06:08, exit 0 in 127s, commit ff9743b |
| 06:06 | w2 | tasks/w2-charts.md | done 06:07, exit 0 in 106s, commit ae4ec48 |
| 06:06 | w3 | tasks/w3-panels.md | done 06:08, exit 0 in 144s, commit 2fb5759 |

### Judge scores
- Round 1 (06:10 UTC, orchestrator run): SCORE 41/41, all fixture, live and page (Playwright) checks pass. No fix rounds needed.

### Live-mode check (06:11 UTC, workers idle)
- API vs nvidia-smi: name, VRAM 15254/16311 MB, util 0%, power 6.41 W, temp 38.36 C: identical (same read).
- The page shows the same VRAM/util; power and temp drift slightly between reads, as expected. Alert hidden (93.5% < 95%). No console errors.
- engine: requests_running 0, tok_s_total 0.0 (engine idle). Per-worker tok/s is "-" by design (see Decisions).
- Open point: tok_s_total under load is not checked yet, because the engine was idle during the check.
  If live.tok_s is per-request rather than aggregate, the total may under-report with 3 slots active.
