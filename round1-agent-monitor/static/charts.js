// w2: GPU panel big numbers + 120 s speed chart. Owns #gpu-panel and #chart-panel.
// window.Charts.update(state) is called every 1000 ms by app.js with the /api/state JSON.
// Never throws: any field may be null (null numbers show "-").
(function () {
  "use strict";

  var WINDOW_S = 120; // chart window, seconds
  var COLORS = ["#4fc3f7", "#81c784", "#ffb74d", "#f06292", "#ba68c8", "#fff176",
                "#4db6ac", "#ff8a65", "#9575cd", "#aed581"];

  var built = false;
  var gpuPanel = null, chartPanel = null;
  var refs = {};            // data-testid -> element (built once)
  var history = [];         // [{t, total, perWorker: {id: tok_s|null}}]
  var workerColor = {};     // id -> color (stable across updates)
  var lastState = null;
  var canvas = null, ctx = null;

  // ---- helpers ----
  function num(v) { // format a number exactly as given; null -> "-"
    if (typeof v === "number" && isFinite(v)) return String(v);
    return "-";
  }
  function setText(el, s) { if (el && el.textContent !== s) el.textContent = s; }
  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function big(parent, testid, label) {
    var box = el("div", "metric", parent);
    el("div", "metric-label", box).textContent = label;
    var v = el("div", "metric-value", box);
    v.setAttribute("data-testid", testid);
    v.textContent = "-";
    return v;
  }

  // ---- build DOM once ----
  function build() {
    gpuPanel = document.getElementById("gpu-panel");
    chartPanel = document.getElementById("chart-panel");
    if (!gpuPanel || !chartPanel) return; // panels not in the page yet; retry next tick

    var head = el("div", "gpu-head", gpuPanel);
    refs.name = el("div", "gpu-name", head);
    refs.name.textContent = "-";

    var row = el("div", "metric-row", gpuPanel);
    refs.vram = big(row, "gpu-vram", "VRAM");
    refs.util = big(row, "gpu-util", "GPU");
    refs.power = big(row, "gpu-power", "Power");
    refs.temp = big(row, "gpu-temp", "Temp");
    refs.tokTotal = big(row, "tok-total", "Total speed");

    var barWrap = el("div", "vram-bar-wrap", gpuPanel);
    refs.vramBar = el("div", "vram-bar", barWrap);

    refs.legend = el("div", "chart-legend", chartPanel);
    canvas = el("canvas", "speed-canvas", chartPanel);
    ctx = canvas.getContext ? canvas.getContext("2d") : null;

    window.addEventListener("resize", scheduleDraw);
    built = true;
  }

  // ---- GPU panel update ----
  function updateGpu(state) {
    var g = state.gpu || {};
    var eng = state.engine || {};

    setText(refs.name, typeof g.name === "string" && g.name ? g.name : "-");
    setText(refs.vram, num(g.vram_used_mb) + " / " + num(g.vram_total_mb) + " MB");
    setText(refs.util, g.util_pct == null ? "-" : num(g.util_pct) + "%");
    setText(refs.power, g.power_w == null ? "-" : num(g.power_w) + " W");
    setText(refs.temp, g.temp_c == null ? "-" : num(g.temp_c) + " C");
    setText(refs.tokTotal, eng.tok_s_total == null ? "-" : num(eng.tok_s_total) + " tok/s");

    if (refs.vramBar) {
      var frac = (typeof g.vram_used_mb === "number" && typeof g.vram_total_mb === "number" &&
                  g.vram_total_mb > 0) ? g.vram_used_mb / g.vram_total_mb : 0;
      refs.vramBar.style.width = Math.max(0, Math.min(1, frac)) * 100 + "%";
      refs.vramBar.className = "vram-bar" + (frac > 0.95 ? " vram-bar-hot" : "");
    }
  }

  // ---- chart ----
  function updateHistory(state) {
    var t = typeof state.ts === "number" ? state.ts : Date.now() / 1000;
    var eng = state.engine || {};
    var per = {};
    var workers = Array.isArray(state.workers) ? state.workers : [];
    workers.forEach(function (w) {
      if (w && w.id != null) per[w.id] = (typeof w.tok_s === "number") ? w.tok_s : null;
      // assign a stable colour to every worker id we see
      if (w && w.id != null && !(w.id in workerColor)) {
        workerColor[w.id] = COLORS[Object.keys(workerColor).length % COLORS.length];
      }
    });
    var total = (typeof eng.tok_s_total === "number") ? eng.tok_s_total : null;

    if (history.length && history[history.length - 1].t === t) {
      history[history.length - 1] = { t: t, total: total, perWorker: per }; // same ts: replace
    } else {
      history.push({ t: t, total: total, perWorker: per });
    }
    // drop points older than 120 s compared with the newest state.ts
    var newest = history[history.length - 1].t;
    while (history.length && history[0].t < newest - WINDOW_S) history.shift();
  }

  function updateLegend() {
    if (!refs.legend) return;
    refs.legend.textContent = "";
    var items = [{ label: "total", color: "#e8ebf3", val: null }];
    // find latest value per worker for the legend
    var latest = {};
    for (var i = history.length - 1; i >= 0; i--) {
      var pw = history[i].perWorker;
      for (var id in pw) if (!(id in latest)) latest[id] = pw[id];
      if (Object.keys(latest).length) break;
    }
    Object.keys(workerColor).forEach(function (id) {
      items.push({ label: id, color: workerColor[id], val: (id in latest) ? latest[id] : null });
    });
    var newestTotal = history.length ? history[history.length - 1].total : null;
    items[0].val = newestTotal;
    items.forEach(function (it) {
      var chip = el("span", "legend-chip", refs.legend);
      var sw = el("span", "legend-swatch", chip);
      sw.style.background = it.color;
      el("span", "legend-text", chip).textContent =
        it.label + ": " + (it.val == null ? "-" : num(it.val) + " tok/s");
    });
  }

  var drawPending = false;
  function scheduleDraw() {
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(function () { drawPending = false; draw(); });
  }

  function draw() {
    if (!canvas || !ctx) return;
    var rect = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var w = Math.max(50, Math.floor(rect.width));
    var h = Math.max(50, Math.floor(rect.height));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var padL = 46, padR = 10, padT = 10, padB = 22;
    var iw = w - padL - padR, ih = h - padT - padB;
    if (iw <= 0 || ih <= 0) return;

    // y scale: 0 .. max(10, max*1.1)
    var maxV = 0;
    history.forEach(function (p) {
      if (p.total != null && p.total > maxV) maxV = p.total;
      for (var id in p.perWorker) {
        var v = p.perWorker[id];
        if (v != null && v > maxV) maxV = v;
      }
    });
    var yMax = Math.max(10, maxV * 1.1);

    // grid lines + labels
    ctx.font = "11px system-ui, sans-serif";
    ctx.strokeStyle = "#232a3d";
    ctx.fillStyle = "#8a93a8";
    ctx.lineWidth = 1;
    var gridN = 4;
    for (var gi = 0; gi <= gridN; gi++) {
      var yv = yMax * gi / gridN;
      var y = padT + ih - (yv / yMax) * ih;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + iw, y);
      ctx.stroke();
      var label = (yv >= 100 || yv === Math.round(yv)) ? String(Math.round(yv)) : yv.toFixed(1);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(label, padL - 6, y);
    }

    var newest = history.length ? history[history.length - 1].t : 0;
    function xAt(t) {
      return padL + Math.max(0, Math.min(1, (t - (newest - WINDOW_S)) / WINDOW_S)) * iw;
    }
    function yAt(v) { return padT + ih - (v / yMax) * ih; }

    // x-axis labels: -120 s and now
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("-120 s", padL, padT + ih + 6);
    ctx.textAlign = "right";
    ctx.fillText("now", padL + iw, padT + ih + 6);

    if (!history.length) return;

    // total line (skip null points)
    drawSeries(history.map(function (p) { return { t: p.t, v: p.total }; }),
               "#e8ebf3", 2.2, xAt, yAt);
    // one line per worker with a known colour, skipping nulls
    Object.keys(workerColor).forEach(function (id) {
      drawSeries(history.map(function (p) { return { t: p.t, v: p.perWorker[id] }; }),
                 workerColor[id], 1.5, xAt, yAt);
    });
  }

  function drawSeries(pts, color, width, xAt, yAt) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.beginPath();
    var open = false;
    pts.forEach(function (p) {
      if (p.v == null || !isFinite(p.v)) { open = false; return; } // skip nulls
      var x = xAt(p.t), y = yAt(p.v);
      if (!open) { ctx.moveTo(x, y); open = true; } else { ctx.lineTo(x, y); }
    });
    ctx.stroke();
  }

  // ---- public API ----
  window.Charts = {
    update: function (state) {
      try {
        if (!state || typeof state !== "object") return;
        if (!built) { build(); if (!built) return; }
        lastState = state;
        updateGpu(state);
        updateHistory(state);
        updateLegend();
        scheduleDraw();
      } catch (e) {
        // never throw into app.js
        if (window.console && console.warn) console.warn("Charts.update failed", e);
      }
    }
  };
})();
