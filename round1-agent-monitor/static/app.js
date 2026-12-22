// Given in the kit - do not edit.
// Polls /api/state every second and hands it to the two worker-built modules.
// Contract: charts.js defines window.Charts.update(state) and owns #gpu-panel and #chart-panel.
//           panels.js defines window.Panels.update(state) and owns #workers-panel, #events-panel, #alert-slot.
(function () {
  async function tick() {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      const state = await r.json();
      window.__lastState = state;
      if (window.Charts && window.Charts.update) window.Charts.update(state);
      if (window.Panels && window.Panels.update) window.Panels.update(state);
    } catch (e) {
      console.warn('state fetch failed', e);
    }
  }
  tick();
  setInterval(tick, 1000);
})();
