import { Quaternion, Vector3 } from 'three';
import { createGraspContactSensor } from './grasp-contact-sensor.js';

// Preset poses apply only to the supplied pot and standard table layout.
const PRE = [.04, 2.08976, 1.56732, .61817, -.18704, .9957, 1.0655, .025];
const GRASP = [.04, 1.88761, 1.68439, .75852, -.33958, .53592, 1.01777, .025];
const CLOSED = [...GRASP.slice(0, 7), .002];
const LIFT = [.04, 1.88761, 1.548146, .920828, -.638133, .53592, 1.01777, .002];
const TRANSFER = [-.08, ...LIFT.slice(1)];
const TILT_20 = [-.08, 1.96825, 1.880288, 1.357546, -1.127433, .684944, 1.096046, .002];
const TILT_40 = [-.08, 2.019873, 2.265683, 1.759627, -1.546526, .789304, 1.208093, .002];
const phases = [
  { name: '下降对准壶柄', goal: GRASP, duration: 3.5 },
  { name: '双指夹住壶柄', goal: CLOSED, duration: 2 },
  { name: '抬起茶壶', goal: LIFT, duration: 3.5, attach: true },
  { name: '滑轨移向茶杯', goal: TRANSFER, duration: 3.5 },
  { name: '转动壶嘴对准茶杯', goal: TILT_20, duration: 4 },
  { name: '倾斜茶壶', goal: TILT_40, duration: 4 },
  { name: '稳定壶嘴', goal: TILT_40, duration: 1.5 },
  { name: '倒茶入杯', goal: TILT_40, duration: 3, pour: true },
  { name: '扶正茶壶', goal: TILT_20, duration: 4 },
  { name: '抬稳茶壶', goal: TRANSFER, duration: 4 },
  { name: '滑轨回到原位', goal: LIFT, duration: 3.5 },
  { name: '放回茶壶', goal: CLOSED, duration: 3.5 },
  { name: '松开壶柄', goal: GRASP, duration: 2, release: true }
];
export const RAIL_PHASE_COUNT = phases.length;

export function createRailSimulation(mujoco, model, data) {
  const id = (type, name) => { const result = mujoco.mj_name2id(model, type, name); if (result < 0) throw new Error(`Missing ${name}`); return result; };
  const jointType = mujoco.mjtObj.mjOBJ_JOINT.value, bodyType = mujoco.mjtObj.mjOBJ_BODY.value, siteType = mujoco.mjtObj.mjOBJ_SITE.value;
  const jointIds = ['rail_slide', ...Array.from({length: 7}, (_, i) => `joint${i + 1}`)].map(name => id(jointType, name));
  const qpos = jointIds.map(joint => model.jnt_qposadr[joint]);
  const fingerQpos = ['joint_left', 'joint_right'].map(name => model.jnt_qposadr[id(jointType, name)]);
  const hand = id(bodyType, 'gripper_end'), pot = id(bodyType, 'tea_pot');
  const sensor = createGraspContactSensor(mujoco, model, data, pot, ['gripper_left','gripper_right'].map(name => id(bodyType, name)));
  const spoutSite = id(siteType, 'tea_spout'), cupSite = id(siteType, 'tea_cup_target');
  const weld = id(mujoco.mjtObj.mjOBJ_EQUALITY.value, 'tea_grasp');
  const active = Array(model.neq).fill(1);
  const setWeld = enabled => { active[weld] = enabled ? 1 : 0; mujoco.mj_setState(model, data, active, mujoco.mjtState.mjSTATE_EQ_ACTIVE.value); };
  let running = false, paused = false, phase = -1, phaseStart = 0, from = [], status = '准备就绪', attached = false, cupFill = 0, flowing = false, verifiedContact = false;
  const position = body => new Vector3(...data.xpos.subarray(body * 3, body * 3 + 3));
  const quaternion = body => { const i = body * 4; return new Quaternion(data.xquat[i + 1], data.xquat[i + 2], data.xquat[i + 3], data.xquat[i]); };
  const site = index => new Vector3(...data.site_xpos.subarray(index * 3, index * 3 + 3));
  function reset() {
    mujoco.mj_resetData(model, data);
    qpos.forEach((address, i) => { data.qpos[address] = PRE[i]; });
    fingerQpos.forEach(address => { data.qpos[address] = PRE[7]; });
    data.ctrl.set(PRE); setWeld(false); mujoco.mj_forward(model, data);
    running = paused = attached = flowing = verifiedContact = false; cupFill = 0; phase = -1; status = '准备就绪';
  }
  function start() {
    if (running) return false;
    reset(); phase = 0; phaseStart = data.time; from = [...data.ctrl]; running = true; status = phases[0].name; return true;
  }
  function attach() {
    const handQ = quaternion(hand), offset = position(pot).sub(position(hand)).applyQuaternion(handQ.clone().invert());
    const handle = new Vector3(.11, 0, .082).applyQuaternion(quaternion(pot)).add(position(pot));
    const fingerCenter = new Vector3(-.015, 0, 0).applyQuaternion(handQ).add(position(hand));
    verifiedContact = sensor.sample().bilateral;
    if (handle.distanceTo(fingerCenter) > .035 || !verifiedContact) { running = false; status = '壶柄未夹稳，已停止。请复位后重试。'; return false; }
    const relative = handQ.invert().multiply(quaternion(pot)).normalize();
    model.eq_data.set([...offset.toArray(), relative.w, relative.x, relative.y, relative.z], weld * 11 + 3);
    setWeld(true); attached = true; return true;
  }
  function aligned() {
    const lip = site(spoutSite), cup = site(cupSite);
    const tilt = Math.acos(Math.max(-1, Math.min(1, data.xmat[pot * 9 + 8])));
    return Math.hypot(lip.x - cup.x, lip.y - cup.y) < .018 && lip.z > cup.z + .025 && tilt > .48;
  }
  function step(count) {
    if (paused) return;
    for (let i = 0; i < count; i++) {
      if (running) {
        const task = phases[phase], u = Math.min(1, (data.time - phaseStart) / task.duration), blend = u * u * (3 - 2 * u);
        task.goal.forEach((value, j) => { data.ctrl[j] = from[j] + (value - from[j]) * blend; });
        if (task.pour) {
          if (!aligned()) { running = false; flowing = false; status = '壶嘴未对准茶杯，已停止倒茶。'; break; }
          flowing = true; cupFill = Math.min(1, u);
        }
        if (u >= 1) {
          flowing = false; phase++;
          if (phase >= phases.length) { running = false; status = '倒茶完成，茶壶已放回。'; }
          else {
            if (phases[phase].attach && !attach()) break;
            if (phases[phase].pour && !aligned()) { running = false; status = '壶嘴未对准茶杯，已停止倒茶。'; break; }
            if (phases[phase].release) { setWeld(false); attached = false; }
            phaseStart = data.time; from = [...data.ctrl]; status = phases[phase].name;
          }
        }
      }
      mujoco.mj_step(model, data);
    }
  }
  function setTarget(index, value) {
    if (running || attached || !Number.isInteger(index) || index < 0 || index >= 8 || !Number.isFinite(value)) return false;
    data.ctrl[index] = Math.max(model.actuator_ctrlrange[index * 2], Math.min(model.actuator_ctrlrange[index * 2 + 1], value)); status = '手动控制'; return true;
  }
  reset();
  return { reset, start, step, setTarget, dispose() { sensor.dispose(); }, togglePause() { paused = !paused; },
    state: () => ({ running, paused, phase, status, attached, flowing, cupFill, verifiedContact, time: data.time, targets: [...data.ctrl], pot: position(pot).toArray(), potQuaternion: quaternion(pot).toArray(), spout: site(spoutSite).toArray(), cupTarget: site(cupSite).toArray(), potTilt: Math.acos(Math.max(-1, Math.min(1, data.xmat[pot * 9 + 8]))), rail: data.qpos[qpos[0]] }) };
}
