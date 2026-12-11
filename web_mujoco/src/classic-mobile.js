import { createMobileControls } from './mobile-controls.js';
import { MODEL_VARIANTS } from './model-variants.js';
import { t } from './i18n.js';

document.documentElement.dataset.modelVariant = 'stack';
document.body.innerHTML = '<main class="mobile-stage"><iframe></iframe><p class="mobile-load-status" role="status"></p></main>';
const frame = document.querySelector('.mobile-stage iframe');
const status = document.querySelector('.mobile-load-status');
const original = new URL(MODEL_VARIANTS.stack.embedUrl);
original.searchParams.set('view', 'demo');
frame.title = t('variant.stack');
function send(action) {
  frame.contentWindow.postMessage({ type: 'rebot:classic-control', action }, original.origin);
}
function load(autoplay) {
  status.hidden = false;
  status.textContent = t('loading.title');
  controls.setState('loading');
  controls.updateReadings({});
  original.searchParams.set('autoplay', autoplay ? '1' : '0');
  frame.src = original.href;
}
const controls = createMobileControls({
  metrics: [['placed', ''], ['targetBlock', '', t]],
  start() { send('start'); },
  pause() { send('pause'); },
  reset() { load(false); }
});
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || event.origin !== original.origin) return;
  const { type, state } = event.data || {};
  if (type !== 'rebot:classic-state' || !['idle', 'running', 'paused'].includes(state)) return;
  status.hidden = true;
  controls.setState(state);
  const { placed, target } = event.data;
  const count = Number.isInteger(placed) && placed >= 0 && placed <= 3 ? placed + ' / 3' : null;
  const block = ['blue', 'red', 'yellow'].includes(target) ? 'vision.' + target : null;
  controls.updateReadings({ placed: count, targetBlock: block });
});
load(true);
