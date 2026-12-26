// The two circuits on the mat. The ramp's sizes come from the gen.py and panel.py that made its STL files. The boards, wires
// and toy car around it have no CAD, so they are plain stand-ins. Millimetres: x along the track, y up, z towards the viewer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SEG } from './vending.js';
import { drawLCD } from './lcd.js';
import { S } from './raceway.js';

const rad = d => d * Math.PI / 180;

const mat = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const PLA = mat('#e6e5e1', 0.62), BLACK = mat('#17181a', 0.5), DARK = mat('#2b2d30', 0.6), STEEL = mat('#c9cac7', 0.3, { metalness: 0.8 });
const ORANGE = mat('#ff6a13', 0.32), YELLOW = mat('#f2c01c', 0.5), RED = mat('#c4262e', 0.45), GREEN = mat('#1f6b45', 0.5), BLUE = mat('#2f63c9', 0.35), WHITE = mat('#f3f3f1', 0.55);

/* ---------- builders. CAD axes: x along the track, y across it, z up, in mm ---------- */
const add = (parent, geo, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
};
const box = (p, [x0, x1], [y0, y1], [z0, z1], m, r = 0.35) => {
  const w = x1 - x0, h = z1 - z0, d = y1 - y0;
  return add(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, (x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
};
const prism = (p, pts, [y0, y1], m, opts = {}) => {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  (opts.holes || []).forEach(h => s.holes.push(h));
  return add(p, new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: !!opts.bevel, bevelSize: opts.bevel, bevelThickness: opts.bevel, bevelSegments: 4, curveSegments: 24 }), m, 0, 0, -y1);
};
const circle = (x, z, r) => new THREE.Path().absarc(x, z, r, 0, Math.PI * 2);
const cyl = (p, r, h, m, x, y, z, axis = 'y', r2 = r) => {
  const o = add(p, new THREE.CylinderGeometry(r2, r, h, 32), m, x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o;
};
export const wire = (p, pts, m, r = 0.75) => add(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a)), false, 'catmullrom', 0.6), 48, r, 8), m);
const screen = (w, h, px) => {
  const c = Object.assign(document.createElement('canvas'), { width: w * px, height: h * px });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { ctx: c.getContext('2d'), tex: t, w, h };
};
const glass = (p, s, glow, x, y, z) => add(p, new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: s.tex, emissiveIntensity: glow, roughness: 0.25 }), x, y, z);

export const ANG = rad(15);
// up, down: how much closer the LCD panel and the breadboard stand to the ramp, for a page with less height
export function raceway({ up: U = 0, down: D = 0 } = {}) {
  const LS = 150, LF = 140, T = 1.5, WOUT = 41, H = T + 12, PIV = T + 12;
  const race = new THREE.Group();
  
  const incline = new THREE.Group();
  incline.position.set(-LS * Math.cos(ANG), LS * Math.sin(ANG), 0); incline.rotation.z = -ANG; race.add(incline);
  box(incline, [0, LS], [0, WOUT], [0, T], PLA);
  box(incline, [0, 82], [0, T], [0, H], PLA); box(incline, [82, 92], [0, T], [0, PIV - 4], PLA); box(incline, [92, LS], [0, T], [0, H], PLA);
  box(incline, [0, LS], [WOUT - T, WOUT], [0, H], PLA); box(incline, [0, T], [0, WOUT], [0, H], PLA);
  box(incline, [77, 80], [-20, 0], [0, PIV - 6], PLA); box(incline, [77, 80], [-20, 0], [PIV + 17, 37], PLA);
  box(incline, [77, 80], [-20, -13.75], [0, 37], PLA); box(incline, [77, 80], [-1.25, 0], [0, 37], PLA);
  box(incline, [62, 80], [-20, 0], [0, 2], PLA); box(incline, [62, 77], [-20, -18], [2, PIV - 6], PLA);
  box(incline, [57, 81.5], [-13.6, -1.4], [PIV - 5.9, PIV + 16.9], BLUE, 0.8);
  box(incline, [80.1, 82.4], [-13.6, -1.4], [PIV - 10, PIV + 21], BLUE, 0.6);
  cyl(incline, 5.4, 4, BLUE, 83, PIV, 7.5, 'x');
  const gate = new THREE.Group(); gate.position.set(86, PIV, 7.5); incline.add(gate);
  box(gate, [-1.25, 1.25], [-3, 45], [-3, 3], ORANGE, 0.6); cyl(gate, 2.6, 3.4, WHITE, 0, 0, 0, 'x');
  
  const finish = new THREE.Group(); race.add(finish);
  box(finish, [0, LF], [0, WOUT], [0, T], PLA); box(finish, [0, LF], [0, T], [0, H], PLA);
  box(finish, [0, LF], [WOUT - T, WOUT], [0, H], PLA); box(finish, [LF - T, LF], [0, WOUT], [0, H], PLA);
  const XC = 50, ZC = T + 6, ring = [...Array(40)].map((_, i) => [XC + 5 * Math.cos(i * Math.PI / 20), ZC + 5 * Math.sin(i * Math.PI / 20)]);
  prism(finish, ring, [-8, T], PLA, { holes: [circle(XC, ZC, 3)] }); prism(finish, ring, [WOUT - T, WOUT + 8], PLA, { holes: [circle(XC, ZC, 3)] });
  cyl(finish, 2.5, 8, mat('#8d9fd6', 0.15), XC, ZC, 5, 'z'); cyl(finish, 2.5, 8, BLACK, XC, ZC, -46, 'z');
  const beam = cyl(finish, 0.55, 38, new THREE.MeshBasicMaterial({ color: '#ff2a1f', transparent: true, opacity: 0 }), XC, ZC, -20.5, 'z');
  beam.castShadow = beam.receiveShadow = false;
  
  const support = new THREE.Group(); support.position.set(-(LS - 15) * Math.cos(ANG) - 10, 0, 2.5); race.add(support);
  { const hc = (LS - 15) * Math.sin(ANG), up = hc + 10 * Math.tan(ANG), dn = hc - 10 * Math.tan(ANG), side = [[0, 0], [20, 0], [20, dn + 5], [0, up + 5]];
    prism(support, side, [0, 2], PLA); prism(support, side, [44, 46], PLA); prism(support, [[0, 0], [20, 0], [20, dn], [0, up]], [22, 24], PLA);
    prism(support, [[0, up - 2], [20, dn - 2], [20, dn], [0, up]], [0, 46], PLA); box(support, [0, 20], [0, 46], [0, 1.5], PLA); }
  
  const panel = new THREE.Group(); panel.position.set(2, 0, U - 92); race.add(panel);
  { const win = new THREE.Path([[6, 15.5], [104, 15.5], [104, 56.5], [6, 56.5]].map(p => new THREE.Vector2(...p)));
    prism(panel, [[0, 0], [140, 0], [140, 72], [0, 72]], [0, 2.5], PLA, { holes: [win, ...[56, 36, 16].map(z => circle(122, z, 2.65))] });
    box(panel, [0, 140], [0, 45], [0, 2.5], PLA); [0, 108, 137.5].forEach(x => { const g = prism(panel, [[0, 0], [45, 0], [0, 40]], [0, 2.5], PLA); g.rotation.y = Math.PI / 2; g.position.set(x, 0, 0); });
    box(panel, [6, 104], [9, 10.6], [6, 66], GREEN); box(panel, [6.5, 103.5], [0.6, 9], [16, 56], BLACK, 1); }
  const lcd = screen(84, 27.55, 15);
  const lcdGlass = glass(panel, lcd, 0.95, 55, 36, -0.45);
  const LEDS = { red: ['#e0231c', 56], yellow: ['#f5b400', 36], green: ['#17a34a', 16] }, leds = {};
  for (const [n, [c, z]] of Object.entries(LEDS)) {
    const m = mat(c, 0.25, { emissive: c, emissiveIntensity: 0 });
    cyl(panel, 2.5, 5, m, 122, z, 1.5, 'z'); const d = add(panel, new THREE.SphereGeometry(2.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, 122, z, 4); d.rotation.x = Math.PI / 2;
    leds[n] = m;
  }
  const glow = new THREE.PointLight('#fff', 0, 260, 1.4); panel.add(glow);
  
  const bb = new THREE.Group(); bb.position.set(-28, 0, 118 - D); race.add(bb);
  box(bb, [0, 165], [0, 55], [0, 9], WHITE, 1.2); box(bb, [2, 163], [26.8, 28.2], [8.9, 9.08], mat('#cfcfca'), 0.05);
  { const n = 60, rows = [3, 5.6, 12, 14.6, 17.2, 19.8, 22.4, 32.6, 35.2, 37.8, 40.4, 43, 49.4, 52], holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat('#54565a', 1), n * rows.length), o = new THREE.Object3D();
    o.rotation.x = -Math.PI / 2; let i = 0;
    for (const r of rows) for (let c = 0; c < n; c++) { o.position.set(6 + c * 2.6, 9.05, -r); o.updateMatrix(); holes.setMatrixAt(i++, o.matrix); }
    holes.receiveShadow = true; bb.add(holes);
    [[1.2, RED], [7.6, BLUE], [47.4, RED], [53.8, BLUE]].forEach(([y, m]) => box(bb, [4, 161], [y, y + 0.35], [8.9, 9.1], m, 0.05)); }
  // Curiosity Nano, chip turned 45 degrees as on the board
  box(bb, [82, 160], [17, 38], [12, 13.6], RED, 0.6); [18.4, 36.6].forEach(y => { for (let x = 85; x < 158; x += 2.54) box(bb, [x, x + 1.1], [y - 0.55, y + 0.55], [9, 14.1], YELLOW, 0.1); });
  { const chip = box(bb, [108, 116], [23.5, 31.5], [13.6, 14.7], BLACK, 0.2); chip.rotation.y = Math.PI / 4; }
  box(bb, [134, 139.5], [24.5, 30], [13.6, 14.4], BLACK, 0.2); box(bb, [153, 161.5], [23, 32], [13.6, 16.8], STEEL, 1.2);
  wire(bb, [[166, 15.2, -27.5], [186, 14, -26], [214, 3, -6], [262, 2, 26], [380, 2, 90]], WHITE, 1.9); box(bb, [161.5, 172], [21.5, 33.5], [12.6, 17.8], WHITE, 1.6);
  box(bb, [14, 26], [22, 34], [9, 13], BLACK, 0.4);
  const cap = cyl(bb, 5.6, 5, BLUE, 20, 15.4, -28); cap.userData.press = true;
  cyl(bb, 6, 8.5, BLACK, 46, 13.2, -28); cyl(bb, 1, 0.4, DARK, 46, 17.5, -28);
  // Jumpers. The LCD bus runs around the end stop to the back of the panel, seven signals wide
  for (let i = 0; i < 7; i++) wire(race, [[96 + i * 2.54, 9, 81.4 - D], [100 + i * 3, 22 + i, 74 - D], [140 + i * 3, 9, 52 - D], [156 + i * 2.6, 2, 6 - i], [154 + i * 2.6, 2, U - 70], [136 + i * 2, 6, U - 128 - i], [100 + i, 30, U - 128 + i], [34 + i * 2.6, 62, U - 106]], YELLOW, 0.72);
  for (const [dz, m] of [[0, RED], [2.6, ORANGE]]) wire(race, [[60 + dz, 9, 81.4 - D], [48 + dz, 30, 74 - dz - D], [0, 32 + dz, 60 - D], [-58, 24 + dz, 44 - D / 2], [-103, 26 + dz, 24], [-94, 29 + dz / 3, 8]], m, 0.7);
  wire(race, [[49, 7.5, 9], [48, 14, 26], [44, 19, 46 - D / 2], [40, 9, 70 - D]], YELLOW, 0.7); wire(race, [[51.5, 7.5, 9], [53, 13, 26], [51, 17, 48 - D / 2], [46, 9, 70 - D]], RED, 0.7);
  wire(bb, [[20, 9, -30], [26, 21, -37], [38, 21, -36], [47, 9, -36]], YELLOW, 0.7); wire(bb, [[50, 9, -36], [57, 23, -44], [73, 22, -42], [82, 9, -36.6]], RED, 0.7);
  const car = new THREE.Group(); race.add(car);
  { const body = [[-34, 5], [-34.5, 11], [-32, 14.5], [-14, 15.5], [6, 14.6], [30, 11.5], [34.5, 8.5], [34.5, 5]], top = [[-24, 14], [-15, 20.6], [2, 20.8], [15, 13.6]];
    prism(car, body, [-11.5, 11.5], ORANGE, { bevel: 1.6 }); prism(car, top, [-9, 9], BLACK, { bevel: 1.4 }); prism(car, [[-13.6, 20.4], [-13.6, 21.4], [0.8, 21.6], [2, 20.7]], [-8, 8], ORANGE, { bevel: 0.8 });
    for (const x of [-21, 21]) for (const s of [-1, 1]) { const w = cyl(car, 5.4, 5, BLACK, x, 5.4, s * 12.2, 'z'); w.userData.wheel = true; cyl(car, 2.9, 5.4, STEEL, x, 5.4, s * 12.2, 'z'); } }
  // The car rolling down the ramp, the gate and the LCD, following the game. True while anything on the model is still changing
  // shortcut: the rolling friction and the stop's bounce are guesses, replace them with a measured run
  const ROLL = 9810 * (Math.sin(ANG) - 0.03 * Math.cos(ANG)), START = -103, STOP = 102.5, BREAK = 14, run = { c: START, v: 0, broke: false, back: 1 };
  const clamp = v => Math.min(1, Math.max(0, v)); let angle = 0, state = 0, text = '', placed = '';
  function place(c, lift) {
    const up = c < 0 ? -c : 0, key = c + ' ' + lift; if (key === placed) return false; placed = key;
    car.position.set(c < 0 ? -up * Math.cos(ANG) : c, up * Math.sin(ANG) + T + lift, -WOUT / 2); car.rotation.z = -ANG * clamp(0.5 - c / 42); return true;   // the nose levels out over one wheelbase
  }
  function show(game, t, dt, colors) {
    let changed = game.state !== state; if (changed && game.state === S.RACE_READY && run.c > START) run.back = 0; state = game.state;
    const lines = game.lcd.join('\n'); if (lines !== text) { text = lines; drawLCD(lcd.ctx, game.lcd, colors); lcd.tex.needsUpdate = changed = true; }
    const g = game.gateOpen ? Math.min(90, angle + dt * 600) : Math.max(0, angle - dt * 600); if (g !== angle) changed = true; angle = g; gate.rotation.x = g * Math.PI / 180;
    if (run.back < 1) { run.back = Math.min(1, run.back + dt / 0.55); changed = place(STOP + (START - STOP) * (1 - (1 - run.back) ** 3), Math.sin(run.back * Math.PI) * 46) || changed; if (run.back === 1) Object.assign(run, { c: START, v: 0, broke: false }); }
    else {
      if (angle > 35 || run.c > START) for (let n = 0; n < 8; n++) {
        const h = dt / 8; run.v = run.c >= 0 && Math.abs(run.v) <= 290 * h ? 0 : run.v + (run.c < 0 ? ROLL : -290 * Math.sign(run.v)) * h; run.c += run.v * h;
        if (!run.broke && run.c >= BREAK) { run.broke = true; game.beamBreak(t); }
        if (run.c > STOP) { run.c = STOP; run.v = Math.abs(run.v) < 60 ? 0 : -run.v * 0.25; }
      }
      changed = place(run.c, 0) || changed;
    }
    for (const n in leds) leds[n].emissiveIntensity = game.light === n ? 3 : 0;
    beam.material.opacity = game.armed ? 0.85 : 0; return changed;
  }
  // The button goes down and stays down while it is held
  const top = cap.position.y, dip = down => { cap.position.y = down ? top - 1.8 : top; };
  return { group: race, gate, beam, lcd, lcdGlass, leds, cap, car, run, WOUT, T, show, dip };
}

// Basys 3 with a keypad, a character LCD and a servo. No CAD for these: outlines are approximate, only the layout is the project's
export function vending() {
  const g = new THREE.Group(), PCB = mat('#1c1e22', 0.5), board = new THREE.Group(); board.position.set(64, 0, 78); g.add(board);
  box(board, [-63, 63], [-41, 41], [5, 6.6], PCB, 0.6); for (const x of [-58, 58]) for (const y of [-36, 36]) { cyl(board, 3, 5, WHITE, x, 2.5, -y); cyl(board, 2.6, 1.2, STEEL, x, 7, -y); }
  const seg = screen(50, 17, 16); box(board, [-46, 6], [-13, 6], [6.6, 14], BLACK, 0.4); glass(board, seg, 1.4, -20, 14.06, 3.5).rotation.x = -Math.PI / 2;
  box(board, [18, 36], [8, 26], [6.6, 8.8], DARK, 0.4); box(board, [20.5, 33.5], [10.5, 23.5], [8.8, 9.3], STEEL, 0.3);
  const leds = [], switches = [];
  for (let i = 0; i < 16; i++) {
    const x = -53 + i * 7.05, m = mat('#e9e6d4', 0.3, { emissive: '#7dff5a', emissiveIntensity: 0 });
    box(board, [x, x + 4.6], [-37, -27], [6.6, 10.6], DARK, 0.3); const sw = new THREE.Group(); board.add(sw); box(sw, [x + 1.2, x + 3.4], [-36, -32.4], [10.6, 14.6], WHITE, 0.4); box(board, [x + 1.3, x + 3.3], [-22.6, -21], [6.6, 7.4], m, 0.2); leds.push(m); switches.push(sw);
  }
  const pads = [[38, -4], [38, 5.5], [38, -13.5], [29, -4], [47, -4]].map(([x, y]) => { box(board, [x - 3, x + 3], [y - 3, y + 3], [6.6, 9.4], STEEL, 0.4); return cyl(board, 1.8, 2, BLACK, x, 10.2, -y); });
  for (const y of [-14, 12]) { box(board, [-67, -58], [y - 8, y + 8], [6.6, 12], BLACK, 0.4); box(board, [58, 67], [y - 8, y + 8], [6.6, 12], BLACK, 0.4); }
  box(board, [-46, -36], [31, 42], [6.6, 11], STEEL, 0.6); box(board, [2, 32], [30, 42], [6.6, 18], mat('#28409a', 0.45), 0.8); box(board, [-26, -12], [31, 44], [6.6, 13], STEEL, 0.6);
  // The page lays its own buttons over the keys: 16 mm apart, three across, with 0 on its own below
  const pad = new THREE.Group(), keys = {}; pad.position.set(147, 0, 47); g.add(pad); box(pad, [-4, 52], [-68, 4], [0, 1.6], PCB, 0.6);
  ['123', '456', '789', ' 0 '].forEach((row, r) => [...row].forEach((k, c) => { if (k !== ' ') keys[k] = box(pad, [c * 16 + 1.2, c * 16 + 14.8], [-r * 16 - 14.8, -r * 16 - 1.2], [1.6, 7], WHITE, 1); }));
  const lcd = screen(65, 16, 14); box(g, [22, 106], [-24, 12], [0, 1.6], GREEN, 0.4); box(g, [28, 100], [-19, 7], [1.6, 8.6], BLACK, 0.8); glass(g, lcd, 0.95, 64, 8.7, 6).rotation.x = -Math.PI / 2;
  const servo = new THREE.Group(); servo.position.set(170, 0, 0); g.add(servo); box(servo, [-6, 17], [-6, 6], [0, 22], BLUE, 0.8); box(servo, [-11, 22], [-6, 6], [14, 16.5], BLUE, 0.5); cyl(servo, 5.5, 4, BLUE, 0, 24, 0);
  const arm = new THREE.Group(); arm.position.y = 27; servo.add(arm); box(arm, [-3, 17], [-2.4, 2.4], [0, 1.6], WHITE, 0.6); cyl(arm, 3.4, 2.2, WHITE, 0, 0.8, 0);
  wire(g, [[42, 3, 24], [42, 6, 30], [40, 6, 36], [40, 12, 42]], YELLOW, 1.4); wire(g, [[131, 9, 66], [137, 5, 66], [140, 3, 66], [144, 2, 66]], RED, 1.4); wire(g, [[131, 9, 90], [139, 4, 96], [182, 2, 118], [205, 2, 60], [196, 6, 8], [187, 8, 0]], ORANGE, 1.1);
  // Puts the machine's state on the model. True while something is still changing, so the page knows to draw again
  let lastLcd = '', lastDigits = '';
  function show(v, { instant = false, ease = false, digits = ['#ff4433', '#2a1614', '#0d0d0f'], screen = { on: '#10261a', off: '#c3e272', ghost: '#bddc6c' } } = {}) {
    let changed = false; const text = v.lcd.join('\n'), d = [v.digits[0], v.digits[1], v.change === null ? null : Math.floor(v.change / 10), v.change === null ? null : v.change % 10];
    if (text !== lastLcd) { lastLcd = text; drawLCD(lcd.ctx, v.lcd, { ...screen, cols: 16, rows: 2 }); lcd.tex.needsUpdate = changed = true; }
    if (d.join() !== lastDigits) {
      lastDigits = d.join(); const c = seg.ctx, u = c.canvas.width / 50, bars = [[2, 0, 6, 1.5], [7, 1, 1.5, 5.4], [7, 7.4, 1.5, 5.4], [2, 12.3, 6, 1.5], [1.4, 7.4, 1.5, 5.4], [1.4, 1, 1.5, 5.4], [2, 6.15, 6, 1.5]]; c.fillStyle = digits[2]; c.fillRect(0, 0, 800, 272);
      d.forEach((n, i) => bars.forEach(([x, y, w, h], s) => { c.fillStyle = n !== null && SEG[n][s] === '0' ? digits[0] : digits[1]; c.fillRect((1.4 + i * 12.3 + x) * u, (1.6 + y) * u, w * u, h * u); })); seg.tex.needsUpdate = changed = true;
    }
    const a = v.servo ? -Math.PI / 2 : 0; if (Math.abs(arm.rotation.y - a) > 0.01) { arm.rotation.y += (a - arm.rotation.y) * (instant ? 1 : 0.2); changed = true; }
    leds.forEach(m => { m.emissiveIntensity = v.leds ? 1.8 : 0; });
    for (const [n, item] of [[14, 'pop'], [13, 'candy']]) { const at = switches[n].position, z = v.sw === item ? -4.6 : 0; if (ease && !instant && Math.abs(at.z - z) > 0.05) { at.z += (z - at.z) * 0.3; changed = true; } else at.z = z; }   // SW0 is the last one on the right
    return changed;
  }
  return { group: g, board, pad, seg, lcd, leds, switches, confirm: pads[1], keys, servo, arm, show };
}
