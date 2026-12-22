#!/usr/bin/env python3
"""Judge for Agent Monitor. Workers never edit this file.

Run from the project root:   python3 judge/score.py
Part 1  API in fixture mode       (always)
Part 2  Live-mode parsing         (always; uses a fake nvidia-smi and fake logs)
Part 3  Page checks in a browser  (only if Playwright is installed:
                                   pip install playwright && playwright install chromium)
Prints one line per check and a final score. Exit code 0 only if every check passes.
"""
import json, os, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = os.path.join(ROOT, "judge")
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (("  -- " + detail) if (detail and not ok) else ""))


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def start_server(env_extra, cwd=ROOT):
    port = free_port()
    env = dict(os.environ, MONITOR_PORT=str(port), **env_extra)
    p = subprocess.Popen([sys.executable, os.path.join(ROOT, "collector", "server.py")], cwd=cwd, env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    for _ in range(50):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state", timeout=1); return p, port
        except Exception:
            if p.poll() is not None:
                break
            time.sleep(0.2)
    err = p.stderr.read().decode()[-400:] if p.poll() is not None else "no answer on port"
    p.kill(); raise RuntimeError("collector did not start: " + err)


def get_state(port):
    return json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state", timeout=3))


def stop(p):
    p.send_signal(signal.SIGTERM)
    try: p.wait(3)
    except Exception: p.kill()


# ---------------- Part 1: fixture mode ----------------
for name in ("state_a.json", "state_b.json"):
    fx = os.path.join(J, "fixtures", name)
    want = json.load(open(fx))
    try:
        p, port = start_server({"MONITOR_MODE": "fixture", "MONITOR_FIXTURE": fx})
    except Exception as e:
        check(f"fixture {name}: collector starts", False, str(e)); continue
    try:
        got = get_state(port)
        check(f"fixture {name}: /api/state equals the fixture", got == want)
        r = urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=3)
        check(f"fixture {name}: page served at /", r.status == 200 and b"Agent Monitor" in r.read())
    finally:
        stop(p)

# ---------------- Part 2: live-mode parsing ----------------
tmp = tempfile.mkdtemp(prefix="monjudge_")
logs = os.path.join(tmp, "logs"); os.makedirs(logs)
alive = subprocess.Popen(["sleep", "60"])            # stands in for a running worker
with open(os.path.join(logs, "w1.pid"), "w") as f: f.write(str(alive.pid))
lines = [
    '2026-12-18T05:00:00Z worker=w3 type=task_started msg="panels: event feed"',
    '2026-12-18T05:00:05Z worker=w2 type=task_started msg="charts: gpu gauges"',
    '2026-12-18T05:01:00Z worker=w1 type=task_started msg="collector: sources.py"',
    '2026-12-18T05:02:00Z worker=w2 type=task_done msg="exit 0 in 115s"',
    '2026-12-18T05:03:00Z worker=w3 type=task_failed msg="exit 1 in 180s"',
]
with open(os.path.join(logs, "events.log"), "w") as f: f.write("\n".join(lines) + "\n")
for w in ("w1", "w2", "w3"):
    open(os.path.join(logs, f"{w}.log"), "w").write("log\n")
env = {"MONITOR_MODE": "live", "MONITOR_LOGS": logs,
       "PATH": os.path.join(J, "fakebin") + os.pathsep + os.environ.get("PATH", "")}
try:
    p, port = start_server(env, cwd=tmp)
    try:
        s = get_state(port)
        g = s.get("gpu") or {}
        check("live: GPU numbers parsed from nvidia-smi",
              (g.get("vram_used_mb"), g.get("vram_total_mb"), g.get("util_pct"), g.get("power_w"), g.get("temp_c"))
              == (14321, 16311, 93, 165.25, 64), json.dumps(g))
        check("live: GPU name", g.get("name") == "NVIDIA GeForce RTX 5060 Ti")
        ws = {w.get("id"): w for w in s.get("workers", [])}
        check("live: workers sorted w1,w2,w3", [w.get("id") for w in s.get("workers", [])] == ["w1", "w2", "w3"])
        check("live: w1 working (pid alive)", ws.get("w1", {}).get("status") == "working", str(ws.get("w1")))
        check("live: w2 done", ws.get("w2", {}).get("status") == "done", str(ws.get("w2")))
        check("live: w3 failed", ws.get("w3", {}).get("status") == "failed", str(ws.get("w3")))
        check("live: w1 task from last task_started", ws.get("w1", {}).get("task") == "collector: sources.py")
        ev = s.get("events", [])
        check("live: 5 events, newest first", len(ev) == 5 and ev[0].get("type") == "task_failed"
              and ev[-1].get("worker") == "w3" and ev[-1].get("type") == "task_started", json.dumps(ev[:2]))
        check("live: every top-level key present", all(k in s for k in ("ts", "gpu", "engine", "workers", "events")))
    finally:
        stop(p)
except Exception as e:
    check("live: collector starts", False, str(e))
alive.kill(); shutil.rmtree(tmp, ignore_errors=True)

# ---------------- Part 3: the page ----------------
try:
    from playwright.sync_api import sync_playwright
except Exception:
    sync_playwright = None
    print("SKIP page checks: Playwright not installed (pip install playwright && playwright install chromium)")

if sync_playwright:
    def text(page, tid):
        el = page.query_selector(f'[data-testid="{tid}"]')
        return el.inner_text().strip() if el else None

    import re

    def has_num(t, v):
        nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", (t or "").replace(",", ""))]
        return any(abs(n - float(v)) < 0.05 for n in nums)

    def visible(page, tid):
        el = page.query_selector(f'[data-testid="{tid}"]')
        return bool(el and el.is_visible())

    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for name, alert in (("state_a.json", False), ("state_b.json", True)):
            fx = os.path.join(J, "fixtures", name); want = json.load(open(fx))
            try:
                p, port = start_server({"MONITOR_MODE": "fixture", "MONITOR_FIXTURE": fx})
            except Exception as e:
                check(f"page {name}: collector starts", False, str(e)); continue
            try:
                page = br.new_page(); errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/"); page.wait_for_timeout(2500)
                g = want["gpu"]
                tv = text(page, "gpu-vram")
                check(f"page {name}: VRAM shown", has_num(tv, g["vram_used_mb"]) and has_num(tv, g["vram_total_mb"]), str(tv))
                check(f"page {name}: util shown", has_num(text(page, "gpu-util"), g["util_pct"]))
                check(f"page {name}: power shown", has_num(text(page, "gpu-power"), g["power_w"]))
                check(f"page {name}: temp shown", has_num(text(page, "gpu-temp"), g["temp_c"]))
                check(f"page {name}: total tok/s shown", has_num(text(page, "tok-total"), want["engine"]["tok_s_total"]))
                for w in want["workers"]:
                    check(f"page {name}: {w['id']} status", (text(page, f"worker-status-{w['id']}") or "") == w["status"])
                    tt = text(page, f"worker-tok-{w['id']}")
                    ok = (tt or "").strip() == "-" if w["tok_s"] is None else has_num(tt, w["tok_s"])
                    check(f"page {name}: {w['id']} tok/s", ok, str(tt))
                n = page.eval_on_selector('[data-testid="event-feed"]', "e => e.querySelectorAll('li').length") \
                    if page.query_selector('[data-testid="event-feed"]') else -1
                check(f"page {name}: event feed has {len(want['events'])} items", n == len(want["events"]), f"got {n}")
                check(f"page {name}: alert banner {'shown' if alert else 'hidden'}", visible(page, "alert-banner") == alert)
                check(f"page {name}: no JavaScript errors", not errors, "; ".join(errors[:2]))
            finally:
                stop(p)
        br.close()

passed = sum(ok for _, ok in RESULTS)
print(f"\nSCORE {passed}/{len(RESULTS)}")
sys.exit(0 if passed == len(RESULTS) else 1)
