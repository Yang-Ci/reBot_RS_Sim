import './dual-style.css';
import { createMobileControls } from './mobile-controls.js';
import './rail-style.css';
import { loadMujocoModule, loadRsScene } from './load-model.js';
import { createSceneView } from './scene-view.js';
import { MODEL_VARIANTS, switchModelVariant } from './model-variants.js';
import { createSimulationClock } from './simulation-clock.js';
import { createRailSimulation, RAIL_PHASE_COUNT } from './rail-simulation.js';

document.documentElement.dataset.modelVariant = 'rail-tea';
document.documentElement.lang = 'zh-CN';
document.title = 'reBot · 滑轨茶桌';
document.body.className = 'dual-page rail-page';
document.body.innerHTML = `<main class="dual-app">
  <div id="dual-viewport" aria-label="滑轨茶桌仿真，拖动旋转，滚轮缩放"></div>
  <header class="dual-header"><a class="dual-brand" href="?variant=arm"><span class="dual-brand-symbol">r.</span> reBot <span class="dual-brand-divider">/</span> <span class="dual-brand-sub">Playground</span></a><span class="dual-live"><i></i> MuJoCo 仿真</span>
    <div class="dual-header-actions"><label class="dual-sr" for="rail-variant">产品配置</label><select id="rail-variant"><option value="pingpong">机械臂颠乒乓球</option><option value="dual">双臂 · 家居桌面</option><option value="rail-tea" selected>轨道倒茶</option><option value="stack">叠叠乐</option><option value="arm">标准机械臂</option><option value="agv">AGV 底盘款</option><option value="agv-campus">AGV · 园区街区</option></select><button id="rail-reset" disabled>↻ <span>复位</span></button></div>
  </header>
  <section class="dual-heading"><span class="dual-kicker">RXP45C / TEA TABLE</span><h1>滑轨茶桌</h1><p>B601-RS 抓壶与倒茶演示</p><div class="dual-scene-tags"><span>RXP45C 滑轨</span><span>胡桃木桌面</span><span>辅助夹持</span></div></section>
  <section class="rail-controls" aria-label="关节控制"><h2>手动控制</h2><p>拖动滑块调整位置目标</p><div id="rail-sliders"></div></section>
  <section class="dual-dock rail-dock" aria-label="抓壶倒茶"><div class="dual-task-header"><span class="dual-task-kicker">抓壶倒茶</span><span>预设摆放 · 辅助夹持</span></div><p class="rail-description">夹住长柄，抬壶并将前方壶嘴对准茶杯，倾斜倒茶后放回。水流和液面为可视化效果。</p><div class="dual-task-controls"><button id="rail-start" disabled>开始倒茶 ↗</button><button id="rail-pause" disabled>暂停</button></div><div class="dual-progress"><div id="dual-progress-fill"></div></div><p id="dual-status" role="status" aria-live="polite">正在准备场景…</p></section>
  <footer class="dual-footer"><span>拖动调整视角 · 滚轮缩放</span><span>SPACE 暂停 / R 复位</span></footer>
  <div class="dual-loading" id="rail-loading" role="status"><div class="dual-spinner"></div><strong>正在准备滑轨茶桌</strong><p id="rail-loading-text">加载 MuJoCo 与场景模型…</p></div>
</main>`;
const $ = id => document.getElementById(id);
const mobileControls = document.documentElement.classList.contains('demo-mobile') ? createMobileControls({
  metrics: [['tilt', '°'], ['fill', '%']],
  start() {
    if (simulation.state().paused) $('rail-pause').click();
    else {
      if ($('rail-start').disabled) reset();
      $('rail-start').click();
    }
  },
  pause() { if (!simulation.state().paused) $('rail-pause').click(); },
  reset
}) : null;
const controls = [
  ['滑轨', -.2, .2, .001, 'm'], ['J1', -2.8, 2.8, .01, 'rad'], ['J2', 0, 3.14, .01, 'rad'],
  ['J3', 0, 3.14, .01, 'rad'], ['J4', -1.57, 1.57, .01, 'rad'], ['J5', -1.57, 1.57, .01, 'rad'],
  ['J6', -3.14, 3.14, .01, 'rad'], ['夹爪', 0, .05, .001, 'm']
];
$('rail-sliders').innerHTML = controls.map(([name,min,max,step,unit], i) => `<label><span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" data-index="${i}" disabled aria-label="${name}"><output id="rail-value-${i}">0 ${unit}</output></label>`).join('');
let simulation, clock, view, lastUi = 0, frameId = 0;
$('rail-variant').addEventListener('change', event => switchModelVariant(event.target.value));
function renderState() {
  if (!simulation) return;
  const state = simulation.state();
  mobileControls?.setState(state.paused ? 'paused' : state.running ? 'running' : 'idle');
  mobileControls?.updateReadings({ tilt: Math.round(state.potTilt * 180 / Math.PI), fill: Math.round(state.cupFill * 100) });
  $('dual-status').textContent = state.paused ? `已暂停 · ${state.status}` : state.status;
  $('rail-start').disabled = state.running;
  $('rail-pause').disabled = !state.running;
  $('rail-pause').textContent = state.paused ? '继续' : '暂停';
  $('dual-progress-fill').style.width = `${state.phase < 0 ? 0 : Math.min(100, state.phase / RAIL_PHASE_COUNT * 100)}%`;
  document.querySelectorAll('#rail-sliders input').forEach(input => {
    const i = Number(input.dataset.index); input.disabled = state.running || state.attached;
    if (document.activeElement !== input) input.value = state.targets[i];
    $(`rail-value-${i}`).textContent = `${state.targets[i].toFixed(i === 0 || i === 7 ? 3 : 2)} ${controls[i][4]}`;
  });
}
function reset() { if (!simulation) return; simulation.reset(); clock.reset(); renderState(); }
$('rail-reset').addEventListener('click', reset);
$('rail-start').addEventListener('click', () => { simulation?.start(); clock?.reset(); renderState(); });
$('rail-pause').addEventListener('click', () => { simulation?.togglePause(); clock?.reset(); renderState(); });
$('rail-sliders').addEventListener('input', event => { const input = event.target; if (input.matches('input')) { simulation?.setTarget(Number(input.dataset.index), Number(input.value)); renderState(); } });
window.addEventListener('keydown', event => {
  if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(event.target.tagName) || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  if (event.code === 'KeyR') reset();
  if (event.code === 'Space' && simulation?.state().running) { event.preventDefault(); simulation.togglePause(); clock.reset(); renderState(); }
});
async function main() {
  const abort = new AbortController();
  const cancel = () => abort.abort(); window.addEventListener('pagehide', cancel, { once: true });
  const { mujoco, model, data, materialProps } = await loadRsScene(loadMujocoModule(), progress => {
    const vars = progress.vars || {};
    $('rail-loading-text').textContent = vars.total ? `下载模型 ${vars.done} / ${vars.total} · ${vars.mb} MB` : progress.key === 'status.compiling' ? '编译物理场景…' : '准备 MuJoCo 运行环境…';
  }, { sceneXml: MODEL_VARIANTS['rail-tea'].sceneXml, signal: abort.signal }).finally(() => window.removeEventListener('pagehide', cancel));
  view = createSceneView($('dual-viewport'), MODEL_VARIANTS['rail-tea'].view); view.build(mujoco, model, materialProps);
  simulation = createRailSimulation(mujoco, model, data); clock = createSimulationClock(model.opt.timestep);
  $('rail-loading').hidden = true; $('rail-reset').disabled = false; renderState();
  document.addEventListener('visibilitychange', () => clock.reset());
  function frame(now) {
    if (document.hidden) clock.reset();
    else { const steps = clock.steps(now, { paused: simulation.state().paused }); if (steps) simulation.step(steps); view.sync(data); view.setRailTeaState(simulation.state()); view.render(); if (now - lastUi > 150) { renderState(); lastUi = now; } }
    frameId = requestAnimationFrame(frame);
  }
  if (mobileControls) $('rail-start').click();
  frameId = requestAnimationFrame(frame);
  window.rebotRail = { state: () => simulation.state(), renderMetrics: () => view.getRenderMetrics() };
  window.addEventListener('pagehide', event => { if (event.persisted) return; cancelAnimationFrame(frameId); simulation.dispose(); view.dispose(); data.delete(); model.delete(); });
}
main().catch(error => { console.error(error); $('rail-loading').hidden = true; $('dual-status').textContent = `场景加载失败：${error.message}`; $('dual-status').classList.add('is-error');
  if (mobileControls) {
    $('rail-loading').hidden = false;
    $('rail-loading-text').textContent = $('dual-status').textContent;
    mobileControls.setState('error');
  } });
