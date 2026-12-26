// The plugin carousel, as supplied in plugin-carousel.html. Its path and timing are tuned together, so don't change them or add transitions.
(() => {
  const el = document.querySelector('.pc'), stage = el.querySelector('.pc-stage');
  const wins = [...el.querySelectorAll('.pc-win')], vids = wins.map(w => w.querySelector('video'));
  const thumbs = [...el.querySelectorAll('.pc-thumbs button')];
  const bgs = [...el.querySelectorAll('.pc-bg')], text = el.querySelector('.pc-text');
  const h = el.querySelector('h3'), p = el.querySelector('.pc-text p');
  const pauseB = el.querySelector('.pc-pause'), soundB = el.querySelector('.pc-sound');
  const info = [
    ['ChordGlide', 'v0.10.0', 'A 12-voice synth where every note slides to its new pitch on its own.'],
    ['VocalPocket', 'v0.5.0', 'Ducks the music around a vocal, only while the vocal is there.'],
    ['AlterEcho', 'v0.4.0', 'A vocal effect: pitch and formant shifting, then an echo that keeps time with the song.']];
  const EACH = 8000, TURN = 2600, N = 3;                 // ms per plugin while drifting (bigger = slower), ms for an arrow click
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let pos = 0, from = 0, to = 0, t0 = 0, turning = false, last = 0;
  let playing = !still.matches, visible = false, drag = null, active = -1, raf = 0, vel = 0;
  const mod = i => ((i % N) + N) % N;

  const ease = q => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q); };
  function draw() {
    // Path: the two front windows slide fully clear of each other before they trade places, so nothing pops.
    const W = wins[0].offsetWidth, narrow = el.clientWidth < 640, A = narrow ? .369 : .414, B = narrow ? .099 : .054;
    wins.forEach((w, i) => {
      const a = (i - pos) * 2 * Math.PI / N, off = Math.acos(Math.cos(a)) / (2 * Math.PI / 3);   // 0 front, 1 resting at the back
      const d = ease(off), x = (A * Math.sin(a) + B * Math.sin(2 * a)) * W;
      const s = 1 - .36 * d - .02 * Math.sin(Math.PI * Math.min(1, off)) ** 2;
      w.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(2)}px,0,0) perspective(1600px) rotateY(${(-Math.sin(a) * 9).toFixed(3)}deg) scale(${s.toFixed(4)})`;
      w.style.zIndex = Math.round(100 + Math.cos(a) * 90);
      w.style.setProperty('--shade', (.5 * d).toFixed(3));
    });
    // Backdrop and text follow the movement
    const base = Math.floor(pos), f = pos - base, t = ease((f - .2) / .6);
    bgs.forEach((g, i) => { const b = i === mod(base), n = i === mod(base + 1); g.style.zIndex = n ? -1 : -2; g.style.opacity = b ? 1 : n ? t : 0; });
    text.style.opacity = ease((Math.abs(f - .5) - .03) / .17);
    const now = mod(Math.round(pos));
    if (now !== active) setActive(now);
  }
  function setActive(i) {
    active = i; el.dataset.active = i;
    h.innerHTML = `${info[i][0]}<small>${info[i][1]}</small>`; p.textContent = info[i][2];
    soundB.style.visibility = i ? 'hidden' : ''; sound(false);
    wins.forEach((w, k) => { w.setAttribute('aria-hidden', k !== i); if (k !== i) extra(k, null); });
    media();
  }
  function media() {
    vids.forEach((v, i) => { if (!v) return;
      if (visible && i === active && (!still.matches || !v.muted) && (playing || !v.muted)) v.play().catch(() => {}); else v.pause(); });
  }
  function sound(on) {
    vids[0].muted = !on; soundB.setAttribute('aria-pressed', on); soundB.textContent = on ? 'Sound off' : 'Hear it';
  }
  function extra(k, b) {                                   // show or clear an extra picture
    const img = wins[k].lastElementChild;
    if (b) { img.src = `media/plugins/${b.dataset.img}.webp`; img.alt = b.dataset.alt; }
    img.hidden = !b;
    thumbs.forEach(t => { if (+t.dataset.p === k) t.setAttribute('aria-pressed', t === b); });
  }
  function go(n) {
    from = pos; to = n; t0 = performance.now();
    if (still.matches) { pos = to; draw(); } else { turning = true; run(); }
  }
  function goTo(i) { let d = mod(i - Math.round(pos)); if (d === 2) d = -1; go(Math.round(pos) + d); }
  function tick(t) {
    raf = 0; const dt = Math.min(50, t - last); last = t;
    const drift = playing && !drag && vids[0].muted;
    if (turning) {
      const q = Math.min(1, Math.max(0, (t - t0) / TURN)), e = q * q * q * (q * (q * 6 - 15) + 10);  // ChordGlide's own curve
      pos = from + (to - from) * e; vel = 0; if (q === 1) { turning = false; pos = to = mod(to); } draw();
    } else if (!drag) {                                     // drifts nonstop, slower as each plugin passes the front; starts and stops gently
      vel += ((drift ? 1 : 0) - vel) * Math.min(1, dt / 450);
      if (vel > .004) { pos = (pos + vel * dt / (EACH * .661) * (1 - .75 * Math.cos(2 * Math.PI * pos))) % N; draw(); } else vel = 0;
    }
    run();
  }
  function run() { if (!raf && visible && (turning || playing || vel)) raf = requestAnimationFrame(tick); }
  function setPlaying(on) { playing = on; pauseB.textContent = on ? 'Pause' : 'Play'; last = performance.now(); media(); run(); }

  el.querySelector('.pc-next').onclick = () => go(Math.round(pos) + 1);
  el.querySelector('.pc-prev').onclick = () => go(Math.round(pos) - 1);
  pauseB.onclick = () => setPlaying(!playing);
  soundB.onclick = () => { const on = vids[0].muted; extra(0, null); sound(on); if (on) vids[0].currentTime = 0; media(); };
  thumbs.forEach(b => { b.setAttribute('aria-pressed', false); b.onclick = () => {
    const k = +b.dataset.p, on = b.getAttribute('aria-pressed') !== 'true';
    setPlaying(false); if (k !== mod(Math.round(pos))) goTo(k); setTimeout(() => extra(k, on ? b : null), k === active || still.matches ? 0 : TURN * .6); }; });
  stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, pos }; turning = false; vel = 0; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); });
  stage.addEventListener('pointermove', e => { if (drag) { pos = drag.pos - (e.clientX - drag.x) / (stage.clientWidth * .55); draw(); } });
  const end = e => { if (!drag) return; const d = e.clientX - drag.x, s = drag.pos; drag = null; stage.classList.remove('drag');
    go(Math.abs(d) > 40 ? Math.round(s) - Math.sign(d) : Math.round(s)); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  new IntersectionObserver(([x]) => { visible = x.isIntersecting; last = performance.now(); if (!visible) sound(false); media(); run(); }, { threshold: .15 }).observe(el);
  still.addEventListener('change', () => setPlaying(!still.matches));
  new ResizeObserver(draw).observe(el);
  pauseB.textContent = playing ? 'Pause' : 'Play'; draw();
})();
