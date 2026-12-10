/* House animations: sonar sweep (Labs), field-cycling bone (Studio). Uses lab.js helpers. */
(function () {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fit(c) { const d = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * d)) { c.width = W * d; c.height = H * d; } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return [x, W, H]; }
  const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // Sonar: strata of equal value swept by a beam; the labels it lights are real results from the Research pages.
  window.sonar = function (c, opts = {}) {
    const R = opts.labels || ['.136 relL2', '40 km', '29.5 km ocean', '6.7 km shell', '88–100%', '18.4% gauges', '9.9→2.5%', '8/8 vs MCMC', '1% false alarm', '121 pelves', '200 loads'];
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pts = R.map((lab, i) => [(i + .3 + rnd() * .4) / R.length, .2 + ((i * 3) % 5) * .14 + rnd() * .03, lab]); // spread so lit labels never overlap
    let t = 0;
    (function f() {
      const [x, W, H] = fit(c); x.fillStyle = v('--vp') || '#070708'; x.fillRect(0, 0, W, H);
      const son = v('--sonar') || '#8fb3d9', core = v('--core') || '#ff5a2c';
      for (let k = 1; k < 10; k++) { x.beginPath(); x.strokeStyle = son; x.globalAlpha = .1 + k * .015; for (let i = 0; i <= 80; i++) { const u = i / 80, y = H * (.16 + k * .08) + Math.sin(u * 5.5 + k * .9 + t * .6) * 7 * (1 + k / 4); i ? x.lineTo(u * W, y) : x.moveTo(u * W, y); } x.stroke(); }
      x.globalAlpha = 1; const sx = (t * 70) % (W * 1.25);
      const gr = x.createLinearGradient(sx - W * .28, 0, sx, 0); gr.addColorStop(0, 'rgba(255,90,44,0)'); gr.addColorStop(1, 'rgba(255,90,44,.16)'); x.fillStyle = gr; x.fillRect(sx - W * .28, 0, W * .28, H);
      x.fillStyle = core; x.fillRect(sx - 1, 0, 1.5, H);
      x.font = '500 10.5px "Geist Mono", ui-monospace, monospace';
      pts.forEach(([u, vv, lab]) => { const px = u * W, d = sx - px, lit = d > 0 && d < W * .28; x.globalAlpha = lit ? 1 - d / (W * .28) * .6 : .28; x.fillStyle = lit ? core : son; x.beginPath(); x.arc(px, vv * H, lit ? 2.6 : 1.6, 0, 7); x.fill(); if (lit) x.fillText(lab, px + 7, vv * H + 3.5); });
      x.globalAlpha = 1; t += .016; if (!RM) requestAnimationFrame(f);
    })();
  };
  // Bone that cycles through its real fields (CT density, walk stress, stair stress, weakest 5%).
  window.boneCycle = function (c, opts = {}) {
    const cv = Cloud(c, { zoom: opts.zoom || .5, size: opts.size || 1.5, ui: opts.ui });
    
    const F = {
      hu: { set: pelvisSet(i => cmap('bone', PEL.hu[i] / 255)), cap: 'Input · CT density (Hounsfield units), from the scan' },
      walk: { set: pelvisSet(i => cmap('stress', Math.pow(PEL.f_walk[i] / 255, .8))), cap: 'Output · von Mises stress, walking, full 2 mm solve' },
      stair: { set: pelvisSet(i => cmap('stress', Math.pow(PEL.f_stair[i] / 255, .8))), cap: 'Output · von Mises stress, stair climb, full 2 mm solve' },
      weak: { set: pelvisSet(i => PEL.wf_stair[i] && PEL.wc_stair[i] ? [240, 236, 228] : PEL.wf_stair[i] ? [255, 120, 60] : PEL.wc_stair[i] ? [110, 150, 255] : [60, 58, 56]), cap: 'Output · weakest 5% of bone, stair climb: full solve (orange), coarse (blue), both (white)' },
    };
    const order = opts.order || ['hu', 'walk', 'stair', 'weak']; let k = 0, timer;
    const show = (key, anim) => { cv.set(F[key].set, anim); if (opts.cap) opts.cap.textContent = F[key].cap; if (opts.onShow) opts.onShow(key); };
    show(order[0], false);
    const next = () => { k = (k + 1) % order.length; show(order[k], true); };
    if (!RM && opts.cycle !== false) timer = setInterval(next, opts.every || 5200);
    return { show: key => { clearInterval(timer); k = order.indexOf(key); show(key, true); } };
  };
})();
