import './style.css';
import { t } from '../i18n.js';
import { MODEL_VARIANTS, switchModelVariant } from '../model-variants.js';

const { labelKey, embedUrl } = MODEL_VARIANTS.pingpong;
const title = t(labelKey);
document.title = `reBot · ${title}`;
document.documentElement.dataset.modelVariant = 'pingpong';
document.body.innerHTML = `<main class="pingpong-page">
  <nav class="pingpong-nav">
    <a href="?variant=arm" class="pingpong-brand">reBot</a>
    <select id="pingpong-variant"></select>
    <a id="pingpong-original" target="_blank" rel="noopener noreferrer"></a>
  </nav>
  <iframe class="pingpong-sandbox" allowfullscreen></iframe>
</main>`;

const select = document.getElementById('pingpong-variant');
select.setAttribute('aria-label', t('variant.aria'));
for (const { id, labelKey } of Object.values(MODEL_VARIANTS)) {
  select.add(new Option(t(labelKey), id));
}
select.value = 'pingpong';
select.addEventListener('change', () => switchModelVariant(select.value));

const original = document.getElementById('pingpong-original');
original.href = embedUrl;
original.textContent = t('pingpong.openOriginal');
const frame = document.querySelector('.pingpong-sandbox');
frame.title = title;
frame.src = embedUrl;
