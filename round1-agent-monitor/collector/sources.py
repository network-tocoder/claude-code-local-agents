#!/usr/bin/env python3
"""Live-mode sources for the Agent Monitor collector (w1).

Every reader returns plain data and never raises: any error in one source
results in nulls for that part. Standard library only.
"""
import calendar
import glob
import json
import os
import re
import subprocess
import time
import urllib.request

GPU_KEYS = ("name", "vram_used_mb", "vram_total_mb", "util_pct", "power_w", "temp_c")

# 2026-12-18T05:20:11Z worker=w2 type=task_started msg="charts: speed chart"
EVENT_RE = re.compile(r'^(\S+) worker=(\S+) type=(\S+) msg="(.*)"$')

GPU_QUERY = ("nvidia-smi", "--query-gpu",
             "name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu",
             "--format=csv,noheader,nounits")


def _num(text):
    """Parse one nvidia-smi number: int when no dot in the text, else float.
    '[N/A]' or anything else unparsable -> None."""
    t = (text or "").strip()
    if not t or t == "[N/A]":
        return None
    try:
        if "." in t:
            return float(t)
        return int(t)
    except (ValueError, TypeError):
        return None


def read_gpu():
    """Run nvidia-smi (by name, through PATH) and parse the first line.
    Missing or failing binary -> all six values null."""
    out = {k: None for k in GPU_KEYS}
    try:
        proc = subprocess.run(list(GPU_QUERY), timeout=3, capture_output=True, text=True)
        if proc.returncode != 0 or not proc.stdout:
            return out
        first = proc.stdout.strip().splitlines()[0]
        parts = [p.strip() for p in first.split(",")]
        out["name"] = parts[0] if parts and parts[0] and parts[0] != "[N/A]" else None
        for i, key in enumerate(GPU_KEYS[1:]):
            out[key] = _num(parts[i + 1]) if len(parts) > i + 1 else None
    except Exception:
        return {k: None for k in GPU_KEYS}
    return out


def _logs_dir():
    return os.environ.get("MONITOR_LOGS", "logs")


def _read_events(logs_dir):
    """Parse <logs>/events.log. Returns (events newest first, capped at 50,
    by-worker info). Bad lines are skipped; any error -> empty results."""
    events = []
    started = {}   # worker -> (ts, msg) of last task_started
    finished = {}  # worker -> (ts, type) of last task_done/task_failed
    try:
        with open(os.path.join(logs_dir, "events.log"), "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                m = EVENT_RE.match(line.rstrip("\n"))
                if not m:
                    continue
                t, worker, etype, msg = m.groups()
                try:
                    ts = float(calendar.timegm(time.strptime(t, "%Y-%m-%dT%H:%M:%SZ")))
                except (ValueError, OverflowError):
                    continue
                if etype == "task_started":
                    started[worker] = (ts, msg)
                elif etype in ("task_done", "task_failed"):
                    finished[worker] = (ts, etype)
                events.append({"ts": ts, "worker": worker, "type": etype, "msg": msg})
    except Exception:
        return [], {}, {}
    events.reverse()          # newest first (file order is oldest first)
    return events[:50], started, finished


def _worker_ids(logs_dir, events):
    ids = {"w1", "w2", "w3"}
    try:
        for pattern in ("w*.log", "w*.pid"):
            for path in glob.glob(os.path.join(logs_dir, pattern)):
                base = os.path.basename(path)
                ids.add(base.rsplit(".", 1)[0])
    except Exception:
        pass
    for ev in events:
        if ev.get("worker"):
            ids.add(ev["worker"])
    return sorted(ids)


def _pid_alive(logs_dir, wid):
    """True if <logs>/<wid>.pid exists and that process is alive."""
    try:
        with open(os.path.join(logs_dir, wid + ".pid"), "r") as f:
            pid = int(f.read().strip())
        os.kill(pid, 0)
        return True
    except Exception:
        return False


def read_workers(logs_dir, events, started, finished):
    """Worker list sorted by id. working/done/failed/idle; tok_s and
    tokens_out are always null (the engine does not report speed per worker)."""
    workers = []
    for wid in _worker_ids(logs_dir, events):
        if _pid_alive(logs_dir, wid):
            status = "working"
        elif wid in finished:
            status = "done" if finished[wid][1] == "task_done" else "failed"
        else:
            status = "idle"
        task, start_ts = (None, None)
        if wid in started:
            start_ts, task = started[wid]
        workers.append({
            "id": wid,
            "status": status,
            "task": task,
            "tok_s": None,
            "tokens_out": None,
            "started": start_ts,
        })
    return workers


def read_engine():
    """Engine stats from ENGINE_STATS_URL (2 s timeout). Unset or any failure
    -> both values null. Missing fields mean null."""
    out = {"requests_running": None, "tok_s_total": None}
    url = os.environ.get("ENGINE_STATS_URL")
    if not url:
        return out
    try:
        with urllib.request.urlopen(url, timeout=2) as resp:
            d = json.loads(resp.read().decode("utf-8", "replace"))
        if not isinstance(d, dict):
            return out
        live = d.get("live") or {}
        engine = d.get("engine") or {}
        slots = live.get("slots") or {}
        running = slots.get("active")
        if running is None:
            running = engine.get("running")
        out["requests_running"] = running
        tok_s = live.get("tok_s")
        if tok_s is None and live.get("state") == "idle":
            tok_s = 0.0
        out["tok_s_total"] = tok_s
    except Exception:
        return {"requests_running": None, "tok_s_total": None}
    return out


def build_state():
    """Full live state. Every top-level key is always present; unknown values
    are null. Never raises."""
    logs_dir = _logs_dir()
    events, started, finished = _read_events(logs_dir)
    try:
        gpu = read_gpu()
    except Exception:
        gpu = {k: None for k in GPU_KEYS}
    try:
        workers = read_workers(logs_dir, events, started, finished)
    except Exception:
        workers = []
    try:
        engine = read_engine()
    except Exception:
        engine = {"requests_running": None, "tok_s_total": None}
    return {"ts": time.time(), "gpu": gpu, "engine": engine, "workers": workers, "events": events}
