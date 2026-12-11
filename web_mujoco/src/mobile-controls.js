import './mobile-controls.css';
import { onLangChange, t } from './i18n.js';
import { MODEL_VARIANTS, switchModelVariant } from './model-variants.js';

export function createMobileControls({ start, pause, reset, metrics }) {
  const bar = document.createElement('div');
  bar.className = 'mobile-controls';
  bar.innerHTML = '<button type="button" data-action="start"></button><button type="button" data-action="pause"></button><button type="button" data-action="reset"></button>';
  const [startButton, pauseButton, resetButton] = bar.children;
  startButton.onclick = start;
  pauseButton.onclick = pause;
  resetButton.onclick = () => {
    if (bar.dataset.state === 'error') window.location.reload();
    else reset();
  };
  document.body.append(bar);

  const stage = document.querySelector('main');
  const status = document.createElement('p');
  status.className = 'demo-status';
  status.setAttribute('role', 'status');
  stage.before(status);
  const readings = document.createElement('dl');
  readings.className = 'demo-readings';
  const cells = metrics.map(([key, unit, format = String]) => {
    const cell = document.createElement('div');
    const label = document.createElement('dt');
    const value = document.createElement('dd');
    cell.append(label, value);
    readings.append(cell);
    return { key, unit, format, label, value };
  });
  bar.before(readings);
  let readingsSnapshot = {};
  function renderReadings() {
    cells.forEach(({key, unit, format, value}) => {
      const reading = readingsSnapshot[key];
      const text = reading == null ? '—' : format(reading) + (unit ? ' ' + unit : '');
      if (value.textContent !== text) value.textContent = text;
    });
  }
  function updateReadings(values) {
    if (bar.dataset.state === 'paused') return;
    readingsSnapshot = values;
    renderReadings();
  }
  let select;
  if (window === window.parent) {
    select = document.createElement('select');
    select.className = 'mobile-scene-picker';
    select.onchange = () => switchModelVariant(select.value);
    document.body.prepend(select);
  }
  function translate() {
    status.textContent = t('demo.' + (bar.dataset.state || 'loading'));
    cells.forEach(({key, label}) => { label.textContent = t('demo.' + key); });
    renderReadings();
    startButton.textContent = t('demo.start');
    pauseButton.textContent = t('demo.pause');
    resetButton.textContent = t('btn.reset');
    if (select) {
      select.setAttribute('aria-label', t('variant.aria'));
      select.replaceChildren(...Object.values(MODEL_VARIANTS).map(({id, labelKey}) =>
        new Option(t(labelKey), id, false, id === document.documentElement.dataset.modelVariant)));
    }
  }
  translate();
  onLangChange(translate);
  function setState(state) {
    if (bar.dataset.state === state) return;
    bar.dataset.state = state;
    status.dataset.state = state;
    status.textContent = t('demo.' + state);
    startButton.disabled = state !== 'idle' && state !== 'paused';
    pauseButton.disabled = state !== 'running';
    resetButton.disabled = state === 'loading';
  }
  setState('loading');
  return { setState, updateReadings };
}
