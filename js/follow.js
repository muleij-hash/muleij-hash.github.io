// Drives the robot along a line with the sketch's own steering code and the linkage from the CAD.
// Simplified: one assumed speed, no tyre slip, no motor or servo lag.
import { Steering, STEERING_INTERVAL, MOTOR_SPEED } from './steering.js';
import { servoAngle, steer } from './linkage.js';

export const WHEELBASE = 123.5, SENSOR_AHEAD = 173.5, PITCH = 9.525, TAPE = 19;                // mm. Pitch is the QTR-8A's; 19 mm tape is assumed
const TOP_SPEED = 0.4;                                                                          // mm per ms at motor 190, assumed

// points: [[x, y], ...] in mm, evenly spaced. Returns one record per 15 ms steering update
export function follow(points, { kp, kd, limit = 20000, tape = TAPE } = {}) {
  const s = new Steering(kp, kd), n = points.length, log = [];
  let [x, y] = points[0], near = 0, angle = Math.atan2(points[4][1] - y, points[4][0] - x), seen = 0;
  const gap = Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]);
  const distance = (px, py, from, reach) => {
    let best = Infinity, at = from;
    for (let i = Math.max(0, from - reach); i < Math.min(n, from + reach); i++) { const d = (points[i][0] - px) ** 2 + (points[i][1] - py) ** 2; if (d < best) { best = d; at = i; } }
    return [Math.sqrt(best), at];
  };
  const reach = Math.ceil(400 / gap);
  while (log.length < limit) {
    const c = Math.cos(angle), t = Math.sin(angle), hx = x + c * SENSOR_AHEAD, hy = y + t * SENSOR_AHEAD;
    const [, ahead] = distance(hx, hy, seen, reach); seen = ahead;
    // Sensor 0 is on the robot's right, so a line to the left reads high and the servo turns left
    const sensors = Array.from({ length: 8 }, (_, i) => { const o = (3.5 - i) * PITCH, [d] = distance(hx - t * o, hy + c * o, ahead, 24); return Math.round(1000 * Math.min(1, Math.max(0, (tape / 2 + 3 - d) / 6))); });
    const pulse = s.update(sensors), wheel = steer(servoAngle(pulse)).wheel;
    [, near] = distance(x, y, near, reach);
    log.push({ x, y, angle, pulse, wheel, sensors, position: s.position, turn: s.turn, filtered: s.filtered, error: s.prevError, motor: s.motor, lost: s.lost, at: near, off: distance(x, y, near, 8)[0] });
    if (ahead >= n - 2 || s.lost > 160) break;                                                  // sensors at the end of the tape, or lost for 2.4 s
    const step = TOP_SPEED * (s.motor / MOTOR_SPEED) * STEERING_INTERVAL / 4;
    for (let k = 0; k < 4; k++) { x += Math.cos(angle) * step; y += Math.sin(angle) * step; angle -= step * Math.tan(wheel) / WHEELBASE; }
  }
  log.finished = seen >= n - 2;
  return log;
}
