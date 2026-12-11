// Controls shared with the product page's cross-origin experience window.
const productOrigin = 'https://279070161-sketch.github.io';
function announceScene() {
  window.parent.postMessage({
    type: 'rebot:scene',
    mobile: document.documentElement.classList.contains('demo-mobile'),
    variant: document.documentElement.dataset.modelVariant
  }, productOrigin);
}
window.addEventListener('message', async event => {
  if (event.origin !== productOrigin || event.source !== window.parent) return;
  if (event.data?.type === 'rebot:query') announceScene();
  if (event.data?.type === 'rebot:reset') {
    const button = document.querySelector('.mobile-controls [data-action="reset"]') ||
      document.querySelector('#pingpong-reset, #dual-reset, #rail-reset, #reset');
    if (button && !button.disabled) button.click();
    else window.location.reload();
  }
  if (event.data?.type === 'CHANGE_LANG') {
    const { setLang } = await import('./i18n.js');
    setLang(event.data.lang);
  }
});
announceScene();
