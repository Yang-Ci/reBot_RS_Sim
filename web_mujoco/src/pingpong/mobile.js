import { loadMujocoModule } from '../load-model.js';
import { createSimulationClock } from '../simulation-clock.js';
import { createMobileControls } from '../mobile-controls.js';
import { MODEL_VARIANTS } from '../model-variants.js';
import { t } from '../i18n.js';
import { loadDemo } from './upstream/assets.js';
import { createSimulation } from './upstream/simulation.js';
import { createView } from './upstream/view.js';

document.documentElement.dataset.modelVariant = 'pingpong';
document.body.innerHTML = '<main class="mobile-stage"><div id="bounce-view"></div><p class="mobile-load-status" role="status"></p></main>';
const status = document.querySelector('.mobile-load-status');
status.textContent = t('loading.title');
let simulation, view, clock;
let playing = false;

function start() {
  if (!simulation) return;
  if (!simulation.ball.visible) simulation.release();
  playing = true;
  clock.reset();
  controls.setState('running');
}
const controls = createMobileControls({
  metrics: [['hits', ''], ['apex', 'cm'], ['best', 'cm'], ['seconds', 's']],
  start,
  pause() { playing = false; clock.reset(); controls.setState('paused'); },
  reset() {
    playing = false;
    simulation.reset();
    controls.setState('idle');
    updateReadings();
    clock.reset();
    view.render();
  }
});

function updateReadings() {
  const { hits, apex, bestApex, seconds } = simulation.state;
  const cm = height => height == null ? null : Math.round(height * 100);
  controls.updateReadings({ hits, apex: cm(apex), best: cm(bestApex), seconds: seconds.toFixed(1) });
}

async function readAsset(name, compressed) {
  const url = new URL('demo/' + name, MODEL_VARIANTS.pingpong.embedUrl);
  const response = await fetch(url);
  if (!response.ok) throw new Error(name + ' (HTTP ' + response.status + ')');
  if (!compressed) return response.arrayBuffer();
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function boot() {
  const mujoco = await loadMujocoModule();
  const { model, weights, config } = await loadDemo(mujoco, readAsset);
  simulation = createSimulation(mujoco, model, config, weights);
  view = createView(document.querySelector('#bounce-view'), model, simulation, config);
  clock = createSimulationClock(config.servoDt, { maxFrameSeconds: .08 });
  status.hidden = true;
  start();
  let lastReading = -Infinity;
  function draw(now) {
    const steps = clock.steps(now, { paused: !playing || document.hidden });
    for (let i = 0; i < steps; i++) simulation.step();
    if (playing && simulation.state.phase === 'finished' && !simulation.ball.visible) {
      playing = false;
      controls.setState('idle');
    }
    if (steps && (now - lastReading >= 100 || !playing)) {
      updateReadings();
      lastReading = now;
    }
    if (view.stepCamera() || steps) view.render();
    requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => clock.reset());
  requestAnimationFrame(draw);
}
boot().catch(error => {
  status.textContent = t('status.fail', { error: error.message });
  controls.setState('error');
});
