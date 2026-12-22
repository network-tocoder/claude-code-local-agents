// Controls panel (owner w3).
// mountControls(el, app) where app = { sim, setSpeed(n), getSpeed(), togglePause() }.

const SPEEDS = [1, 5, 10];

export function mountControls(el, app) {
  el.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'ctl-panel';

  function addButton(testId, text, extraClass, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctl-btn' + (extraClass ? ' ' + extraClass : '');
    b.setAttribute('data-testid', testId);
    b.textContent = text;
    b.addEventListener('click', onClick);
    panel.appendChild(b);
    return b;
  }

  // Traffic buttons.
  addButton('btn-add-cars', '+50 cars', '', () => app.sim.addCars(50));
  addButton('btn-rush', 'Rush hour (+150)', 'ctl-btn-rush', () => app.sim.addCars(150));

  // Light cycle slider.
  const row = document.createElement('div');
  row.className = 'ctl-slider-row';
  const label = document.createElement('label');
  label.className = 'ctl-slider-label';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '10';
  slider.max = '60';
  slider.step = '1';
  slider.value = '20';
  slider.setAttribute('data-testid', 'slider-cycle');
  slider.id = 'ctl-slider-cycle';
  label.htmlFor = slider.id;
  label.textContent = 'Light cycle: ' + slider.value + ' s';
  slider.addEventListener('input', () => {
    const v = Number(slider.value);
    app.sim.setCycle(v);
    label.textContent = 'Light cycle: ' + v + ' s';
  });
  row.appendChild(label);
  row.appendChild(slider);
  panel.appendChild(row);

  // Pause / play. togglePause() returns true when paused.
  const pauseBtn = addButton('btn-pause', 'Pause', '', () => {
    const paused = app.togglePause();
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
  });

  // Speed: cycles 1 -> 5 -> 10 -> 1 starting from the current speed.
  let speedBtn;
  const cur = app.getSpeed();
  speedBtn = addButton('btn-speed', 'Speed x' + (SPEEDS.includes(cur) ? cur : 1), '', () => {
    const idx = SPEEDS.indexOf(app.getSpeed());
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    app.setSpeed(next);
    speedBtn.textContent = 'Speed x' + next;
  });

  el.appendChild(panel);
}
