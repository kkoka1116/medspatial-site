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
