import { createActor } from './actor.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const DROP_RADIUS = 0.12;
const RECYCLE_DELAY = 1.1;

export function createSimulation(mujoco, model, config, weights) {
  const data = new mujoco.MjData(model);
  const id = (type, name) => {
    const index = mujoco.mj_name2id(model, mujoco.mjtObj[`mjOBJ_${type}`].value, name);
    if (index < 0) throw new Error(`Missing MuJoCo ${type}: ${name}`);
    return index;
  };
  const jointIds = config.joints.map((name) => id('JOINT', name));
  const qpos = jointIds.map((joint) => model.jnt_qposadr[joint]);
  const qvel = jointIds.map((joint) => model.jnt_dofadr[joint]);
  const motors = config.joints.map((name) => id('ACTUATOR', `${name}_motor`));
  const paddleBody = id('BODY', config.paddle);
  const paddle = paddleBody * 3;
  const servoSteps = Math.round(config.servoDt / config.physicsDt);
  const policySteps = Math.round(config.policyDt / config.servoDt);
  const actor = createActor(weights, config.layers);
  const joints = jointIds.length;
  const obs = new Float32Array(joints * 3 + 6);
  const previousRaw = new Float32Array(joints);
  const goal = Float64Array.from(config.home);
  const drive = goal.slice();
  const dropCenter = new Float64Array(3);
  const state = { phase: 'ready', hits: 0, active: false, apex: null, bestApex: null, seconds: 0 };

  const ballName = config.balls[0];
  const ballBody = id('BODY', ballName);
  const ballJoint = model.body_jntadr[ballBody];
  const ball = {
    geom: id('GEOM', ballName),
    q: model.jnt_qposadr[ballJoint],
    v: model.jnt_dofadr[ballJoint],
    parkY: -1.2,
    active: false,
    visible: false,
    touched: false,
    paddleContact: false,
    fallingFast: false,
    wasRising: false,
    recycleAt: 0,
    stillSince: null,
  };
  const balls = [ball];

  let targetActive = false;
  let startTime = 0;
  let policyCounter = 0;

  for (let i = 0; i < joints; i++) {
    model.dof_damping[qvel[i]] += config.kd[i];
    model.dof_armature[qvel[i]] = config.armature[i];
    model.dof_frictionloss[qvel[i]] = 0.3; // Native deploy_bounce.py MuJoCo default.
  }
  {
    const body = model.geom_bodyid[ball.geom];
    model.dof_damping.fill(config.ballMass * config.ballDamping, ball.v, ball.v + 3);
    model.body_inertia.fill(
      (2 / 3) * config.ballMass * config.ballRadius ** 2,
      body * 3, body * 3 + 3,
    );
  }

  function moveBall(x, y, z) {
    data.qpos.set([x, y, z, 1, 0, 0, 0], ball.q);
    data.qvel.fill(0, ball.v, ball.v + 6);
    data.qacc_warmstart.fill(0, ball.v, ball.v + 6);
  }

  function parkBall() {
    moveBall(0, ball.parkY, config.ballRadius);
    ball.visible = false;
    ball.active = false;
  }

  function detectPaddleContact() {
    if (!data.ncon || !ball.active || !ball.fallingFast || ball.paddleContact) return;
    const face = data.xpos[paddle + 2];
    if (Math.abs(data.qpos[ball.q + 2] - face) >= 0.07) return;
    const contacts = data.contact;
    const geomBodies = model.geom_bodyid;
    for (let i = 0; i < contacts.size(); i++) {
      const contact = contacts.get(i);
      const { geom1, geom2 } = contact;
      contact.delete();
      const hitsBall = (geomBodies[geom1] === paddleBody && geom2 === ball.geom)
        || (geomBodies[geom2] === paddleBody && geom1 === ball.geom);
      if (hitsBall) {
        ball.paddleContact = true;
        break;
      }
    }
    contacts.delete();
  }

  function stepMotor() {
    // Same 5 ms servo period, rate cap and one-period command delay as the demo's train servo.
    for (let step = 0; step < servoSteps; step++) {
      const positions = data.qpos;
      const controls = data.ctrl;
      for (let i = 0; i < joints; i++) {
        const torque = config.kp[i] * (drive[i] - positions[qpos[i]]);
        controls[motors[i]] = clamp(torque, -config.effort[i], config.effort[i]);
      }
      mujoco.mj_step(model, data);
      if (ball.active) detectPaddleContact();
    }
    const maxStep = config.targetRate * config.servoDt;
    for (let i = 0; i < joints; i++) {
      drive[i] += clamp(goal[i] - drive[i], -maxStep, maxStep);
    }
  }

  mujoco.mj_resetData(model, data);
  const homePositions = data.qpos;
  qpos.forEach((address, i) => { homePositions[address] = config.home[i]; });
  parkBall();
  mujoco.mj_forward(model, data);
  for (let i = 0; i < Math.round(0.8 / config.servoDt); i++) stepMotor();
  const settledPose = data.qpos.slice();
  const settledVelocity = data.qvel.slice();
  const center = data.xpos;
  const dropHeight = center[paddle + 2] + config.ballRadius + config.dropHeight;
  dropCenter.set([center[paddle], center[paddle + 1], dropHeight]);

  function reset(preserveBest = false) {
    const previousBest = preserveBest ? state.bestApex : null;
    mujoco.mj_resetData(model, data);
    data.qpos.set(settledPose);
    data.qvel.set(settledVelocity);
    mujoco.mj_forward(model, data);
    goal.set(config.home);
    drive.set(config.home);
    previousRaw.fill(0);
    Object.assign(state, {
      phase: 'ready',
      hits: 0,
      active: false,
      apex: null,
      bestApex: previousBest,
      seconds: 0,
    });
    targetActive = false;
    policyCounter = 0;
    ball.active = false;
    ball.visible = false;
  }

  function releasePoint(x, y) {
    if (Math.hypot(x - dropCenter[0], y - dropCenter[1]) > DROP_RADIUS) return null;
    return [x, y];
  }

  function release(x = dropCenter[0], y = dropCenter[1]) {
    const point = releasePoint(x, y);
    if (!point) return false;
    if (state.phase !== 'ready') reset(true);
    startTime = data.time;
    state.phase = 'falling';
    state.active = true;
    Object.assign(ball, {
      active: true,
      visible: true,
      touched: false,
      paddleContact: false,
      fallingFast: false,
      wasRising: false,
      stillSince: null,
      recycleAt: 0,
    });
    moveBall(...point, dropHeight);
    mujoco.mj_forward(model, data);
    return true;
  }

  function isBallInHitZone() {
    if (!ball.active) return false;
    const positions = data.qpos;
    const velocities = data.qvel;
    const { q, v } = ball;
    const verticalSpeed = velocities[v + 2];
    if (verticalSpeed > -0.4 && !ball.touched && !targetActive) return false;
    const height = Math.max(0, positions[q + 2] - data.xpos[paddle + 2] - config.ballRadius);
    const arrival = (verticalSpeed + Math.sqrt(verticalSpeed ** 2 + 2 * 9.81 * height)) / 9.81;
    const hitX = positions[q] + arrival * velocities[v];
    const hitY = positions[q + 1] + arrival * velocities[v + 1];
    return Math.hypot(hitX - dropCenter[0], hitY - dropCenter[1]) <= DROP_RADIUS;
  }

  function evaluate() {
    if (!isBallInHitZone()) {
      goal.set(config.home);
      previousRaw.fill(0);
      targetActive = false;
      return;
    }
    const positions = data.qpos;
    const velocities = data.qvel;
    for (let i = 0; i < joints; i++) {
      obs[i] = positions[qpos[i]] - config.home[i];
      obs[joints + i] = velocities[qvel[i]];
      if (!targetActive) goal[i] = clamp(positions[qpos[i]], ...config.limits[i]);
    }
    obs.set(positions.subarray(ball.q, ball.q + 3), joints * 2);
    obs.set(velocities.subarray(ball.v, ball.v + 3), joints * 2 + 3);
    obs.set(previousRaw, joints * 2 + 6);
    const raw = actor(obs);
    for (let i = 0; i < joints; i++) {
      const [lo, hi] = config.limits[i];
      const target = lo + (hi - lo) * (1 + clamp(raw[i], -1, 1)) * 0.5;
      goal[i] = config.alpha * target + (1 - config.alpha) * goal[i];
    }
    targetActive = true;
    previousRaw.set(raw);
    state.phase = 'bouncing';
  }

  function updateBall() {
    if (!ball.active) {
      if (ball.visible && data.time >= ball.recycleAt) parkBall();
      return;
    }
    const positions = data.qpos;
    const velocities = data.qvel;
    const { q, v } = ball;
    const height = positions[q + 2] - data.xpos[paddle + 2];
    const velocity = velocities[v + 2];
    if (velocity < -0.3) ball.fallingFast = true;
    if (ball.fallingFast && velocity > 0.3) {
      if (ball.paddleContact) {
        state.hits++;
        ball.touched = true;
      }
      ball.fallingFast = false;
      ball.paddleContact = false;
    }
    if (ball.touched && ball.wasRising && velocity <= 0 && height > 0.03) {
      const apex = height - config.ballRadius;
      state.apex = apex;
      state.bestApex = state.bestApex === null ? apex : Math.max(state.bestApex, apex);
    }
    ball.wasRising = velocity > 0;

    const reach = Math.hypot(positions[q] - dropCenter[0], positions[q + 1] - dropCenter[1]);
    const still = Math.hypot(...velocities.subarray(v, v + 3)) < 0.05 &&
      height < config.ballRadius + 0.002;
    ball.stillSince = still ? (ball.stillSince ?? data.time) : null;
    const resting = ball.stillSince !== null && data.time - ball.stillSince > 0.35;
    if (height < -0.05 || reach > 0.25 || resting) {
      ball.active = false;
      ball.recycleAt = data.time + RECYCLE_DELAY;
      state.active = false;
    }
  }

  function step() {
    if (state.phase === 'ready' || (state.phase === 'finished' && !ball.visible)) return;
    if (policyCounter === 0 && ball.active) evaluate();
    policyCounter = (policyCounter + 1) % policySteps;
    stepMotor();
    updateBall();
    if (ball.active) {
      state.seconds = data.time - startTime;
      state.phase = targetActive ? 'bouncing' : 'falling';
    } else if (state.phase !== 'finished') {
      state.phase = 'finished';
      goal.set(config.home);
    }
  }

  reset();
  return {
    data,
    ball,
    balls,
    dropCenter,
    dropRadius: DROP_RADIUS,
    state,
    reset: () => reset(false),
    releasePoint,
    release,
    step,
  };
}
