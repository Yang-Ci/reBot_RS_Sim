const variant = new URLSearchParams(window.location.search).get('variant');
const phone = window.matchMedia('(max-width: 600px), (pointer: coarse) and (max-width: 1024px)');
const loadEmbeddedScene = () => import('./pingpong/main.js');
const sceneLoaders = new Map([
  ['pingpong', phone.matches ? () => import('./pingpong/mobile.js') : loadEmbeddedScene],
  ['stack', phone.matches ? () => import('./classic-mobile.js') : loadEmbeddedScene],
  ['rail-tea', () => import('./rail-main.js')],
  ['dual', () => import('./dual-main.js')]
]);
document.documentElement.classList.toggle('demo-mobile', phone.matches && sceneLoaders.has(variant));
if (window.parent !== window && sceneLoaders.has(variant)) {
  phone.addEventListener('change', () => window.location.reload());
}
const loadScene = sceneLoaders.get(variant) ?? (() => import('./main.js'));
void loadScene().then(() => {
  if (window.parent !== window) void import('./product-embed.js');
});
