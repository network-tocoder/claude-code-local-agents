w1 collector: server.py + sources.py (fixture + live mode)

## Files you own (edit ONLY these)
- collector/server.py
- collector/sources.py

## Goal
Python 3 standard library only. `python3 collector/server.py` starts an HTTP server, bound to 0.0.0.0
on port $MONITOR_PORT (default 8090). Use http.server.ThreadingHTTPServer with allow_reuse_address = True.
- `GET /api/state` returns JSON (Content-Type: application/json, header Cache-Control: no-store).
- `GET /` returns static/index.html. Other paths are served from static/ (.js -> application/javascript, .css -> text/css).
  Find static/ relative to the file: os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static").
  The judge starts the server from a temporary cwd, so NEVER rely on cwd for static/. Return 404 for missing files and block "..".
- Exit cleanly on SIGTERM.
- Make server.py import sources.py whatever the cwd is (sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))).

## Fixture mode (CONTRACT section 2)
MONITOR_MODE=fixture: /api/state returns json.load(MONITOR_FIXTURE) exactly as it is (re-read on each request). Do not add keys.

## Live mode (default, CONTRACT section 3). Put the readers in sources.py
Build {"ts": time.time(), "gpu": ..., "engine": ..., "workers": [...], "events": [...]}. Every key is always
present; unknown values are null. Never crash: any error in one source gives nulls for that part.

1. GPU: run `nvidia-smi --query-gpu=name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu --format=csv,noheader,nounits`
   (by name, through PATH: subprocess.run([...], timeout=3)). Use the first line, split on ",", strip.
   name = string; for the numbers: int(x) if the text has no ".", else float(x); "[N/A]" or bad -> null.
   Keys: name, vram_used_mb, vram_total_mb, util_pct, power_w, temp_c.
   If nvidia-smi is missing or fails, all six are null.
2. Events: logs dir = env MONITOR_LOGS (default "logs", relative to the cwd). File <logs>/events.log, lines like
   `2026-12-18T05:20:11Z worker=w2 type=task_started msg="charts: speed chart"`
   Parse with a regex: ^(\S+) worker=(\S+) type=(\S+) msg="(.*)"$ . ts = epoch float
   (calendar.timegm(time.strptime(t, "%Y-%m-%dT%H:%M:%SZ"))). Skip bad lines.
   Output events {"ts","worker","type","msg"} NEWEST FIRST (reverse file order), at most 50.
3. Workers: ids = sorted set of: names of <logs>/w*.log files + <logs>/w*.pid files + workers seen in events.
   Always include w1, w2, w3. Sorted by id. For each:
   - status: "working" if <logs>/<id>.pid exists and os.kill(pid, 0) works; else the type of its LAST
     task_done/task_failed event -> "done"/"failed"; else "idle".
   - task: msg of its last task_started event, else null.
   - started: ts of its last task_started event, else null.
   - tok_s: null (the engine does not report speed per worker).
   - tokens_out: null.
4. Engine: env ENGINE_STATS_URL (on this pod: http://127.0.0.1:8080/metrics; it returns JSON). If it is unset or
   the request fails (timeout 2 s), engine = {"requests_running": null, "tok_s_total": null}.
   Otherwise, with d = the JSON:
   - requests_running = d["live"]["slots"]["active"], falling back to d["engine"]["running"]
   - tok_s_total = d["live"]["tok_s"]; if that is null and d["live"]["state"] == "idle", use 0.0
   Use .get() everywhere; a missing field means null.

## How to check
1. MONITOR_MODE=fixture MONITOR_FIXTURE=judge/fixtures/state_b.json MONITOR_PORT=8091 python3 collector/server.py &
   then curl -s localhost:8091/api/state and curl -s localhost:8091/ | head (it must contain "Agent Monitor"). Kill it afterwards.
2. Live: ENGINE_STATS_URL=http://127.0.0.1:8080/metrics MONITOR_PORT=8092 python3 collector/server.py & then curl the state. Kill it afterwards.
3. python3 judge/score.py 2>/dev/null | grep -E "fixture|live|SCORE". Every "fixture" and "live" check must PASS.
Kill every server you start. Commit only collector/server.py and collector/sources.py.
