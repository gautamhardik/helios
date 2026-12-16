/* Checks the JavaScript detectors against the Python scores.
   Run from the project root:
     python observatory/export_model.py reference.json
     node observatory/test_engine.js reference.json
   Passes when every eligible hour of 2018-2024 agrees and the alert intervals
   rebuilt here equal the ones in results/all_alerts.csv. */
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
for (const f of ['data.js', 'model.js', 'engine.js']) (0, eval)(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const H = window.HELIOS, M = window.HELIOS_MODEL, E = window.HeliosEngine;
const ref = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

const PRE = M.pre.V.length, cols = {};
for (const k of E.KEYS) cols[k] = M.pre[k].concat(H[k]);
// the notebooks computed the held-out years on a series that starts on 1 December 2020
const at = function (y, m) { return PRE + Date.UTC(y, m, 1) / 3600e3 - H.t0; };
const forest = E.decode(M), sc = E.scorer(forest, cols, PRE + H.n, { restart: { from: at(2020, 11), use: at(2021, 0) } });
const t0 = Date.now(); sc.step(PRE + H.n); const ms = Date.now() - t0;
const out = sc.out;

let gapA = 0, gapB = 0, gapC = 0, gapD = 0, worse = 0, eligible = 0, mismatch = 0;
for (let i = 0; i < H.n; i++) {
  const a = out.A[PRE + i], b = out.B[PRE + i], has = ref.B[i] != null;
  if (has !== (b === b)) { mismatch++; continue; }
  if (!has) continue;
  eligible++;
  gapA = Math.max(gapA, Math.abs(a - ref.A[i])); gapB = Math.max(gapB, Math.abs(b - ref.B[i]));
  const dc = Math.abs(out.C[PRE + i] - ref.C[i]), dd = Math.abs(out.D[PRE + i] - ref.D[i]);
  gapC = Math.max(gapC, dc); gapD = Math.max(gapD, dd); if (dc > 1e-12 || dd > 1e-12) worse++;
}
const SPLIT = (Date.UTC(2021, 0, 1) / 3600e3) - H.t0;
function intervals(scores, thr) {
  const s = scores.subarray(PRE);
  return E.runs(s, thr, 0, SPLIT).concat(E.runs(s, thr, SPLIT, H.n)).map(function (r) { return r.join('-'); });
}
function saved(model) { return H.alerts.filter(function (a) { return a[2] === model && a[3] === 0; }).map(function (a) { return a[0] + '-' + a[1]; }); }
function same(x, y) { const s = new Set(y); return x.length === y.length && x.every(function (v) { return s.has(v); }); }
const ja = intervals(out.A, M.thrA), jb = intervals(out.B, M.thrB), pa = saved(0), pb = saved(1);
const jc = intervals(out.C, M.thrC), jd = intervals(out.D, M.thrD), pc = saved(2), pd = saved(3);

console.log('hours scored      ', eligible, 'of', H.n, ' eligibility mismatches', mismatch);
console.log('A max difference  ', gapA.toExponential(2));
console.log('B max difference  ', gapB.toExponential(2));
console.log('A alert intervals ', ja.length, 'here,', pa.length, 'in Python table, identical:', same(ja, pa));
console.log('B alert intervals ', jb.length, 'here,', pb.length, 'in Python table, identical:', same(jb, pb));
console.log('C max difference  ', gapC.toExponential(2));
console.log('D max difference  ', gapD.toExponential(2), ' hours where C or D differ by more than 1e-12:', worse);
console.log('C alert intervals ', jc.length, 'here,', pc.length, 'in Python table, identical:', same(jc, pc));
console.log('D alert intervals ', jd.length, 'here,', pd.length, 'in Python table, identical:', same(jd, pd));
console.log('time              ', ms, 'ms');
const pass = mismatch === 0 && gapA < 1e-9 && gapB < 1e-12 && gapC < 1e-12 && gapD < 1e-12 && same(ja, pa) && same(jb, pb) && same(jc, pc) && same(jd, pd);
console.log(pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);
