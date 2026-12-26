// The ramp raceway's 3D model for the Line page: Mat's own model (objects.js) and game (raceway.js), in the robot's drawn look.
import * as THREE from 'three';
import { raceway, wire } from './objects.js';
import { Raceway, S, label, beep } from './raceway.js';
import { drawLCD } from './lcd.js';
import { inkify } from './robot.js';
import { stand } from './stand.js';

const LAMP = { red: ['#ff3b30', '#4a1714'], yellow: ['#ffd21f', '#4a3a0c'], green: ['#2fe06a', '#123d20'] }, BLUE = '#2f6fe0', BRIGHT = '#6a9bf5', BOX = '#2b2e34', BLACK = '#17181a', GRAY = '#d5d7da';     // lights: on, off
const LCD = { on: '#ffffff', off: '#3f7be8', ghost: '#4a84ec' };

export function race(area) {
  const canvas = area.querySelector('canvas'), hint = area.querySelector('.hint'), $ = q => document.querySelector(q), m = raceway({ up: 30, down: 18 }), g = m.group; let audio = null;
  const game = new Raceway(ms => beep(audio, ms));

  // Taken out before the drawn look goes on: the breadboard's holes (one instanced mesh, it can't be outlined), the light beam, and the USB lead, which runs off the page and gets a short one here
  const lamps = {}, aside = [];
  g.traverse(o => { for (const n in m.leds) if (o.material === m.leds[n]) (lamps[n] ??= []).push(o); if (o.geometry?.type === 'TubeGeometry') { if (o.geometry.parameters.radius === 1.9) aside.push([o, null]); } if (o.isInstancedMesh || o === m.beam) aside.push([o, o.parent]); });
  aside.forEach(([o]) => o.removeFromParent());
  const panel = m.lcdGlass.parent, bb = m.cap.parent, finish = aside.find(([o]) => o === m.beam)[1], within = (o, top) => { for (; o; o = o.parent) if (o === top) return true; };
  wire(bb, [[166, 15.2, -27.5], [180, 13, -27], [186, 7, -20], [187, 3, -8]], bb.children[0].material, 1.9); const plug = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 12), bb.children[0].material); plug.position.set(187, 3, -2); bb.add(plug);
  // Colors by what the part is: the model's own colors say what is what, and where a part sits tells the shared ones apart
  const TONE = { e6e5e1: '#ffffff', f3f3f1: '#ffffff', '17181a': BLACK, '2b2d30': BLACK, c9cac7: GRAY, '8d9fd6': '#c3c7cd', '2f63c9': BLUE, '1f6b45': '#2f8f5b', ff6a13: '#ff7a1a', f2c01c: '#ffc21a', c4262e: '#e6332a', cfcfca: GRAY };
  const tone = (mat, o) => { const c = mat.color.getHexString(); if (within(o, m.car) && c === 'ff6a13') return '#e6332a'; if (o.parent === panel && c === 'e6e5e1') return BOX; if (o.parent === finish && o.geometry.type === 'ExtrudeGeometry') return GRAY;
    if (o.parent === bb && c === 'c4262e' && o.geometry.type !== 'TubeGeometry' && o.position.y > 11) return '#c8322b'; if (o.parent === bb && c === 'f2c01c' && o.geometry.type !== 'TubeGeometry') return '#e0ad28'; return TONE[c] || 'part'; };
  m.lcdGlass.parent.scale.y = 1 / 0.6;                                                          // seen from above a standing panel is squashed to 0.6, so it is drawn taller and its screen shows at its real shape
  const ink = inkify(g, { field: '#ffd21f', light: [BOX, BLACK], kind: tone });
  aside.forEach(([o, parent]) => { if (o.isInstancedMesh) o.material = new THREE.MeshBasicMaterial({ color: '#8a8a8a' }); parent?.add(o); });
  const tint = (o, color) => { o.material = o.material.clone(); o.material.uniforms.uTone.value = new THREE.Color(color); };
  tint(m.cap, BLUE);
  for (const o of bb.children) { const s = o.geometry?.parameters, pin = o.position.y > 11 && o.scale.x === 1 && s?.width < 1.2, edge = s?.depth < 0.4 && s.width > 150; if (pin || edge) o.clear(); if (pin) o.scale.set(1.5, 1, 1.5); if (edge) o.scale.z = 3; }    // too thin for an outline, so they keep only their color
  // Painted on: the gate's stripes with a white edge, the checkered line under the sensor
  const paint = (w, h, draw) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshBasicMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); };
  const stripes = (w, h) => paint(w, h, c => { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, w, h); c.fillStyle = BLACK; const n = Math.min(w, h) * 1.3; for (let i = -h; i < w + h; i += n * 2) { c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.lineTo(i + h + n, 0); c.lineTo(i + n, h); c.fill(); } for (let i = -w; i < h + w && h > w; i += n * 2) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i + w); c.lineTo(w, i + w + n); c.lineTo(0, i + n); c.fill(); } c.strokeStyle = '#fff'; c.lineWidth = Math.min(w, h) * 0.24; c.strokeRect(0, 0, w, h); });
  const long = stripes(384, 48), tall = stripes(40, 768), end = stripes(20, 48); m.gate.children[0].material = [long, long, tall, tall, end, end];
  const check = paint(2, 10, c => { for (let y = 0; y < 10; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x, y, 1, 1); } }); check.map.magFilter = THREE.NearestFilter; check.map.generateMipmaps = false; check.map.minFilter = THREE.LinearFilter; check.polygonOffset = false;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(8, 38), check); line.rotation.x = -Math.PI / 2; line.position.set(50, m.T + 0.1, -m.WOUT / 2); finish.add(line);
  const eye = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), new THREE.MeshBasicMaterial()); eye.rotation.x = -Math.PI / 2; eye.position.set(50, m.T + 11.3, 4.5); finish.add(eye);
  for (const n in lamps) lamps[n].forEach(o => { o.material = new THREE.MeshBasicMaterial({ color: LAMP[n][1] }); });
  const soft = paint(64, 64, c => { const q = c.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(1, '#fff0'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }).map;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthTest: false })); glow.renderOrder = 5; glow.scale.set(22, 22 * 0.6, 1); glow.visible = false; panel.add(glow);
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); let best = Infinity, crossed = 0, record = 0, blank = false;

  let state = 0, said = '';
  function show(now, dt) {
    game.tick(now); const changed = m.show(game, now, dt, LCD);
    if (game.state !== state) { state = game.state; $('#press').textContent = label(game); }
    const text = game.lcd.map(s => s.trim()).filter(Boolean).join('. '); if (text !== said) $('#race-says').textContent = said = text;
    for (const n in lamps) lamps[n].forEach(o => o.material.color.set(LAMP[n][game.light === n ? 0 : 1]));
    glow.visible = !!game.light; if (game.light) { glow.material.color.set(LAMP[game.light][0]); glow.position.set(122, lamps[game.light][1].position.y, 5); }
    // Crossing the line: the sensor's dot lights and the line flashes once. A new best time blinks its line three times
    if (m.run.broke && !crossed) crossed = now; else if (!m.run.broke) crossed = 0; eye.material.color.set(crossed ? '#ff2a1f' : '#5a2320'); check.color.set(crossed && now - crossed < 300 && !calm.matches ? '#ffd21f' : '#ffffff');
    if (game.best < best) record = calm.matches ? 0 : now; best = game.best === 0xffff ? Infinity : game.best;
    const hide = now - record < 1500 && (now - record) % 500 < 250 && game.lcd[3].startsWith('BEST TIME'); if (hide !== blank || (hide && changed)) { blank = hide; drawLCD(m.lcd.ctx, hide ? [...game.lcd.slice(0, 3), ''] : game.lcd, LCD); m.lcd.tex.needsUpdate = true; }
    return changed || blank || now - record < 1600 || (crossed && now - crossed < 400) || game.entry || ![S.WELCOME, S.RACE_READY, S.GAME_OVER].includes(state) && !(state === S.RESULT && game.race < 3);   // in these nothing changes until the button is pressed
  }

  /* The blue button. It answers on the way down and stays down while it is held */
  const spot = () => view.at(0, 2.5, 0, m.cap), over = e => { const b = canvas.getBoundingClientRect(), [x, y] = spot(), r = Math.max(24, view.scale * 9); return Math.abs(e.clientX - b.left - x) < r && Math.abs(e.clientY - b.top - y) < r; };
  const press = () => { hint?.remove(); game.press(); m.dip(true); view.draw(); }, lift = () => { m.dip(false); view.draw(); }; let lit = false;
  const light = on => { if (on !== lit) { lit = on; canvas.style.cursor = on ? 'pointer' : ''; m.cap.material.uniforms.uTone.value.set(on ? BRIGHT : BLUE); view.draw(); } };
  canvas.addEventListener('pointermove', e => { if (!e.buttons && e.pointerType !== 'touch') light(over(e)); }); canvas.addEventListener('pointerleave', () => light(false));
  canvas.addEventListener('pointerdown', e => { if (e.button || !over(e)) return; e.stopPropagation(); canvas.setPointerCapture(e.pointerId); press(); canvas.addEventListener('lostpointercapture', lift, { once: true }); });
  $('#press').onclick = () => { press(); setTimeout(lift, 120); };
  $('#sound').onclick = e => { audio = audio ? (audio.close(), null) : new AudioContext(); e.currentTarget.setAttribute('aria-pressed', !!audio); };

  const after = () => { if (!hint?.isConnected) return; const [x, y] = spot(), beside = x > 170, X = beside ? Math.max(0, x - 108 - view.scale * 32) : Math.max(0, x - 40), Y = beside ? y + 6 : Math.min(canvas.clientHeight - 14, y + 74); hint.lastElementChild.style.transform = `translate(${X}px, ${Y}px) translateY(-50%)`; hint.querySelector('path').setAttribute('d', beside ? `M${X + 88} ${Y}L${x - view.scale * 6} ${y}` : `M${x} ${Y - 14}L${x} ${y + view.scale * 6}`); };
  const view = stand({ area, canvas, group: g, ink, plan: true, reach: { az: 16, el: 11 }, show, after });
  return Object.assign(view, { game, model: m, spot });
}
