// The Line prototype: one strip of tape down the page, and the CAD robot that is put together and then drives it.
import * as THREE from 'three';
import { loadRobot, REAR } from './robot.js';
import { follow } from './follow.js';
import { Vending, SEG } from './vending.js';
import { drawLCD } from './lcd.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)], root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
const svg = (tag, attrs, parent) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };

/* ---------- The tape ---------- */

// Straight runs joined by arcs. Gives the SVG path and points [x, y, heading] every `gap` pixels
function track(x, y, gap) {
  const parts = [], out = { d: `M${x} ${y}`, points: [] }; let a = Math.PI / 2;
  out.run = len => { if (len <= 0) return; const [X, Y, A] = [x, y, a]; parts.push([len, s => [X + Math.cos(A) * s, Y + Math.sin(A) * s, A]]); [x, y] = parts.at(-1)[1](len); out.d += `L${x.toFixed(2)} ${y.toFixed(2)}`; };
  out.turn = (angle, r) => {                                                                   // clockwise is positive, y points down
    const A = a, side = Math.sign(angle), cx = x - r * side * Math.sin(a), cy = y + r * side * Math.cos(a);
    parts.push([Math.abs(angle) * r, s => [cx + r * side * Math.sin(A + side * s / r), cy - r * side * Math.cos(A + side * s / r), A + side * s / r]]);
    [x, y] = parts.at(-1)[1](Math.abs(angle) * r); a += angle; out.d += `A${r} ${r} 0 0 ${side > 0 ? 1 : 0} ${x.toFixed(2)} ${y.toFixed(2)}`;
  };
  out.cross = (X, Y, r) => { const D = Math.abs(X - x), side = X < x ? 1 : -1, t = D >= 2 * r ? Math.PI / 2 : Math.acos(1 - D / (2 * r)); out.run(Y - r * Math.sin(t) - y); out.turn(side * t, r); out.run(D - 2 * r); out.turn(-side * t, r); };
  out.end = (X, Y, r) => { out.run(Y - r - y); out.turn(-Math.PI / 2, r); out.run(X - x); return out.sample(); };
  out.sample = () => { let at = 0; for (const [len, f] of parts) { for (; at < len; at += gap) out.points.push(f(at)); at -= len; } return out.points; };
  return out;
}

const steps = $$('.step[data-group]'), intro = $('[data-intro]'), land = $('[data-land]'), lanes = $$('[data-lane]'), stage = $('#stage');
let W, H, mm, road, first, stop, records, at, wide, eye, box, anchor, landing, takeoff, longest;

// The robot seen from above, in mm around its rear axle: behind, ahead, and out to each side. Read from the CAD once it has loaded
let body = [-65, 185, -90, 90], bodyGrid = null;
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), WANDER = 5;       // WANDER: mm the outline is widened by; route() measures how far it really swings off the tape
// The box around every title, paragraph, picture, button and model, in page pixels: [left, top, right, bottom]
function boxes() {
  const r = document.createRange(), out = [], add = (el, q) => { if (q.width > 1 && q.height > 1) out.push([q.left, q.top + scrollY, q.right, q.bottom + scrollY, el]); };
  for (const el of $$('main :is(h1, h2, h3, p, li, small, figcaption, summary, td, label, button, .mail, .strip a)')) if (!el.closest('.sr, dialog, .pc, .hint, [hidden], ul:not(.bill, .parts) > li:has(h3)') && !(el.matches('li') && el.querySelector('svg')) && !(W > 1080 && el.closest('.parts'))) { r.selectNodeContents(el); add(el, r.getBoundingClientRect()); }
  for (const el of $$('main :is(img, video, svg, input, canvas:not(#stage), .pc)')) if (!el.closest('dialog, .pc *, .hint, button') && !['tape', 'trail', 'leaders'].includes(el.id) && el.checkVisibility()) add(el, el.getBoundingClientRect());
  return out;
}
// How much more than 40 px the robot's body and the tape keep from the nearest box along some points, up to ENOUGH. It gives up once it is below `floor`
const ENOUGH = 4;
function space(points, rects, floor) {
  bodyGrid ||= span(body[0] - WANDER, body[1] + WANDER, 9).flatMap((f, i) => span(body[2] - WANDER, body[3] + WANDER, 6).filter((s, j) => !(i % 9 && j % 6)).map(s => [f, s]));   // its edge is enough: nothing gets inside without crossing it
  let least = ENOUGH; const half = 9.5 * mm + 40, reach = Math.hypot(Math.max(-body[0], body[1]) + WANDER, Math.max(-body[2], body[3]) + WANDER) * mm;
  for (const [x, y, a] of points) { const c = Math.cos(a) * mm, s = Math.sin(a) * mm; for (const [l, t, r, b, el] of rects) {                    // no Math.hypot in here: it is ten times slower, and this runs a million times
    const u = l > x ? l - x : x > r ? x - r : 0, v = t > y ? t - y : y > b ? y - b : 0, far = Math.sqrt(u * u + v * v); if (far > reach + 60 + least) continue; least = Math.min(least, far - half); if (least < floor) return least;
    let near = 1e9; for (const [f, o] of bodyGrid) { const X = x + f * c - o * s, Y = y + f * s + o * c, u = l > X ? l - X : X > r ? X - r : 0, v = t > Y ? t - Y : Y > b ? Y - b : 0; near = Math.min(near, u * u + v * v); }
    least = Math.min(least, Math.sqrt(near) - (el.className === 'mail' ? 60 : 40)); } }
  return least;
}
// Where the tape crosses from one side of the page to the other before section `el`: as high as what is above allows, so the robot is
// straight again before the section's title. A section that leaves too little room gets more above its title
const extra = new Map(), slack = new Map(), found = new Map();                                                    // what the robot's real path turned out to need: room above a section's title, and how far to lower a crossing below what is above it
const reroute = () => { extra.clear(); slack.clear(); found.clear(); };
function crossing(el, from, to, r) {
  let room = extra.get(el) || 0; const lower = slack.get(el) || 0; el.style.setProperty('--room', room + 'px');
  for (let n = 0; ; n++) {
    const top = box(el).top, rects = boxes().filter(q => q[3] > top - 4 * r && q[1] < top + 3 * r); let best = [-1e9, top];
    for (const dy of span(-1.2 * r, 0.5 * r, 42)) { if (dy < found.get(el)) continue; const t = track(from, top - 3 * r, r / 10), Y = top + dy; t.cross(to, Y, r); t.run(top + 2.5 * r - Y - r); const s = space(t.sample(), rects, best[0]); if (s > best[0] + 0.5) best = [s, Y, dy]; if (s >= 1) break; }
    if (best[0] >= 1 || n === 7) { extra.set(el, room); found.set(el, best[2] - 1); return best[1] + lower; }
    room += Math.ceil(4 - best[0]); el.style.setProperty('--room', room + 'px');
  }
}

let landMid = 0;
function landingStep() {
  const film = $('.film'), video = $('#lap').offsetHeight, pad = parseFloat(getComputedStyle(land).paddingLeft); land.style.setProperty('--below', film.offsetHeight - video + 'px');
  const words = $('h2', land).offsetHeight + $('p', land).getBoundingClientRect().bottom - $('h2', land).getBoundingClientRect().bottom + (wide ? 24 : 22), shown = wide ? Math.min(W * 0.36, 620) : W - pad - 10 - (W - 2 * pad) * 0.277;
  land.style.setProperty('--film', shown + 'px'); const figure = film.offsetHeight; land.style.removeProperty('--film');
  return box(land).top + Math.max(H * 0.54, words + figure + H * (wide ? 0.06 : 0.09) + 120) / 2;
}
// Heights come from the small and large viewport, which stay the same when a phone's address bar slides away
const small = $('#svh'), pageHeight = () => $('main').getBoundingClientRect().bottom + scrollY;
function layout(tries = 0) {
  root.style.setProperty('--w', root.clientWidth + 'px');
  if (W !== root.clientWidth || H !== small.offsetHeight) reroute(); W = root.clientWidth; H = small.offsetHeight; wide = W > 760;
  const Y = scrollY, stem = $('.hero .stem'), em = parseFloat(getComputedStyle(stem).fontSize), foot = stem.getBoundingClientRect();
  box = el => { const b = el.getBoundingClientRect(); return { top: b.top + Y, bottom: b.bottom + Y, mid: (b.top + b.bottom) / 2 + Y, height: b.height, right: b.right }; };
  const tape = parseFloat(getComputedStyle($('#tape')).strokeWidth), css = getComputedStyle($('#drive')), pad = parseFloat(css.paddingLeft), edge = wide ? pad : 6, lane = (wide ? 186 : 150) * tape / 19, r = 250 * tape / 19, side = { right: W - edge - lane / 2, left: edge + lane / 2 };
  mm = tape / 19; anchor = wide ? [W * 0.6, H * 0.54] : [W / 2, H * 0.335];
  eye = wide ? 0.5 : 0.7;                                                                       // the height on screen where a step counts as current; on phones the text sits under the robot
  takeoff = box(steps.at(-1)).top + box(steps.at(-1)).height * (wide ? 0.5 : 0.8) - H * eye; // wide: down on the tape before the video is in the middle of the screen. The step's height is counted without the map and the larger video, so the flight stays the same
  landMid = landingStep(); landing = landMid - H * (wide ? 0.62 : eye);

  // It leaves the title as the last i's own stem, as wide as the letter draws it (read from the font: left edge and width in em, at each width of the type),
  // passes the strip, then widens to the tape on its way to the edge of the page
  const [bearing, thick] = wide ? [0.0786, 0.083] : [0.0742, 0.0789], stemW = thick * em, x0 = foot.left + bearing * em + stemW / 2, y0 = foot.top + Y + foot.height * 878 / 1088 - 4, strip = box($('.strip')), X = W - pad - (wide ? 0.077 / 4.42 : 0.07 / 2.17) * (W - 2 * pad);
  root.style.setProperty('--stem-x', x0 - stemW / 2 + 'px'); root.style.setProperty('--stem-w', stemW + 'px');
  const head = track(x0, y0, 3), bend = Math.abs(X - x0), reach = r * Math.sin(bend >= 2 * r ? Math.PI / 2 : Math.acos(1 - bend / (2 * r))); head.run(strip.bottom + 10 - y0); head.cross(X, strip.bottom + 10 + reach, r);
  const top = head.sample(), from = strip.bottom, till = top.at(-1)[1], half = y => mix(stemW, tape, smooth((y - from) / (till - from))) / 2;
  $('#tape .head').setAttribute('d', 'M' + [...top.map(([x, y, a]) => [x + Math.sin(a) * half(y), y - Math.cos(a) * half(y)]), ...top.toReversed().map(([x, y, a]) => [x - Math.sin(a) * half(y), y + Math.cos(a) * half(y)])].map(p => p.map(n => n.toFixed(2)).join(' ')).join('L') + 'Z');
  road = track(X, till - 1, 3);
  const touch = landing + H * 0.36;                                                             // where the rear axle meets the tape
  road.cross(side.right, touch - r * 0.75, r);
  const crossed = []; lanes.reduce((from, el) => { if (el.dataset.lane !== from) crossed.push(el), road.cross(side[el.dataset.lane], crossing(el, side[from], side[el.dataset.lane], r), r); return el.dataset.lane; }, 'right');
  const finish = box($('#finish')); road.end(finish.right, finish.mid, r); road.points.unshift(...top);
  first = road.points.findIndex(p => p[1] >= touch);
  // The robot cuts inside each turn. Where its real path comes too near something after a crossing, that section gets the missing room and the route is drawn again
  if (tries < 8) { const path = follow(road.points.slice(first).map(p => [p[0] / mm, p[1] / mm]), { kp: 0.12, kd: 0.03 }).filter((p, i) => i % 8 === 0).map(p => [p.x * mm, p.y * mm, p.angle]), rects = boxes(); let short = false;
    for (const el of crossed) { const t = box(el).top, near = q => q > t - 3 * r && q < t + parseFloat(getComputedStyle(el).paddingTop) + r, s = space(path.filter(p => near(p[1])), rects.filter(q => el.contains(q[4]) && near(q[1]))); if (s < 0) { short = true; extra.set(el, parseFloat(el.style.getPropertyValue('--room')) + Math.ceil(6 - s)); }
      const up = space(path.filter(p => p[1] > t - 3 * r && p[1] < t + r), rects.filter(q => !el.contains(q[4]) && q[3] < t && q[3] > t - 3 * r)); if (up < 0) { short = true; slack.set(el, (slack.get(el) || 0) + Math.ceil(10 - up)); } }
    if (short) return layout(tries + 1); }

  for (const id of ['#tape', '#trail']) $(id).setAttribute('height', pageHeight());
  $('#tape path').setAttribute('d', road.d);

  // stop[i]: how far to scroll before the rear axle is at point i. It keeps the robot near the same height on screen,
  // and keeps the page moving while the tape runs sideways
  stop = new Float64Array(road.points.length); let s = landing;
  for (let i = first; i < stop.length; i++) { stop[i] = s; const dy = i + 1 < stop.length ? road.points[i + 1][1] - road.points[i][1] : 0, drift = road.points[i][1] - s - H * 0.36; s += Math.max(3 * 0.42, dy + 3 * drift / 500); }
  const over = Math.max(0, stop.at(-1) - (pageHeight() - stage.clientHeight) + 2), window_ = Math.max(1, over * 3.2);
  for (let i = first; i < stop.length; i++) stop[i] -= over * smooth(1 - (stop.at(-1) - stop[i]) / window_);
  for (let i = first + 1; i < stop.length; i++) stop[i] = Math.max(stop[i], stop[i - 1]);
  drive(); size(); digits(); map(); dirty = true;
}

/* ---------- Driving ---------- */

const gains = { kp: 0.12, kd: 0.03 };
function drive() {
  records = follow(road.points.slice(first).map(p => [p[0] / mm, p[1] / mm]), gains);
  at = new Uint32Array(road.points.length - first); for (let i = 0, k = 0; i < at.length; i++) { while (k < records.length - 1 && records[k].at < i) k++; at[i] = k; }
  let d = '', far = 0; records.forEach((p, i) => { const q = records[i - 1] || p; p.far = far += Math.hypot(p.x - q.x, p.y - q.y) * mm; d += `${d ? 'L' : 'M'}${(p.x * mm).toFixed(1)} ${(p.y * mm).toFixed(1)}`; });
  const path = $('#trail path'); path.setAttribute('d', d); longest = path.getTotalLength(); path.style.strokeDasharray = longest;
  const lost = records.filter(p => p.lost === 3).length, busy = Math.abs(records.reduce((n, p, i) => n + Math.abs(p.pulse - (records[i - 1] || p).pulse), 0) / records.length);
  $('#verdict').textContent = !records.finished ? 'It loses the tape for good on the way down this page.' : lost ? `It runs off the tape ${lost === 1 ? 'once' : lost + ' times'} on this page and swings back to find it.` : busy > 25 ? 'It never loses the tape, but the wheels never stop hunting.' : 'It never loses the tape.';
  dirty = true;
}
for (const input of $$('[data-gain]')) input.addEventListener('input', () => { gains[input.dataset.gain] = +input.value; showGains(); });
function showGains() { for (const i of $$('[data-gain]')) { i.value = gains[i.dataset.gain]; i.nextElementSibling.value = gains[i.dataset.gain].toFixed(2); } drive(); }
$('#reset-gain').onclick = () => { Object.assign(gains, { kp: 0.12, kd: 0.03 }); showGains(); };

/* ---------- The robot on screen ---------- */

// Camera for each stop on the way down: pixels per mm at 1440 x 900, the CAD point held at the anchor, and the two angles
const SHOTS = [
  [1.9, 100, 20, 60, -45, 35.264], [1.72, 100, 8, 62, -45, 35.264],
  [2.75, 62, -44, 96, -38, 33], [2.35, 104, -14, 26, -128, 24, 0.055], [2.35, 150, -8, 76, -40, 32], [2.7, 172, -30, 76, -64, 25], [2.1, 92, 58, 76, -48, 32], [2.35, 95, 52, 76, -45, 35.264], [2.7, 100, 24, 76, -45, 35.264],
];
let renderer, scene, camera, holder, bot, dirty = true, shown = -1, turn = { az: 0, el: 0 };
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), v = new THREE.Vector3(), deg = Math.PI / 180;
const labels = steps.map(el => $$('[data-at]', el)), partOf = new Map();

function size() {
  if (!bot) return;
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  Object.assign(camera, { left: 0, right: w, top: 0, bottom: -h }); camera.updateProjectionMatrix(); bot.mats.shared.uRes.value.set(w, h);
  bot.mats.width.value = wide ? 1.3 : 1;
}

// Puts CAD point `focus` at (x, y) on screen, at k pixels per millimetre
function place(x, y, k, focus, q) { holder.quaternion.copy(q); holder.scale.setScalar(k); holder.position.set(x, -y, 0); bot.root.position.set(-focus[0], -focus[1], -focus[2]); }

function assemble(pos, real = scrollY) {
  const c = pos + H * eye, centre = [H * eye, box2.intro, ...box2.steps.map(b => b.mid), box2.land];
  let i = centre.findIndex(y => y > c) - 1; if (i < 0) i = centre.length - 2;
  const part = calm ? 0 : smooth((c - centre[i]) / (centre[i + 1] - centre[i])), shot = SHOTS[i].slice(0, 6).map((a, n) => n ? mix(a, SHOTS[i + 1][n], part) : a * (SHOTS[i + 1][0] / a) ** part);
  // Each step assembles its group on the way up the screen, then moves what it built
  const step = box2.steps.findIndex(b => c < b.bottom), b = box2.steps[step], u = b ? clamp((c - b.top) / b.height) : 1, busy = b && c > b.top;
  const t = step < 0 ? 6 : !busy ? step : step + (calm ? 1 : clamp(u / 0.66)), demo = calm || !busy ? 0 : clamp((u - 0.62) / 0.38), group = busy ? steps[step].dataset.group : null;
  const weight = group ? smooth(Math.min(u, 1 - u) / 0.16) : 0;
  for (const g of ['chassis', ...steps.map(s => s.dataset.group)]) bot.mats.fade(g).value = g === group ? 0 : 0.66 * weight;

  stage.classList.toggle('upper', !wide && c > box2.intro - H * 0.35 && pos < takeoff);
  const wideOpen = [W * (W < 1081 ? 0.57 : 0.52), H * 0.47], base = Math.min(W / 720, H / 900, W / (wide ? 1440 : 720)) * (wide ? 1 : 1.02), spread = calm ? (c < box2.intro ? 1 : 0) : 1 - smooth(wide ? (c - H * eye) / (box2.intro - H * eye) * 1.35 : ((c - H * eye) / (box2.intro - H * eye) - 0.2) * 1.5);
  let [k, x, y, z, az, el] = shot; k *= base; const nudge = wide ? W * mix(SHOTS[i][6] || 0, SHOTS[i + 1][6] || 0, part) : 0;
  E.set((el + turn.el) * deg, (az + turn.az) * deg, 0, 'XYZ'); Q.setFromEuler(E);
  if (!wide) bot.mats.fade('cover').value = Math.max(bot.mats.fade('cover').value, smooth(spread * 1.6 - 0.4));
  for (const p of bot.parts) if (p.group === 'cover') p.node.visible = wide || bot.mats.fade('cover').value < 0.99;         // faded out completely it would still cut yellow lines through the parts behind it
  // Before it is put together its parts float across the whole screen, in front of the title. On a phone they fill the space below the title, and scroll with the page until they reach their place on the screen
  const room = box2.room, fits = Math.min(1, room.w / (420 * k), room.h / ((wide ? 480 : 540) * k)); if (!wide) k *= mix(1, fits, spread);
  let [ax, ay] = wide ? [mix(anchor[0] + nudge, wideOpen[0], spread), mix(anchor[1], wideOpen[1], spread)] : [mix(anchor[0], room.x, spread), Math.max(anchor[1], room.y - real)], focus = [x, y, z];
  const e = calm ? 0 : smooth((pos - takeoff) / (landing - takeoff));
  if (e > 0) {                                                                                  // down onto the tape, seen from above
    const p = road.points[first], w = smooth(e); Q2.setFromAxisAngle(v.set(0, 0, 1), -p[2]).multiply(new THREE.Quaternion().setFromAxisAngle(v.set(1, 0, 0), Math.PI / 2)); Q.slerp(Q2, w);
    k = k * (mm / k) ** w; focus = [mix(x, REAR, w), mix(y, 0, w), mix(z, 76.2, w)]; ax = mix(ax, p[0], w); ay = mix(ay, H * 0.36, w);
  }
  const gear = group === 'gearbox' || group === 'drive' ? -demo * 3.4 : 0, servo = group === 'steering' ? Math.sin(demo * Math.PI * 2) * 0.55 : 0;
  bot.pose({ t, motor: gear, servo, roll: 0, burst: spread ? { k: spread, x: Math.max(1, (wide ? W * 0.86 : room.w * 0.8) / (300 * k)), y: Math.max(1, (wide ? H * 0.68 : room.h * 0.76) / (400 * k)), push, view: Q, back: Q.clone().invert() } : 0 });
  place(ax, ay, k, focus, Q); if (wide) ax += beside(real, k, spread) * (1 - e);
  callouts(group && wide && W > 1080 ? step : -1, smooth((Math.min(u, 1 - u) - 0.14) / 0.12), k, focus, ax, ay);
}

// From the moment the first step's text can be on screen, no part of the robot is left of the text column's edge. Loose parts move over one by one while the robot is spread out, after that the
// whole robot moves, so the CAD positions stay true
function beside(real, k, spread) {
  const q = smooth(real / box2.enter); if (!q) return 0;
  v.set(1, 0, 0).applyQuaternion(Q2.copy(Q).invert()); const ex = v.x, ey = v.y, ez = v.z, over = []; let most = 0;
  bot.parts.forEach((p, i) => {
    const { min, max } = p.box, mid = (a, n) => (min[a] + max[a]) / 2 + p.offset[n] + bot.root.position[a], half = a => (max[a] - min[a]) / 2;
    const l = holder.position.x + k * (ex * mid('x', 0) + ey * mid('y', 1) + ez * mid('z', 2) - Math.abs(ex) * half('x') - Math.abs(ey) * half('y') - Math.abs(ez) * half('z'));
    most = Math.max(most, over[i] = Math.max(0, box2.column - l));
  });
  bot.parts.forEach((p, i) => { const d = over[i] * q * spread / k; if (!d) return; [ex, ey, ez].forEach((c, n) => { p.offset[n] += c * d; p.node.matrix.elements[12 + n] += c * d; }); });
  const all = most * q * (1 - spread); holder.position.x += all; return all;
}

// On the opening screen a part that would sit behind the intro moves right or down, and a small one on the title's wheel moves off it the shortest way
const push = new Map();
function clearText() {
  push.clear(); if (!bot || !wide) return;
  const intro = $('.hero p').getBoundingClientRect(), wheel = $('.apos').getBoundingClientRect(), Y = scrollY, c = new THREE.Vector3(); assemble(0, 0);
  const k = holder.scale.x, on = (q, b, m) => b[0] < q.right + m && b[2] > q.left - m && b[1] < q.bottom + Y + m && b[3] > q.top + Y - m;
  for (const p of bot.parts) {
    const b = [1e9, 1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) { c.set(p.box[i & 1 ? 'max' : 'min'].x + p.offset[0], p.box[i & 2 ? 'max' : 'min'].y + p.offset[1], p.box[i & 4 ? 'max' : 'min'].z + p.offset[2]).add(bot.root.position).applyQuaternion(holder.quaternion).multiplyScalar(k).add(holder.position); b[0] = Math.min(b[0], c.x); b[2] = Math.max(b[2], c.x); b[1] = Math.min(b[1], -c.y); b[3] = Math.max(b[3], -c.y); }
    if (on(intro, b, 24)) { const r = intro.right + 24 - b[0], d = intro.bottom + Y + H * 0.072 - b[1]; push.set(p, r < d ? [r / k, 0] : [0, -d / k]); }
    else if (on(wheel, b, 4) && b[2] - b[0] < W * 0.18) push.set(p, [[wheel.right + 12 - b[0], 0], [wheel.left - 12 - b[2], 0], [0, wheel.top + Y - 12 - b[3]], [0, wheel.bottom + Y + 12 - b[1]]].sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0].map((n, i) => (i ? -n : n) / k));
  }
  dirty = true;
}

function callouts(step, alpha, k, focus, ax, ay) {
  let d = ''; const X = Math.min(W * 0.8, W - 280), seen = [];
  labels.forEach((list, i) => list.forEach(el => {
    const on = i === step && alpha > 0; el.style.opacity = on ? alpha : 0; el.style.position = W > 1080 ? 'fixed' : ''; if (W <= 1080) el.style.opacity = 1; if (!on) return;
    const p = partOf.get(el) || partOf.set(el, bot.parts.find(p => p.node.userData.path.includes(el.dataset.at))).get(el); const off = (el.dataset.off || '0,0,0').split(',').map(Number); p.box.getCenter(v); v.set(v.x + p.offset[0] + off[0] - focus[0], v.y + p.offset[1] + off[1] - focus[1], v.z + p.offset[2] + off[2] - focus[2]).applyQuaternion(Q).multiplyScalar(k);
    seen.push({ el, x: ax + v.x, y: ay - v.y });
  }));
  seen.sort((a, b) => a.y - b.y).forEach((s, i) => { s.ly = i ? Math.max(s.y, seen[i - 1].ly + 34) : s.y; });
  for (const { el, x, y, ly } of seen) { el.style.transform = `translate(${X}px, ${ly}px) translateY(-50%)`; el.style.left = el.style.top = 0; d += `M${x} ${y}H${X - 44}L${X - 12} ${ly}`; }
  leaders.innerHTML = d ? `<path d="${d}" fill="none" opacity="${alpha}"/>` + seen.map(s => `<circle cx="${s.x}" cy="${s.y}" r="3.5" opacity="${alpha}"/>`).join('') : '';
}
const leaders = $('#leaders'), live = Object.fromEntries($$('[data-live]').map(el => [el.dataset.live, el]));

function index(pos) { let lo = first, hi = stop.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (stop[m] <= pos) lo = m; else hi = m - 1; } return lo + (lo + 1 < stop.length ? clamp((pos - stop[lo]) / (stop[lo + 1] - stop[lo] || 1)) : 0); }

function roll(pos) {
  if (calm) { const c = pos + H / 2, el = lanes.findLast(s => box(s).top <= c) || lanes[0]; pos = el === lanes.at(-1) ? stop.at(-1) : Math.min(box(el).top + Math.min(H, box(el).height) * 0.45 - H * 0.36, stop.at(-1)); }
  const i = index(pos) - first, a = records[at[Math.floor(i)]], b = records[Math.min(at[Math.min(at.length - 1, Math.floor(i) + 1)], records.length - 1)], f = i % 1, x = mix(a.x, b.x, f) * mm, y = mix(a.y, b.y, f) * mm, angle = mix(a.angle, b.angle, f), far = mix(a.far, b.far, f);
  Q.setFromAxisAngle(v.set(0, 0, 1), -angle).multiply(Q2.setFromAxisAngle(v.set(1, 0, 0), Math.PI / 2));
  for (const g of ['chassis', ...steps.map(s => s.dataset.group)]) bot.mats.fade(g).value = 0;
  bot.pose({ t: 6, motor: -far / mm / 31.5 / 2.5, servo: mix(a.pulse, b.pulse, f) === 1500 ? 0 : (mix(a.pulse, b.pulse, f) - 1500) / 1856 * Math.PI, roll: -far / mm / 21.5, burst: 0 });
  place(x, y - scrollY, mm, [REAR, 0, 76.2], Q); callouts(-1);
  $('#trail path').style.strokeDashoffset = longest - far;
  for (const k in live) { const t = Math.round(a[k]); if (live[k].textContent !== `${t}`) live[k].textContent = t; }
}

let box2;
const links = $$('.map nav a').filter(a => a.offsetParent && a.hash), cart = $('.cart');
function whereabouts(pos) {
  const tops = links.map((a, n) => !n ? H * 0.35 : a.hash === '#contact' ? Math.min(box2.ids['#contact'], box2.tall - H) : box2.ids[a.hash]), c = pos + H * 0.35; let i = tops.findLastIndex(y => y <= c + (pos + innerHeight > box2.tall - 4 ? H : 0)); i = Math.max(0, i);
  // The cart is exactly under a link where a click on that link lands, and in between on the way
  const land = links.map((a, n) => n ? Math.min(box2.lands[a.hash], box2.tall - innerHeight) : 0), k = calm ? i : Math.max(0, land.findLastIndex(y => y <= pos + 1)), next = calm ? k : Math.min(k + 1, links.length - 1), f = k === next ? 0 : clamp((pos - land[k]) / (land[next] - land[k])), centre = a => a.offsetLeft + a.offsetWidth / 2;
  cart.style.transform = `translateX(${mix(centre(links[k]), centre(links[next]), f) - cart.clientWidth / 2}px)`;
  links.forEach((a, n) => n === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
}
function measure() {
  const text = document.createRange(), column = Math.max(...$$('.step:not([data-land]) > h2, .step:not([data-land]) > p').map(el => { text.selectNodeContents(el); return text.getBoundingClientRect().right; }), parseFloat(getComputedStyle($('.hero')).paddingLeft) + Math.max(W * 0.27, 240)) + 24;
  const under = box($('.hero h1')).bottom, h = H * 0.54;                                        // the space for the parts on a phone
  box2 = { tall: pageHeight(), lands: Object.fromEntries(links.map(a => { const s = $(a.hash); return [a.hash, box(s).top - $('.map').offsetHeight - (parseFloat(getComputedStyle(s).scrollMarginTop) || 0)]; })), column, enter: Math.max(1, box($('h2', intro)).top - H), room: { x: W / 2, y: under + h * 0.53, w: W, h }, intro: box(intro).mid, steps: steps.map(box), land: landMid, ids: Object.fromEntries(links.map(a => [a.hash, box($(a.hash)).top])) };
}

let before = 0; const wheel = $('.apos .wh');                                                 // the title's wheel turns a little with the page
function frame(now) {
  requestAnimationFrame(frame);
  const real = scrollY, dt = Math.min(50, now - before); before = now;
  if (Math.abs(real - shown) > 0.4) { shown = calm || shown < 0 || Math.abs(real - shown) > H * 1.6 ? real : mix(shown, real, 1 - Math.exp(-dt / 70)); dirty = true; } else if (!dirty) return;
  whereabouts(shown); dirty = false; if (!calm && shown < H * 1.5) wheel.style.rotate = shown * 0.12 + 'deg';
  if (!bot) return;
  const driving = shown >= (calm ? takeoff : landing);                                       // with reduced motion there is no flight in between
  // Pinned while it is being built. Once it drives it belongs to the page, so it never slips off the tape between frames
  stage.style.position = driving ? 'absolute' : 'fixed'; stage.style.top = driving ? real + 'px' : 0;
  driving ? roll(shown) : assemble(shown);
  if (!driving) $('#trail path').style.strokeDashoffset = longest;
  renderer.render(scene, camera);
}

// Drag anywhere in the scene to look around the robot; scrolling brings the drawing's own view back
const area = $('.scene');
area.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('p, h1, h2, a, li, button, figure') || !bot || shown >= takeoff) return;
  const from = { x: e.clientX, y: e.clientY, ...turn }; area.classList.add('turning'); area.setPointerCapture(e.pointerId);
  area.onpointermove = m => { turn.az = from.az + (m.clientX - from.x) * 0.35; if (e.pointerType === 'mouse') turn.el = clamp(from.el + (m.clientY - from.y) * 0.25, -60, 50); dirty = true; };
  area.onpointerup = area.onpointercancel = () => { area.onpointermove = null; area.classList.remove('turning'); };
});
addEventListener('scroll', () => { if (turn.az || turn.el) { turn.az = Math.abs(turn.az) < 0.5 ? 0 : turn.az * 0.88; turn.el = Math.abs(turn.el) < 0.5 ? 0 : turn.el * 0.88; dirty = true; } }, { passive: true });

/* ---------- Vending machine ---------- */

const machine = new Vending({ free: true, still: () => calm }), lcd = $('#lcd').getContext('2d'), say = $('#say');
function digits() {
  const el = $('#digits'), w = el.clientWidth, tape = 19 * mm, gap = w * 0.034, D = (w - gap * 4.6) / 4, h = D * 1.62, g = Math.max(1.5, tape * 0.09), t = tape, m = h / 2;
  el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.innerHTML = '';
  const shapes = [[[g, 0], [D - g, 0], [D - t - g, t], [t + g, t]], [[D, g], [D, m - g], [D - t / 2, m - g], [D - t, m - t / 2 - g], [D - t, t + g]], [[D, m + g], [D, h - g], [D - t, h - t - g], [D - t, m + t / 2 + g], [D - t / 2, m + g]],
    [[g, h], [D - g, h], [D - t - g, h - t], [t + g, h - t]], [[0, m + g], [0, h - g], [t, h - t - g], [t, m + t / 2 + g], [t / 2, m + g]], [[0, g], [0, m - g], [t / 2, m - g], [t, m - t / 2 - g], [t, t + g]],
    [[t / 2 + g * 1.4, m], [t + g, m - t / 2], [D - t - g, m - t / 2], [D - t / 2 - g * 1.4, m], [D - t - g, m + t / 2], [t + g, m + t / 2]]];
  for (let n = 0; n < 4; n++) { const x = n * (D + gap) + (n > 1 ? gap * 1.6 : 0), G = svg('g', { transform: `translate(${x} 0)` }, el); shapes.forEach(s => svg('path', { d: 'M' + s.map(p => p.map(c => c.toFixed(2)).join(' ')).join('L') + 'Z' }, G)); }
  shownState = '';
}

// The state diagram as a line map: [x, y, label dx, dy, anchor]
const WIDE = { size: [1000, 316], start: [18, 118, -12, -24, 'start'], del1: [190, 118, 0, -24], menu: [380, 118, 0, -24], select: [560, 118, 0, -24], pop: [736, 52, 0, -24], candy: [736, 184, 0, 40], dispense: [980, 118, 12, -24, 'end'], fail: [736, 284, 0, -22], del2: [560, 284, 0, -22],
  ways: { 'start del1': 'M18 118H190', 'del1 menu': 'M190 118H380', 'menu select': 'M380 118H560', 'select pop': 'M560 118H610L676 52H736', 'select candy': 'M560 118H610L676 184H736', 'pop dispense': 'M736 52H850L916 118H980', 'candy dispense': 'M736 184H850L916 118H980', 'pop fail': 'M736 52H790L826 88V248L790 284H736', 'candy fail': 'M736 184H790L826 220V248L790 284H736', 'fail del2': 'M736 284H560', 'del2 menu': 'M560 284H430L380 234V118' },
  notes: [[285, 104, '5 s'], [500, 270, '2.5 s'], [640, 60, 'SW1'], [640, 186, 'SW2'], [886, 68, '25¢ or more', 'start'], [886, 178, '50¢ or more', 'start'], [840, 240, 'too little', 'start']] };
const left = [-20, 6, 'end'], right = [20, 6, 'start'];
const TALL = { size: [326, 552], start: [88, 18, ...left], del1: [88, 90, ...left], menu: [88, 188, ...left], select: [88, 260, ...left], pop: [88, 360, ...left], candy: [178, 360, 14, -14, 'start'], dispense: [88, 532, ...left], fail: [272, 360, ...right], del2: [272, 260, ...right],
  ways: { 'start del1': 'M88 18V90', 'del1 menu': 'M88 90V188', 'menu select': 'M88 188V260', 'select pop': 'M88 260V360', 'select candy': 'M88 260V278L122 312H160L178 330V360', 'pop dispense': 'M88 360V532', 'candy dispense': 'M178 360V454L136 496H124L88 532', 'pop fail': 'M88 360L130 402H242L272 372V360', 'candy fail': 'M178 360H272', 'fail del2': 'M272 360V260', 'del2 menu': 'M272 260V162L242 132H118L88 162V188' },
  notes: [[100, 117, '5 s', 'start'], [180, 122, '2.5 s'], [76, 316, 'SW1', 'end'], [141, 303, 'SW2'], [76, 452, '25¢', 'end'], [190, 452, '50¢', 'start'], [196, 420, 'too little', 'start']] };
function map() {
  const L = W > 760 ? WIDE : TALL, el = $('#fsm'); el.innerHTML = ''; const s = svg('svg', { viewBox: `0 0 ${L.size.join(' ')}`, role: 'img', 'aria-label': 'State machine: start, del1 for five seconds, menu, select, then pop or candy. Enough money goes to dispense. Too little goes to fail, then del2 for two and a half seconds, then back to menu.' }, el);
  for (const [k, d] of Object.entries(L.ways)) { if (k === 'pop fail' || k === 'candy dispense') svg('path', { class: 'casing', d, 'clip-path': 'none' }, s); svg('path', { class: 'way', d, 'data-way': k }, s); }
  for (const k of ['pop dispense', 'candy fail', 'select pop', 'select candy']) s.append($(`[data-way="${k}"]`, s));
  for (const [x, y, text, anchor = 'middle'] of L.notes) svg('text', { x, y, class: 'cond', 'text-anchor': anchor }, s).textContent = text;
  for (const k of Object.keys(L)) if (!['size', 'ways', 'notes'].includes(k)) { const [x, y, dx, dy, anchor = 'middle'] = L[k], g = svg('g', { 'data-state': k }, s); svg('circle', { cx: x, cy: y, r: 12 }, g); svg('text', { x: x + dx, y: y + dy, 'text-anchor': anchor }, g).textContent = k; }
  shownState = '';
}

const SAY = { start: 'Starting up.', del1: 'The welcome screen stays up for five seconds.', menu: 'Type an amount and flip a switch.', select: 'Type an amount and flip a switch.', pop: 'Pop, 25¢. Press Buy, or flip the other switch.', candy: 'Candy, 50¢. Press Buy, or flip the other switch.', fail: 'Too little money. It waits 2.5 seconds and goes back to the menu.', del2: 'Too little money. It waits 2.5 seconds and goes back to the menu.', dispense: 'The servo turns 90° and all 16 LEDs light up. It starts over in 10 seconds, or when you press a key.' };
let shownState = '', rig3d = null;
function vend() {
  if (document.hidden) return; machine.tick(performance.now()); if (machine.left) { rig3d?.wake(); $('.flat-face').style.setProperty('--left', machine.left); }
  const key = [machine.state, machine.money, machine.change, machine.sw, machine.lit, machine.lcd].join(); if (key === shownState) return; shownState = key; rig3d?.wake();
  const two = n => [Math.floor(n / 10), n % 10], values = [...two(machine.money), ...(machine.change === null ? [null, null] : two(machine.change))];
  $$('#digits g').forEach((g, n) => [...g.children].forEach((p, i) => p.classList.toggle('on', values[n] !== null && SEG[values[n]][i] === '0')));
  $('#digits').setAttribute('aria-label', `Money in: ${machine.money} cents.${machine.change === null ? '' : ` Change: ${machine.change} cents.`}`);
  $('.view canvas').setAttribute('aria-label', `3D drawing of the vending machine: a Basys 3 board, a keypad, an LCD and a servo. ${$('#digits').getAttribute('aria-label')} The LCD says: ${machine.lcd.join(' ').replace(/VENDING\.*/, 'Vending')}.`);
  drawLCD(lcd, machine.lcd, { cols: 16, rows: 2, on: '#1d2a12', off: '#c5e65a', ghost: '#bcdd54' }); if (say.textContent !== SAY[machine.state]) say.textContent = SAY[machine.state];
  const busy = ['fail', 'del2', 'dispense'].includes(machine.state); $('#buy').classList.toggle('ready', machine.ready); $('.flat-face').classList.toggle('waits', machine.left > 0);
  $$('[data-sw]').forEach(b => { b.setAttribute('aria-checked', machine.sw === b.dataset.sw); b.setAttribute('aria-disabled', busy); });
  $$('[data-state]').forEach(g => g.classList.toggle('here', g.dataset.state === machine.state)); const last = machine.trail.at(-1)?.join(' '); $$('[data-way]').forEach(p => p.classList.toggle('on', p.dataset.way === last));
}
for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) { const b = document.createElement('button'); b.textContent = b.dataset.digit = d; b.className = 'on3d'; b.onclick = () => { machine.key(d); vend(); }; $('#keypad').append(b); }
$$('[data-sw]').forEach(b => b.onclick = () => { if (b.getAttribute('aria-disabled') !== 'true') machine.toggle(b.dataset.sw); vend(); });
$('#buy').onclick = () => { machine.confirm(); vend(); }; $('#reset').onclick = () => { machine.reset(); vend(); };
// The 3D board loads when it is about a screen away. If it can't, the flat digits and LCD come back
new IntersectionObserver(([e], io) => { if (!e.isIntersecting || !root.classList.contains('has3d')) return; io.disconnect(); import('./board.js').then(m => { rig3d = m.board($('#rig'), machine); window.__board = rig3d; }).catch(e => { console.warn('No 3D board:', e.message); root.classList.remove('has3d'); }); }, { rootMargin: '100%' }).observe($('#rig'));
new IntersectionObserver(([e], io) => { if (!e.isIntersecting) return; io.disconnect(); import('./race.js').then(m => { window.__race = m.race($('#race')); }).catch(e => { console.warn('No 3D raceway:', e.message); $('#race').hidden = true; }); }, { rootMargin: '100%' }).observe($('#race'));
let ticking; new IntersectionObserver(([e]) => { clearInterval(ticking); if (e.isIntersecting) ticking = setInterval(vend, 60); }, { rootMargin: '10%' }).observe($('#vending'));

// The plugin pictures and scripts load when the section is about a screen away
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return; io.disconnect();
  $$('.pc [data-poster]').forEach(v => { v.poster = v.dataset.poster; });
  import('./carousel.js'); import('./models.js').then(m => m.start());
}, { rootMargin: '100%' }).observe($('#plugins'));

/* ---------- Film of the real robot ---------- */

const lap = $('#lap'), toggle = $('#lap-toggle'), laps = $('#laps'), all = $('video', laps); let wanted = !calm, near = false;
const showLap = () => near && wanted && !laps.open ? lap.play().catch(() => {}) : lap.pause();               // a browser may refuse to autoplay; the button still works
for (const e of ['play', 'pause']) lap.addEventListener(e, () => { toggle.classList.toggle('playing', !lap.paused); toggle.setAttribute('aria-label', lap.paused ? 'Play video' : 'Pause video'); });
toggle.onclick = () => { wanted = lap.paused; showLap(); };
new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near && !lap.src) { lap.poster = lap.dataset.poster; lap.src = lap.dataset.src; } showLap(); }, { rootMargin: '40%' }).observe(lap);
$('#open-laps').onclick = () => { all.src ||= all.dataset.src; laps.showModal(); showLap(); if (!calm) all.play().catch(() => {}); };
laps.addEventListener('close', () => { all.pause(); showLap(); });

/* ---------- Lap map ---------- */

{
  // Share of the track covered at 33 even moments of the lap, tracked from the video
  const PROG = [0, 0.0325, 0.0766, 0.1206, 0.1627, 0.1973, 0.2288, 0.2579, 0.2872, 0.3146, 0.3446, 0.3682, 0.3864, 0.4086, 0.4353, 0.4667, 0.5023, 0.5377, 0.5619, 0.5861, 0.6085, 0.6329, 0.661, 0.6862, 0.7111, 0.7401, 0.7721, 0.8124, 0.8469, 0.8863, 0.9261, 0.9693, 1];
  const LAP = 6.4, box = $('.lapmap'), video = $('#lap');
  const road = box.querySelector('.lap-road'), done = box.querySelector('.lap-done'), dot = box.querySelector('.lap-dot');
  const text = box.querySelector('.lap-t'), bar = box.querySelector('.lap-bars u'), len = road.getTotalLength();
  function show(time) {
    const f = Math.min(1, Math.max(0, time / (video.duration || LAP))), k = f * (PROG.length - 1), i = Math.min(PROG.length - 2, Math.floor(k));
    const s = PROG[i] + (PROG[i + 1] - PROG[i]) * (k - i), at = road.getPointAtLength(s * len);
    dot.setAttribute('transform', `translate(${at.x} ${at.y})`);
    done.style.strokeDasharray = `${s} 1`;
    text.textContent = (f * LAP).toFixed(1) + ' s';
    bar.style.width = f * 100 + '%';
  }
  let raf = 0, still = calm;                                                                  // with reduced motion: the whole lap, until someone plays the video
  const loop = () => { show(video.currentTime); raf = video.paused ? 0 : requestAnimationFrame(loop); };
  const start = () => { still = false; if (!raf) raf = requestAnimationFrame(loop); };
  ['play', 'playing'].forEach(e => video.addEventListener(e, start));
  ['seeked', 'pause', 'loadedmetadata'].forEach(e => video.addEventListener(e, () => { if (!still) show(video.currentTime); }));
  show(still ? 1e9 : video.currentTime || 0); if (!video.paused) start();
}

$('#nine').innerHTML = Array.from({ length: 9 }, (_, i) => `<li><svg viewBox="0 0 266 172" role="img" aria-label="Chassis version ${i + 1}, from above"><use href="img/chassis.svg#v${i + 1}"/></svg>${i + 1}</li>`).join('');

/* ---------- Start ---------- */

window.__loading?.scripts();
await document.fonts.ready;
// The tape, the robot's path and the page are measured together. Whenever a section, title, picture or model has moved since the last drawing, all of it is
// drawn again. It waits until nothing has changed for 150 ms, and the reader stays at the same line of the page
const blocks = $$('main section, main :is(h1, h2, h3, img, video, canvas:not(#stage), .racer, .rig, .fsm, .pc, .model, .cols)').filter(el => !el.closest('dialog, .pc *'));
let marks = [], reading = null, waiting = 0;
const places = () => blocks.map(el => { const b = el.getBoundingClientRect(); return [el, Math.round(b.top + scrollY), Math.round(b.left), Math.round(b.width), Math.round(b.height)]; });
const same = (a, b) => a.length === b.length && a.every((m, i) => m.every((v, n) => !n || Math.abs(v - b[i][n]) < 1));
const readAt = () => $('.map').offsetHeight + 24;
function note() { const y = readAt(); let least = 1e9; reading = null; if (scrollY > 4) for (const el of blocks) { const b = el.getBoundingClientRect(), off = Math.abs(b.top - y); if (b.height && off < least) { least = off; reading = [el, y - b.top, b.height]; } } }
function refresh() { layout(); measure(); clearText(); marks = places(); refresh.count = (refresh.count || 0) + 1; refresh.size = [W, H]; }
function settle() {
  waiting = 0; if (W === root.clientWidth && H === small.offsetHeight && same(places(), marks)) return;
  const keep = reading; refresh();
  if (keep) { const b = keep[0].getBoundingClientRect(), by = b.top + (keep[1] < 0 ? keep[1] : keep[1] > keep[2] ? keep[1] - keep[2] + b.height : keep[1] / keep[2] * b.height) - readAt(); if (Math.abs(by) > 1) scrollTo({ top: scrollY + by, behavior: 'instant' }); }
  shown = scrollY; dirty = true; note();
}
const moved = () => { clearTimeout(waiting); waiting = setTimeout(settle, 150); };
refresh(); addEventListener('scroll', note, { passive: true });
{ const o = new ResizeObserver(moved); for (const el of blocks) o.observe(el); } addEventListener('resize', moved); document.addEventListener('load', moved, true); document.fonts.addEventListener('loadingdone', moved);
requestAnimationFrame(frame);
try {
  renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true });
  scene = new THREE.Scene(); camera = new THREE.OrthographicCamera(0, 1, 0, -1, -4000, 4000); holder = new THREE.Group(); scene.add(holder);
  const loaded = await loadRobot({ look: 'ink', field: '#ffd21f', data: window.__loading?.robot }); holder.add(loaded.root); bot = loaded; { const b = new THREE.Box3(); for (const p of bot.parts) b.union(p.box); body = [b.min.x - REAR, b.max.x - REAR, b.min.z - 76.2, b.max.z - 76.2]; bodyGrid = null; reroute(); } refresh();
} catch (e) { console.warn('No 3D here:', e.message); root.classList.add('flat'); }
requestAnimationFrame(() => requestAnimationFrame(() => window.__loading?.ready()));                 // the robot is drawn, or it can't be: either way the page can open
window.__line = { get log() { return records; }, get ready() { return !!bot; }, get stop() { return stop; }, machine, get bot() { return bot; }, get landing() { return landing; }, SHOTS, get scene() { return scene; }, get camera() { return camera; }, get road() { return road; }, get body() { return body; }, get mm() { return mm; }, boxes, get draws() { return refresh.count; }, renderer };
