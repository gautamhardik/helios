/* Helios detectors, in JavaScript.
   A: rolling robust z (median and MAD of the previous 168 hours), score = largest |z|.
   B: Isolation Forest on the five current measurements, score = 2^(-E[h]/c(psi)).
   The same arithmetic as the project's Python notebooks; test_engine.js checks
   the two against each other hour by hour. Runs in a browser or in Node. */
(function (root) {
  'use strict';
  const KEYS = ['V', 'N', 'T', 'B', 'Z'];
  const WINDOW = 168, ENOUGH = 135, HISTORY = 7;

  function bytes(b64) {
    if (typeof atob === 'function') { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
    const b = Buffer.from(b64, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  // average path length of an unsuccessful search in a binary tree of n points
  function cfac(n) { return n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649015329) - 2 * (n - 1) / n; }

  function decodeOne(m) {
    const ns = new Uint16Array(bytes(m.ns)), leaf = new Float64Array(ns.length);
    for (let i = 0; i < ns.length; i++) leaf[i] = cfac(ns[i]);
    return {
      trees: m.trees, off: new Uint32Array(bytes(m.off)), feat: new Int8Array(bytes(m.feat)),
      thr: new Float32Array(bytes(m.thr)), right: new Uint16Array(bytes(m.right)), ns: ns, leaf: leaf,
      denom: m.trees * cfac(m.psi), nodes: m.nodes,
    };
  }
  /* B is the returned forest itself; C and D, when exported, hang off it. */
  function decode(m) {
    const f = decodeOne(m);
    f.thrA = m.thrA; f.thrB = m.thrB; f.thrC = m.thrC; f.thrD = m.thrD;
    if (m.C) f.C = decodeOne(m.C);
    if (m.D) f.D = decodeOne(m.D);
    return f;
  }
  /* score any forest on a prepared float32 vector */
  function scoreVec(f, x) {
    const feat = f.feat, thr = f.thr, right = f.right, leaf = f.leaf, off = f.off;
    let total = 0;
    for (let k = 0; k < f.trees; k++) {
      const base = off[k]; let node = 0, depth = 0;
      for (;;) {
        const j = base + node, ft = feat[j];
        if (ft < 0) { total += depth + leaf[j]; break; }
        node = x[ft] <= thr[j] ? node + 1 : right[j];
        depth++;
      }
    }
    return Math.pow(2, -total / f.denom);
  }
  const r12 = function (v) { return +v.toPrecision(12); };

  const x32 = new Float32Array(5);
  /* Isolation Forest score for one hour. Returns the score; if `paths` is given
     it is filled with each tree's path length. */
  function scoreB(f, v, n, t, b, z, paths) {
    x32[0] = v; x32[1] = n; x32[2] = t; x32[3] = b; x32[4] = z;
    const feat = f.feat, thr = f.thr, right = f.right, leaf = f.leaf, off = f.off;
    let total = 0;
    for (let k = 0; k < f.trees; k++) {
      const base = off[k]; let node = 0, depth = 0;
      for (;;) {
        const j = base + node, ft = feat[j];
        if (ft < 0) { const h = depth + leaf[j]; total += h; if (paths) paths[k] = h; break; }
        node = x32[ft] <= thr[j] ? node + 1 : right[j];
        depth++;
      }
    }
    return Math.pow(2, -total / f.denom);
  }

  function median(buf, n) {
    // buf[0..n) is sorted
    return n % 2 ? buf[(n - 1) / 2] : (buf[n / 2 - 1] + buf[n / 2]) / 2;
  }

  /* A scorer that walks forward through a series. cols = {V,N,T,B,Z}: arrays
     with null or NaN for missing hours. Call step(i0, i1) in chunks. */
  function scorer(forest, cols, length, opts) {
    const n = length, X = KEYS.map(function (k) {
      const a = new Float64Array(n), src = cols[k];
      for (let i = 0; i < n; i++) { const v = src[i]; a[i] = v == null || v !== v ? NaN : +v; }
      return a;
    });
    const out = {
      n: n, A: new Float64Array(n).fill(NaN), B: new Float64Array(n).fill(NaN),
      C: new Float64Array(n).fill(NaN), D: new Float64Array(n).fill(NaN),
      z: KEYS.map(function () { return new Float32Array(n).fill(NaN); }),
      eligible: new Uint8Array(n), X: X,
    };
    // one sorted window of the previous 168 finite values per channel
    const win = KEYS.map(function () { return new Float64Array(WINDOW + 1); }), cnt = [0, 0, 0, 0, 0];
    function find(w, m, v) { let lo = 0, hi = m; while (lo < hi) { const mid = (lo + hi) >> 1; if (w[mid] < v) lo = mid + 1; else hi = mid; } return lo; }
    function add(c, v) { const w = win[c], m = cnt[c], k = find(w, m, v); w.copyWithin(k + 1, k, m); w[k] = v; cnt[c] = m + 1; }
    function drop(c, v) { const w = win[c], m = cnt[c], k = find(w, m, v); w.copyWithin(k, k + 1, m); cnt[c] = m - 1; }
    // median of |w - center| without sorting: walk outwards from the centre
    function mad(w, m, center) {
      let lo = find(w, m, center) - 1, hi = lo + 1, prev = 0, cur = 0;
      const need = (m >> 1) + 1;
      for (let k = 0; k < need; k++) {
        const dl = lo >= 0 ? center - w[lo] : Infinity, dh = hi < m ? w[hi] - center : Infinity;
        prev = cur;
        if (dl <= dh) { cur = dl; lo--; } else { cur = dh; hi++; }
      }
      return m % 2 ? cur : (prev + cur) / 2;
    }
    /* Six-hour rolling standard deviation, computed the way pandas does it
       (an online update with compensated sums), so that C and D see the same
       inputs to the last stored digit. The notebooks began a fresh series for
       the held-out years: opts.restart = {from, use} starts a second running
       state at `from` and switches to it at `use`. */
    const wide = !!(forest.C && forest.D), f23 = new Float32Array(23), sd = [NaN, NaN, NaN, NaN, NaN];
    const fresh = function () { return KEYS.map(function () { return { nobs: 0, mean: 0, ss: 0, ca: 0, cr: 0, same: 0, prev: NaN }; }); };
    const vs = fresh(), vs2 = fresh(), restart = (opts && opts.restart) || null;
    function vAdd(s, v) {
      if (v !== v) return;
      s.nobs++; s.same = v === s.prev ? s.same + 1 : 1; s.prev = v;
      const pm = s.mean - s.ca, y = v - s.ca, t = y - s.mean;
      s.ca = t + s.mean - y; s.mean = s.mean + t / s.nobs;
      s.ss = s.ss + (v - pm) * (v - s.mean);
    }
    function vDrop(s, v) {
      if (v !== v) return;
      s.nobs--;
      if (s.nobs) {
        const pm = s.mean - s.cr, y = v - s.cr, t = y - s.mean;
        s.cr = t + s.mean - y; s.mean = s.mean - t / s.nobs;
        s.ss = s.ss - (v - pm) * (v - s.mean);
      } else { s.mean = 0; s.ss = 0; }
    }
    function rollStd(s, x, i, begin) {
      if (i === begin) { s.prev = x[i]; vAdd(s, x[i]); }
      else { if (i - begin >= 6) vDrop(s, x[i - 6]); vAdd(s, x[i]); }
      if (s.nobs < 6) return NaN;
      if (s.same >= s.nobs) return 0;
      const v = s.ss / (s.nobs - 1);
      return v < 0 ? 0 : Math.sqrt(v);
    }
    let run = 0, done = 0;
    function step(i1) {
      i1 = Math.min(n, i1);
      for (let i = done; i < i1; i++) {
        let complete = true;
        if (wide) {
          for (let c = 0; c < 5; c++) {
            const a = rollStd(vs[c], X[c], i, 0);
            if (restart && i >= restart.from) { const b = rollStd(vs2[c], X[c], i, restart.from); sd[c] = i >= restart.use ? b : a; } else sd[c] = a;
          }
        }
        for (let c = 0; c < 5; c++) {
          const x = X[c];
          if (i >= 1) { const v = x[i - 1]; if (v === v) add(c, v); }
          if (i > WINDOW) { const v = x[i - WINDOW - 1]; if (v === v) drop(c, v); }
          if (x[i] !== x[i]) complete = false;
        }
        run = complete ? run + 1 : 0;
        if (run < HISTORY) continue;
        let ok = true, amax = 0;
        for (let c = 0; c < 5; c++) {
          const w = win[c], m = cnt[c];
          if (m < ENOUGH) { ok = false; break; }
          const center = median(w, m), scale = 1.4826 * mad(w, m, center);
          if (!(scale > 0)) { ok = false; break; }
          // the notebooks store z to 12 significant digits before taking the maximum
          const zc = +((X[c][i] - center) / scale).toPrecision(12);
          out.z[c][i] = zc; if (Math.abs(zc) > amax) amax = Math.abs(zc);
        }
        if (!ok) { for (let c = 0; c < 5; c++) out.z[c][i] = NaN; continue; }
        out.eligible[i] = 1; out.A[i] = amax;
        out.B[i] = scoreB(forest, X[0][i], X[1][i], X[2][i], X[3][i], X[4][i]);
        if (wide) {
          // the notebooks keep every engineered input to 12 significant digits
          for (let c = 0; c < 5; c++) {
            const v = X[c][i];
            f23[c] = v; f23[5 + c] = r12(v - X[c][i - 1]); f23[10 + c] = r12(v - X[c][i - 6]); f23[15 + c] = r12(sd[c]);
          }
          const south = Math.max(-X[4][i], 0);
          f23[20] = south; f23[21] = r12(X[0][i] * south / 1000); f23[22] = r12(1.6726e-6 * X[1][i] * X[0][i] * X[0][i]);
          out.C[i] = scoreVec(forest.C, f23); out.D[i] = scoreVec(forest.D, f23);
        }
      }
      done = i1; return done;
    }
    return { out: out, step: step, done: function () { return done; } };
  }

  /* consecutive hours at or above the threshold, inside [from, to) */
  function runs(scores, threshold, from, to) {
    const list = []; let start = -1;
    for (let i = from; i < to; i++) {
      const on = scores[i] >= threshold;
      if (on && start < 0) start = i;
      else if (!on && start >= 0) { list.push([start, i]); start = -1; }
    }
    if (start >= 0) list.push([start, to]);
    return list;
  }

  /* storms whose onset has an alert start in the inclusive window [-24, +6] hours */
  function matches(starts, onsets) {
    let hits = 0, early = 0, p = 0; const lead = [];
    for (let k = 0; k < onsets.length; k++) {
      const o = onsets[k];
      while (p < starts.length && starts[p] < o - 24) p++;
      if (p < starts.length && starts[p] <= o + 6) { hits++; lead.push(o - starts[p]); if (starts[p] < o) early++; }
    }
    return { hits: hits, early: early, lead: lead };
  }

  root.HeliosEngine = { KEYS: KEYS, decode: decode, scoreB: scoreB, scoreVec: scoreVec, scorer: scorer, runs: runs, matches: matches, cfac: cfac };
})(typeof window !== 'undefined' ? window : globalThis);
