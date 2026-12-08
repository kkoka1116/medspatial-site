/* WebGL viewer for real data: solid surfaces (with an optional cut plane that shows the inside) and point clouds.
   Replaces the 2D Cloud with the same API: set(data, animate). Data = {n,P,C,S} points, plus optional
   solid {V,F,C} and slice(cut) for a cut face. Falls back to the 2D Cloud when WebGL is missing. */
(function () {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Cloud2D = window.Cloud;
  function sh(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; }
  function prog(gl, vs, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p; }
  const HEAD = 'precision highp float; uniform mat3 uR; uniform vec2 uK; uniform float uCut;';
  const VS_P = HEAD + 'attribute vec3 aP; attribute vec3 aC; attribute float aS; uniform float uSz; varying vec3 vC; varying float vH;' +
    'void main(){ vec3 q = uR*aP; gl_Position = vec4(q.x*uK.x, q.y*uK.y, -q.z*.3, 1.); float t=(q.z+1.2)/2.4; vH = aP.x<uCut ? 1. : 0.;' +
    'gl_PointSize = uSz*aS*(.8+.35*t); vC = aC/255.*(.55+.45*t); }';
  const FS_P = 'precision highp float; varying vec3 vC; varying float vH; void main(){ if(vH>.5) discard; vec2 d=gl_PointCoord-.5; if(dot(d,d)>.25) discard; gl_FragColor=vec4(vC,1.); }';
  const VS_M = HEAD + 'attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; varying vec3 vC; varying vec3 vN; varying float vX;' +
    'void main(){ vec3 q = uR*aP; gl_Position = vec4(q.x*uK.x, q.y*uK.y, -q.z*.3, 1.); vN = uR*aN; vC = aC/255.; vX = aP.x; }';
  const FS_M = 'precision highp float; uniform float uCut; varying vec3 vC; varying vec3 vN; varying float vX;' +
    'void main(){ if(vX<uCut) discard; vec3 n=normalize(vN); if(n.z<0.) n=-n; vec3 L=normalize(vec3(-.45,.6,.75));' +
    'float d=max(dot(n,L),0.); float s=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),24.)*.18; float r=pow(1.-n.z,3.)*.12;' +
    'gl_FragColor=vec4(vC*(.34+.72*d)+s*step(.15,n.z)+r,1.); }';
  const VS_Q = HEAD + 'attribute vec3 aP; attribute vec2 aT; varying vec2 vT; void main(){ vec3 q=uR*aP; gl_Position=vec4(q.x*uK.x,q.y*uK.y,-q.z*.3-.0005,1.); vT=aT; }';
  const FS_Q = 'precision highp float; uniform sampler2D uTex; varying vec2 vT; void main(){ vec4 c=texture2D(uTex,vT); if(c.a<.5) discard; gl_FragColor=vec4(c.rgb,1.); }';

  window.Viewer = function (canvas, o = {}) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) return Cloud2D(canvas, o);
    const U32 = gl.getExtension('OES_element_index_uint');
    const PP = prog(gl, VS_P, FS_P), PM = prog(gl, VS_M, FS_M), PQ = prog(gl, VS_Q, FS_Q);
    let yaw = o.yaw ?? .6, pitch = o.pitch ?? .25, drag = null, auto = o.auto !== false, zoom = o.zoom || .42;
    let mode = o.mode || 'solid', cut = null, visible = true;
    let cur = null, from = null, to = null, t0 = 0, dur = 900, cfrom = null, cto = null, ct0 = 0;
    const B = { pP: gl.createBuffer(), pC: gl.createBuffer(), pS: gl.createBuffer(), mP: gl.createBuffer(), mN: gl.createBuffer(), mC: gl.createBuffer(), mI: gl.createBuffer(), qP: gl.createBuffer(), qT: gl.createBuffer() };
    const tex = gl.createTexture();
    let solid = null, nIdx = 0, idxType = gl.UNSIGNED_SHORT, sliceKey = null, quad = null;
    const self = {};
    function upPoints(d) { gl.bindBuffer(gl.ARRAY_BUFFER, B.pP); gl.bufferData(gl.ARRAY_BUFFER, d.P, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, B.pC); gl.bufferData(gl.ARRAY_BUFFER, d.C, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, B.pS); gl.bufferData(gl.ARRAY_BUFFER, d.S, gl.DYNAMIC_DRAW); }
    function upSolid(s) {
      if (!s.N) s.N = normals(s.V, s.F);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.mP); gl.bufferData(gl.ARRAY_BUFFER, s.V, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.mN); gl.bufferData(gl.ARRAY_BUFFER, s.N, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.mI);
      const big = s.V.length / 3 > 65535 && U32; const I = big ? new Uint32Array(s.F) : new Uint16Array(s.F);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); nIdx = I.length; idxType = big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      upColors(s.C);
    }
    function upColors(C) { gl.bindBuffer(gl.ARRAY_BUFFER, B.mC); gl.bufferData(gl.ARRAY_BUFFER, C, gl.DYNAMIC_DRAW); }
    function lerp(a, b, u) { const n = a.n, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n); for (let i = 0; i < n * 3; i++) { P[i] = a.P[i] + (b.P[i] - a.P[i]) * u; C[i] = a.C[i] + (b.C[i] - a.C[i]) * u; } for (let i = 0; i < n; i++) S[i] = a.S[i] + (b.S[i] - a.S[i]) * u; return { n, P, C, S }; }
    self.data = null;
    self.set = function (d, animate) {
      const prev = self.data; self.data = d;
      if (animate && cur && cur.n === d.n && !RM) { from = cur; to = d; t0 = performance.now(); } else { cur = d; from = to = null; upPoints(d); }
      if (d.solid) {
        if (solid && solid.V === d.solid.V && animate && !RM) { cfrom = solid.C; cto = d.solid.C; ct0 = performance.now(); d.solid.N = solid.N; solid = d.solid; }
        else if (!solid || solid.V !== d.solid.V) { solid = d.solid; upSolid(solid); cfrom = cto = null; }
        else { if (!d.solid.N) d.solid.N = solid.N; solid = d.solid; upColors(solid.C); cfrom = cto = null; }
      } else solid = null;
      if (d.cut0 !== undefined && (!prev || prev.cutGroup !== d.cutGroup)) cut = d.cut0;
      if (!d.slice && !d.cuttable) cut = null;
      sliceKey = null; syncUI();
    };
    self.mode = m => { mode = m; syncUI(); };
    self.cut = v => { cut = v; sliceKey = null; syncUI(); };
    self.stop = () => auto = false;
    function normals(V, F) { const N = new Float32Array(V.length); for (let i = 0; i < F.length; i += 3) { const a = 3 * F[i], b = 3 * F[i + 1], c = 3 * F[i + 2]; const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
    function attr(p, name, buf, size) { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }
    function common(p, W, H) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      gl.uniformMatrix3fv(gl.getUniformLocation(p, 'uR'), false, new Float32Array([cy, sy * sp, -sy * cp, 0, cp, sp, sy, -cy * sp, cy * cp]));
      const s = Math.min(W, H) * zoom; gl.uniform2f(gl.getUniformLocation(p, 'uK'), s / (W / 2), s / (H / 2));
      gl.uniform1f(gl.getUniformLocation(p, 'uCut'), cut === null ? -1e9 : cut);
    }
    // UI: solid/points toggle and cut slider
    let ui = null;
    if (o.ui !== false) {
      const host = canvas.parentElement; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      ui = document.createElement('div'); ui.className = 'vw-ui';
      ui.innerHTML = '<span class="seg vw-mode" role="group" aria-label="View"><button data-m="solid">solid</button><button data-m="points">points</button></span><label class="vw-cut" hidden><span>cut open</span><input type="range" min="0" max="1000" value="500" aria-label="Cut position"></label>';
      const row = host.querySelector(':scope > .f-ctrl'); if (row) { ui.classList.add('vw-inline'); row.appendChild(ui); } else host.appendChild(ui);
      ui.querySelectorAll('[data-m]').forEach(b => b.onclick = () => self.mode(b.dataset.m));
      ui.querySelector('input').oninput = e => { const d = self.data; if (!d) return; const [a, b] = d.cutRange || [-1, 1], u = +e.target.value / 1000; self.cut(u <= .005 ? null : a + (b - a) * u); };
    }
    function syncUI() {
      if (!ui) return; const d = self.data; const hasSolid = !!(d && d.solid);
      ui.querySelector('.vw-mode').hidden = !hasSolid;
      ui.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === (hasSolid ? mode : 'points')));
      const cl = ui.querySelector('.vw-cut'); cl.hidden = !(d && (d.slice || d.cuttable));
      if (!cl.hidden) { const [a, b] = d.cutRange || [-1, 1]; cl.querySelector('input').value = cut === null ? 0 : Math.round((cut - a) / (b - a) * 1000); }
    }
    function sliceQuad(d) {
      const key = cut + '|' + (d.sliceId || ''); if (key === sliceKey) return; sliceKey = key; quad = null;
      if (cut === null || !d.slice) return; const s = d.slice(cut); if (!s) return;
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const [y0, y1, z0, z1] = s.box, x = cut;
      gl.bindBuffer(gl.ARRAY_BUFFER, B.qP); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z0, x, y1, z1, x, y0, z1]), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.qT); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), gl.DYNAMIC_DRAW);
      quad = true;
    }
    function draw(now) {
      requestAnimationFrame(draw);
      if (!visible) return;
      if (to) { const u = Math.min(1, (now - t0) / dur), e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; cur = lerp(from, to, e); upPoints(cur); if (u >= 1) { cur = to; to = from = null; } }
      if (cto) { const u = Math.min(1, (now - ct0) / 600), C = new Float32Array(cto.length); for (let i = 0; i < C.length; i++) C[i] = cfrom[i] + (cto[i] - cfrom[i]) * u; upColors(C); if (u >= 1) cfrom = cto = null; }
      const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      if (cur && W > 0) {
        const d = self.data;
        if (solid && mode === 'solid') {
          gl.useProgram(PM); common(PM, W, H); attr(PM, 'aP', B.mP, 3); attr(PM, 'aN', B.mN, 3); attr(PM, 'aC', B.mC, 3);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.mI); gl.drawElements(gl.TRIANGLES, nIdx, idxType, 0);
          [gl.getAttribLocation(PM, 'aP'), gl.getAttribLocation(PM, 'aN'), gl.getAttribLocation(PM, 'aC')].forEach(l => l >= 0 && gl.disableVertexAttribArray(l));
          if (d && d.slice) { sliceQuad(d); if (quad) { gl.useProgram(PQ); common(PQ, W, H); attr(PQ, 'aP', B.qP, 3); attr(PQ, 'aT', B.qT, 2); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(gl.getUniformLocation(PQ, 'uTex'), 0); gl.drawArrays(gl.TRIANGLES, 0, 6); [gl.getAttribLocation(PQ, 'aP'), gl.getAttribLocation(PQ, 'aT')].forEach(l => l >= 0 && gl.disableVertexAttribArray(l)); } }
        } else {
          gl.useProgram(PP); common(PP, W, H); gl.uniform1f(gl.getUniformLocation(PP, 'uSz'), (o.size || 2.2) * dpr * 1.15);
          attr(PP, 'aP', B.pP, 3); attr(PP, 'aC', B.pC, 3); attr(PP, 'aS', B.pS, 1); gl.drawArrays(gl.POINTS, 0, cur.n);
          [gl.getAttribLocation(PP, 'aP'), gl.getAttribLocation(PP, 'aC'), gl.getAttribLocation(PP, 'aS')].forEach(l => l >= 0 && gl.disableVertexAttribArray(l));
        }
      }
      if (auto && !drag && !RM) { if (self.data && self.data.cuttable && cut !== null) yaw = 1.2 + .55 * Math.sin(now / 2600); else yaw += o.spin || .0035; }
    }
    canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); auto = false; canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * .01; pitch = Math.max(-1.4, Math.min(1.4, drag[3] + (e.clientY - drag[1]) * .01)); });
    canvas.addEventListener('pointerup', () => { drag = null; canvas.style.cursor = 'grab'; });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => visible = e.isIntersecting), { rootMargin: '100px' }).observe(canvas);
    requestAnimationFrame(draw);
    return self;
  };
  window.Cloud = window.Viewer;
  const _res = window.resample; window.resample = function (d, n) { const r = _res(d, n); for (const k of ['solid', 'slice', 'cuttable', 'cutRange', 'cut0', 'cutGroup', 'sliceId']) if (k in d) r[k] = d[k]; return r; };

  /* ---------- Pelvis: real surface mesh (our 3 mm mesh, refined once and fitted to the 2 mm surface samples) ---------- */
  const b64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  let PM_ = null;
  function pelMesh() {
    if (PM_ || !window.PELM) return PM_;
    const M = window.PELM, v = b64(M.v, Int16Array), V = new Float32Array(v.length);
    for (let i = 0; i < M.nv; i++) { const x = v[3 * i] * M.vscale, y = v[3 * i + 1] * M.vscale, z = v[3 * i + 2] * M.vscale; V[3 * i] = x / 100; V[3 * i + 1] = z / 100; V[3 * i + 2] = -y / 100; }
    const F = b64(M.f, Uint16Array), nn = b64(M.nn, Uint16Array), w = b64(M.w, Uint8Array);
    PM_ = { V, F, n: M.nv, nn, w }; return PM_;
  }
  // colour each surface vertex from the 3 nearest real surface samples (same field function as the points)
  window.pelvisSolid = function (field) {
    const m = pelMesh(); if (!m) return null; const cache = new Map(), get = j => { let c = cache.get(j); if (!c) { c = field(j); cache.set(j, c); } return c; };
    const C = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) { let r = 0, g = 0, b = 0, ws = 0; for (let k = 0; k < 3; k++) { const wt = m.w[3 * i + k]; if (!wt) continue; const c = get(m.nn[3 * i + k]); r += wt * c[0]; g += wt * c[1]; b += wt * c[2]; ws += wt; } C[3 * i] = r / ws; C[3 * i + 1] = g / ws; C[3 * i + 2] = b / ws; }
    return { V: m.V, F: m.F, C };
  };
  const _pel = window.pelvisSet;
  window.pelvisSet = function (field, opts) { const d = _pel(field, opts); const s = window.pelvisSolid && window.PELM ? pelvisSolid(field) : null; if (s) d.solid = s; return d; };

  /* ---------- Didymos: model output on a 40×40×40 interior grid, with the shape-model surface ---------- */
  let DG_ = null;
  function dg() {
    if (DG_ || !window.DG) return DG_;
    const D = window.DG, ng = D.ng, mb = b64(D.mask, Uint8Array), mask = new Uint8Array(ng ** 3);
    for (let i = 0; i < ng ** 3; i++) mask[i] = (mb[i >> 3] >> (7 - (i & 7))) & 1;
    const lin = []; for (let i = 0; i < ng ** 3; i++) if (mask[i]) lin.push(i);
    const hv = b64(D.hv, Int16Array), hf = b64(D.hf, Uint16Array), sc = .9;
    const tr = (x, y, z, out, k) => { out[k] = x * sc; out[k + 1] = z * sc; out[k + 2] = -y * sc; };
    const V = new Float32Array(hv.length); for (let i = 0; i < hv.length; i += 3) tr(hv[i] / 1000, hv[i + 1] / 1000, hv[i + 2] / 1000, V, i);
    const n = lin.length, P = new Float32Array(n * 3);
    lin.forEach((L, j) => { const ix = Math.floor(L / ng / ng), iy = Math.floor(L / ng) % ng, iz = L % ng; tr(D.g0 + ix * D.h, D.g0 + iy * D.h, D.g0 + iz * D.h, P, 3 * j); });
    const fam = {}; for (const k in D.fam) { const f = D.fam[k], t = b64(f.t, Uint8Array), m = b64(f.m, Uint8Array); fam[k] = { ...f, t: Float32Array.from(t, u => f.lo + u / 255 * (f.hi - f.lo)), m: Float32Array.from(m, u => f.lo + u / 255 * (f.hi - f.lo)) }; }
    DG_ = { ng, mask, lin, V, F: hf, P, n, fam, D }; return DG_;
  }
  window.didyInfo = function (k) { const G = dg(), f = G.fam[k]; const a = f.t, b = f.m, n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let s = 0, sa = 0, sb = 0, dev = 0; for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; dev = Math.max(dev, Math.abs(a[i] - 1)); } return { corr: s / Math.sqrt(sa * sb || 1), dev: Math.max(dev, .05), gain: f.gain, gmed: f.gmed, label: f.label, lo: f.lo, hi: f.hi }; };
  window.didyGrid = function (k, which, opts = {}) {
    const G = dg(), f = G.fam[k], vals = which === 't' ? f.t : f.m, info = didyInfo(k), dev = opts.dev || info.dev;
    const col = v => cmap('div', .5 + .5 * Math.max(-1, Math.min(1, (v - 1) / dev)));
    const nh = G.V.length / 3, n = G.n + nh, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n);
    P.set(G.P); for (let j = 0; j < G.n; j++) { C.set(col(vals[j]), 3 * j); S[j] = 1.15; }
    P.set(G.V, 3 * G.n); for (let j = 0; j < nh; j++) { C.set([80, 86, 96], 3 * (G.n + j)); S[G.n + j] = .6; }
    const SC = new Float32Array(nh * 3); for (let j = 0; j < nh; j++) SC.set([150, 146, 140], 3 * j);
    // value lookup on the grid (trilinear), in body frame
    const ng = G.ng, g0 = G.D.g0, h = G.D.h, vol = new Float32Array(ng ** 3), msk = G.mask; G.lin.forEach((L, j) => vol[L] = vals[j]);
    const at = (arr, x, y, z) => { const fx = (x - g0) / h, fy = (y - g0) / h, fz = (z - g0) / h; const i0 = Math.floor(fx), j0 = Math.floor(fy), k0 = Math.floor(fz); let s = 0, w = 0, m = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) { const i = i0 + a, j = j0 + b, kk = k0 + c; if (i < 0 || j < 0 || kk < 0 || i >= ng || j >= ng || kk >= ng) continue; const wt = (a ? fx - i0 : 1 - fx + i0) * (b ? fy - j0 : 1 - fy + j0) * (c ? fz - k0 : 1 - fz + k0); const L = i * ng * ng + j * ng + kk; m += wt * msk[L]; if (msk[L]) { s += wt * arr[L]; w += wt; } } return [w > 0 ? s / w : 1, m]; };
    const R = 1.25 * .9;
    const slice = cutX => {
      // display x = body x * sc; display y = body z * sc; display z = -body y * sc
      const W = 192, H = 192, tex = new Uint8Array(W * H * 4), x = cutX / .9;
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const dy = -R + 2 * R * c / (W - 1), dz = -R + 2 * R * r / (H - 1); const bz = dy / .9, by = -dz / .9; const [v, m] = at(vol, x, by, bz); const o = 4 * (r * W + c); if (m > .5) { const cc = col(v); tex[o] = cc[0]; tex[o + 1] = cc[1]; tex[o + 2] = cc[2]; tex[o + 3] = 255; } }
      return { tex, w: W, h: H, box: [-R, R, -R, R] };
    };
    return { n, P, C, S, solid: { V: G.V, F: G.F, C: SC }, slice, sliceId: k + which + dev, cutRange: [-1.15, 1.15], cut0: opts.cut0 ?? 0, cutGroup: 'didy', cuttable: true };
  };
  function transpose(t, W, H) { const o = new Uint8Array(t.length); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const a = 4 * (r * W + c), b = 4 * (c * H + r); o[b] = t[a]; o[b + 1] = t[a + 1]; o[b + 2] = t[a + 2]; o[b + 3] = t[a + 3]; } return o; }
})();
