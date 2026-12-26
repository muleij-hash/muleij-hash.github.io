// Port of updateSteering() and driveForward() from fast.ino. Same constants, same order of operations.
export const MOTOR_SPEED = 190, MIN_TURN_SPEED = 120, STEERING_INTERVAL = 15;
const CENTER_PULSE = 1500, MIN_PULSE = 900, MAX_PULSE = 2200, MAX_TURN = 600;
const DESIRED = 3500, DEADBAND = 150, LOST_LIMIT = 3, LINE_THRESHOLD = 200;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Steering {
  constructor(kp = 0.12, kd = 0.03) { this.kp = kp; this.kd = kd; this.reset(); }
  reset() { this.turn = 0; this.prevError = 0; this.filtered = DESIRED; this.lastDir = 1; this.lost = 0; this.position = DESIRED; }

  // sensors: eight calibrated readings, 0 (floor) to 1000 (tape)
  update(sensors) {
    // readLineBlack(): weighted average, and it remembers the last side when it sees nothing
    let sum = 0, weighted = 0, onLine = false;
    sensors.forEach((v, i) => { if (v > 200) onLine = true; if (v > 50) { weighted += v * i * 1000; sum += v; } });
    if (onLine) this.position = weighted / sum;
    else this.position = this.position < DESIRED ? 0 : 7000;

    if (Math.max(...sensors) > LINE_THRESHOLD) {
      this.lost = 0;
      if (this.position > DESIRED + DEADBAND) this.lastDir = 1;
      else if (this.position < DESIRED - DEADBAND) this.lastDir = -1;
      this.filtered = 0.65 * this.filtered + 0.35 * this.position;
      let error = Math.trunc(this.filtered) - DESIRED;
      if (Math.abs(error) < DEADBAND) error = 0;
      this.turn = clamp(Math.trunc(this.kp * error + this.kd * (error - this.prevError)), -MAX_TURN, MAX_TURN);
      this.prevError = error;
    } else if (++this.lost >= LOST_LIMIT) {
      this.turn = this.prevError = this.lastDir * MAX_TURN;
      this.filtered = DESIRED + this.lastDir * 3000;
    }
    return this.pulse;
  }
  get pulse() { return clamp(CENTER_PULSE - this.turn, MIN_PULSE, MAX_PULSE); }
  // map(abs(turn), 0, 600, 190, 120)
  get motor() { return clamp(Math.trunc(MOTOR_SPEED + Math.abs(this.turn) * (MIN_TURN_SPEED - MOTOR_SPEED) / MAX_TURN), MIN_TURN_SPEED, MOTOR_SPEED); }
}
