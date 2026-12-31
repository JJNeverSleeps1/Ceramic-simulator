import { Balance, canUnbalance } from './balance.js';
import { analyze, redistribute } from './physics.js';
import { N, clamp, snapshot } from './clay.js';
import { isMound, lessonMeter, workMound } from './lesson.js';

export function setPiece(piece, next) {
  for (const k of Object.keys(piece)) delete piece[k];
  Object.assign(piece, snapshot(next));
}

export function throwing(piece, api) {
  const balance = new Balance();
  const meter = document.querySelector('#balance');
  let section,
    rest,
    previousRPM = 0,
    failState = null,
    lastMark = '',
    lastAmount = 0;
  function measure(rpm = api.speed()) {
    previousRPM = rpm;
    section = isMound(piece) ? { stress: 0 } : analyze(piece, rpm);
    const state = document.querySelector('#reading');
    const reading =
      piece.task === 'widen'
        ? 'Floor · ' + Math.round(piece.floor * 50) + ' mm'
        : isMound(piece)
          ? ''
          : 'Min. wall · ' + (section.thinnest * 50).toFixed(1) + ' mm';
    if (state.textContent !== reading) state.textContent = reading;
    return section;
  }
  function updateMeter(value) {
    const stat = lessonMeter(piece);
    const danger = value > 0.68;
    const status = danger ? 'Ease off' : value > 0.33 ? 'Unsteady' : 'Steady';
    const label = stat ? stat[0] : 'Balance';
    const caption = stat && !danger ? stat[1] : status;
    if (label + caption !== lastMark) {
      meter.querySelector('span').textContent = label;
      meter.querySelector('strong').textContent = caption;
      lastMark = label + caption;
    }
    const percent = stat ? clamp(stat[2], 0, 1) : 0.5 + balance.side * value * 0.49;
    if (lastAmount !== percent) {
      meter.style.setProperty('--level', (percent * 100).toFixed(1) + '%');
      lastAmount = percent;
    }
    const hazard = danger ? 'danger' : value > 0.33 ? 'warn' : 'ok';
    if (meter.dataset.level !== hazard) {
      meter.dataset.level = hazard;
      document.querySelector('#studio').dataset.risk = hazard;
    }
  }
  function reset() {
    balance.reset();
    failState = null;
    rest = snapshot(piece);
    api.scene().wobble(0, 0);
    measure();
    updateMeter(0);
  }
  function fail(reason, from) {
    if (failState) return;
    failState = from || rest;
    balance.release();
    api.scene().collapse();
    api.fail(reason);
  }
  function retry() {
    if (!failState) return;
    setPiece(piece, failState);
    api.scene().recover();
    api.scene().update();
    reset();
  }
  function start(a, c) {
    if (!isMound(piece) && !canUnbalance(a.name)) return;
    a.physical = true;
    a.pointerHold = piece.task === 'open';
    a.hitX = c.point.x;
    const inBore =
      piece.task === 'open' && piece.bore > 0 && Math.hypot(c.point.x, c.point.z) < piece.bore + 0.04;
    a.hitY = inBore ? piece.height : c.point.y;
    a.ratio = Math.abs(c.point.x) / piece.radii[Math.round(a.t * N)];
    rest = a.before;
    if (isMound(piece)) return;
    balance.start(a.name, a.side, api.scene().direction(), a.ratio, a.t);
    a.lastForce = 0;
    a.coverage = 0;
  }
  function move(a, dx, dy, pressure) {
    if (!a.physical) return;
    if (isMound(piece)) {
      workMound(a, piece, dx, dy, a.turns);
      measure();
      api.scene().update('shape');
      return;
    }
    balance.sample(dx, dy, pressure);
    // First angular moment of displaced clay. As the tool passes over each
    // sector, a complete steady rotation averages the lateral offsets out.
    const force = a.name === 'pull' ? dy * 0.55 : a.name === 'trim' ? dy * 0.2 : dx * a.side;
    const step = force - a.lastForce;
    const phi = a.side * 1.24 - api.scene().direction();
    const impulse = step * (0.19 + 0.18 * a.t);
    const tilt = piece.lean || [0, 0];
    piece.lean = [tilt[0] + impulse * Math.sin(phi), tilt[1] + impulse * Math.cos(phi)];
    a.lastForce = force;
  }
  function after(a, from) {
    redistribute(piece, from, a.name);
    measure();
  }
  function tick(dt, a, rpm) {
    if (failState) return;
    if (a?.physical && isMound(piece)) {
      if (piece.task === 'open' && !a.guided) move(a, a.dx, a.dy, a.force);
      if (a.name === 'center') {
        move(a, a.dx, a.dy, 0);
        if (piece.offset <= 0.012)
          document.querySelector('#hint').textContent = 'Centered. Release to start opening the clay.';
      }
      if (a.failure) {
        fail(a.failure, a.before);
        return;
      }
      const floorRisk = piece.task === 'open' && piece.floor < 0.125 ? 0.62 : 0;
      const rimRisk = piece.task === 'widen' && piece.bore > 0.71 ? 0.62 : 0;
      updateMeter(Math.max(floorRisk, rimRisk));
      return;
    }
    if (Math.abs(previousRPM - rpm) > 0.9) measure(rpm);
    if (a?.physical && piece.lean) {
      const turns = a.turns - a.coverage;
      a.coverage = a.turns;
      const damping = Math.exp(-turns * 2.9);
      piece.lean = piece.lean.map((x) => x * damping);
      if (turns > 0 && Math.hypot(...piece.lean) > 0.005) api.scene().update('shape');
    }
    balance.step(dt);
    const underLoad = section?.stress ?? 0;
    const tilt = Math.hypot(...(piece.lean || [0, 0]));
    const risk = balance.risk + Math.max(0, underLoad - 0.4) * 0.52;
    const value = Math.min(1, Math.max(risk, tilt * 2.45, (underLoad - 0.25) * 1.18));
    api.scene().wobble(Math.max(0, risk), balance.direction);
    updateMeter(value);
    if (underLoad >= 1 || tilt > 0.42 || risk >= 1) {
      const reason =
        underLoad >= 1
          ? section.reason
          : tilt > 0.42
            ? 'One side stretched too far. Distribute the pressure over a full turn.'
            : balance.reason ||
              'The weakened wall buckled under pressure. Move more slowly and release sooner.';
      fail(reason, a?.before);
    }
  }
  function end(a) {
    if (a.failure) {
      fail(a.failure, a.before);
      return false;
    }
    if (!isMound(piece) && a.physical) {
      // Account for the final pointer sample even on very short flicks.
      if (balance.hold?.travel) balance.step(1 / 120);
      if (
        section.stress >= 1 ||
        balance.failed ||
        balance.risk + Math.max(0, section.stress - 0.4) * 0.52 >= 1 ||
        Math.hypot(...(piece.lean || [0, 0])) > 0.42
      ) {
        fail(
          section.stress >= 1
            ? section.reason
            : balance.reason || 'The wall drifted off center. Use smaller movements.',
          a.before,
        );
        return false;
      }
    }
    balance.release();
    rest = snapshot(piece);
    return true;
  }
  function block() {
    return !!failState;
  }
  return { balance, reset, start, move, after, end, tick, measure, retry, block };
}
