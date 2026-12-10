const sceneLoaders = new Map([
  ['pingpong', () => import('./pingpong/main.js')],
  ['dual', () => import('./dual-main.js')]
]);
const variant = new URLSearchParams(window.location.search).get('variant');
const loadScene = sceneLoaders.get(variant) ?? (() => import('./main.js'));
void loadScene().then(() => {
  if (window.parent !== window) void import('./product-embed.js');
});
