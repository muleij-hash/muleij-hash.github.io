// Steering linkage, solved from the joint positions in the CAD (plan view: [x, z] in mm). The servo horn pushes a five-hole
// beam, the beam pushes the tie bar, and the tie bar turns both knuckles by the same angle.
const S = [183.2, 81.8], E0 = [169.4, 83.7], T0 = [169.4, 44], P = [153.7, 44];                // servo axis, horn screw, tie-bar joint, knuckle pivot
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const BEAM = len(E0, T0), ARM = len(T0, P);
// Turning about y by `a` (three.js sign) takes +z towards +x
const turn = (v, a) => [v[0] * Math.cos(a) + v[1] * Math.sin(a), v[1] * Math.cos(a) - v[0] * Math.sin(a)];
const heading = v => Math.atan2(-v[1], v[0]);

export function steer(servo) {
  const h = turn([E0[0] - S[0], E0[1] - S[1]], servo), E = [S[0] + h[0], S[1] + h[1]];
  // Where a circle of the beam's length around the horn meets a circle of the knuckle's length around its pivot
  const d = len(E, P), a = (ARM * ARM - BEAM * BEAM + d * d) / (2 * d), up = Math.sqrt(Math.max(0, ARM * ARM - a * a)), u = [(E[0] - P[0]) / d, (E[1] - P[1]) / d];
  const both = [1, -1].map(s => [P[0] + u[0] * a - u[1] * up * s, P[1] + u[1] * a + u[0] * up * s]);
  const T = both.sort((p, q) => q[0] - p[0])[0];                                               // the tie bar is ahead of the axle
  return { S, T0, T, E, wheel: heading([T[0] - P[0], T[1] - P[1]]), link: heading([E[0] - T[0], E[1] - T[1]]) - heading([E0[0] - T0[0], E0[1] - T0[1]]) };
}

// The Arduino Servo library's own scale: 544 to 2400 microseconds covers 180 degrees
export const servoAngle = pulse => (pulse - 1500) / (2400 - 544) * Math.PI;
