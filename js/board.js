// The vending machine's 3D board for the Line page: the same model as Mat's (objects.js), in the robot's drawn look. It shows the
// page's own Vending machine, and lays the page's real buttons over the keys, so mouse and keyboard use the same controls.
import * as THREE from 'three';
import { vending, wire } from './objects.js';
import { inkify } from './robot.js';
import { stand, outline } from './stand.js';

export function board(rig, machine) {
  const canvas = rig.querySelector('canvas'), lines = rig.querySelector('svg'), m = vending(), g = m.group;
  const small = matchMedia('(max-width: 760px)'), extra = g.children.filter(o => o.geometry?.type === 'TubeGeometry').slice(1);     // the keypad's and the servo's leads
  const short = wire(g, [[131, 9, 66], [139, 4, 52], [140, 2, 34], [134, 6, 14], [128, 8, 0]], extra[1].material, 1.1);

  // Its colors, by what the part is. The model's own gray or metal stands for what each part is made of
  const POP = '#2f6fe0', CANDY = '#e8468f', BOARD = '#2b2e34', BLACK = '#17181a', TONE = { '1c1e22': BOARD, '2b2d30': '#4a4e57', '17181a': BLACK, 'c9cac7': '#d5d7da', '28409a': '#d5d7da', '1f6b45': '#2f8f5b', '2f63c9': '#2f6fe0', f2c01c: '#ffc21a', c4262e: '#e6332a', ff6a13: '#ff7a1a' };
  const within = (o, top) => { for (; o; o = o.parent) if (o === top) return true; };
  const led = m.leds.map(material => { let mesh; g.traverse(o => { if (o.material === material) mesh = o; }); return mesh; });
  const ink = inkify(g, { light: [BOARD, BLACK, '#4a4e57'], kind: (mat, o) => within(o, m.switches[14]) ? POP : within(o, m.switches[13]) ? CANDY : o === m.confirm ? '#ffd21f' : TONE[mat.color.getHexString()] || 'part' });
  const OFF = '#8d9198'; led.forEach(o => { o.material = new THREE.MeshBasicMaterial({ color: OFF }); });

  // Words printed on the parts, so they tilt with them
  function print(parent, text, x, y, z, size, w = size * 1.3, color = '#111') {
    const c = Object.assign(document.createElement('canvas'), { width: w * 20, height: size * 26 }), x2 = c.getContext('2d'); x2.fillStyle = color; x2.font = `500 ${size * 20}px Archivo, sans-serif`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(text, c.width / 2, c.height / 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, size * 1.3), new THREE.MeshBasicMaterial({ map: t, transparent: true })); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.renderOrder = 3; parent.add(o); return o;
  }
  for (const k in m.keys) print(m.keys[k], k, 0, 2.75, 0, 9);
  print(m.board, 'Money in', -32.5, 6.7, 17, 4.6, 24, '#fff'); print(m.board, 'Change', -7.6, 6.7, 17, 4.6, 24, '#fff');
  // Under the LCD: how long until it starts over
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); bar.rotation.x = -Math.PI / 2; bar.position.set(64, 1.75, 21.6); bar.visible = false; g.add(bar);

  /* What can be pressed: the page's button, the part it stands for, and how far that part goes down */
  const parts = [...rig.querySelectorAll('[data-digit]')].map(el => ({ el, o: m.keys[el.dataset.digit], dip: 2 }));
  parts.push(...[['pop', 14], ['candy', 13]].map(([k, i]) => ({ el: rig.querySelector(`[data-sw=${k}]`), o: m.switches[i], grow: k === 'pop' ? [2.425, 5, 5] : [5, 2.425, 5] })), { el: rig.querySelector('#buy'), o: m.confirm, dip: 1, grow: [2.6, 2.6, 2.6] });
  const v = new THREE.Vector3(), bounds = new THREE.Box3();
  for (const p of parts) {                                                                       // a box in the part's parent, measured once at rest
    g.updateMatrixWorld(true); bounds.makeEmpty(); const inv = p.o.parent.matrixWorld.clone().invert(); p.o.traverse(o => { if (o.isMesh && o.geometry.type !== 'PlaneGeometry') { o.geometry.computeBoundingBox(); bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); p.box = bounds.clone().applyMatrix4(inv); p.y = p.o.position.y;
    if (p.grow) { const [l, r, z] = p.grow; p.box.min.x -= l; p.box.max.x += r; p.box.min.z -= z; p.box.max.z += z; }    // the two switches' areas meet halfway between them
    p.el.addEventListener('click', () => { if (!p.dip) return; p.o.position.y = p.y - p.dip; view.draw(); setTimeout(() => { p.o.position.y = p.y; view.draw(); }, 130); });
  }
  const NOTES = [['pop', [121, 0, 131]], ['candy', [93, 0, 131]], ['buy', [121, 0, 21]]];                          // where each label stands, in the model's millimetres

  const flat = () => getComputedStyle(parts[0].el).position !== 'absolute';
  // On a phone the keypad below the board is the one to use, so the model leaves its own out and draws everything else larger
  const resize = () => { m.pad.visible = extra[0].visible = extra[1].visible = !small.matches; short.visible = small.matches; m.servo.position.x = small.matches ? 122 : 170; };
  function lay() {                                                                               // the page's buttons over the parts, at whatever tilt
    const over = !flat(), { at } = view; let d = '';
    for (const p of parts) { const [l, t, r, b] = p.hit = outline(at, p.box, p.o.parent); Object.assign(p.el.style, over ? { left: l + 'px', top: t + 'px', width: r - l + 'px', height: b - t + 'px' } : { left: '', top: '', width: '', height: '' }); }
    if (over) for (const [k, [x, y, z]] of NOTES) { const p = parts.find(p => (p.el.dataset.sw || p.el.id) === k), [l, t, r, b] = p.hit, [X, Y] = at(x, y, z), up = Y < t, tag = p.el.querySelector('.tag'), cx = (l + r) / 2, cy = (t + b) / 2; tag.style.transform = `translate(${X - l}px, ${Y - t}px) translate(${k === 'candy' ? '-100%' : '0'}, -50%)`; d += up ? `M${cx} ${cy}L${X + 14} ${Y + 14}` : `M${cx} ${b - 4}V${Y}H${k === 'candy' ? X + 8 : X - 8}`; }
    lines.innerHTML = `<path class="halo" d="${d}"/><path d="${d}"/>`;
  }
  const view = stand({ area: rig, canvas, group: g, ink, plan: true, reach: { az: 16, el: 11 }, under: () => flat() ? 0 : 52, resize, after: lay,
    show: (now, dt, instant) => { led.forEach((o, i) => o.material.color.set(i < machine.lit ? '#39c25a' : OFF)); bar.visible = machine.left > 0; bar.scale.x = Math.max(0.001, machine.left * 72); bar.position.x = 28 + machine.left * 36;
      return m.show(machine, { instant, ease: true, digits: ['#e6332a', '#231314', '#0c0c0e'], screen: { on: '#1d2a12', off: '#c5e65a', ghost: '#bcdd54' } }); },
    press: (x, y) => parts.filter(p => (!small.matches || !p.el.dataset.digit) && x >= p.hit[0] - 4 && x <= p.hit[2] + 4 && y >= p.hit[1] - 4 && y <= p.hit[3] + 4).sort((p, q) => Math.abs(p.hit[0] + p.hit[2] - 2 * x) - Math.abs(q.hit[0] + q.hit[2] - 2 * x))[0]?.el.click() });
  return Object.assign(view, { model: m, hit: b => parts.find(p => p.el === b).hit });
}
