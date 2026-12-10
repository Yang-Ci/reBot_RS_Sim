import './mobile-controls.css';
import { onLangChange, t } from './i18n.js';
import { MODEL_VARIANTS, switchModelVariant } from './model-variants.js';

export function createMobileControls({ start, pause, reset }) {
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

  let select;
  if (window === window.parent) {
    select = document.createElement('select');
    select.className = 'mobile-scene-picker';
    select.onchange = () => switchModelVariant(select.value);
    document.body.prepend(select);
  }
  function translate() {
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
    bar.dataset.state = state;
    startButton.disabled = state !== 'idle' && state !== 'paused';
    pauseButton.disabled = state !== 'running';
    resetButton.disabled = state === 'loading';
  }
  setState('loading');
  return { setState };
}
