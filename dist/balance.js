import { clamp } from './clay.js';

// Displacements are measured in wheel units, independent of viewport size.
// A mouse has no force sensor, so travel, slip, velocity and dwell stand in
// for applied pressure. A stylus contributes its own pressure measurement.
export const canUnbalance = (tool) => ['shape', 'pinch', 'pull', 'trim'].includes(tool);
const ramp = (x, min, max) => clamp((x - min) / (max - min), 0, 1);

export class Balance {
  risk = 0;
  side = 1;
  direction = 0;
  load = 0;
  failed = false;
  reason = '';
  start(tool, side, angle, edge, height) {
    this.hold = { tool, edge, height, dx: 0, dy: 0, speed: 0, previous: 0, age: 0, jerk: 0, travel: 0 };
    if (this.risk < 0.2) this.direction = (side > 0 ? 1 : -1) * 1.23 - angle;
    this.side = side;
  }
  sample(dx, dy, pressure = 0) {
    const h = this.hold;
    if (!h) return;
    h.travel += Math.hypot(h.dx - dx, h.dy - dy);
    h.dx = dx;
    h.dy = dy;
    h.pressure = pressure;
  }
  release() {
    this.hold = null;
  }
  reset() {
    this.risk = 0;
    this.failed = false;
    this.load = 0;
    this.reason = '';
    this.release();
  }
  step(dt) {
    if (this.failed) return;
    const h = this.hold;
    if (!h) {
      this.risk = Math.max(0, this.risk - dt * 0.76);
      this.load = 0;
      return;
    }
    h.age += dt;
    const vertical = h.tool === 'pull' || h.tool === 'trim';
    const displacement = vertical ? h.dy : h.dx;
    const jitter = vertical ? h.dx : h.dy;
    const tolerance = h.tool === 'pinch' ? 0.66 : vertical ? 1.24 : 1;
    const speed = h.travel / Math.max(dt, 0.008);
    h.speed += (speed - h.speed) * (1 - Math.exp(-dt * 15));
    // Reversing the hand while the clay is under strain torques the wall.
    const delta = displacement - (h.last ?? 0);
    if (Math.abs(delta) > dt * 0.35) {
      if (delta * h.previous < 0) h.jerk = Math.min(1, h.jerk + 0.48);
      h.previous = delta;
    }
    h.last = displacement;
    h.jerk *= Math.exp(-dt * 2);
    const force = ramp(Math.abs(displacement) / tolerance, 0.21, 0.92);
    const slip = ramp(Math.abs(jitter), 0.18, 0.65);
    const speedLoad = ramp(h.speed / tolerance, 1, 4.7);
    const hard = ramp(h.pressure ?? 0, 0.56, 1);
    const unsteady = ramp(h.edge, 0.65, 1) * ramp(h.age, 0.25, 1.5);
    const strain = force * 0.97 + slip * 0.86 + hard * 0.87 + unsteady * 0.79 + h.jerk * 0.69;
    const leverage = 0.92 + 0.27 * h.height;
    this.load = clamp((strain + speedLoad) * leverage, 0, 1);
    const creep = (Math.min(strain, 1.52) * 0.98 - 0.13) * leverage;
    const impulse = (h.travel * speedLoad * 0.53) / tolerance;
    this.risk = clamp(this.risk + creep * dt + impulse, 0, 1);
    h.travel = 0;
    if (this.risk >= 1) {
      this.failed = true;
      this.reason =
        slip > 0.58
          ? 'The tool slipped sideways. Follow the direction of the drag.'
          : unsteady > 0.54 && force < 0.58
            ? 'The outer edge buckled. Hold closer to the center.'
            : h.jerk > 0.22 || speedLoad > 0.78
              ? 'The movement was too sudden. Use slower, shorter strokes.'
              : 'Uneven pressure buckled the walls. Release sooner to let the clay settle.';
    }
  }
}
