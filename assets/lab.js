/* Innerform Lab shared script: theme, isoline field, tooltips, TOC, cite copy, tiny SVG chart helpers. No dependencies. */
(function () {
  const root = document.documentElement;
  const saved = localStorage.getItem('if-theme');
  if (saved) root.setAttribute('data-theme', saved);
  document.addEventListener('click', e => {
    const t = e.target.closest('.theme');
    if (!t) return;
    const dark = getComputedStyle(root).colorScheme.includes('dark');
    const next = dark ? 'light' : 'dark';
    root.setAttribute('data-theme', next); localStorage.setItem('if-theme', next);
    window.dispatchEvent(new Event('themechange'));
  });
})();

window.css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Tooltip */
const Tip = (() => {
  let el;
  function ensure() { if (!el) { el = document.createElement('div'); el.className = 'tip'; document.body.appendChild(el); } return el; }
  return {
    show(html, x, y) { const t = ensure(); t.innerHTML = html; t.classList.add('on'); const w = t.offsetWidth, h = t.offsetHeight; let L = x + 14, T = y - h - 10; if (L + w > innerWidth - 8) L = x - w - 14; if (T < 8) T = y + 16; t.style.left = L + 'px'; t.style.top = T + 'px'; },
    hide() { if (el) el.classList.remove('on'); }
  };
})();
window.Tip = Tip;
function bindTip(node, html) {
  node.addEventListener('pointermove', e => Tip.show(typeof html === 'function' ? html() : html, e.clientX, e.clientY));
  node.addEventListener('pointerleave', () => Tip.hide());
  node.addEventListener('focus', () => { const r = node.getBoundingClientRect(); Tip.show(typeof html === 'function' ? html() : html, r.right, r.top); });
  node.addEventListener('blur', () => Tip.hide());
}
window.bindTip = bindTip;

/* Isoline field: a few drifting "cores" inside a form; marching squares, cursor adds a core. */
window.isoField = function (canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  let W, H, dpr, cores = [], mouse = null, t0 = performance.now(), drops = [];
  const N = opts.cores || 5;
  for (let i = 0; i < N; i++) cores.push({ x: Math.random(), y: Math.random(), r: 0.12 + Math.random() * 0.14, a: Math.random() * 6.28, s: 0.00004 + Math.random() * 0.00006 });
  function size() { dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; }
  size(); addEventListener('resize', size);
  const host = canvas.parentElement;
  host.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); mouse = { x: (e.clientX - r.left) / W, y: (e.clientY - r.top) / H }; });
  host.addEventListener('pointerleave', () => mouse = null);
  host.addEventListener('click', e => { if (e.target.closest('a,button')) return; const r = canvas.getBoundingClientRect(); drops.push({ x: (e.clientX - r.left) / W, y: (e.clientY - r.top) / H, t: performance.now() }); if (drops.length > 6) drops.shift(); });
  function field(x, y, now) {
    let v = 0; const asp = W / H;
    for (const c of cores) { const dx = (x - c.cx) * asp, dy = y - c.cy; v += c.r * c.r / (dx * dx + dy * dy + 0.002); }
    if (mouse) { const dx = (x - mouse.x) * asp, dy = y - mouse.y; v += 0.012 / (dx * dx + dy * dy + 0.002); }
    for (const d of drops) { const age = Math.min(1, (now - d.t) / 900); const dx = (x - d.x) * asp, dy = y - d.y; v += 0.02 * age / (dx * dx + dy * dy + 0.003); }
    return v;
  }
  function frame(now) {
    const el = (now - t0);
    for (const c of cores) { c.cx = c.x + 0.12 * Math.cos(c.a + el * c.s * 6); c.cy = c.y + 0.10 * Math.sin(c.a * 1.3 + el * c.s * 5); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const step = W < 700 ? 14 : 12, nx = Math.ceil(W / step) + 1, ny = Math.ceil(H / step) + 1;
    const g = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = field(i * step / W, j * step / H, now);
    const ink = css('--ink-3'), core = css('--core');
    const levels = opts.levels || [0.6, 0.9, 1.3, 1.9, 2.8, 4.2, 6.5];
    levels.forEach((L, li) => {
      ctx.beginPath();
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = g[j * nx + i], b = g[j * nx + i + 1], c = g[(j + 1) * nx + i + 1], d = g[(j + 1) * nx + i];
        const k = (a > L) | ((b > L) << 1) | ((c > L) << 2) | ((d > L) << 3);
        if (k === 0 || k === 15) continue;
        const x = i * step, y = j * step;
        const e = [[x + step * (L - a) / (b - a), y], [x + step, y + step * (L - b) / (c - b)], [x + step * (L - d) / (c - d), y + step], [x, y + step * (L - a) / (d - a)]];
        const segs = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[0, 3]] }[k];
        for (const [p, q] of segs) { ctx.moveTo(e[p][0], e[p][1]); ctx.lineTo(e[q][0], e[q][1]); }
      }
      const hot = li >= levels.length - 2;
      ctx.strokeStyle = hot ? core : ink; ctx.globalAlpha = hot ? 0.55 : 0.18 + li * 0.035; ctx.lineWidth = hot ? 1.3 : 1; ctx.stroke();
    });
    ctx.globalAlpha = 1;
    if (!RM) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
};

/* TOC highlight */
window.tocSpy = function () {
  const links = [...document.querySelectorAll('.toc a')]; if (!links.length) return;
  const map = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) { links.forEach(l => l.classList.remove('on')); const a = map.get(e.target.id); if (a) a.classList.add('on'); } }); }, { rootMargin: '-20% 0px -70% 0px' });
  map.forEach((a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
};

/* Copy BibTeX */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const src = document.getElementById(b.dataset.copy); if (!src) return;
  navigator.clipboard && navigator.clipboard.writeText(src.textContent.trim()).then(() => { const s = document.createElement('span'); s.className = 'copy-ok'; s.textContent = 'copied'; b.after(s); setTimeout(() => s.remove(), 1400); });
});

/* SVG helpers */
const NS = 'http://www.w3.org/2000/svg';
window.S = function (tag, attrs = {}, parent) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
window.T = function (parent, x, y, txt, attrs = {}) { const n = S('text', Object.assign({ x, y }, attrs), parent); n.textContent = txt; return n; };

/* ---------- Point-cloud viewer (canvas 2D, depth-sorted, drag to turn, optional morph) ---------- */
window.ramp = {
  stress: [[0, [24, 18, 40]], [.25, [86, 30, 110]], [.5, [196, 58, 74]], [.75, [250, 140, 40]], [1, [252, 238, 160]]],
  div: [[0, [47, 92, 210]], [.5, [226, 230, 236]], [1, [255, 90, 44]]],
  bone: [[0, [70, 60, 52]], [1, [245, 236, 220]]],
  hot: [[0, [60, 70, 82]], [1, [255, 90, 44]]]
};
window.cmap = function (name, t) {
  const R = ramp[name]; t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < R.length; i++) if (t <= R[i][0]) { const [a, ca] = R[i - 1], [b, cb] = R[i], u = (t - a) / (b - a); return ca.map((x, k) => Math.round(x + (cb[k] - x) * u)); }
  return R[R.length - 1][1];
};
window.Cloud = function (canvas, o = {}) {
  const ctx = canvas.getContext('2d');
  let yaw = o.yaw ?? .6, pitch = o.pitch ?? .25, drag = null, auto = o.auto !== false, zoom = o.zoom || .42;
  let cur = null, from = null, to = null, t0 = 0, dur = 900;
  const self = {};
  function lerpSet(a, b, u) { const n = a.n, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n); for (let i = 0; i < n * 3; i++) { P[i] = a.P[i] + (b.P[i] - a.P[i]) * u; C[i] = a.C[i] + (b.C[i] - a.C[i]) * u; } for (let i = 0; i < n; i++) S[i] = a.S[i] + (b.S[i] - a.S[i]) * u; return { n, P, C, S }; }
  self.set = function (d, animate) { if (animate && cur && cur.n === d.n && !RM) { from = cur; to = d; t0 = performance.now(); } else { cur = d; from = to = null; } };
  self.stop = () => auto = false;
  const idx = [];
  function draw(now) {
    if (to) { const u = Math.min(1, (now - t0) / dur), e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; cur = lerpSet(from, to, e); if (u >= 1) { cur = to; to = from = null; } }
    const W = canvas.clientWidth, H = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = W * d; canvas.height = H * d; }
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    if (cur) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), s = Math.min(W, H) * zoom, n = cur.n;
      const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = cur.P[3 * i], y = cur.P[3 * i + 1], z = cur.P[3 * i + 2]; const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp; X[i] = W / 2 + x1 * s; Y[i] = H / 2 - y2 * s; Z[i] = z2; }
      if (idx.length !== n) { idx.length = 0; for (let i = 0; i < n; i++) idx.push(i); }
      idx.sort((a, b) => Z[a] - Z[b]);
      const base = o.size || 2.2;
      for (const i of idx) { const sh = .55 + .45 * (Z[i] + 1.2) / 2.4, r = base * cur.S[i] * (.8 + .35 * (Z[i] + 1.2) / 2.4); ctx.fillStyle = `rgb(${cur.C[3 * i] * sh | 0},${cur.C[3 * i + 1] * sh | 0},${cur.C[3 * i + 2] * sh | 0})`; ctx.fillRect(X[i] - r / 2, Y[i] - r / 2, r, r); }
    }
    if (auto && !drag && !RM) yaw += o.spin || .0035;
    requestAnimationFrame(draw);
  }
  canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); auto = false; canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * .01; pitch = Math.max(-1.4, Math.min(1.4, drag[3] + (e.clientY - drag[1]) * .01)); });
  canvas.addEventListener('pointerup', () => { drag = null; canvas.style.cursor = 'grab'; });
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !o.wheel) return; e.preventDefault(); zoom = Math.max(.2, Math.min(1, zoom * (e.deltaY > 0 ? .92 : 1.08))); }, { passive: false });
  requestAnimationFrame(draw);
  return self;
};
/* Data builders for the two real datasets */
window.pelvisSet = function (field, opts = {}) {
  const n = PEL.p.length / 3, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n).fill(opts.size || 1);
  for (let i = 0; i < n; i++) { P[3 * i] = PEL.p[3 * i] / 100; P[3 * i + 1] = PEL.p[3 * i + 2] / 100; P[3 * i + 2] = -PEL.p[3 * i + 1] / 100; const c = field(i); C[3 * i] = c[0]; C[3 * i + 1] = c[1]; C[3 * i + 2] = c[2]; }
  return { n, P, C, S };
};
window.didySet = function (vals, opts = {}) {
  // interior query points coloured by density deviation, plus faint surface shell
  const B = AST.bodies, q = B[0].q, nq = q.length / 3, ns = AST.surf.length / 3, n = nq + ns;
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), sc = opts.scale || .85, dev = opts.dev || .4;
  for (let i = 0; i < nq; i++) { for (let k = 0; k < 3; k++) P[3 * i + k] = q[3 * i + [0, 2, 1][k]] * sc; const v = vals ? (vals[i] - 1) / dev : 0, c = cmap('div', .5 + .5 * v); C.set(c, 3 * i); S[i] = vals ? 1.1 + 1.4 * Math.min(1, Math.abs(v)) : 1.1; }
  for (let j = 0; j < ns; j++) { const i = nq + j; for (let k = 0; k < 3; k++) P[3 * i + k] = AST.surf[3 * j + [0, 2, 1][k]] * sc; C.set(opts.surf || [70, 78, 92], 3 * i); S[i] = .7; }
  return { n, P, C, S };
};
/* resample any set to a fixed count (for morphing between datasets) */
window.resample = function (d, n) { const P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n); for (let i = 0; i < n; i++) { const j = Math.floor(i * d.n / n); P.set(d.P.subarray(3 * j, 3 * j + 3), 3 * i); C.set(d.C.subarray(3 * j, 3 * j + 3), 3 * i); S[i] = d.S[j]; } return { n, P, C, S }; };
