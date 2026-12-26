// The line-sensing robot, straight from the team's SolidWorks assembly (see ../../cad). Millimetres, CAD axes:
// x forward, y up, z to the robot's right. Nothing here changes a part's shape or its assembled position.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { steer } from './linkage.js';

export const STEPS = ['gearbox', 'drive', 'steering', 'sensing', 'electronics', 'cover'];

// Assembly runs from t = 0 (exploded) to t = 6 (built), one unit per step. Each move is [start, end, x, y, z]: the part
// sits that far from home until `start` and is home by `end`. Directions follow the team's exploded drawing
// (Robot_exploded.png and tranmission_exploded.png), so every part travels along the axis it is assembled on.
const LIFT = [1.5, 1.95, 0, -62, 0], DROP = [4.45, 4.95, 0, 105, 0], HANG = [2.3, 2.7, 0, -72, 0];
const PARTS = [
  // path of the part in the CAD,  group,  name,  moves
  [/Technic Gear|Driving Ring|Axle Joiner|Bush-[2-5]$/, 'gearbox', [0, 0.45, 0, -58, 0], LIFT],
  [/RR0101-15|Bush-1$/, 'gearbox', LIFT],
  [/Axle 7/, 'gearbox', [0.35, 0.8, 0, 0, -52], LIFT],
  [/Axle 3-1/, 'gearbox', [0.4, 0.8, 0, 0, 45], LIFT],
  [/Axle 3-2/, 'gearbox', [0.4, 0.8, 0, 0, -45], LIFT],
  [/Technic Axle 6/, 'gearbox', [0.35, 0.85, 0, 0, 70], LIFT],
  [/Axle 12/, 'gearbox', [0.3, 0.85, 0, 0, -56], LIFT],
  [/gear_locker/, 'gearbox', [0.6, 1, 0, 0, 96], LIFT],
  [/32034/, 'drive', [0.95, 1.3, 0, 0, -66], LIFT],
  [/Rim/, 'drive', [1, 1.4, 0, 0, -106], LIFT],
  [/Tyre_2/, 'drive', [0.85, 1.12, 0, 0, -34], [1, 1.4, 0, 0, -106], LIFT],
  [/RR0101-17/, 'drive', [1, 1.4, 0, 0, -74], LIFT],
  [/TT Motor/, 'drive', [1, 1.45, 0, 0, -168], LIFT],
  [/92005A079.*-[12]$/, 'drive', [1.15, 1.5, 0, 0, -124], LIFT],
  [/RR0101-12/, 'drive', [1.1, 1.5, 0, 0, -200], LIFT],
  [/90591A270.*-[67]$/, 'drive', [1.2, 1.5, 0, 0, -218], LIFT],
  [/RR0101-13/, 'drive', [1.7, 1.9, 0, -30, 0]],
  [/92005A079.*-3$/, 'drive', [1.8, 2, 0, -108, 0]],
  [/90591A270.*-5$/, 'drive', [1.8, 2, 0, 30, 0]],
  [/RR0101-16/, 'steering', [2, 2.4, 0, -38, 0]],
  [/92005A076/, 'steering', [2.1, 2.5, 0, 40, 0]],
  [/90591A270.*-[34]$/, 'steering', [2.2, 2.6, 0, -54, 0]],
  [/48989/, 'steering', HANG],
  [/87083.*-1$/, 'steering', [2.45, 2.8, 0, 0, 42], HANG], [/87083.*-2$/, 'steering', [2.45, 2.8, 0, 0, -42], HANG],
  [/^004-1/, 'steering', [2.45, 2.85, 0, 0, 66], HANG], [/^004-2/, 'steering', [2.45, 2.85, 0, 0, -66], HANG],
  [/felga-2/, 'steering', [2.5, 2.9, 0, 0, 92], HANG], [/felga-1/, 'steering', [2.5, 2.9, 0, 0, -92], HANG],
  [/guma-1/, 'steering', [2.5, 2.95, 0, 0, 132], HANG], [/guma-2/, 'steering', [2.5, 2.95, 0, 0, -132], HANG],
  [/40490/, 'steering', [2.4, 2.8, 0, -100, 0]],
  [/Tube/, 'steering', [2.45, 2.85, 0, -30, 0]],
  [/Round pin/, 'steering', [2.45, 2.85, 0, 42, 0]],
  [/Servo Motor SG90/, 'steering', [2, 2.5, 0, 55, 0]],
  [/92005A036/, 'steering', [2.3, 2.7, 0, 92, 0]],
  [/90591A265.*-3$/, 'steering', [2.3, 2.7, 0, -36, 0]],
  [/32065/, 'steering', [2.5, 2.9, 0, 70, 0]],
  [/arm01/, 'steering', [2.55, 2.9, 0, 86, 0]],
  [/90591A265.*-4$/, 'steering', [2.6, 2.95, 0, 60, 0]],
  [/92005A033.*-3$/, 'steering', [2.7, 3, 0, 114, 0]],
  [/RR0101-23/, 'sensing', [3, 3.5, 0, -52, 0]],
  [/92005A075/, 'sensing', [3.2, 3.6, 0, -40, 0]],
  [/90591A270.*-[12]$/, 'sensing', [3.4, 3.8, 0, 28, 0]],
  [/90591A265.*-[12]$/, 'sensing', [3.4, 3.8, 0, -76, 0]],
  [/Qtr-8A/, 'sensing', [3.3, 3.8, 0, -104, 0]],
  [/92005A033/, 'sensing', [3.5, 3.95, 0, -128, 0]],
  [/Arduino Assembly/, 'electronics', [4, 4.45, 0, 0, -78], DROP],
  [/RR0101-20-1/, 'electronics', [4.15, 4.5, 0, 0, -20], DROP],
  [/RR0101-20-2/, 'electronics', [4.15, 4.5, 0, 0, 20], DROP],
  [/MiniBreadboard/, 'electronics', [4, 4.45, 0, 0, 72], DROP],
  [/RR0101-19/, 'electronics', [4.15, 4.5, 14, 0, 0], DROP],
  [/H-Bridge/, 'electronics', [4, 4.45, 62, 0, 0], DROP],
  [/Robot_cover/, 'cover', [5, 5.9, 0, 215, 0]],
  [/./, 'chassis'],
];

// What each part is made of. LEGO colours are in the part names, the cover is clear in the CAD. Printed and milled parts
// have no recorded colour, so they stay neutral.
const FINISH = [
  [/Driving Ring|Axle Joiner/, 'red'], [/White Technic|40490|32065|Round pin|Tube|^004/, 'legoLight'], [/DkStone|Dark Stone/, 'legoDark'], [/Technic|Rim|48989|felga/, 'lego'],
  [/RR0101-22/, 'plate'], [/Tyre|guma/, 'rubber'], [/92005A|90591A/, 'steel'], [/Robot_cover/, 'clear'], [/H-Bridge/, 'hbridge'], [/Qtr/, 'qtr'], [/TT Motor/, 'motor'], [/Breadboard/, 'breadboard'],
  [/USB Port|Jack/, 'steel'], [/Part1/, 'pcb'], [/Arduino/, 'black'], [/SG90/, 'servo'], [/arm01/, 'legoLight'], [/./, 'part'],
];
const INK = { part: '#ffffff', plate: '#ffffff', red: '#e4312b', legoLight: '#ffffff', lego: '#dcdcda', legoDark: '#9a9c9d', rubber: '#1b1b1c', steel: '#ffffff', clear: '#ffffff', hbridge: '#ffffff', qtr: '#ffffff', motor: '#ffffff',
  breadboard: '#ffffff', pcb: '#ffffff', black: '#3a3b3d', servo: '#cfd0d0' };

// Gear train from tooth counts and which gears share a plane. The red driving ring overlaps the 40-tooth side in the CAD,
// so the output turns 40/8 x 8/16 = 2.5 times per motor turn. The other pair spins free at 8/24 x 24/16 = 0.5.
const AXLE = -16.42;                                                                          // every gear axis is at this height
const SPIN = [
  [/Gear 40|Gear 8 Tooth-1|Axle 7|32034|RR0101-17/, 66.2, 1], [/Gear 24|Axle 3-1/, 50.2, -8 / 24], [/with Clutch-1/, 30.2, 0.5],
  [/Gear 8 Tooth-2|Axle 3-2/, 42.2, -5], [/with Clutch-2|Driving Ring|Axle Joiner|Axle 12|Bush-1|Rim|Tyre_2/, 30.2, 2.5],
];
export const WHEEL_RADIUS = 31.5, WHEELBASE = 123.5, REAR = 30.2, SENSOR_X = 203.7;

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10);
const match = (table, path) => table.find(row => row[0].test(path));

function materials(look, field, ink, like) {                                                       // like: another set to share the screen size, light and outline width with
  const cache = new Map(), once = (key, make) => cache.get(key) || cache.set(key, make()).get(key);
  if (look === 'solid') {
    const std = (color, roughness = 0.55, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    const SOLID = { part: () => std('#e9e8e3', 0.62), plate: () => std('#c9cbc6', 0.6), red: () => std('#c4281c', 0.35), legoLight: () => std('#f2f1ec', 0.35), lego: () => std('#a3a2a4', 0.35), legoDark: () => std('#635f61', 0.35), rubber: () => std('#1a1a1b', 0.85),
      steel: () => std('#c9cac7', 0.3, { metalness: 0.85 }), clear: () => std('#ffffff', 0.12, { transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), hbridge: () => std('#34373b', 0.5, { flatShading: true }), qtr: () => std('#2a3036', 0.5, { flatShading: true }),
      motor: () => std('#d9d8d2', 0.5), breadboard: () => std('#f1f0ec', 0.6, { flatShading: true }), pcb: () => std('#17555c', 0.5), black: () => std('#202123', 0.5), servo: () => std('#3d63b8', 0.35) };
    return { fill: (group, kind) => once(kind, SOLID[kind]) };
  }
  const shared = { uField: { value: new THREE.Color(field) }, uInk: { value: new THREE.Color(ink) }, uRes: { value: new THREE.Vector2(1, 1) }, uLight: { value: new THREE.Vector3(-0.35, 0.8, 0.5).normalize() } }; if (like) { shared.uRes = like.shared.uRes; shared.uLight = like.shared.uLight; cache.set('width', like.width); }
  const fade = group => once('fade ' + group, () => ({ value: 0 }));
  const shader = (group, vertexShader, fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: fragmentShader + '\n', uniforms: { ...shared, uFade: fade(group), ...uniforms }, ...extra });
  return {
    shared, fade, width: once('width', () => ({ value: 1.3 })),
    // Paper with two flat shades, so form reads without a gradient
    fill: (group, kind) => once(`${group} ${kind}`, () => shader(group, 'varying vec3 vN, vP; void main() { vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
      `uniform vec3 uTone, uField, uLight; uniform float uFade, uAlpha; varying vec3 vN, vP;
       void main() { vec3 n = ${/breadboard|hbridge|qtr/.test(kind) ? 'normalize(cross(dFdx(vP), dFdy(vP)))' : 'normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0)'}; float l = dot(n, uLight); vec3 c = uTone * (l > 0.62 ? 1.0 : l > 0.12 ? 0.9 : 0.76); gl_FragColor = vec4(mix(c, uField, uFade), uAlpha); #include <colorspace_fragment>
       }`.replace('#include', '\n#include'), { uTone: { value: new THREE.Color(INK[kind] || kind) }, uAlpha: { value: kind === 'clear' ? 0.16 : 1 } },
      { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...(kind === 'clear' && { transparent: true, depthWrite: false, side: THREE.DoubleSide }) })),
    // Thick outline around each part, thin lines inside it: the convention of a technical illustration
    hull: (group, clear) => once(`hull ${group} ${clear}`, () => shader(group, `uniform vec2 uRes; uniform float uWidth; attribute vec3 corner; varying float vFront;
       void main() { vec4 m = modelViewMatrix * vec4(position, 1.0), p = projectionMatrix * m; vFront = dot(normalize(normalMatrix * normal), projectionMatrix[2][3] < 0.0 ? normalize(-m.xyz) : vec3(0.0, 0.0, 1.0)); vec2 n = (projectionMatrix * vec4(normalMatrix * corner, 0.0)).xy * uRes; p.xy += normalize(n + 1e-6) * uWidth / uRes * 2.0 * p.w; gl_Position = p; }`,
      'uniform vec3 uInk, uField; uniform float uFade; varying float vFront;\nvoid main() { if (vFront > 0.2) discard; /* a thin front triangle can fold over when it is pushed out */ gl_FragColor = vec4(mix(uInk, uField, uFade), 1.0);\n#include <colorspace_fragment>\n}', { uWidth: once('width', () => ({ value: 1.3 })) }, { side: THREE.BackSide, transparent: !!clear })),
    // Marks where the clear cover is, after its contents are drawn, so its outline shows only around the edge
    mask: () => once('mask', () => new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })),
    line: (group, dark, dense) => once(`line ${group} ${dark} ${dense}`, () => shader(group, 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      `uniform vec3 uInk, uField; uniform float uFade;\nvoid main() { vec3 c = ${dark ? 'vec3(0.32)' : 'uInk'}; gl_FragColor = vec4(mix(c, uField, uFade), ${dense ? '0.42' : '1.0'});\n#include <colorspace_fragment>\n}`, {}, { transparent: dense })),
  };
}

// Normals averaged over every face that shares a point, so an outline pushed along them stays closed at sharp corners
function corners(geo) {
  if (geo.attributes.corner) return;
  const P = geo.attributes.position, N = geo.attributes.normal, sum = new Map(), out = new Float32Array(P.count * 3), key = i => P.getX(i).toFixed(4) + ' ' + P.getY(i).toFixed(4) + ' ' + P.getZ(i).toFixed(4);
  for (let i = 0; i < P.count; i++) {
    const k = key(i), s = sum.get(k) || sum.set(k, []).get(k), n = [N.getX(i), N.getY(i), N.getZ(i)];
    if (!s.some(m => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.98)) s.push(n);
  }
  for (let i = 0; i < P.count; i++) sum.get(key(i)).forEach(n => { for (let a = 0; a < 3; a++) out[i * 3 + a] += n[a]; });
  geo.setAttribute('corner', new THREE.BufferAttribute(out, 3));
}

// The robot's drawn look for a model built from plain meshes. `kind(material, mesh)` picks a tone from INK or a color, `light` lists the dark colors that get light gray lines; textured panels keep their picture
export function inkify(root, { field = '#ffffff', kind, light = [] }) {
  const mats = materials('ink', field, '#111111'), pale = light.length && materials('ink', field, '#b4b8bf', mats), meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    if (o.material.emissiveMap) { o.material = new THREE.MeshBasicMaterial({ map: o.material.emissiveMap }); continue; }
    const k = kind(o.material, o), set = light.includes(k) ? pale : mats; let geo = o.geometry, at = null;
    if (geo.type === 'RoundedBoxGeometry') { geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3()); at = geo.boundingBox.getCenter(new THREE.Vector3()); geo = new THREE.BoxGeometry(s.x, s.y, s.z); }   // its rounding is too fine to draw, so it gets a box's twelve lines
    corners(o.geometry); o.material = mats.fill('model', k);
    const hull = new THREE.Mesh(o.geometry, set.hull('model', false)), lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), set.line('model', k === 'rubber', false));
    if (at) lines.position.copy(at); lines.renderOrder = 2; o.add(hull); if (o.geometry.type !== 'TubeGeometry') o.add(lines);                       // a wire is only its outline
  }
  return mats;
}

let file;
export async function loadRobot({ look = 'ink', field = '#ffffff', ink = '#111111', url = 'models/robot.glb', data } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); file ||= Promise.resolve(data).catch(() => null).then(d => d ? loader.parseAsync(d, '') : loader.loadAsync(url));   // data: a promise of the file, if the page has fetched it already
  const source = (await file).scene.clone(true), root = new THREE.Group(), mats = materials(look, field, ink), parts = [];
  source.updateMatrixWorld(true);
  for (const node of [...source.children]) {
    const { path, part } = node.userData, name = path.split('/').pop(), [, group, ...moves] = match(PARTS, name) === PARTS.at(-1) ? match(PARTS, path) : match(PARTS, name);
    const kind = match(FINISH, match(FINISH, name)[1] === 'part' ? path : name)[1], dark = kind === 'rubber' || kind === 'black', dense = /breadboard|hbridge|qtr|rubber/.test(kind);
    for (const o of node.isMesh ? [node] : [...node.children]) {
      if (o.isLineSegments) { if (look === 'solid') o.removeFromParent(); else { o.material = mats.line(group, dark, dense); o.renderOrder = 2; } continue; }
      o.material = mats.fill(group, kind); o.castShadow = kind !== 'clear'; o.receiveShadow = kind !== 'clear'; if (kind === 'clear') o.renderOrder = 3;
      if (look !== 'ink') continue;
      const clear = kind === 'clear', extra = (m, order) => { const e = new THREE.Mesh(o.geometry, m); e.renderOrder = order; o.add(e); };
      corners(o.geometry); if (clear) { o.renderOrder = 6; extra(mats.mask(), 4); } extra(mats.hull(group, clear), clear ? 5 : 0);
    }
    const spin = match(SPIN, name);
    node.matrixAutoUpdate = false;
    parts.push({ node, name, part, group, moves, spin, linkage: null, home: node.matrix.clone(), box: new THREE.Box3().setFromObject(node) });
    root.add(node);
  }
  for (const p of parts) p.linkage = /48989-1|87083.*-1$|^004-1|felga-2|guma-1/.test(p.name) ? 'right' : /48989-2|87083.*-2$|^004-2|felga-1|guma-2/.test(p.name) ? 'left' : /40490|Tube|Round pin/.test(p.name) ? 'tie' : /32065/.test(p.name) ? 'link' : /arm01|92005A033.*-3$|90591A265.*-4$/.test(p.name) ? 'arm' : null;

  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), about = (x, y, z, axis, angle) => A.makeTranslation(x, y, z).multiply(M[axis === 'y' ? 'makeRotationY' : 'makeRotationZ'](angle)).multiply(M.makeTranslation(-x, -y, -z));
  const state = { t: 6, motor: 0, servo: 0, roll: 0, burst: 0, offset: null, lay: null }, middle = new THREE.Vector3(100, 20, 60), v = new THREE.Vector3(), q = new THREE.Quaternion();
  // One pose from a few numbers: assembly progress, motor turns (radians), servo angle (radians), front wheel roll. `burst`
  // pushes the exploded parts further apart across the screen: { k: 0..1, x, y: stretch, view: quaternion of the model, push: Map of part to extra [x, y] on screen }
  // `offset(part)` replaces the timed moves with a distance from home of the caller's own. `lay(part)` from 0 to 1 carries a part flat to part.flat { at, turn }, a
  // place in the model's own coordinates; part.unit is the box it turns about, so an assembly can travel as one piece.
  function pose(next = {}) {
    Object.assign(state, next);
    const k = state.servo ? steer(state.servo) : null;
    for (const p of parts) {
      const m = p.node.matrix.copy(p.home);
      if (p.spin && state.motor) m.premultiply(about(p.spin[1], AXLE, 0, 'z', state.motor * p.spin[2]));
      if (k && p.linkage) {
        if (p.linkage === 'left' || p.linkage === 'right') { if (state.roll && /felga|guma/.test(p.name)) m.premultiply(about(153.7, -11.4, 0, 'z', state.roll)); m.premultiply(about(153.7, 0, p.linkage === 'left' ? 44 : 107.6, 'y', k.wheel)); }
        else if (p.linkage === 'arm') m.premultiply(about(k.S[0], 0, k.S[1], 'y', state.servo));
        else { if (p.linkage === 'link') m.premultiply(about(k.T0[0], 0, k.T0[1], 'y', k.link)); m.premultiply(M.makeTranslation(k.T[0] - k.T0[0], 0, k.T[1] - k.T0[1])); }
      } else if (state.roll && /felga|guma/.test(p.name)) m.premultiply(about(153.7, -11.4, 0, 'z', state.roll));
      let x = 0, y = 0, z = 0;
      for (const [a, b, dx, dy, dz] of p.moves) { const out = 1 - ease((state.t - a) / (b - a)); x += dx * out; y += dy * out; z += dz * out; }
      if (state.offset) [x, y, z] = state.offset(p);
      const b = state.burst;
      if (b?.k) {
        p.box.getCenter(v).add({ x, y, z }).sub(middle).applyQuaternion(b.view); const [px, py] = b.push?.get(p) || [0, 0]; v.set((v.x * (b.x - 1) + px) * b.k, (v.y * (b.y - 1) + py) * b.k, 0).applyQuaternion(b.back);
        x += v.x; y += v.y; z += v.z;
      }
      m.elements[12] += x; m.elements[13] += y; m.elements[14] += z;
      const l = state.lay ? state.lay(p) : 0;
      if (l) {
        (p.unit || p.box).getCenter(v).add({ x, y, z }); const { at, turn } = p.flat, to = (a, b) => a + (b - a) * l;
        m.premultiply(M.makeTranslation(-v.x, -v.y, -v.z)).premultiply(A.makeRotationFromQuaternion(q.identity().slerp(turn, l))).premultiply(M.makeTranslation(to(v.x, at.x), to(v.y, at.y) + Math.sin(l * Math.PI) * 40, to(v.z, at.z)));
      }
      p.offset = [x, y, z]; p.node.matrixWorldNeedsUpdate = true;
    }
    return root;
  }
  pose();
  return { root, parts, pose, state, mats, find: re => parts.find(p => re.test(p.name) || re.test(p.part)) };
}
