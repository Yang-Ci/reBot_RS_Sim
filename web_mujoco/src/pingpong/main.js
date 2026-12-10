import './style.css';
import { onLangChange, t } from '../i18n.js';
import { MODEL_VARIANTS, switchModelVariant } from '../model-variants.js';

const variant = MODEL_VARIANTS[new URLSearchParams(location.search).get('variant')];
const { labelKey, embedUrl } = variant;
document.documentElement.dataset.modelVariant = variant.id;
document.body.innerHTML = `<main class="pingpong-page">
  <nav class="pingpong-nav">
    <a href="?variant=arm" class="pingpong-brand">reBot</a>
    <select id="pingpong-variant"></select>
    <button type="button" id="pingpong-reset"></button>
    <a id="pingpong-original" target="_blank" rel="noopener noreferrer"></a>
  </nav>
  <iframe class="pingpong-sandbox" allowfullscreen></iframe>
</main>`;

const select = document.getElementById('pingpong-variant');
const reset = document.getElementById('pingpong-reset');
const original = document.getElementById('pingpong-original');
const frame = document.querySelector('.pingpong-sandbox');

function translate() {
  frame.title = t(labelKey);
  document.title = `reBot · ${frame.title}`;
  select.setAttribute('aria-label', t('variant.aria'));
  select.replaceChildren(...Object.values(MODEL_VARIANTS).map(
    ({ labelKey, id }) => new Option(t(labelKey), id, false, id === variant.id)
  ));
  reset.textContent = t('btn.reset');
  original.textContent = t('pingpong.openOriginal');
}
translate();
onLangChange(translate);
select.addEventListener('change', () => switchModelVariant(select.value));
reset.addEventListener('click', () => { frame.src = embedUrl; });
original.href = embedUrl;
frame.src = embedUrl;
