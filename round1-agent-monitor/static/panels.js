// panels.js - owned by w3. Renders worker cards (#workers-panel), the event
// feed (#events-panel) and the VRAM alert banner (#alert-slot).
// Defines window.Panels.update(state). Plain browser JS, no libraries.
// Rules: never throw (any field may be null/missing), never put state data
// into innerHTML - textContent only. Update in place, no page reload.
(function () {
  "use strict";

  var STATUS_TYPES = ["working", "idle", "done", "failed"];
  var EVENT_TYPES = ["task_started", "task_done", "task_failed",
                     "test_passed", "test_failed", "note"];

  function byId(id) { return document.getElementById(id); }

  var workersPanel = byId("workers-panel");
  var eventsPanel = byId("events-panel");
  var alertSlot = byId("alert-slot");

  // ---- one-time skeleton -------------------------------------------------
  var workersGrid = null;   // container for worker cards
  var eventList = null;     // ul[data-testid=event-feed]
  var alertBanner = null;   // div[data-testid=alert-banner]
  var cardById = {};        // id -> card element (kept so updates are in place)

  function makeHeading(text) {
    var h = document.createElement("h2");
    h.className = "panel-title";
    h.textContent = text;
    return h;
  }

  function buildSkeleton() {
    if (workersPanel && !workersGrid) {
      workersPanel.appendChild(makeHeading("Workers"));
      workersGrid = document.createElement("div");
      workersGrid.className = "workers-grid";
      workersPanel.appendChild(workersGrid);
    }
    if (eventsPanel && !eventList) {
      eventsPanel.appendChild(makeHeading("Events"));
      eventList = document.createElement("ul");
      eventList.setAttribute("data-testid", "event-feed");
      eventList.className = "event-feed";
      eventsPanel.appendChild(eventList);
    }
    if (alertSlot && !alertBanner) {
      alertBanner = document.createElement("div");
      alertBanner.setAttribute("data-testid", "alert-banner");
      alertBanner.className = "alert-banner";
      alertBanner.style.display = "none";
      alertSlot.appendChild(alertBanner);
    }
  }

  // ---- helpers -----------------------------------------------------------
  function textContent(el, s) {
    if (el) { el.textContent = s; }
  }

  function fmtTok(tokS) {
    if (typeof tokS !== "number" || !isFinite(tokS)) { return "-"; }
    return tokS.toFixed(1) + " tok/s";
  }

  function fmtClock(ts) {
    if (typeof ts !== "number" || !isFinite(ts)) { return "--:--:--"; }
    var d = new Date(ts * 1000);
    if (isNaN(d.getTime())) { return "--:--:--"; }
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds());
  }

  function fmtTokensOut(n) {
    if (typeof n !== "number" || !isFinite(n)) { return null; }
    return String(n);
  }

  // ---- worker cards ------------------------------------------------------
  function getCard(w) {
    var id = String(w.id == null ? "" : w.id);
    var card = cardById[id];
    if (!card) {
      card = document.createElement("div");
      card.className = "worker-card";
      card.setAttribute("data-testid", "worker-card-" + id);

      var idEl = document.createElement("div");
      idEl.className = "worker-id";
      idEl.textContent = id;
      card.appendChild(idEl);

      var statusEl = document.createElement("span");
      statusEl.className = "worker-status";
      statusEl.setAttribute("data-testid", "worker-status-" + id);
      card.appendChild(statusEl);

      var tokEl = document.createElement("span");
      tokEl.className = "worker-tok";
      tokEl.setAttribute("data-testid", "worker-tok-" + id);
      card.appendChild(tokEl);

      var taskEl = document.createElement("div");
      taskEl.className = "worker-task";
      card.appendChild(taskEl);

      var tokensEl = document.createElement("div");
      tokensEl.className = "worker-tokens";
      card.appendChild(tokensEl);

      card._statusEl = statusEl;
      card._tokEl = tokEl;
      card._taskEl = taskEl;
      card._tokensEl = tokensEl;
      cardById[id] = card;
    }
    return card;
  }

  function updateWorkers(workers) {
    if (!workersGrid) { return; }
    var list = Array.isArray(workers) ? workers : [];
    var seen = {};
    var i, w;
    for (i = 0; i < list.length; i++) {
      w = list[i] || {};
      var id = String(w.id == null ? "" : w.id);
      if (id === "") { continue; }
      seen[id] = true;
      var card = getCard(w);

      var status = (typeof w.status === "string") ? w.status : "";
      var statusEl = card._statusEl;
      textContent(statusEl, status);
      var cls = "worker-status";
      if (STATUS_TYPES.indexOf(status) !== -1) { cls += " status-" + status; }
      statusEl.className = cls;

      textContent(card._tokEl, fmtTok(w.tok_s));

      var task = (typeof w.task === "string" && w.task !== "") ? w.task : "-";
      textContent(card._taskEl, task);

      var tokensOut = fmtTokensOut(w.tokens_out);
      textContent(card._tokensEl, tokensOut === null ? "" : tokensOut + " tokens out");

      workersGrid.appendChild(card); // appendChild keeps the given order
    }
    // remove cards for workers that are no longer in the state
    for (var cid in cardById) {
      if (Object.prototype.hasOwnProperty.call(cardById, cid) && !seen[cid]) {
        if (cardById[cid].parentNode) { cardById[cid].parentNode.removeChild(cardById[cid]); }
        delete cardById[cid];
      }
    }
  }

  // ---- event feed --------------------------------------------------------
  function makeEventLi(ev) {
    ev = ev || {};
    var li = document.createElement("li");
    li.className = "event-item";

    var timeEl = document.createElement("span");
    timeEl.className = "event-time";
    timeEl.textContent = fmtClock(ev.ts);
    li.appendChild(timeEl);

    var workerEl = document.createElement("span");
    workerEl.className = "event-worker";
    workerEl.textContent = (typeof ev.worker === "string") ? ev.worker : "?";
    li.appendChild(workerEl);

    var type = (typeof ev.type === "string") ? ev.type : "";
    var typeEl = document.createElement("span");
    var tcls = "event-type";
    if (EVENT_TYPES.indexOf(type) !== -1) { tcls += " type-" + type; }
    typeEl.className = tcls;
    typeEl.textContent = type === "" ? "?" : type;
    li.appendChild(typeEl);

    var msgEl = document.createElement("span");
    msgEl.className = "event-msg";
    msgEl.textContent = (typeof ev.msg === "string") ? ev.msg : "";
    li.appendChild(msgEl);

    return li;
  }

  function updateEvents(events) {
    if (!eventList) { return; }
    var list = Array.isArray(events) ? events : [];
    if (list.length > 50) { list = list.slice(0, 50); }
    // rebuild: the <li> count must always equal state.events.length
    while (eventList.firstChild) { eventList.removeChild(eventList.firstChild); }
    var frag = document.createDocumentFragment();
    for (var i = 0; i < list.length; i++) {
      frag.appendChild(makeEventLi(list[i]));
    }
    eventList.appendChild(frag);
  }

  // ---- alert banner ------------------------------------------------------
  function updateAlert(gpu) {
    if (!alertBanner) { return; }
    var used = (gpu && typeof gpu.vram_used_mb === "number") ? gpu.vram_used_mb : null;
    var total = (gpu && typeof gpu.vram_total_mb === "number") ? gpu.vram_total_mb : null;
    var show = false;
    if (used !== null && total !== null && total > 0 && (used / total) > 0.95) {
      show = true;
    }
    if (show) {
      alertBanner.textContent = "VRAM above 95%: " + used + " / " + total + " MB";
      alertBanner.style.display = "";
    } else {
      alertBanner.textContent = "";
      alertBanner.style.display = "none";
    }
  }

  // ---- public API --------------------------------------------------------
  function update(state) {
    try {
      state = state || {};
      buildSkeleton();
      updateWorkers(state.workers);
      updateEvents(state.events);
      updateAlert(state.gpu);
    } catch (e) {
      // never throw: a malformed state must not break the page
      if (window.console && console.warn) { console.warn("Panels.update failed", e); }
    }
  }

  window.Panels = { update: update };
})();