// Given in the kit - do not edit.
// Wires the worker-built modules together and runs the animation loop.
// URL options: ?seed=7&cars=40&cycle=20&speed=1
import { createSim } from './sim/core.js';
import { draw } from './render/draw.js';
import { mountHud, updateHud } from './ui/hud.js';
import { mountControls } from './ui/controls.js';

const q = new URLSearchParams(location.search);
const sim = createSim({
  seed: +(q.get('seed') || 7),
  cars: +(q.get('cars') || 40),
  cycle: +(q.get('cycle') || 20),
});
let speed = +(q.get('speed') || 1);
let paused = false;
const app = {
  sim,
  setSpeed(n) { speed = n; },
  getSpeed() { return speed; },
  togglePause() { paused = !paused; return paused; },
};
window.__sim = sim;
window.__app = app;

const canvas = document.getElementById('city');
const ctx = canvas.getContext('2d');
mountHud(document.getElementById('hud'));
mountControls(document.getElementById('controls'), app);

function resize() {
  const r = canvas.getBoundingClientRect();
  canvas.width = Math.round(r.width * devicePixelRatio);
  canvas.height = Math.round(r.height * devicePixelRatio);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    let left = real * speed;
    while (left > 1e-9) { const dt = Math.min(0.1, left); sim.step(dt); left -= dt; }
  }
  const state = sim.getState();
  draw(ctx, sim.map, state, { width: canvas.width, height: canvas.height });
  updateHud(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
