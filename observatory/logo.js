/* Helios mark: a Sun inside three tilted field rings that orbit in 3D.
   Any <canvas data-logo="size"> on the page draws it. size: "lg" shows three rings,
   particles and surface texture; "sm" shows two rings for small spaces.
   HeliosLogo.flare() makes the Sun swell briefly. Also sets a still tab icon. */
(function () {
  'use strict';
  const INK = '236,230,218', EMB = '226,100,58', WARM = '239,199,160';
  const reduce = /[?&]still/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // small marks use gentler tilts so both rings read as rings, not lines
  const SMALL = [
    { tx: 0.95, tz: 0.6, sp: 0.5, r: 1.6, a: 0.95 },
    { tx: 0.75, tz: -0.75, sp: -0.33, r: 2.05, a: 0.55 },
  ];
  const RINGS = [
    { tx: 1.15, tz: 0.25, sp: 0.5, r: 1.55, a: 0.95 },
    { tx: 1.35, tz: -0.9, sp: -0.33, r: 1.85, a: 0.6 },
    { tx: 0.55, tz: 1.2, sp: 0.22, r: 2.15, a: 0.35 },
  ];
  const SPOTS = Array.from({ length: 40 }, function (_, i) { return { a: i * 2.399, b: (i * 0.618 % 1) * 6.28, s: 0.6 + (i * 0.37 % 1) }; });
  let px = 0, py = 0, flare = 0;
  addEventListener('pointermove', function (e) { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; }, { passive: true });

  function point(r, t, ring, rot, tilt) {
    let x = Math.cos(t) * r, y = Math.sin(t) * r, z = 0, c = Math.cos(ring.tz + rot), s = Math.sin(ring.tz + rot);
    const x1 = x * c - y * s, y1 = x * s + y * c; x = x1; y = y1;
    c = Math.cos(ring.tx + tilt); s = Math.sin(ring.tx + tilt);
    const y2 = y * c - z * s, z2 = y * s + z * c;
    return [x, y2, z2];
  }

  function draw(ctx, w, T, full, glow) {
    const S = w / (full ? 5.2 : 4.6), cx = w / 2, cy = w / 2, tilt = py * 0.5;
    ctx.clearRect(0, 0, w, w);
    const back = [], front = [];
    (full ? RINGS : SMALL).forEach(function (ring, i) {
      const rot = T * ring.sp + px * 0.6, n = full ? 72 : 48;
      for (let k = 0; k < n; k++) {
        const p = point(ring.r, k / n * 6.2832, ring, rot, tilt), q = point(ring.r, (k + 1) / n * 6.2832, ring, rot, tilt);
        (p[2] < 0 ? back : front).push(['l', p, q, ring.a]);
      }
      if (full) for (let k = 0; k < 3; k++) {
        const p = point(ring.r, T * (1.2 + i * 0.4) * Math.sign(ring.sp) + k * 2.09, ring, rot, tilt);
        (p[2] < 0 ? back : front).push(['d', p, ring.a]);
      }
    });
    const P = function (p) { return [cx + p[0] * S, cy + p[1] * S]; };
    const lw = full ? Math.max(1, w / 150) : Math.max(1.1, w / 24);
    function pass(list) {
      ctx.lineWidth = lw;
      list.forEach(function (e) {
        if (e[0] === 'l') { ctx.strokeStyle = 'rgba(' + INK + ',' + Math.min(1, e[3] * (full ? 1 : 1.25)) + ')'; ctx.beginPath(); ctx.moveTo.apply(ctx, P(e[1])); ctx.lineTo.apply(ctx, P(e[2])); ctx.stroke(); }
        else { ctx.fillStyle = 'rgba(' + WARM + ',' + (e[2] + 0.2) + ')'; ctx.beginPath(); const q = P(e[1]); ctx.arc(q[0], q[1], Math.max(1.4, w / 90), 0, 7); ctx.fill(); }
      });
    }
    pass(back);
    const R = S * (0.95 + 0.05 * Math.sin(T * 1.6)) * (1 + flare * 0.12);
    if (glow) for (let k = 3; k > 0; k--) { ctx.fillStyle = 'rgba(' + EMB + ',' + (0.05 + flare * 0.06) + ')'; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + k * 0.28 + flare * 0.4), 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgb(' + EMB + ')'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    if (full) {
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
      SPOTS.forEach(function (s) {
        const a = s.a + T * 0.15 * s.s, r = R * (0.25 + 0.65 * Math.abs(Math.sin(s.b + T * 0.2)));
        ctx.fillStyle = 'rgba(' + WARM + ',' + (0.18 + 0.15 * Math.sin(T * 2 + s.b)) + ')';
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, R * 0.16 * s.s, 0, 7); ctx.fill();
      });
      ctx.fillStyle = 'rgba(120,30,10,.35)'; ctx.beginPath(); ctx.arc(cx + R * 0.35, cy + R * 0.15, R * 0.1, 0, 7); ctx.fill();
      ctx.restore();
    }
    pass(front);
  }

  const marks = [];
  function setup() {
    document.querySelectorAll('canvas[data-logo]').forEach(function (c) {
      const d = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth || +c.getAttribute('width') || 32;
      c.width = w * d; c.height = w * d;
      const ctx = c.getContext('2d'); ctx.scale(d, d);
      const full = c.dataset.logo === 'lg';
      marks.push({ c: c, ctx: ctx, w: w, full: full, glow: full });
      const host = c.closest('a,div') || c;
      host.addEventListener('pointerenter', function () { flare = Math.max(flare, 0.7); });
    });
    // still tab icon
    const ic = document.createElement('canvas'); ic.width = ic.height = 64;
    const ix = ic.getContext('2d'); ix.fillStyle = '#0a0908'; ix.beginPath(); ix.arc(32, 32, 32, 0, 7); ix.fill();
    ix.save(); ix.translate(4, 4); draw(ix, 56, 0, false, false); ix.restore();
    let link = document.querySelector('link[rel=icon]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
    link.href = ic.toDataURL('image/png');
    if (reduce) { marks.forEach(function (m) { draw(m.ctx, m.w, 0.8, m.full, m.glow); }); return; }
    let T = 0.8, last = performance.now();
    (function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
      flare *= Math.exp(-dt * 2);
      marks.forEach(function (m) {
        const r = m.c.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight && r.width) draw(m.ctx, m.w, T, m.full, m.glow);
      });
      requestAnimationFrame(frame);
    })(last);
  }
  window.HeliosLogo = { flare: function () { flare = 1; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
