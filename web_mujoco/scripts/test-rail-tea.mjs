import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import loadMujoco from '@mujoco/mujoco';
import { parseIncludesAndMeshes } from '../src/model-source.js';
import { createRailSimulation, RAIL_PHASE_COUNT } from '../src/rail-simulation.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../rebotarm_mujoco_rs/models');
const xmlName = 'rs_rail_tea_scene.xml';
const xml = await readFile(path.join(root, xmlName), 'utf8');
const mujoco = await loadMujoco();
const vfs = new mujoco.MjVFS(); vfs.addBuffer(xmlName, new TextEncoder().encode(xml));
for (const file of parseIncludesAndMeshes(xml)) vfs.addBuffer(file, await readFile(path.join(root, file)));
const model = mujoco.MjModel.from_xml_path(xmlName, vfs), data = new mujoco.MjData(model);
const sim = createRailSimulation(mujoco, model, data);
assert(sim.setTarget(0, .1)); sim.step(200); assert(sim.state().rail > .04, 'Manual slide must move');
sim.reset(); sim.step(500); const initial = sim.state().pot;
assert(sim.start()); assert(!sim.start()); sim.step(2000); sim.togglePause(); const paused = sim.state(); sim.step(1000); assert.equal(sim.state().time, paused.time); sim.togglePause();
let sawFlow = false, maxLift = 0, maxTilt = 0, sawBilateral = false;
const unexpected = new Set();
for (let i = 0; i < 30000 && sim.state().running; i += 25) {
  sim.step(25); const state = sim.state(); maxLift = Math.max(maxLift, state.pot[2] - initial[2]); maxTilt = Math.max(maxTilt, state.potTilt); sawBilateral ||= state.verifiedContact;
  if (state.attached && state.phase >= 3 && state.phase <= 10) {
    const contacts = data.contact;
    try { for (let j = 0; j < Math.min(data.ncon, contacts.size()); j++) { const c = contacts.get(j); try {
      const a = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_GEOM.value, c.geom1) || '';
      const b = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_GEOM.value, c.geom2) || '';
      if (c.dist < -.001 && ((a.startsWith('tea_cup_') || b.startsWith('tea_cup_')) || (a === 'walnut_tabletop' || b === 'walnut_tabletop'))) unexpected.add([state.phase,a,b,c.dist.toFixed(4)].join(':'));
    } finally { c.delete(); } } } finally { contacts.delete(); }
  }
  if (state.flowing) { sawFlow = true; assert(Math.hypot(state.spout[0]-state.cupTarget[0], state.spout[1]-state.cupTarget[1]) < .018); assert(state.spout[2] > state.cupTarget[2]+.025); }
}
const end = sim.state();
assert.equal(end.phase, RAIL_PHASE_COUNT, end.status); assert.match(end.status, /倒茶完成/); assert(sawBilateral, 'Both fingers must contact the handle before assistance');
assert(sawFlow && end.cupFill > .99, 'Water must flow into the cup'); assert(maxLift > .045); assert(maxTilt > .48);
assert.equal(unexpected.size, 0, `Unexpected cup/table penetration during transport: ${[...unexpected].join(', ')}`);
assert.equal(end.attached, false); assert(Math.hypot(end.pot[0] - initial[0], end.pot[1] - initial[1]) < .035, 'Pot must return to its original area');
assert(Math.abs(end.pot[2] - initial[2]) < .012 && end.potTilt < .12, 'Pot must be upright and supported on the table');
assert(Array.from(data.qpos).every(Number.isFinite)); sim.reset(); assert.equal(sim.state().cupFill, 0); assert.equal(sim.state().phase, -1);
console.log(`Rail tea: bilateral grasp, aligned pour, lift ${(maxLift*1000).toFixed(0)} mm, tilt ${(maxTilt*180/Math.PI).toFixed(0)}°, return, pause and reset passed`);
sim.dispose(); data.delete(); model.delete(); vfs.delete();
