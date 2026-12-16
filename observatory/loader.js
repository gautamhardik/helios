/* Opening screen backdrop: solar wind streaming out of the Helios mark along
   spiral arms, slow pulse rings and faint stars. When the page opens the wind
   speeds up and the screen parts like an iris around the mark (sets --hole,
   which the loader's CSS mask reads). */
(function () {
  'use strict';
  const host = document.getElementById('loader');
  if (!host) return;
  const reduce = /[?&]still/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  const cv = document.createElement('canvas');
  cv.className = 'loader-fx';
  host.insertBefore(cv, host.firstChild);
  const ctx = cv.getContext('2d');
  const logo = host.querySelector('.loader-logo');
  let W = 0, H = 0, cx = 0, cy = 0, R = 0;

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = logo ? logo.getBoundingClientRect() : null;
    cx = r && r.width ? r.left + r.width / 2 : W / 2;
    cy = r && r.height ? r.top + r.height / 2 : H * 0.4;
    R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    host.style.setProperty('--cx', cx + 'px'); host.style.setProperty('--cy', cy + 'px');
    ctx.fillStyle = '#0a0908'; ctx.fillRect(0, 0, W, H);
  }
  size();
  window.addEventListener('resize', size);

  /* wind: each grain leaves the Sun on one of five spiral arms (plus a little scatter) */
  const ARMS = 5, N = Math.min(900, Math.round(W * H / 2200));
  function grain(p, fresh) {
    p.arm = Math.floor(Math.random() * ARMS);
    p.a = p.arm / ARMS * 6.2832 + (Math.random() - 0.5) * 0.9;
    p.r = fresh ? 30 + Math.random() * R : 34 + Math.random() * 18;
    p.v = 40 + Math.random() * 110;
    p.w = 0.6 + Math.random() * 1.4;
    p.hot = Math.random();
    return p;
  }
  const grains = Array.from({ length: N }, function () { return grain({}, true); });
  const stars = Array.from({ length: 170 }, function () { return { x: Math.random(), y: Math.random(), s: Math.random(), f: Math.random() * 6.28 }; });

  const t0 = performance.now();
  let last = t0, exitAt = 0, raf = 0;
  const TWIST = 1.9; // how far an arm winds over the screen

  function pos(p, r) {
    const th = p.a + TWIST * (r / R) + (performance.now() - t0) * 0.00004;
    return [cx + Math.cos(th) * r, cy + Math.sin(th) * r * 0.82];
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const t = (now - t0) / 1000;
    const exit = exitAt ? Math.min(1, (now - exitAt) / 1300) : 0;
    const build = Math.min(1, t / 1.8);
    const boost = 1 + build * 1.2 + exit * 7;

    // fade the previous frame: trails
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10,9,8,' + (0.2 + exit * 0.15) + ')';
    ctx.fillRect(0, 0, W, H);

    // stars
    for (const s of stars) {
      const a = (0.12 + 0.4 * s.s) * (0.6 + 0.4 * Math.sin(t * (0.8 + s.s * 2) + s.f)) * Math.min(1, t * 1.5);
      ctx.fillStyle = 'rgba(236,230,218,' + a.toFixed(3) + ')';
      ctx.fillRect(s.x * W, s.y * H, 1 + s.s, 1 + s.s);
    }

    ctx.globalCompositeOperation = 'lighter';

    // corona glow behind the mark
    const gr = 70 + 60 * build + 400 * exit;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr * 2.2);
    g.addColorStop(0, 'rgba(226,100,58,' + (0.16 + 0.1 * Math.sin(t * 2.2) * (1 - exit)) + ')');
    g.addColorStop(0.35, 'rgba(226,100,58,0.05)');
    g.addColorStop(1, 'rgba(226,100,58,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - gr * 2.2, cy - gr * 2.2, gr * 4.4, gr * 4.4);

    // pulse rings every 1.1 s
    for (let k = 0; k < 3; k++) {
      const ph = ((t + k * 0.37) / 1.1) % 1, rr = 60 + ph * R * 0.75;
      const al = (1 - ph) * 0.16 * build * (1 - exit);
      if (al <= 0.002) continue;
      ctx.strokeStyle = 'rgba(239,199,160,' + al.toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.82, 0, 0, 6.2832); ctx.stroke();
    }

    // wind grains
    for (const p of grains) {
      const r0 = p.r;
      p.r += p.v * boost * dt * (0.6 + p.r / R);
      if (p.r > R * 1.05) { grain(p, false); continue; }
      const a = pos(p, r0), b = pos(p, p.r);
      const fade = Math.min(1, (p.r - 34) / 60) * Math.min(1, t * 1.2);
      const near = 1 - Math.min(1, p.r / (R * 0.8));
      const al = (0.25 + 0.55 * near) * fade;
      ctx.strokeStyle = p.hot > 0.55
        ? 'rgba(226,100,58,' + al.toFixed(3) + ')'
        : 'rgba(239,199,160,' + (al * 0.8).toFixed(3) + ')';
      ctx.lineWidth = p.w * (0.6 + near * 0.8);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    if (exitAt) {
      const e = exit < 0.5 ? 4 * exit * exit * exit : 1 - Math.pow(-2 * exit + 2, 3) / 2;
      host.style.setProperty('--hole', (e * R * 1.25).toFixed(1) + 'px');
    }
    if (exit >= 1) { cancelAnimationFrame(raf); window.removeEventListener('resize', size); cv.remove(); }
  }
  raf = requestAnimationFrame(frame);

  // the page opens when app.js removes body.loading
  new MutationObserver(function (list, obs) {
    if (!document.body.classList.contains('loading') && !exitAt) { exitAt = performance.now(); obs.disconnect(); }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
