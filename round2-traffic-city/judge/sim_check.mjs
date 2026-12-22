// Simulation checks for Traffic City (run by judge/score.py). Workers never edit this file.
// Prints one JSON line per check: {"name":..., "ok":true|false, "detail":...}
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = (name, ok, detail = '') => console.log(JSON.stringify({ name, ok: !!ok, detail: String(detail).slice(0, 300) }));

let map_mod, lights_mod, core_mod;
try { map_mod = await import(path.join(ROOT, 'sim/map.js')); } catch (e) { out('map.js loads', false, e.message); }
try { lights_mod = await import(path.join(ROOT, 'sim/lights.js')); } catch (e) { out('lights.js loads', false, e.message); }
try { core_mod = await import(path.join(ROOT, 'sim/core.js')); } catch (e) { out('core.js loads', false, e.message); }

// ---------- static rules for sim/ ----------
{
  let bad = [];
  for (const f of readdirSync(path.join(ROOT, 'sim'))) {
    if (!f.endsWith('.js') || f === 'rng.js') continue;
    const src = readFileSync(path.join(ROOT, 'sim', f), 'utf8');
    for (const w of ['Math.random', 'Date.now', 'new Date', 'performance.now', 'window.', 'document.', 'requestAnimationFrame'])
      if (src.includes(w)) bad.push(`${f}: ${w}`);
  }
  out('sim/ has no randomness, clock or browser APIs', bad.length === 0, bad.join(', '));
}

// ---------- map ----------
if (map_mod) {
  try {
    const m = map_mod.createMap({ cols: 6, rows: 6, block: 60 });
    const okNodes = m.nodes.length === 36 && m.nodes.every(n => n.x === (n.id % 6) * 60 && n.y === Math.floor(n.id / 6) * 60);
    out('map: 36 nodes at grid positions', okNodes);
    const key = new Set(m.edges.map(e => `${e.from}-${e.to}`));
    const okEdges = m.edges.length === 120 && m.edges.every(e => {
      const a = m.nodes[e.from], b = m.nodes[e.to];
      return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 60 && e.len === 60 && key.has(`${e.to}-${e.from}`);
    });
    out('map: 120 directed edges between neighbours', okEdges, `edges=${m.edges.length}`);
    let okRoute = true, why = '';
    for (const [a, b] of [[0, 35], [5, 30], [14, 14 + 1], [20, 3], [35, 0]]) {
      const r = map_mod.route(m, a, b);
      const na = m.nodes[a], nb = m.nodes[b];
      const manh = (Math.abs(na.x - nb.x) + Math.abs(na.y - nb.y)) / 60;
      const valid = Array.isArray(r) && r[0] === a && r[r.length - 1] === b && r.length - 1 === manh &&
        r.every((v, i) => i === 0 || key.has(`${r[i - 1]}-${v}`));
      if (!valid) { okRoute = false; why = `route ${a}->${b} = ${JSON.stringify(r)}`; }
    }
    out('map: route() gives shortest valid paths', okRoute, why);
  } catch (e) { out('map: createMap/route run', false, e.stack); }
}

// ---------- lights ----------
if (lights_mod) {
  try {
    const { lightPhase, ALL_RED } = lights_mod;
    out('lights: ALL_RED is 3', ALL_RED === 3);
    let both = 0, mism = 0, first = '';
    for (const cyc of [20, 37]) for (let n = 0; n < 36; n++) for (let t = 0; t < 200; t += 0.25) {
      const p = lightPhase(n, t, cyc);
      if (p.h && p.v) both++;
      const half = cyc / 2, local = (t + (n * 7) % cyc) % cyc;
      const eh = local < half - 3, ev = local >= half && local < cyc - 3;
      if (!!p.h !== eh || !!p.v !== ev) { mism++; if (!first) first = `node ${n} t=${t} cycle=${cyc} got ${JSON.stringify(p)}`; }
    }
    out('lights: never green both ways', both === 0, `${both} times`);
    out('lights: phases follow the contract timing', mism === 0, first);
  } catch (e) { out('lights: lightPhase runs', false, e.stack); }
}

// ---------- full simulation runs ----------
function nearRoadDist(x, y, cols, rows, block) {
  const maxX = (cols - 1) * block, maxY = (rows - 1) * block;
  const cx = Math.min(Math.max(Math.round(x / block), 0), cols - 1) * block;
  const cy = Math.min(Math.max(Math.round(y / block), 0), rows - 1) * block;
  const dv = (y >= -4 && y <= maxY + 4) ? Math.abs(x - cx) : Infinity;   // to a vertical street
  const dh = (x >= -4 && x <= maxX + 4) ? Math.abs(y - cy) : Infinity;   // to a horizontal street
  return Math.min(dv, dh);
}

function runSim(cfg, extraCars = 0, limit = 1500) {
  const r = { crashes: 0, red: 0, speed: 0, offroad: 0, jump: 0, statsBad: 0, lightsBad: 0, first: {}, allDone: false, steps: 0, ms: 0, final: null, n: 0 };
  const note = (k, msg) => { r[k]++; if (!r.first[k]) r.first[k] = msg; };
  let simMs = 0;
  const sim = core_mod.createSim(cfg);
  if (extraCars) sim.addCars(extraCars);
  const cycle = cfg.cycle;
  const prev = new Map();
  const lastAxis = new Map();
  const nodes = sim.map.nodes;
  for (let i = 0; i < limit * 10; i++) {
    const ts = performance.now(); sim.step(0.1); simMs += performance.now() - ts; r.steps++;
    const s = sim.getState();
    const act = s.cars.filter(c => c.state === 'driving' || c.state === 'waiting');
    // crashes
    for (let a = 0; a < act.length; a++) for (let b = a + 1; b < act.length; b++) {
      const d = Math.hypot(act[a].x - act[b].x, act[a].y - act[b].y);
      if (d < 4.0) note('crashes', `t=${s.t.toFixed(1)} cars ${act[a].id},${act[b].id} ${d.toFixed(2)} m apart`);
    }
    for (const c of act) {
      if (c.speed > 13.95) note('speed', `car ${c.id} speed ${c.speed}`);
      if (nearRoadDist(c.x, c.y, cfg.cols, cfg.rows, cfg.block) > 6.0) note('offroad', `car ${c.id} at ${c.x.toFixed(1)},${c.y.toFixed(1)}`);
      const p = prev.get(c.id);
      if (p) {
        if (Math.hypot(c.x - p.x, c.y - p.y) > 13.95 * 0.1 + 0.05) note('jump', `car ${c.id} moved ${Math.hypot(c.x - p.x, c.y - p.y).toFixed(2)} m in 0.1 s`);
        // red light: entering a crossing box
        let best = null, bd = Infinity;
        for (const n of nodes) { const d = Math.hypot(c.x - n.x, c.y - n.y); if (d < bd) { bd = d; best = n; } }
        const pd = Math.hypot(p.x - best.x, p.y - best.y);
        if (bd <= 6 && pd > 6) {
          const axis = lastAxis.get(c.id) || (Math.abs(Math.cos(p.heading)) >= Math.abs(Math.sin(p.heading)) ? 'h' : 'v');   // direction while approaching
          const ph = lights_mod.lightPhase(best.id, s.t, s.cycle ?? cycle);
          const php = lights_mod.lightPhase(best.id, s.t - 0.1, s.cycle ?? cycle);
          if (!ph[axis] && !php[axis]) note('red', `car ${c.id} entered crossing ${best.id} on red (${axis}) at t=${s.t.toFixed(1)}`);
        }
      }
    }
    prev.clear();
    for (const c of act) {
      prev.set(c.id, c);
      // remember the last clearly straight direction (before any turn started)
      const cs = Math.abs(Math.cos(c.heading)), sn = Math.abs(Math.sin(c.heading));
      let inside = false;
      for (const n of nodes) if (Math.hypot(c.x - n.x, c.y - n.y) <= 6) { inside = true; break; }
      if (!inside && Math.max(cs, sn) > 0.95) lastAxis.set(c.id, cs >= sn ? 'h' : 'v');
    }
    if (i % 100 === 0) {
      const done = s.cars.filter(c => c.state === 'done');
      const waiting = s.cars.filter(c => c.state === 'waiting').length;
      const avg = done.length ? done.reduce((a, c) => a + (c.arrive - c.depart), 0) / done.length : 0;
      const jam = act.length ? 100 * waiting / act.length : 0;
      const st = s.stats || {};
      if (st.active !== act.length || st.done !== done.length || Math.abs((st.avg_trip_s ?? -1) - avg) > 0.11 || Math.abs((st.jam_pct ?? -1) - jam) > 0.11)
        note('statsBad', `t=${s.t.toFixed(1)} stats ${JSON.stringify(st)} expected active=${act.length} done=${done.length} avg=${avg.toFixed(2)} jam=${jam.toFixed(2)}`);
      const ls = s.lights || [];
      const lok = ls.length === nodes.length && ls.every(l => { const ph = lights_mod.lightPhase(l.node, s.t, s.cycle ?? cycle); return !!l.h === ph.h && !!l.v === ph.v; });
      if (!lok) note('lightsBad', `t=${s.t.toFixed(1)} lights in state do not match lightPhase`);
    }
    r.n = s.cars.length;
    if (s.cars.length && s.cars.every(c => c.state === 'done')) { r.allDone = true; r.final = JSON.stringify(s); break; }
    r.final = JSON.stringify(s);
  }
  r.ms = simMs;
  return r;
}

if (core_mod && lights_mod) {
  const base = { cols: 6, rows: 6, block: 60, cars: 40, cycle: 20 };
  const runs = [];
  for (const seed of [1, 2, 3]) {
    try {
      const r = runSim({ ...base, seed });
      runs.push(r);
      out(`seed ${seed}: every car arrives within 1500 s`, r.allDone && r.n === 40, `cars=${r.n} allDone=${r.allDone}`);
      out(`seed ${seed}: no crashes`, r.crashes === 0, `${r.crashes} - ${r.first.crashes || ''}`);
      out(`seed ${seed}: no red lights run`, r.red === 0, `${r.red} - ${r.first.red || ''}`);
      out(`seed ${seed}: speed limit kept`, r.speed === 0, r.first.speed || '');
      out(`seed ${seed}: cars stay on streets`, r.offroad === 0, `${r.offroad} - ${r.first.offroad || ''}`);
      out(`seed ${seed}: no teleporting`, r.jump === 0, `${r.jump} - ${r.first.jump || ''}`);
      out(`seed ${seed}: stats match the cars`, r.statsBad === 0, r.first.statsBad || '');
      out(`seed ${seed}: lights in state match lightPhase`, r.lightsBad === 0, r.first.lightsBad || '');
    } catch (e) { out(`seed ${seed}: simulation runs`, false, e.stack); }
  }
  try {
    const again = runSim({ ...base, seed: 1 });
    out('repeatable: seed 1 twice gives the same result', runs[0] && again.final === runs[0].final);
  } catch (e) { out('repeatable run', false, e.stack); }
  try {
    const r = runSim({ ...base, seed: 4 }, 50, 1800);
    out('addCars(50): 90 cars all arrive within 1800 s, no crashes', r.n === 90 && r.allDone && r.crashes === 0 && r.red === 0,
      `cars=${r.n} done=${r.allDone} crashes=${r.crashes} red=${r.red}`);
  } catch (e) { out('addCars run', false, e.stack); }
  try {
    const r = runSim({ ...base, seed: 5, cars: 200 }, 0, 120);
    const msPerStep = r.ms / r.steps;
    out('performance: 200 cars step in under 5 ms', msPerStep < 5, `${msPerStep.toFixed(2)} ms per step`);
  } catch (e) { out('performance run', false, e.stack); }
}
