// A drawn 3D model in the page: sized to its real outline, tilted by dragging, drawn only on screen and only when something changed.
import * as THREE from 'three';

const rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), v = new THREE.Vector3();

// start: resting angles in degrees, reach: how far a drag can tilt it, under(): pixels kept free below, show(now, dt): puts the state on the
// model and returns true while it is still changing, plan: Mat's view instead of a tilted one, after(): runs once the view is set, press(x, y): a click on the drawing
const K = 0.6, SHEAR = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, K, 0, 0, 0, 1, 0, 0, 0, 0, 1);          // Mat's camera: straight down, with heights drawn up the page at 0.6 of their length
export function stand({ area, canvas, group, ink, plan = false, start = plan ? { az: 0, el: 90 } : { az: 0, el: 0 }, reach, under = () => 0, resize = () => {}, show, after = () => {}, press = () => {} }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000), turn = new THREE.Group(); scene.add(turn); turn.add(group);
  let W = 0, H = 0, scale = 1, az = 0, el = 0, drag = null, dragged = false, raf = 0, seen = false, dirty = true, rest = 1e9, last = 0; const corner = [], o = new THREE.Box2();
  const at = (x, y, z, parent = group) => { v.set(x, y, z).applyMatrix4(parent.matrixWorld).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  const pose = () => { turn.rotation.set((start.el + el) * rad, (start.az + az) * rad, 0); if (plan) { turn.matrixAutoUpdate = false; turn.updateMatrix(); turn.matrix.premultiply(SHEAR); turn.matrixWorldNeedsUpdate = true; } turn.updateMatrixWorld(true); };
  if (plan) ink.shared.uLight.value.set(-0.25, 0.45, 0.85).normalize();                          // tops light, fronts in shade
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, H, false); ink.shared.uRes.value.set(W, H); ink.width.value = W > 600 ? 1.4 : 1;
    resize(); const was = [az, el]; az = el = 0; pose(); [az, el] = was; corner.length = 0;
    group.traverseVisible(q => { if (!q.isMesh || q.geometry.type === 'PlaneGeometry') return; q.geometry.computeBoundingBox(); const b = q.geometry.boundingBox; for (let i = 0; i < 8; i++) corner.push(turn.worldToLocal(new THREE.Vector3(b[i & 1 ? 'max' : 'min'].x, b[i & 2 ? 'max' : 'min'].y, b[i & 4 ? 'max' : 'min'].z).applyMatrix4(q.matrixWorld))); });
    rest = 1e9; rest = fit(); draw();
  }
  function fit() {                                                                               // the outline at this tilt, never larger than at rest
    o.makeEmpty(); for (const p of corner) o.expandByPoint(v.copy(p).applyMatrix4(turn.matrixWorld)); const u = under();
    const x = (o.max.x + o.min.x) / 2, y = (o.max.y + o.min.y) / 2, k = Math.min(rest, W * 0.97 / (o.max.x - o.min.x), (H - u) * 0.96 / (o.max.y - o.min.y));
    Object.assign(camera, { left: x - W / 2 / k, right: x + W / 2 / k, top: y + (H - u) / 2 / k, bottom: y - (H + u) / 2 / k }); camera.updateProjectionMatrix(); return scale = k;
  }
  function frame(now) {
    raf = 0; if (!seen) return;
    const live = show(now, Math.min(0.05, (now - last) / 1000), still.matches); last = now;
    if (!drag && (az || el)) { const k = still.matches ? 0 : 0.86; az *= k; el *= k; if (Math.abs(az) + Math.abs(el) < 0.05) az = el = 0; dirty = true; }
    if (live || dirty) { dirty = false; pose(); fit(); after(); renderer.render(scene, camera); }
    if (live || (!drag && (az || el))) wake();
  }
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(frame); }, draw = () => { dirty = true; wake(); };

  // It starts to tilt after 6 px, so a press on a key stays a press, and a vertical swipe still scrolls the page
  area.addEventListener('pointerdown', e => { if (e.button || !e.target.closest('canvas, .on3d')) return; dragged = false; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; });
  area.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on) { if (Math.hypot(dx, dy) < 6) return; drag.on = dragged = true; area.setPointerCapture(drag.id); area.classList.add('tilting'); } az = clamp(dx * 0.07, -reach.az, reach.az); el = clamp(e.pointerType === 'mouse' ? dy * 0.07 : 0, -reach.el, reach.el); draw(); });
  const drop = () => { drag = null; area.classList.remove('tilting'); wake(); }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(n, drop);
  area.addEventListener('click', e => {
    if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); return; }
    if (e.target === canvas) { const b = canvas.getBoundingClientRect(); press(e.clientX - b.left, e.clientY - b.top); }
  }, true);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) draw(); else { cancelAnimationFrame(raf); raf = 0; } }).observe(canvas);
  new ResizeObserver(size).observe(canvas);
  return { at, wake, draw, size, get scale() { return scale; }, get tilt() { return [az, el]; }, get frames() { return renderer.info.render.frame; } };
}

// Where a box ends up on the canvas: [left, top, right, bottom]
export function outline(at, { min, max }, parent) {
  let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (let i = 0; i < 8; i++) { const [x, y] = at(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, parent); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } return [l, t, r, b];
}
