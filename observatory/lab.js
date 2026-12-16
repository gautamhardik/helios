/* Helios Observatory — the lab. The detectors run here, in the page:
   dial a single hour, rescore all seven years and compare with the Python
   tables, move the alert threshold, or score a file of your own. */
(function () {
  'use strict';
  const H = window.HELIOS, M = window.HELIOS_MODEL, E = window.HeliosEngine;
  if (!H || !M || !E || !document.getElementById('lab')) return;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const F = E.decode(M), PRE = M.pre.V.length, KEYS = E.KEYS;
  const SPLIT = Date.UTC(2021, 0, 1) / 3600e3 - H.t0;
  const css = getComputedStyle(document.documentElement);
  const COL = { A: css.getPropertyValue('--A').trim(), B: css.getPropertyValue('--B').trim(), C: css.getPropertyValue('--C').trim(), D: css.getPropertyValue('--D').trim() };
  const MODELS = ['A', 'B', 'C', 'D'], THR = { A: F.thrA, B: F.thrB, C: F.thrC, D: F.thrD };
  const INK = '236,230,218';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p2 = function (n) { return String(n).padStart(2, '0'); };
  const iso = function (ms) { const d = new Date(ms); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':00'; };
  const day = function (ms) { const d = new Date(ms); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const int = function (v) { return Math.round(v).toLocaleString('en-US'); };
  const minus = function (v) { return String(v).replace('-', '−'); };
  const NAMES = { V: 'Speed', N: 'Density', T: 'Temperature', B: 'Field', Z: 'Bz' };
  const UNITS = { V: 'km/s', N: 'cm⁻³', T: 'K', B: 'nT', Z: 'nT' };
  const MEDIAN = { V: H.S.median.V, N: H.S.median.N, T: H.S.median.T, B: H.S.median.B, Z: 0 };

  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
    if (canvas.width !== w * d || canvas.height !== h * d) { canvas.width = w * d; canvas.height = h * d; }
    const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ================= 1. dial an hour ================= */
  (function dial() {
    const SPEC = {
      V: { min: 250, max: 1100, step: 1, fmt: int },
      N: { min: 0.1, max: 60, step: 0.1, fmt: function (v) { return v.toFixed(1); } },
      T: { min: 3.7, max: 6.3, step: 0.01, log: true, fmt: int },
      B: { min: 0.5, max: 75, step: 0.1, fmt: function (v) { return v.toFixed(1); } },
      Z: { min: -50, max: 35, step: 0.1, fmt: function (v) { return minus(v.toFixed(1)); } },
    };
    const at = function (y, m, d, h) { const i = Date.UTC(y, m - 1, d, h) / 3600e3 - H.t0, o = {}; KEYS.forEach(function (k) { o[k] = H[k][i]; }); return o; };
    const PRESETS = [
      ['Typical quiet hour', Object.assign({}, MEDIAN)],
      ['Fast stream', { V: 690, N: 2.8, T: 260000, B: 5.5, Z: -1.5 }],
      ['Cold dense cloud', { V: 460, N: 24, T: 22000, B: 19, Z: -14 }],
      ['10 May 2024, 17:00', at(2024, 5, 10, 17)],
      ['11 May 2024, 00:00', at(2024, 5, 11, 0)],
    ];
    const val = Object.assign({}, PRESETS[0][1]), inputs = {}, outs = {}, paths = new Float64Array(F.trees);
    const quiet = E.scoreB(F, MEDIAN.V, MEDIAN.N, MEDIAN.T, MEDIAN.B, MEDIAN.Z, paths);
    const quietPath = paths.reduce(function (a, b) { return a + b; }, 0) / F.trees;
    const host = $('#dial-sliders');
    KEYS.forEach(function (k) {
      const s = SPEC[k], row = document.createElement('label'); row.className = 'slider';
      row.innerHTML = '<span>' + NAMES[k] + '</span><input type="range" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '" aria-label="' + NAMES[k] + '"><b></b><i>' + UNITS[k] + '</i>';
      inputs[k] = $('input', row); outs[k] = $('b', row);
      inputs[k].addEventListener('input', function () { val[k] = s.log ? Math.pow(10, +inputs[k].value) : +inputs[k].value; mark(null); update(); });
      host.append(row);
    });
    const chips = $('#dial-presets');
    PRESETS.forEach(function (p, i) {
      const b = document.createElement('button'); b.className = 'chip'; b.textContent = p[0];
      b.addEventListener('click', function () { glide(p[1]); mark(i); });
      chips.append(b);
    });
    function mark(i) { $$('.chip', chips).forEach(function (c, j) { c.classList.toggle('on', j === i); }); }
    function set() { KEYS.forEach(function (k) { const s = SPEC[k]; inputs[k].value = s.log ? Math.log10(Math.max(val[k], 1)) : val[k]; }); }
    let anim = 0;
    function glide(to) {
      cancelAnimationFrame(anim);
      const from = Object.assign({}, val), t0 = performance.now();
      (function step(now) {
        const k = clamp((now - t0) / 650, 0, 1), e = 1 - Math.pow(1 - k, 3);
        KEYS.forEach(function (c) { val[c] = from[c] + (to[c] - from[c]) * e; });
        set(); update();
        if (k < 1) anim = requestAnimationFrame(step);
      })(t0);
      // a timer finishes the move if animation frames are paused
      setTimeout(function () { KEYS.forEach(function (c) { val[c] = to[c]; }); set(); update(); }, 800);
    }
    const LO = 0.32, HI = 0.86, pos = function (s) { return clamp((s - LO) / (HI - LO), 0, 1) * 100; };
    $('#dial-mark').style.left = pos(F.thrB) + '%';
    $('#dial-quiet').style.left = pos(quiet) + '%';
    function update() {
      KEYS.forEach(function (k) { outs[k].textContent = SPEC[k].fmt(val[k]); });
      const s = E.scoreB(F, val.V, val.N, val.T, val.B, val.Z, paths);
      const mean = paths.reduce(function (a, b) { return a + b; }, 0) / F.trees, alert = s >= F.thrB;
      $('#dial-score').textContent = s.toFixed(3);
      $('#dial-fill').style.width = pos(s) + '%';
      const box = $('#dial-box'); box.classList.toggle('alert', alert);
      $('#dial-verdict').textContent = alert ? 'Alert' : 'No alert';
      $('#dial-path').textContent = 'Isolated after ' + mean.toFixed(1) + ' splits on average. A typical hour takes ' + quietPath.toFixed(1) + '.';
      // which input is doing the work: swap each one back to its usual value
      const why = KEYS.map(function (k) {
        const v = Object.assign({}, val); v[k] = MEDIAN[k];
        return s - E.scoreB(F, v.V, v.N, v.T, v.B, v.Z);
      });
      const top = Math.max(0.02, Math.max.apply(null, why.map(Math.abs)));
      $$('#dial-why li').forEach(function (li, i) {
        const w = why[i] / top; $('i', li).style.width = (Math.abs(w) * 50).toFixed(1) + '%';
        $('i', li).style.left = w >= 0 ? '50%' : (50 - Math.abs(w) * 50).toFixed(1) + '%';
        $('i', li).classList.toggle('neg', w < 0);
        $('em', li).textContent = (why[i] >= 0 ? '+' : '−') + Math.abs(why[i]).toFixed(3);
      });
    }
    const whyHost = $('#dial-why');
    KEYS.forEach(function (k) { const li = document.createElement('li'); li.innerHTML = '<span>' + NAMES[k] + '</span><u><i></i></u><em></em>'; whyHost.append(li); });
    set(); update(); mark(0);
  })();

  /* ================= shared: score trace chart ================= */
  /* d = {A, B, C, D, dst (optional), off, ms(i) -> epoch ms, a, b (window), hover} */
  function drawTrace(canvas, d) {
    const g = fit(canvas), ctx = g.ctx, w = g.w, h = g.h, ML = 62, MR = 10, AX = 24;
    ctx.clearRect(0, 0, w, h);
    const lanes = [{ k: 'A', name: 'Detector A', sub: 'largest |z|', thr: F.thrA }, { k: 'B', name: 'Detector B', sub: 'forest, 5 inputs', thr: F.thrB },
      { k: 'C', name: 'Detector C', sub: 'forest + history', thr: F.thrC }, { k: 'D', name: 'Detector D', sub: 'forest + physics', thr: F.thrD }];
    if (d.dst) lanes.push({ k: 'dst', name: 'Dst', sub: 'nT', thr: -50, low: true });
    const pw = w - ML - MR, ph = (h - AX) / lanes.length, X = function (i) { return ML + (i - d.a) / (d.b - d.a) * pw; };
    ctx.font = '11px "DM Sans",sans-serif';
    const span = d.b - d.a, stepH = span <= 96 ? 12 : span <= 240 ? 24 : span <= 800 ? 72 : 168;
    for (let i = Math.ceil(d.a / stepH) * stepH; i <= d.b; i += stepH) {
      const dt = new Date(d.ms(i)), mid = dt.getUTCHours() === 0;
      ctx.fillStyle = 'rgba(' + INK + ',' + (mid ? 0.12 : 0.05) + ')'; ctx.fillRect(Math.round(X(i)), 0, 1, h - AX);
      ctx.fillStyle = 'rgba(' + INK + ',.5)'; ctx.textAlign = 'center';
      ctx.fillText(mid ? dt.getUTCDate() + ' ' + MON[dt.getUTCMonth()] : p2(dt.getUTCHours()) + ':00', X(i), h - 7);
    }
    lanes.forEach(function (ln, k) {
      const arr = d[ln.k], y0 = k * ph + 6, y1 = (k + 1) * ph - 10;
      let lo = Infinity, hi = -Infinity;
      for (let i = d.a; i <= d.b; i++) { const v = arr[i + d.off]; if (v === v && v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } }
      if (lo === Infinity) { lo = 0; hi = 1; }
      lo = Math.min(lo, ln.thr); hi = Math.max(hi, ln.thr); const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
      const Y = function (v) { return y1 - (v - lo) / (hi - lo) * (y1 - y0 - 18); };
      ctx.fillStyle = 'rgba(' + INK + ',.1)'; ctx.fillRect(ML, Math.round(y1) + 5, pw, 1);
      ctx.textAlign = 'left'; ctx.fillStyle = COL[ln.k] || 'rgba(' + INK + ',.9)'; ctx.font = '500 11.5px "DM Sans",sans-serif'; ctx.fillText(ln.name, ML + 8, y0 + 12);
      const nw = ctx.measureText(ln.name).width; ctx.font = '11px "DM Sans",sans-serif'; ctx.fillStyle = 'rgba(' + INK + ',.56)'; ctx.fillText(ln.sub, ML + 15 + nw, y0 + 12);
      // flagged hours
      if (!ln.low) {
        ctx.fillStyle = COL[ln.k]; ctx.globalAlpha = 0.2;
        for (let i = d.a; i < d.b; i++) if (arr[i + d.off] >= ln.thr) ctx.fillRect(X(i), y0 + 16, Math.max(1, X(i + 1) - X(i)), y1 - y0 - 12);
        ctx.globalAlpha = 1;
      }
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(' + INK + ',.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ML, Y(ln.thr) + 0.5); ctx.lineTo(w - MR, Y(ln.thr) + 0.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(' + INK + ',.5)'; ctx.fillText(ln.low ? '−50' : ln.k === 'A' ? ln.thr.toFixed(1) : ln.thr.toFixed(3), ML - 8, Y(ln.thr) + 4);
      ctx.strokeStyle = ln.low ? 'rgba(' + INK + ',.85)' : COL[ln.k]; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.beginPath();
      let pen = false;
      for (let i = d.a; i <= d.b; i++) { const v = arr[i + d.off]; if (!(v === v) || v == null) { pen = false; continue; } if (pen) ctx.lineTo(X(i), Y(v)); else { ctx.moveTo(X(i), Y(v)); pen = true; } }
      ctx.stroke();
      if (d.hover != null) { const v = arr[d.hover + d.off]; if (v === v && v != null) { ctx.beginPath(); ctx.arc(X(d.hover), Y(v), 3.5, 0, 7); ctx.fillStyle = ln.low ? 'rgb(' + INK + ')' : COL[ln.k]; ctx.fill(); } }
    });
    if (d.hover != null) { ctx.fillStyle = 'rgba(' + INK + ',.45)'; ctx.fillRect(Math.round(X(d.hover)), 0, 1, h - AX); }
    return { ML: ML, pw: pw };
  }
  function hoverable(canvas, d, out, zs) {
    const host = canvas.parentElement;
    host.addEventListener('pointermove', function (e) {
      if (!d.A) return;
      const r = canvas.getBoundingClientRect(), i = clamp(Math.round(d.a + (e.clientX - r.left - 62) / (r.width - 72) * (d.b - d.a)), d.a, d.b);
      d.hover = i; drawTrace(canvas, d);
      const a = d.A[i + d.off], b = d.B[i + d.off];
      let txt = '<b>' + iso(d.ms(i)) + '</b>';
      if (!(a === a)) txt += '<u>not scored: missing data or too little history</u>';
      else {
        txt += '<u>A</u>' + a.toFixed(2) + (a >= F.thrA ? ' ▲' : '');
        ['B', 'C', 'D'].forEach(function (m) { const v = d[m][i + d.off]; txt += '<u>' + m + '</u>' + v.toFixed(3) + (v >= THR[m] ? ' ▲' : ''); });
        const z = zs(); let best = 0, bk = 0;
        for (let c = 0; c < 5; c++) { const v = Math.abs(z[c][i + d.off]); if (v > best) { best = v; bk = c; } }
        txt += '<u>furthest from its week</u>' + NAMES[KEYS[bk]] + ' ' + minus(z[bk][i + d.off].toFixed(1)) + 'σ';
      }
      out.innerHTML = txt;
    });
    host.addEventListener('pointerleave', function () { d.hover = null; if (d.A) drawTrace(canvas, d); });
    new ResizeObserver(function () { if (d.A) drawTrace(canvas, d); }).observe(host);
  }

  /* ================= 2. run and verify ================= */
  let out = null; const waiting = [];
  const trace = { off: PRE, ms: function (i) { return (H.t0 + i) * 3600e3; }, a: 0, b: 1, hover: null };
  (function run() {
    const btn = $('#run-go'), bar = $('#run-bar i'), note = $('#run-note'), bench = $('#bench-run');
    let busy = false;
    function start() {
      if (busy || out) return; busy = true; btn.disabled = true; bench.classList.add('busy');
      const cols = {}; KEYS.forEach(function (k) { cols[k] = M.pre[k].concat(H[k]); });
      // the notebooks computed the held-out years on a series that starts on 1 December 2020
      const total = PRE + H.n, sc = E.scorer(F, cols, total, { restart: { from: PRE + Date.UTC(2020, 11, 1) / 3600e3 - H.t0, use: PRE + SPLIT } }), t0 = performance.now();
      let work = 0, alerts = 0;
      (function chunk() {
        const c0 = performance.now(), from = sc.done();
        let to = from;
        while (to < total && performance.now() - c0 < 28) to = sc.step(to + 240);
        work += performance.now() - c0;
        for (let i = Math.max(from, PRE + 1); i < to; i++) if (sc.out.B[i] >= F.thrB && !(sc.out.B[i - 1] >= F.thrB)) alerts++;
        bar.style.transform = 'scaleX(' + (to / total).toFixed(4) + ')';
        note.textContent = 'Scoring ' + day((H.t0 + Math.max(0, to - PRE)) * 3600e3) + '  ·  ' + int(Math.max(0, to - PRE)) + ' hours  ·  ' + alerts + ' B alerts so far';
        if (to < total) return setTimeout(chunk, 0);
        out = sc.out; busy = false; finish(work, performance.now() - t0);
      })();
    }
    function finish(work, wall) {
      const S = {}; MODELS.forEach(function (m) { S[m] = out[m].subarray(PRE); });
      const mine = function (m) { return E.runs(S[m], THR[m], 0, SPLIT).concat(E.runs(S[m], THR[m], SPLIT, H.n)); };
      const theirs = function (k) { return H.alerts.filter(function (a) { return a[2] === k && a[3] === 0; }); };
      const same = function (x, y) { const s = new Set(y.map(function (a) { return a[0] + '-' + a[1]; })); return x.filter(function (r) { return s.has(r[0] + '-' + r[1]); }).length; };
      const gap = { A: 0, B: 0, C: 0, D: 0 }; let eligible = 0;
      M.ref.forEach(function (r) { MODELS.forEach(function (m, k) { gap[m] = Math.max(gap[m], Math.abs(S[m][r[0]] - r[k + 1])); }); });
      for (let i = 0; i < H.n; i++) if (S.B[i] === S.B[i]) eligible++;
      const sci = function (v) { return v === 0 ? '0' : v.toExponential(1).replace('e-', ' × 10⁻').replace(/⁻(\d+)/, function (_, n) { return '⁻' + n.split('').map(function (c) { return '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]; }).join(''); }); };
      const okE = eligible === M.eligible_hours, worst = Math.max(gap.A, gap.B, gap.C, gap.D), okS = worst < 1e-12;
      const rows = [['Hours scored', int(eligible), int(M.eligible_hours), okE, okE ? 'same hours' : 'differs']];
      const count = {}; let all = okE && okS, sumMine = 0, sumTheirs = 0;
      MODELS.forEach(function (m, k) {
        const j = mine(m), p = theirs(k), ok = j.length === p.length && same(j, p) === p.length;
        count[m] = j.length; sumMine += j.length; sumTheirs += p.length; all = all && ok;
        rows.push(['Detector ' + m + ' alerts, 2018–2024', int(j.length), int(p.length), ok, ok ? 'every interval identical' : same(j, p) + ' identical']);
      });
      rows.push(['All fixed-threshold alerts', int(sumMine), int(sumTheirs), sumMine === sumTheirs, sumMine === sumTheirs ? 'all rebuilt here' : 'differs']);
      rows.push(['Largest score difference from Python, ' + int(M.ref.length * 4) + ' sampled scores', sci(worst), '—', okS, okS ? (worst === 0 ? 'identical' : 'rounding only') : 'differs']);
      const body = $('#run-table tbody'); body.replaceChildren();
      rows.forEach(function (r) {
        const tr = body.insertRow();
        tr.innerHTML = '<td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td class="' + (r[3] ? 'pass' : 'fail') + '">' + (r[3] ? '✓ ' : '✕ ') + r[4] + '</td>';
      });
      note.textContent = (all ? 'Reproduced. ' : 'Finished with differences. ') + int(H.n) + ' hours scored by four detectors in ' + (work / 1000).toFixed(1) + ' s on this device.';
      btn.textContent = all ? 'Reproduced ✓' : 'Finished';
      bench.classList.remove('busy'); bench.classList.add('done');
      document.getElementById('lab').classList.add('ready');
      window.HeliosLab.result = { pass: all, eligible: eligible, alerts: count, total: sumMine, gap: worst, seconds: work / 1000 };
      // trace viewer
      trace.A = out.A; trace.B = out.B; trace.C = out.C; trace.D = out.D; trace.dst = new Float64Array(PRE + H.n).fill(NaN); for (let i = 0; i < H.n; i++) trace.dst[PRE + i] = H.D[i] == null ? NaN : H.D[i];
      const pick = $('#trace-pick');
      H.storms.slice().sort(function (a, b) { return a[2] - b[2]; }).slice(0, 24).forEach(function (s) { pick.add(new Option(day((H.t0 + s[0]) * 3600e3) + '  ·  ' + minus(s[2]) + ' nT', s[0])); });
      const show = function () { const o = +pick.value; trace.a = Math.max(0, o - 48); trace.b = Math.min(H.n - 1, o + 96); trace.hover = null; drawTrace($('#trace'), trace); };
      pick.addEventListener('change', show); show();
      waiting.splice(0).forEach(function (f) { f(); });
    }
    btn.addEventListener('click', start);
    $$('[data-run]').forEach(function (b) { b.addEventListener('click', function () { start(); $('#bench-run').scrollIntoView({ behavior: 'smooth', block: 'center' }); }); });
    hoverable($('#trace'), trace, $('#trace-hover'), function () { return out.z; });
    window.HeliosLab = { run: start, result: null };
  })();

  /* ================= 3. move the threshold ================= */
  (function threshold() {
    const slider = $('#thr-slider'), onsets = H.storms.map(function (s) { return s[0]; }).filter(function (o) { return o >= SPLIT; });
    const years = [2021, 2022, 2023, 2024, 2025].map(function (y) { return Date.UTC(y, 0, 1) / 3600e3 - H.t0; });
    const months = (H.n - SPLIT) / (24 * 30.4375);
    let model = 'B', sorted = {}, curve = {}, frozen = {};
    const FMIN = 0.002, FMAX = 0.12;
    const frac = function (v) { return FMIN * Math.pow(FMAX / FMIN, v / 1000); };
    const unfrac = function (f) { return 1000 * Math.log(f / FMIN) / Math.log(FMAX / FMIN); };
    function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function stats(m, thr, shuffles) {
      const s = out[m].subarray(PRE), r = E.runs(s, thr, SPLIT, H.n), starts = r.map(function (x) { return x[0]; });
      const hit = E.matches(starts, onsets); let hours = 0; r.forEach(function (x) { hours += x[1] - x[0]; });
      const lead = hit.lead.slice().sort(function (a, b) { return a - b; });
      const res = { alerts: r.length, hours: hours, hits: hit.hits, early: hit.early, lead: lead.length ? (lead.length % 2 ? lead[(lead.length - 1) / 2] : (lead[lead.length / 2 - 1] + lead[lead.length / 2]) / 2) : null, chance: null };
      if (shuffles) {
        const rand = rng(42); let sum = 0;
        for (let k = 0; k < shuffles; k++) {
          const moved = [];
          for (let y = 0; y < 4; y++) {
            const y0 = years[y], len = years[y + 1] - y0, shift = 24 * (1 + Math.floor(rand() * (len / 24 - 1)));
            for (let j = 0; j < starts.length; j++) { const v = starts[j]; if (v >= y0 && v < y0 + len) moved.push(y0 + (v - y0 + shift) % len); }
          }
          moved.sort(function (a, b) { return a - b; }); sum += E.matches(moved, onsets).hits;
        }
        res.chance = sum / shuffles;
      }
      return res;
    }
    function prepare(m) {
      if (sorted[m]) return;
      const v = Array.from(out[m].subarray(PRE + SPLIT)).filter(function (x) { return x === x; }); v.sort(function (a, b) { return a - b; });
      sorted[m] = v;
      const thr = THR[m]; let lo = 0, hi = v.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (v[mid] < thr) lo = mid + 1; else hi = mid; }
      frozen[m] = { f: (v.length - lo) / v.length, thr: thr, s: stats(m, thr, 200) };
      curve[m] = []; for (let k = 0; k <= 40; k++) { const f = frac(k * 25), t = v[Math.floor((1 - f) * (v.length - 1))], s = stats(m, t, 40); curve[m].push([s.hours / (H.n - SPLIT), s.hits, s.chance]); }
    }
    function draw(cur) {
      const W = 560, Hh = 250, x0 = 40, x1 = W - 12, y0 = 14, y1 = Hh - 34, c = curve[model], n = onsets.length;
      const X = function (share) { return x0 + Math.log(share / 0.0015) / Math.log(0.16 / 0.0015) * (x1 - x0); }, Y = function (h) { return y1 - h / n * (y1 - y0); };
      const path = function (j) { return c.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[j]).toFixed(1); }).join(''); };
      let s = '';
      [0, 0.25, 0.5, 0.75, 1].forEach(function (q) { const v = Math.round(n * q); s += '<line class="axis" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(v) + '" y2="' + Y(v) + '"' + (q ? ' stroke-dasharray="2 5"' : '') + '/><text x="' + (x0 - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
      [0.002, 0.005, 0.01, 0.02, 0.05, 0.1].forEach(function (v) { s += '<text x="' + X(v) + '" y="' + (Hh - 16) + '" text-anchor="middle">' + (v * 100) + '%</text>'; });
      s += '<text x="' + x1 + '" y="' + (Hh - 1) + '" text-anchor="end">share of hours under alert</text>';
      s += '<path d="' + path(2) + '" fill="none" stroke="rgba(' + INK + ',.45)" stroke-dasharray="3 4"/><path d="' + path(1) + '" fill="none" stroke="' + COL[model] + '" stroke-width="2"/>';
      const fz = frozen[model], fx = X(fz.s.hours / (H.n - SPLIT));
      s += '<line x1="' + fx + '" x2="' + fx + '" y1="' + y0 + '" y2="' + y1 + '" stroke="rgba(' + INK + ',.5)"/><text x="' + (fx + 6) + '" y="' + (y0 + 9) + '">frozen setting</text>';
      const cx = X(cur.hours / (H.n - SPLIT));
      s += '<circle cx="' + cx + '" cy="' + Y(cur.hits) + '" r="6.5" fill="' + COL[model] + '" stroke="#0a0908" stroke-width="2"/>';
      if (cur.chance != null) s += '<circle cx="' + cx + '" cy="' + Y(cur.chance) + '" r="4" fill="#0a0908" stroke="rgba(' + INK + ',.7)"/>';
      $('#thr-curve').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Storms matched against share of hours under alert">' + s + '</svg>';
    }
    function update() {
      if (!out) return;
      prepare(model);
      const v = sorted[model], f = frac(+slider.value), near = Math.abs(+slider.value - unfrac(frozen[model].f)) < 4;
      const thr = near ? frozen[model].thr : v[Math.floor((1 - f) * (v.length - 1))], s = stats(model, thr, 200);
      $('#thr-value').textContent = model === 'A' ? thr.toFixed(2) : thr.toFixed(4);
      $('#thr-alerts').textContent = (s.alerts / months).toFixed(1);
      $('#thr-hours').textContent = int(s.hours);
      $('#thr-hits').textContent = s.hits; $('#thr-of').textContent = onsets.length;
      $('#thr-early').textContent = s.early;
      $('#thr-chance').textContent = s.chance.toFixed(1);
      $('#thr-lead').textContent = s.lead == null ? '—' : s.lead + ' h';
      $('#thr-state').textContent = near ? 'This is the frozen setting used for every reported number.' : 'Exploring. Reported numbers stay at the frozen setting.';
      $('#thr-state').classList.toggle('on', near); $('#thr-reset').disabled = near;
      draw(s);
      window.HeliosLab.threshold = { model: model, hits: s.hits, early: s.early, alerts: s.alerts, hours: s.hours, chance: s.chance, frozen: near };
    }
    function reset() { prepare(model); slider.value = unfrac(frozen[model].f); update(); }
    slider.addEventListener('input', update);
    $('#thr-reset').addEventListener('click', reset);
    $$('#thr-seg button').forEach(function (b) { b.addEventListener('click', function () { model = b.dataset.m; $$('#thr-seg button').forEach(function (o) { o.classList.toggle('on', o === b); }); $('#bench-thr').style.setProperty('--c', COL[model]); if (out) reset(); }); });
    waiting.push(reset);
  })();

  /* ================= 4. your own data ================= */
  (function own() {
    const drop = $('#own-drop'), file = $('#own-file'), msg = $('#own-msg'), res = $('#own-out');
    const view = { off: 0, a: 0, b: 1, hover: null }; let last = null;
    const FIND = { V: /speed|^v$|vsw|flow/i, N: /dens|^n$|^np$/i, T: /temp|^t$|^tp$/i, B: /field|^bt$|^b$|\|b\||bmag|b_total/i, Z: /bz/i };
    function sample() {
      const a = Date.UTC(2024, 3, 1) / 3600e3 - H.t0, b = Date.UTC(2024, 5, 1) / 3600e3 - H.t0, rows = ['utc,speed_kms,density_cm3,temperature_K,field_nT,bz_gsm_nT'];
      for (let i = a; i < b; i++) rows.push([iso((H.t0 + i) * 3600e3)].concat(KEYS.map(function (k) { return H[k][i] == null ? '' : H[k][i]; })).join(','));
      return rows.join('\n');
    }
    function parse(text) {
      const lines = text.split(/\r?\n/).filter(function (l) { return l.trim() && l[0] !== '#'; });
      if (lines.length < 2) throw new Error('The file has no rows.');
      const sep = lines[0].indexOf('\t') >= 0 ? '\t' : lines[0].indexOf(';') >= 0 ? ';' : ',';
      const head = lines[0].split(sep).map(function (h) { return h.trim().replace(/^"|"$/g, ''); });
      const col = {}; let tcol = head.findIndex(function (h) { return /utc|time|date|epoch/i.test(h); });
      if (tcol < 0) tcol = 0;
      for (const k of KEYS) {
        // Bz must be found before the plain field column so "bz" is not taken for "b"
        col[k] = head.findIndex(function (h, i) { return i !== tcol && FIND[k].test(h) && (k === 'Z' || !/bz|bx|by/i.test(h)); });
        if (col[k] < 0) throw new Error('No column found for ' + NAMES[k].toLowerCase() + '. Expected a header such as ' + ['speed_kms', 'density_cm3', 'temperature_K', 'field_nT', 'bz_gsm_nT'][KEYS.indexOf(k)] + '.');
      }
      const rows = [];
      for (let i = 1; i < lines.length; i++) {
        const c = lines[i].split(sep); let t = c[tcol].trim().replace(/^"|"$/g, '');
        if (/^\d{4}-\d\d-\d\d[ T]\d\d/.test(t)) { t = t.replace(' ', 'T'); if (!/(Z|[+-]\d\d:?\d\d)$/.test(t)) t += 'Z'; }
        const ms = Date.parse(t); if (!(ms === ms)) continue;
        rows.push([Math.round(ms / 3600e3)].concat(KEYS.map(function (k) { const v = parseFloat(c[col[k]]); return v === v && Math.abs(v) < 9e5 || (k === 'T' && v === v && v < 9e6) ? v : NaN; })));
      }
      if (rows.length < 2) throw new Error('No row had a readable time. Use UTC times such as 2024-05-10 17:00.');
      return rows;
    }
    let busy = false;
    const RM = /[?&]still/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scanBox = $('#own-scan'), scanC = $('#own-scan-c');
    function score(text, label) {
      if (busy) return;
      busy = true; drop.classList.add('busy'); res.hidden = true;
      scanBox.hidden = false; scanBox.classList.remove('done');
      msg.classList.remove('bad'); msg.textContent = 'Reading ' + label + '…';
      $('#scan-pct').textContent = '0%'; $('#scan-date').textContent = 'Reading rows…';
      $('#scan-counts').innerHTML = MODELS.map(function (m) { return '<i data-m="' + m + '" style="color:' + COL[m] + '">' + m + ' 0</i>'; }).join('');
      setTimeout(function () { run(text, label); }, 60);
    }
    function stop(err) { busy = false; drop.classList.remove('busy'); scanBox.hidden = true; msg.textContent = err; msg.classList.add('bad'); }
    function run(text, label) {
      let rows;
      try { rows = parse(text); } catch (e) { return stop(e.message); }
      let h0 = Infinity, h1 = -Infinity; rows.forEach(function (r) { if (r[0] < h0) h0 = r[0]; if (r[0] > h1) h1 = r[0]; });
      const n = h1 - h0 + 1;
      if (n > 400000) return stop('That spans more than 400,000 hours. Please use a shorter file.');
      const cols = {}; KEYS.forEach(function (k) { cols[k] = new Float64Array(n).fill(NaN); });
      rows.forEach(function (r) { KEYS.forEach(function (k, j) { cols[k][r[0] - h0] = r[j + 1]; }); });
      const sc = E.scorer(F, cols, n), o = sc.out, counts = {}, pops = [], sparks = [];
      MODELS.forEach(function (m) { counts[m] = 0; });
      let vlo = Infinity, vhi = -Infinity;
      for (let i = 0; i < n; i++) { const v = cols.V[i]; if (v === v) { if (v < vlo) vlo = v; if (v > vhi) vhi = v; } }
      if (vlo === Infinity) { vlo = 0; vhi = 1; } if (vhi - vlo < 1) vhi = vlo + 1;
      const t0 = performance.now(), MIN = RM ? 0 : 1800;
      let work = 0, shownPrev = 0;
      function bump(m) {
        const el = $('#scan-counts i[data-m="' + m + '"]'); if (!el) return;
        el.textContent = m + ' ' + counts[m]; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      }
      function paint(shown) {
        const g = fit(scanC), ctx = g.ctx, w = g.w, h = g.h, top = 16, bot = h - 36;
        const X = function (i) { return i / Math.max(1, n - 1) * w; }, Y = function (v) { return bot - (v - vlo) / (vhi - vlo) * (bot - top); };
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(' + INK + ',.05)';
        for (let k = 1; k < 12; k++) ctx.fillRect(Math.round(w * k / 12), 0, 1, h);
        const hx = X(shown);
        ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(' + INK + ',.16)'; ctx.beginPath(); ctx.moveTo(hx, (top + bot) / 2); ctx.lineTo(w, (top + bot) / 2); ctx.stroke(); ctx.setLineDash([]);
        const per = n / w;
        ctx.strokeStyle = 'rgba(' + INK + ',.85)'; ctx.lineWidth = 1; ctx.beginPath();
        for (let px = 0; px < Math.min(w, hx); px++) {
          const s = Math.floor(px * per), e = Math.min(shown, Math.max(s + 1, Math.floor((px + 1) * per)));
          let mn = Infinity, mx = -Infinity;
          for (let i = s; i < e; i++) { const v = cols.V[i]; if (v === v) { if (v < mn) mn = v; if (v > mx) mx = v; } }
          if (mn !== Infinity) { ctx.moveTo(px + 0.5, Y(mx)); ctx.lineTo(px + 0.5, Y(mn) + 1); }
          MODELS.forEach(function (m, li) {
            for (let i = s; i < e; i++) if (o[m][i] >= THR[m]) { ctx.fillStyle = COL[m]; ctx.fillRect(px, h - 30 + li * 6, 1, 4); break; }
          });
        }
        ctx.stroke();
        MODELS.forEach(function (m, li) { ctx.fillStyle = 'rgba(' + INK + ',.07)'; ctx.fillRect(hx, h - 30 + li * 6, w - hx, 4); });
        if (shown < n) {
          for (let k = 1; k <= 5; k++) { ctx.fillStyle = 'rgba(226,100,58,.05)'; ctx.fillRect(hx - k * 9, 0, k * 9, h); }
          ctx.fillStyle = '#e2643a'; ctx.fillRect(hx, 0, 1.5, h);
          ctx.beginPath(); ctx.arc(hx, top - 6, 3, 0, 7); ctx.fill();
          if (!RM) for (let k = 0; k < 3; k++) sparks.push({ x: hx, y: top + Math.random() * (bot - top), vx: -(0.8 + Math.random() * 3.2), vy: (Math.random() - 0.5) * 0.6, life: 1 });
        }
        for (let k = sparks.length - 1; k >= 0; k--) {
          const s = sparks[k]; s.x += s.vx; s.y += s.vy; s.life -= 0.035;
          if (s.life <= 0) { sparks.splice(k, 1); continue; }
          ctx.fillStyle = 'rgba(239,199,160,' + (s.life * 0.8).toFixed(3) + ')'; ctx.fillRect(s.x, s.y, 1.6 + 2 * s.life, 1.2);
        }
        for (let k = pops.length - 1; k >= 0; k--) {
          const p = pops[k]; p.t += 0.035;
          if (p.t >= 1) { pops.splice(k, 1); continue; }
          const v = cols.V[p.i], y = v === v ? Y(v) : (top + bot) / 2;
          ctx.strokeStyle = COL[p.m]; ctx.globalAlpha = 1 - p.t; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(X(p.i), y, 3 + p.t * 22, 0, 7); ctx.stroke();
          ctx.fillStyle = COL[p.m]; ctx.beginPath(); ctx.arc(X(p.i), y, 2.5, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      function tick() {
        const c0 = performance.now(); let to = sc.done();
        while (to < n && performance.now() - c0 < 20) to = sc.step(to + 500);
        work += performance.now() - c0;
        const shown = MIN ? Math.min(to, Math.floor(n * Math.min(1, (performance.now() - t0) / MIN))) : to;
        for (let i = Math.max(1, shownPrev); i < shown; i++) MODELS.forEach(function (m) {
          if (o[m][i] >= THR[m] && !(o[m][i - 1] >= THR[m])) { counts[m]++; pops.push({ i: i, m: m, t: 0 }); bump(m); }
        });
        shownPrev = shown;
        paint(shown);
        $('#scan-pct').textContent = Math.floor(100 * shown / n) + '%';
        $('#scan-date').textContent = shown < n ? 'Scoring ' + day((h0 + shown) * 3600e3) + '  ·  ' + int(shown) + ' of ' + int(n) + ' hours' : int(n) + ' hours scored';
        if (shown < n || pops.length || sparks.length) return setTimeout(tick, 16);
        busy = false; drop.classList.remove('busy'); scanBox.classList.add('done');
        finish(rows, label, n, h0, o, work / 1000);
      }
      msg.textContent = 'Scoring ' + label + ' with the frozen detectors…';
      tick();
    }
    function finish(rows, label, n, h0, o, secs) {
      let eligible = 0; for (let i = 0; i < n; i++) eligible += o.eligible[i];
      const alerts = [];
      MODELS.map(function (m) { return [m, THR[m]]; }).forEach(function (m) { E.runs(o[m[0]], m[1], 0, n).forEach(function (r) { let peak = 0; for (let i = r[0]; i < r[1]; i++) peak = Math.max(peak, o[m[0]][i]); alerts.push([r[0], r[1], m[0], peak]); }); });
      alerts.sort(function (x, y) { return x[0] - y[0] || (x[2] < y[2] ? -1 : 1); });
      last = { alerts: alerts, h0: h0 };
      msg.textContent = label + ': ' + int(rows.length) + ' rows read, ' + int(eligible) + ' of ' + int(n) + ' hours scored in ' + secs.toFixed(2) + ' s. Nothing left this device.';
      MODELS.forEach(function (m) { $('#own-' + m.toLowerCase()).textContent = alerts.filter(function (a) { return a[2] === m; }).length; });
      $('#own-e').textContent = Math.round(100 * eligible / n) + '%';
      $('#own-note').textContent = eligible ? '' : 'No hour could be scored. Each hour needs the six before it complete and at least 135 of the previous 168 hours present, so a file should cover more than eight days.';
      res.hidden = false;
      Object.assign(view, { A: o.A, B: o.B, C: o.C, D: o.D, a: 0, b: n - 1, hover: null, ms: function (i) { return (h0 + i) * 3600e3; }, z: o.z });
      const first = alerts.length ? alerts.reduce(function (p, c) { return c[3] / THR[c[2]] > p[3] / THR[p[2]] ? c : p; }) : null;
      if (first && n > 400) { view.a = Math.max(0, first[0] - 96); view.b = Math.min(n - 1, first[1] + 144); }
      drawTrace($('#own-trace'), view);
      const body = $('#own-table tbody'); body.replaceChildren();
      alerts.slice(0, 12).forEach(function (a) {
        const tr = body.insertRow();
        tr.innerHTML = '<td>' + iso((h0 + a[0]) * 3600e3) + '</td><td>' + iso((h0 + a[1]) * 3600e3).slice(5) + '</td><td><span class="mk" style="background:' + COL[a[2]] + '">' + a[2] + '</span></td><td>' + (a[1] - a[0]) + '</td><td>' + (a[2] === 'A' ? a[3].toFixed(1) : a[3].toFixed(3)) + '</td>';
        tr.addEventListener('click', function () { view.a = Math.max(0, a[0] - 72); view.b = Math.min(n - 1, a[1] + 96); drawTrace($('#own-trace'), view); });
      });
      $('#own-more').textContent = alerts.length > 12 ? (alerts.length - 12) + ' more in the download' : '';
      window.HeliosLab.own = { rows: rows.length, hours: n, eligible: eligible, A: +$('#own-a').textContent, B: +$('#own-b').textContent, C: +$('#own-c').textContent, D: +$('#own-d').textContent };
    }

    function read(f) { if (!f) return; if (f.size > 40e6) { msg.textContent = 'That file is larger than 40 MB.'; msg.classList.add('bad'); return; } const r = new FileReader(); r.onload = function () { score(String(r.result), f.name); }; r.readAsText(f); }
    file.addEventListener('change', function () { read(file.files[0]); file.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { read(e.dataTransfer.files[0]); });
    $('#own-sample').addEventListener('click', function () { score(sample(), 'Sample, April–May 2024'); });
    $('#own-template').addEventListener('click', function () { download('helios-sample-2024.csv', sample()); });
    $('#own-csv').addEventListener('click', function () {
      if (!last) return;
      download('helios-own-alerts.csv', ['start_utc,end_utc,detector,duration_h,peak_score'].concat(last.alerts.map(function (a) { return [iso((last.h0 + a[0]) * 3600e3), iso((last.h0 + a[1]) * 3600e3), a[2], a[1] - a[0], a[3].toPrecision(6)].join(','); })).join('\r\n'));
    });
    hoverable($('#own-trace'), view, $('#own-hover'), function () { return view.z; });
  })();

  /* ================= 5. commands ================= */
  $$('.cmd button').forEach(function (b) {
    b.addEventListener('click', function () {
      const text = $('code', b.parentElement).textContent, done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1400); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
      else { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } t.remove(); done(); }
    });
  });
})();
