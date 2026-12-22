#!/usr/bin/env python3
"""Judge for Traffic City. Workers never edit this file.

Run from the project root:   python3 judge/score.py
Part 1  Simulation checks in Node   (always: node judge/sim_check.mjs)
Part 2  Page checks in a browser    (only if Playwright is installed:
                                     pip install playwright && playwright install chromium)
Exit code 0 only if every check passes.
"""
import functools, http.server, json, os, socketserver, subprocess, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (("  -- " + detail) if (detail and not ok) else ""))


# ---------------- Part 1: simulation ----------------
p = subprocess.run(["node", os.path.join(ROOT, "judge", "sim_check.mjs")], capture_output=True, text=True, timeout=900)
lines = [l for l in p.stdout.splitlines() if l.startswith("{")]
for l in lines:
    r = json.loads(l)
    check(r["name"], r["ok"], r.get("detail", ""))
if p.returncode != 0 or not lines:
    check("sim_check.mjs finished", False, (p.stderr or "")[-400:])

# ---------------- Part 2: the page ----------------
try:
    from playwright.sync_api import sync_playwright
except Exception:
    sync_playwright = None
    print("SKIP page checks: Playwright not installed (pip install playwright && playwright install chromium)")

if sync_playwright:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    handler.log_message = lambda *a: None
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    def num(t):
        import re
        m = re.findall(r"-?\d+(?:\.\d+)?", (t or "").replace(",", ""))
        return float(m[0]) if m else None

    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_page(viewport={"width": 1600, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/index.html?seed=7&cars=40&speed=10")
        page.wait_for_timeout(5000)

        def tid(t):
            return page.query_selector(f'[data-testid="{t}"]')

        has_all = all(tid(t) for t in ("hud-active", "hud-done", "hud-avg-trip", "hud-jam",
                                       "btn-add-cars", "btn-rush", "slider-cycle", "btn-pause", "btn-speed"))
        check("page: every HUD element and control is present", has_all)
        moving = page.evaluate("window.__sim && window.__sim.getState().t") or 0
        check("page: simulation is running (speed x10)", moving > 20, f"t={moving}")

        if tid("btn-pause"):
            tid("btn-pause").click(); page.wait_for_timeout(400)
            t1 = page.evaluate("window.__sim.getState().t"); page.wait_for_timeout(600)
            t2 = page.evaluate("window.__sim.getState().t")
            check("page: pause stops the simulation", abs(t2 - t1) < 1e-9, f"{t1} -> {t2}")
            st = page.evaluate("window.__sim.getState().stats")
            vals = {k: (tid(k).inner_text() if tid(k) else "") for k in ("hud-active", "hud-done", "hud-avg-trip", "hud-jam")}
            check("page: HUD active matches the simulation", num(vals["hud-active"]) == st["active"], f"{vals['hud-active']} vs {st['active']}")
            check("page: HUD done matches the simulation", num(vals["hud-done"]) == st["done"], f"{vals['hud-done']} vs {st['done']}")
            check("page: HUD average trip matches", num(vals["hud-avg-trip"]) is not None and abs(num(vals["hud-avg-trip"]) - st["avg_trip_s"]) < 0.15,
                  f"{vals['hud-avg-trip']} vs {st['avg_trip_s']}")
            check("page: HUD jam meter matches", num(vals["hud-jam"]) is not None and abs(num(vals["hud-jam"]) - st["jam_pct"]) < 0.15,
                  f"{vals['hud-jam']} vs {st['jam_pct']}")
            tid("btn-pause").click()
        if tid("btn-add-cars"):
            n0 = page.evaluate("window.__sim.getState().cars.length"); tid("btn-add-cars").click(); page.wait_for_timeout(300)
            n1 = page.evaluate("window.__sim.getState().cars.length")
            check("page: 'add cars' adds 50 cars", n1 - n0 == 50, f"{n0} -> {n1}")
        if tid("btn-rush"):
            n0 = page.evaluate("window.__sim.getState().cars.length"); tid("btn-rush").click(); page.wait_for_timeout(300)
            n1 = page.evaluate("window.__sim.getState().cars.length")
            check("page: 'rush hour' adds 150 cars", n1 - n0 == 150, f"{n0} -> {n1}")
        if tid("slider-cycle"):
            page.eval_on_selector('[data-testid="slider-cycle"]',
                                  "e => { e.value = 40; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); }")
            page.wait_for_timeout(300)
            check("page: cycle slider sets the light cycle", page.evaluate("window.__sim.getState().cycle") == 40)
        if tid("btn-speed"):
            s0 = page.evaluate("window.__app.getSpeed()"); tid("btn-speed").click(); page.wait_for_timeout(200)
            s1 = page.evaluate("window.__app.getSpeed()")
            check("page: speed button changes speed (1/5/10)", s1 != s0 and s1 in (1, 5, 10), f"{s0} -> {s1}")
        spread = page.evaluate("""() => { const c = document.getElementById('city'); const x = c.getContext('2d');
            const d = x.getImageData(0, 0, c.width, c.height).data; const seen = new Set();
            for (let i = 0; i < d.length; i += 4 * 997) seen.add(d[i] + ',' + d[i+1] + ',' + d[i+2]);
            return seen.size; }""")
        check("page: the city is drawn (canvas is not blank)", spread >= 4, f"{spread} colours sampled")
        check("page: no JavaScript errors", not errors, "; ".join(errors[:2]))
        br.close()
    httpd.shutdown()

passed = sum(ok for _, ok in RESULTS)
print(f"\nSCORE {passed}/{len(RESULTS)}")
sys.exit(0 if passed == len(RESULTS) else 1)
