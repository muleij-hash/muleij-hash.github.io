// Three small models of the audio plugins. The formulas are the plugins' own; everything else is simplified. Nothing here makes sound.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- The plugins' math ---------- */

// ChordGlide: where a note is, `p` of the way through its glide
export function glide(start, target, p, curve) { p = clamp(p, 0, 1); const s = p * p * p * (p * (p * 6 - 15) + 10); return start + (target - start) * (p + curve * (s - p)); }
// Each new note takes the nearest free voice. With none free, it starts from the nearest sounding pitch. Returns [voice or -1, start pitch] per note
export function assign(sounding, notes) {
  const free = new Set(sounding.keys()), near = (from, n) => from.reduce((a, b) => Math.abs(sounding[b] - n) < Math.abs(sounding[a] - n) ? b : a);
  return notes.map(n => { if (!sounding.length) return [-1, n]; if (!free.size) return [-1, sounding[near([...sounding.keys()], n)]]; const v = near([...free], n); free.delete(v); return [v, sounding[v]]; });
}
// VocalPocket: how far the music is ducked, 0 to 1. Fast in, a 60 ms hold, slow out
export function duck(state, levelDb, ms) {
  const target = clamp((levelDb + 36) / 12, 0, 1);
  if (target >= state.amount) { state.held = 0; state.amount += (target - state.amount) * (1 - Math.exp(-ms / 10)); }
  else if ((state.held += ms) > 60) state.amount += (target - state.amount) * (1 - Math.exp(-ms / 200));
  return state;
}
export const bell = (hz, focus, width) => Math.exp(-4 * Math.LN2 * (Math.log2(hz / focus) / width) ** 2);         // full width at half depth = `width` octaves
// AlterEcho: Voice.h rounds after the shift in Quantize, and Robot plays C3 plus the shift
export const voice = (note, shift, mode) => mode === 'robot' ? 48 + shift : mode === 'quantize' ? Math.round(note + shift) : note + shift;

/* ---------- Drawing ---------- */

const CHORDS = [[48, 55, 60, 64, 67, 71], [45, 52, 60, 64, 67, 72], [41, 53, 57, 60, 64, 69], [43, 50, 59, 62, 65, 69]], NOTE = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const PHRASE = u => 48 + 3.8 * Math.sin(u * 5.2 - 0.5) + 3.1 * u + 0.35 * Math.sin(u * 44) * clamp(u * 2 - 0.7, 0, 1);         // an invented sung phrase, in semitones

export function start() {
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // Sizes the canvas, runs `draw(g, w, h, now, ms)` until it returns false, and only while on screen
  function model(id, draw) {
    const el = document.getElementById(id), canvas = el.querySelector('canvas'), g = canvas.getContext('2d'), set = {}, m = { el, set, color: getComputedStyle(el).getPropertyValue('--live'), change() {} };
    let raf = 0, last = 0, seen = false;
    const frame = now => { raf = 0; const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, devicePixelRatio); if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.font = '13px Archivo, sans-serif'; g.lineCap = g.lineJoin = 'round'; const more = draw(g, w, h, now, Math.min(50, now - last), m); last = now; if (more && !still.matches) m.run(); };
    m.run = () => { if (!raf && seen) { raf = requestAnimationFrame(frame); } };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { last = performance.now(); m.seen?.(); m.run(); } else { cancelAnimationFrame(raf); raf = 0; m.hidden?.(); } }, { threshold: 0.2 }).observe(canvas);
    new ResizeObserver(() => m.run()).observe(canvas);
    const unit = { glide: v => `${v} ms`, curve: v => v.toFixed(2), pocket: v => `${v.toFixed(1)} dB`, focus: v => `${v} Hz`, width: v => `${v.toFixed(1)} oct`, pitch: v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} st`, feedback: v => `${v}%` };
    for (const i of el.querySelectorAll('input')) { const k = i.dataset.k, put = () => { set[k] = +i.value; const t = unit[k](set[k]); i.nextElementSibling.value = t; i.setAttribute('aria-valuetext', t); }; put(); i.addEventListener('input', () => { put(); m.change(k); m.run(); }); }
    for (const b of el.querySelectorAll('.seg button')) { if (b.getAttribute('aria-pressed') === 'true') set[b.dataset.k] = b.dataset.v; b.onclick = () => { set[b.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); m.change(b.dataset.k); m.run(); }; }
    return m;
  }
  const trace = (g, points, color, alpha = 1, glow = true) => { g.strokeStyle = color; g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (const [w, a] of glow ? [[12, 0.1], [6, 0.22], [2.4, 1]] : [[1.2, 1]]) { g.lineWidth = w; g.globalAlpha = a * alpha; g.stroke(); } g.globalAlpha = 1; };
  const text = (g, t, x, y, align = 'left') => { g.fillStyle = '#b9bac0'; g.textAlign = align; g.fillText(t, x, y); };

  /* ChordGlide: a voice is a list of glides, so its line can be drawn at any time */
  const SPAN = 4000; let voices = CHORDS[0].map(n => [{ t: -1e9, from: n, to: n, dur: 0, curve: 0 }]), changed = -1e9;
  const at = (v, t) => { const s = v.findLast(s => s.t <= t) || v[0]; return s.dur ? glide(s.from, s.to, (t - s.t) / s.dur, s.curve) : t >= s.t ? s.to : s.from; };
  const lines = model('m-glide', (g, w, h, now) => {
    const t1 = still.matches ? changed + Math.max(600, lines.set.glide * 1.25) : now, span = still.matches ? Math.max(1200, lines.set.glide * 1.6) : SPAN, right = w - 46, y = n => h - 22 - (n - 39) / 35 * (h - 44);
    g.fillStyle = '#ffffff1c'; g.fillRect(right, 14, 1, h - 28);
    voices.forEach(v => { const p = []; for (let x = 0; x <= right; x += 3) p.push([x, y(at(v, t1 - (right - x) / right * span))]); p.push([right, y(at(v, t1))]); trace(g, p, lines.color); g.fillStyle = '#fff'; g.beginPath(); g.arc(right, p.at(-1)[1], 4, 0, 7); g.fill(); const n = v.at(-1).to; text(g, NOTE[n % 12] + (Math.floor(n / 12) - 1), right + 12, p.at(-1)[1] + 4); });
    return now - changed < SPAN + 2000;
  });
  lines.change = k => {
    const now = performance.now(), { glide: dur, curve, chord } = lines.set;
    if (k !== 'chord') { if (still.matches) voices.forEach(v => { if (v.length > 1) Object.assign(v.at(-1), { dur, curve }); }); return; }
    // with reduced motion a chord always starts from the settled one before it, so the picture shows the whole slide
    const heard = voices.map(v => still.matches ? v.at(-1).to : at(v, now));
    voices = assign(heard, CHORDS[chord]).map(([i, from], n) => [...(i < 0 ? [] : voices[i].filter((s, j, a) => !a[j + 1] || a[j + 1].t > now - SPAN)), { t: now, from, to: CHORDS[chord][n], dur, curve }]); changed = now;
  };

  /* VocalPocket */
  const env = { amount: 0, held: 0 }, HZ = [60, 16000]; let level = -60, singing = false, wobble = 0;
  const pocket = model('m-pocket', (g, w, h, now, ms, m) => {
    if (still.matches) { level = singing ? -20 : -60; env.amount = singing ? 1 : 0; } else { level = singing ? Math.min(-20, level + ms * 1.6) : Math.max(-60, level - ms * 0.35); duck(env, level, ms); wobble += ms; }
    const { pocket: deep, focus, width } = m.set, x = f => Math.log(f / HZ[0]) / Math.log(HZ[1] / HZ[0]) * w, f = x => HZ[0] * (HZ[1] / HZ[0]) ** (x / w), y = db => 44 - db / 18 * (h * 0.56), curve = a => { const p = []; for (let i = 0; i <= w; i += 3) p.push([i, y(-deep * a * bell(f(i), focus, width))]); return p; };
    for (const db of [0, -6, -12]) { g.fillStyle = '#ffffff14'; g.fillRect(0, y(db), w, 1); text(g, `${db ? '−' + -db : 0} dB`, 12, y(db) - 6); } for (const [hz, t] of [[200, '200'], [1000, '1k'], [5000, '5k']]) text(g, t, x(hz), h - 10, 'center');
    const loud = (level + 60) / 40; if (loud > 0.01) { g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= w; i += 3) { const o = Math.log2(f(i) / 1000), v = 0.55 * Math.exp(-((o + 1.4) ** 2) / 0.7) + 0.62 * Math.exp(-((o - 0.4) ** 2) / 0.6) + 0.5 * Math.exp(-((o - 1.7) ** 2) / 0.5); g.lineTo(i, h - loud * v * h * 0.62 * (1 + 0.06 * Math.sin(wobble / 90 + o * 3))); } g.lineTo(w, h); g.fillStyle = m.color; g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1; }
    g.setLineDash([5, 6]); trace(g, curve(1), '#8a8c92', 1, false); g.setLineDash([]); trace(g, curve(env.amount), m.color);
    const cut = deep * env.amount; readout.textContent = `Music cut at Focus: ${cut < 0.05 ? '0.0' : '−' + cut.toFixed(1)} dB`;
    if (!singing && env.amount < 0.002 && level <= -60) { env.amount = 0; return false; } return true;
  });
  const readout = pocket.el.querySelector('.read'), sing = pocket.el.querySelector('.sing'), on = v => { if (singing === v) return; singing = v; sing.classList.toggle('on', v); sing.textContent = v ? 'Singing' : 'Hold to sing'; pocket.run(); }; let pressed = false;
  sing.addEventListener('pointerdown', e => { if (e.button) return; pressed = true; sing.setPointerCapture(e.pointerId); on(true); }); for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) sing.addEventListener(e, () => on(false));
  sing.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pressed = true; on(true); } }); sing.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); on(false); } });
  sing.addEventListener('blur', () => on(false)); sing.addEventListener('contextmenu', e => e.preventDefault()); pocket.hidden = () => on(false);
  sing.onclick = () => { if (!pressed) { on(true); setTimeout(on, 900, false); } pressed = false; };                 // a screen reader sends only a click

  /* AlterEcho */
  const PLAY = 4200; let began = null;
  const echo = model('m-echo', (g, w, h, now, ms, m) => {
    const { pitch, mode, feedback, pan } = m.set, ping = pan === 'ping', slots = w < 420 ? 4 : 5, left = ping ? 46 : 12, slot = (w - left - 8) / slots, lanes = ping ? 2 : 1, H = h / lanes, done = still.matches ? 1 : clamp((now - began) / PLAY, 0, 1), head = left + done * slots * slot, y = (n, lane) => lane * H + H - 14 - (n - 34) / 32 * (H - 28);
    for (let l = 0; l < lanes; l++) { for (let n = 36; n <= 67; n++) { g.fillStyle = n % 12 ? '#ffffff0b' : '#ffffff24'; g.fillRect(left, y(n, l), w - left, 1); } if (ping) text(g, l ? 'Right' : 'Left', 8, l * H + H / 2 + 4); } if (ping) { g.fillStyle = '#ffffff40'; g.fillRect(0, H, w, 1); }
    for (let k = 0; k < slots; k++) { const loud = (feedback / 100) ** k, x0 = left + k * slot; if (loud < 0.01 || head <= x0) continue;
      for (let l = 0; l < lanes; l++) { if (ping && k && l !== (k + 1) % 2) continue; const p = [], dry = []; for (let i = 0; i <= 90; i++) { const u = i / 90, x = x0 + u * slot * 0.86; if (x > head) break; const n = voice(PHRASE(u), pitch, mode); if (mode === 'quantize' && p.length && p.at(-1)[1] !== y(n, l)) p.push([x, p.at(-1)[1]]); p.push([x, y(n, l)]); if (!k) dry.push([x, y(PHRASE(u), l)]); } if (!k) trace(g, dry, '#b9bac0', 0.8, false); trace(g, p, m.color, loud); } }
    if (done < 1) { g.fillStyle = '#ffffff50'; g.fillRect(head, 0, 1, h); } return done < 1;
  });
  echo.seen = () => { began ??= performance.now(); }; echo.el.querySelector('.again').onclick = () => { began = performance.now(); echo.run(); };
}
