/* Helios Observatory — page behaviour. No dependencies beyond the scene. */
(function () {
  'use strict';
  const H = window.HELIOS, S = H.S, Scene = window.HeliosScene;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const still = /[?&]still/.test(location.search);
  if (still) document.documentElement.classList.add('still');
  const reduce = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MODELS = ['A', 'B', 'C', 'D'];
  const NAMES = { A: 'Rolling median', B: 'Isolation Forest', C: 'Forest + history', D: 'Forest + physics' };
  const css = getComputedStyle(document.documentElement);
  const COL = { A: css.getPropertyValue('--A').trim(), B: css.getPropertyValue('--B').trim(), C: css.getPropertyValue('--C').trim(), D: css.getPropertyValue('--D').trim() };
  const INK = '236,230,218', EMBER = '#e2643a';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* ---------- time helpers ---------- */
  const dt = function (h) { return new Date((H.t0 + h) * 3600e3); };
  const p2 = function (n) { return String(n).padStart(2, '0'); };
  const fDay = function (h) { const d = dt(h); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const fLong = function (h) { const d = dt(h); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const fTime = function (h) { const d = dt(h); return p2(d.getUTCHours()) + ':00'; };
  const fIso = function (h) { const d = dt(h); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':00'; };
  const minus = function (v) { return String(v).replace('-', '−'); };

  /* ---------- numbers bound to the result tables ---------- */
  S.unlabelled_pct = Math.round(100 * (S.alerts_v2 - S.labelled) / S.alerts_v2) + '%';
  const FMT = {
    int: function (v) { return Math.round(v).toLocaleString('en-US'); },
    d1: function (v) { return v.toFixed(1); },
    pct: function (v) { return (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%'; },
    kk: function (v) { return Math.round(v / 1000).toLocaleString('en-US'); },
  };
  function lookup(path) { return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, S); }
  $$('[data-k]').forEach(function (el) {
    const v = lookup(el.dataset.k), f = FMT[el.dataset.f];
    el.dataset.v = v; el.textContent = f ? f(v) : v;
  });
  function countUp(el) {
    const end = parseFloat(el.dataset.v), f = FMT[el.dataset.f] || FMT.int;
    if (reduce || !isFinite(end)) return;
    const t0 = performance.now(), dur = 1500;
    (function step(now) {
      const k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 4);
      el.textContent = f(end * e);
      if (k < 1) requestAnimationFrame(step); else el.textContent = f(end);
    })(t0);
  }

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      $$('[data-count]', e.target).concat(e.target.matches('[data-count]') ? [e.target] : []).forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  function armReveals() {
    $$('.title,.display').forEach(function (el) { io.observe(el); });
    $$('[data-reveal]').forEach(function (el) {
      const sib = $$(':scope > [data-reveal]', el.parentElement);
      const i = sib.indexOf(el);
      if (i > 0) el.style.setProperty('--d', Math.min(i * 0.08, 0.5) + 's');
      io.observe(el);
    });
  }

  /* ---------- scroll choreography ---------- */
  const sections = $$('[data-stage]').map(function (el) { return { el: el, stage: +el.dataset.stage, veil: +(el.dataset.veil || 0) }; });
  const bar = $('#bar'), progress = $('#progress i'), veilEl = $('#veil');
  const railLinks = $$('#rail a'), navLinks = $$('#bar nav a');
  let lastY = 0, stormActive = false;
  const heroWraps = $$('#top .wrap');
  function onScroll() {
    const y = window.scrollY, vh = window.innerHeight, c = y + vh * 0.5, z = vh * 0.42;
    let stage = sections[0].stage, veil = sections[0].veil, current = sections[0];
    for (let i = 0; i < sections.length - 1; i++) {
      const edge = sections[i + 1].el.offsetTop;
      let f = clamp((c - (edge - z)) / (2 * z), 0, 1); f = f * f * (3 - 2 * f);
      stage += (sections[i + 1].stage - sections[i].stage) * f;
      veil += (sections[i + 1].veil - sections[i].veil) * f;
      if (c >= edge) current = sections[i + 1];
    }
    const foot = $('#foot').offsetTop;
    veil = Math.max(veil, 0.7 * clamp((c - foot + vh * 0.4) / (vh * 0.5), 0, 1));
    Scene.setStage(stage); Scene.setVeil(veil);
    veilEl.style.opacity = veil.toFixed(3);
    const max = document.documentElement.scrollHeight - vh;
    progress.style.transform = 'scaleX(' + clamp(y / max, 0, 1).toFixed(4) + ')';
    bar.classList.toggle('solid', y > 40);
    if (!reduce && y < vh * 1.2) { const k = clamp(y / (vh * 0.75), 0, 1); heroWraps.forEach(function (el) { el.style.opacity = (1 - k * k).toFixed(3); el.style.transform = 'translate3d(0,' + (-y * 0.14).toFixed(1) + 'px,0)'; }); }
    bar.classList.toggle('hide', y > lastY && y > vh * 0.9 && y - lastY > 4);
    if (Math.abs(y - lastY) > 4) lastY = y;
    const id = current.el.id;
    railLinks.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + id ); });
    navLinks.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + id); });
    const nowStorm = Math.abs(stage - 3) < 0.55;
    if (nowStorm !== stormActive) { stormActive = nowStorm; replay.onVisible(nowStorm); }
  }
  let ticking = false;
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; onScroll(); }); } }, { passive: true });
  window.addEventListener('resize', onScroll);

  /* a click on the Sun sends a gust down the stream */
  $('#top').addEventListener('click', function (e) { if (!reduce && !e.target.closest('a,button') && e.clientX > window.innerWidth * 0.5) Scene.burst(); });

  /* cards follow the pointer with a soft highlight */
  $$('.card').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px'); card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      if (reduce) return;
      card.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 7).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 6).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', function () { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
  });

  /* ---------- canvas helper ---------- */
  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
    if (canvas.width !== w * d || canvas.height !== h * d) { canvas.width = w * d; canvas.height = h * d; }
    const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function at(arr, x) {
    // linear interpolation that steps over gaps
    const i = clamp(Math.floor(x), 0, H.n - 1), j = Math.min(H.n - 1, i + 1), a = arr[i], b = arr[j];
    if (a == null) return b; if (b == null) return a;
    return a + (b - a) * (x - i);
  }

  /* ---------- storm replay ---------- */
  const replay = (function () {
    const pick = $('#storm-pick'), canvas = $('#scrub'), playBtn = $('#play');
    const fixed = H.alerts.filter(function (a) { return a[3] === 0; });
    const ranked = H.storms.slice().sort(function (a, b) { return a[2] - b[2]; }).slice(0, 14);
    let storm = ranked[0], a0 = 0, b0 = 0, cur = 0, playing = false, last = 0, started = false, firsts = [], bands = [], fa = null, burstDone = false;
    ranked.forEach(function (s, i) { pick.add(new Option(fDay(s[0]) + '  ·  ' + minus(s[2]) + ' nT', i)); });

    function load(s) {
      storm = s; a0 = Math.max(0, s[0] - 30); b0 = Math.min(H.n - 1, s[0] + 66); cur = a0;
      bands = fixed.filter(function (a) { return a[0] < b0 && a[1] > a0; });
      firsts = MODELS.map(function (_, m) {
        const mine = bands.filter(function (a) { return a[2] === m && a[0] >= s[0] - 24 && a[0] <= s[0] + 6; });
        return mine.length ? mine[0][0] : null;
      });
      const got = firsts.filter(function (f) { return f != null; }); fa = got.length ? Math.min.apply(null, got) : null; burstDone = false;
      const d = dt(s[0]);
      $('#storm-date').textContent = d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
      const top = s === ranked[0];
      $('#storm-sub').textContent = top ? 'the superstorm' : 'Dst ' + minus(s[2]) + ' nT';
      const before = firsts.filter(function (f) { return f != null && f < s[0]; });
      const story = $('#storm-story');
      if (top) story.textContent = 'A burst of fast, dense wind reached Earth on the afternoon of 10 May. All four detectors flagged it within the hour. Two hours later the magnetic field gave way.';
      else if (before.length) story.textContent = 'Dst fell to ' + minus(s[2]) + ' nT at ' + fTime(s[3]) + ' UTC on ' + fDay(s[3]) + '. ' + before.length + ' of 4 detectors raised an alert in the day before, the earliest ' + (s[0] - Math.min.apply(null, before)) + ' h ahead.';
      else story.textContent = 'Dst fell to ' + minus(s[2]) + ' nT at ' + fTime(s[3]) + ' UTC on ' + fDay(s[3]) + '. No detector raised an alert before the storm began.';
      draw(); update();
    }

    function update() {
      const v = at(H.V, cur), n = at(H.N, cur), b = at(H.B, cur), z = at(H.Z, cur), d = at(H.D, cur);
      $('#clock-time').textContent = fTime(Math.floor(cur)) + ' UTC';
      $('#clock-date').textContent = fDay(Math.floor(cur));
      $('#r-v').textContent = v == null ? '—' : Math.round(v);
      $('#r-n').textContent = n == null ? '—' : n.toFixed(1);
      $('#r-b').textContent = b == null ? '—' : b.toFixed(1);
      $('#r-z').textContent = z == null ? '—' : minus(z.toFixed(1));
      const dn = $('#dst-now'); dn.textContent = d == null ? '—' : minus(Math.round(d)); dn.classList.toggle('low', d != null && d <= -50);
      let any = null;
      if (fa != null && cur < fa) burstDone = false;
      else if (fa != null && playing && stormActive && !burstDone) { burstDone = true; Scene.burst(10.5); if (window.HeliosLogo) HeliosLogo.flare(); if (window.HeliosSound) HeliosSound.alert(); }
      $$('.lamp').forEach(function (el, m) {
        const fired = firsts[m] != null && cur >= firsts[m];
        const live = bands.some(function (a) { return a[2] === m && cur >= a[0] && cur < a[1]; });
        el.classList.toggle('on', fired || live); el.classList.toggle('live', live);
        if (firsts[m] != null && cur >= firsts[m]) any = any == null ? firsts[m] : Math.min(any, firsts[m]);
      });
      const st = $('#r-status');
      if (cur >= storm[0]) {
        const rec = cur > storm[3] && d != null && d > -50;
        const lead = any != null && any < storm[0] ? storm[0] - any : null;
        st.textContent = (rec ? 'Recovering' : 'Storm under way') + (lead != null ? ' · first alert came ' + lead + ' h earlier' : any != null ? ' · alert came at onset' : ' · no alert');
      } else st.textContent = any != null ? 'Alert raised · storm has not begun' : 'Quiet wind';
      if (stormActive && v != null) {
        const press = 1.6726e-6 * (n || 5) * v * v;
        Scene.setWeather({
          speed: clamp((v - 300) / 550, 0.05, 1), dens: clamp((n || 5) / 28, 0.12, 1),
          south: clamp(-(z || 0) / 22, 0, 1), storm: clamp(-(d || 0) / 260, 0, 1), press: clamp(press / 22, 0.04, 1),
        });
      }
    }

    function draw() {
      const g = fit(canvas), ctx = g.ctx, w = g.w, h = g.h, top = 22, bot = h - 18;
      ctx.clearRect(0, 0, w, h);
      const X = function (t) { return (t - a0) / (b0 - a0) * w; };
      let lo = -60, hi = 30;
      for (let i = a0; i <= b0; i++) { const d = H.D[i]; if (d != null) { lo = Math.min(lo, d); hi = Math.max(hi, d); } }
      const Y = function (d) { return top + (hi - d) / (hi - lo) * (bot - top); };
      // keep date labels clear of the two marker labels
      const blocked = [];
      if (fa != null && Math.abs(fa - storm[0]) >= 1) blocked.push([X(fa) - 72, X(fa)]);
      blocked.push([X(storm[0]), X(storm[0]) + 84]);
      // day ticks
      ctx.font = '11px "DM Sans",sans-serif'; ctx.textBaseline = 'alphabetic';
      for (let t = Math.ceil(a0 / 24) * 24; t <= b0; t += 24) {
        ctx.fillStyle = 'rgba(' + INK + ',.08)'; ctx.fillRect(Math.round(X(t)), top, 1, bot - top);
        if (!blocked.some(function (r) { return X(t) + 50 > r[0] && X(t) + 4 < r[1]; })) { ctx.fillStyle = 'rgba(' + INK + ',.56)'; ctx.fillText(dt(t).getUTCDate() + ' ' + MON[dt(t).getUTCMonth()].toUpperCase(), X(t) + 6, h - 3); }
      }
      // alert rows
      bands.forEach(function (a) {
        ctx.fillStyle = COL[MODELS[a[2]]]; ctx.globalAlpha = 0.9;
        ctx.fillRect(X(Math.max(a[0], a0)), 2 + a[2] * 4.5, Math.max(2, X(Math.min(a[1], b0)) - X(Math.max(a[0], a0))), 3);
      });
      ctx.globalAlpha = 1;
      // threshold
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(' + INK + ',.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(-50) + 0.5); ctx.lineTo(w, Y(-50) + 0.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(' + INK + ',.56)'; ctx.textAlign = 'right'; ctx.fillText('−50 nT', w - 2, Y(-50) - 5); ctx.textAlign = 'left';
      // Dst line: played part bright, the rest dim
      const path = function (from, to) {
        ctx.beginPath(); let pen = false;
        for (let i = Math.floor(from); i <= Math.ceil(to); i++) {
          const t = clamp(i, from, to), d = at(H.D, t); if (d == null) { pen = false; continue; }
          if (pen) ctx.lineTo(X(t), Y(d)); else { ctx.moveTo(X(t), Y(d)); pen = true; }
        }
      };
      ctx.lineJoin = 'round'; ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(' + INK + ',.56)'; path(a0, b0); ctx.stroke();
      const grad = ctx.createLinearGradient(0, top, 0, bot); grad.addColorStop(0, 'rgba(226,100,58,0)'); grad.addColorStop(1, 'rgba(226,100,58,.26)');
      path(a0, cur); ctx.lineTo(X(cur), Y(hi)); ctx.lineTo(0, Y(hi)); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = 1.8; ctx.strokeStyle = 'rgb(' + INK + ')'; path(a0, cur); ctx.stroke();
      // the two moments that matter: first alert and storm onset
      ctx.font = '11px "DM Sans",sans-serif';
      [[fa, 'FIRST ALERT', 'right', -6], [storm[0], 'STORM BEGINS', 'left', 6]].forEach(function (m) {
        if (m[0] == null || m[0] < a0 || m[0] > b0) return;
        if (m[1] === 'FIRST ALERT' && Math.abs(m[0] - storm[0]) < 1) return;
        const mx = Math.round(X(m[0]));
        ctx.fillStyle = 'rgba(' + INK + ',.5)'; ctx.fillRect(mx, 22, 1, h - 22);
        const tw = ctx.measureText(m[1]).width + 8;
        ctx.fillStyle = '#100e0d'; ctx.fillRect(m[2] === 'right' ? mx - tw - 2 : mx + 2, h - 13, tw, 13);
        ctx.textAlign = m[2]; ctx.fillStyle = 'rgba(' + INK + ',.82)'; ctx.fillText(m[1], mx + m[3], h - 3);
      });
      ctx.textAlign = 'left';
      // playhead
      const x = X(cur), d = at(H.D, cur);
      ctx.fillStyle = EMBER; ctx.fillRect(Math.round(x), 0, 1, bot);
      if (d != null) { ctx.beginPath(); ctx.arc(x, Y(d), 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x, Y(d), 8, 0, 7); ctx.fillStyle = 'rgba(226,100,58,.25)'; ctx.fill(); }
    }

    function tick(now) {
      if (!playing) return;
      const d = Math.min((now - last) / 1000, 0.1); last = now;
      cur += d * 5.5;
      if (cur >= b0) { cur = b0; setPlay(false); }
      draw(); update();
      if (playing) requestAnimationFrame(tick);
    }
    function setPlay(on) {
      playing = on; playBtn.classList.toggle('on', on);
      playBtn.setAttribute('aria-label', on ? 'Pause storm replay' : 'Play storm replay');
      if (on) { if (cur >= b0 - 0.01) cur = a0; last = performance.now(); requestAnimationFrame(tick); }
    }
    playBtn.addEventListener('click', function () { setPlay(!playing); });
    pick.addEventListener('change', function () { setPlay(false); load(ranked[+pick.value]); if (!reduce) setPlay(true); });
    window.addEventListener('keydown', function (e) {
      if (!stormActive || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); setPlay(!playing); }
      else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { e.preventDefault(); setPlay(false); cur = clamp(Math.round(cur) + (e.code === 'ArrowRight' ? 1 : -1), a0, b0); draw(); update(); }
    });
    let dragging = false;
    const seek = function (e) { const r = canvas.getBoundingClientRect(); cur = a0 + clamp((e.clientX - r.left) / r.width, 0, 1) * (b0 - a0); draw(); update(); };
    canvas.parentElement.addEventListener('pointerdown', function (e) { dragging = true; setPlay(false); canvas.parentElement.setPointerCapture(e.pointerId); seek(e); });
    canvas.parentElement.addEventListener('pointermove', function (e) { if (dragging) seek(e); });
    canvas.parentElement.addEventListener('pointerup', function () { dragging = false; });
    window.addEventListener('resize', draw);
    load(storm);
    return {
      onVisible: function (on) {
        if (on) { update(); draw(); if (!started && !reduce) { started = true; setPlay(true); } }
        else { setPlay(false); Scene.calm(); }
      },
      redraw: draw,
    };
  })();

  /* ---------- evidence charts (SVG) ---------- */
  function svg(w, h, body) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img">' + body + '</svg>'; }
  (function hits() {
    const W = 640, Hh = 300, base = 248, top = 34, total = S.v2.storms, bw = 46, gap = 150, x0 = 64;
    const Y = function (v) { return base - (v / total) * (base - top); };
    let s = '<line class="axis" x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '"/>' +
      '<line class="axis" x1="0" x2="' + W + '" y1="' + top + '" y2="' + top + '" stroke-dasharray="2 5"/>' +
      '<text x="' + W + '" y="' + (top - 9) + '" text-anchor="end">' + total + ' storms</text>';
    MODELS.forEach(function (m, i) {
      const r = S.v2[m], x = x0 + i * gap;
      s += '<rect class="grow" x="' + x + '" y="' + Y(r.hits) + '" width="' + bw + '" height="' + (base - Y(r.hits)) + '" fill="' + COL[m] + '" style="transition-delay:' + (i * 0.09) + 's"/>' +
        '<rect class="grow" x="' + (x + bw + 8) + '" y="' + Y(r.chance) + '" width="' + bw + '" height="' + (base - Y(r.chance)) + '" fill="none" stroke="rgba(' + INK + ',.45)" style="transition-delay:' + (i * 0.09 + 0.1) + 's"/>' +
        '<line class="fade" x1="' + (x + bw + 4) + '" x2="' + (x + 2 * bw + 12) + '" y1="' + Y(r.p95) + '" y2="' + Y(r.p95) + '" stroke="' + EMBER + '" stroke-width="2"/>' +
        '<text class="v fade" x="' + (x + bw / 2) + '" y="' + (Y(r.hits) - 10) + '" text-anchor="middle">' + r.hits + '</text>' +
        '<text class="fade" x="' + (x + bw * 1.5 + 8) + '" y="' + (Y(r.p95) - 9) + '" text-anchor="middle">' + r.chance.toFixed(1) + '</text>' +
        '<text class="lab" x="' + x + '" y="' + (base + 24) + '"><tspan fill="' + COL[m] + '" font-weight="500">' + m + '</tspan>  ' + NAMES[m] + '</text>';
    });
    $('#chart-hits').innerHTML = svg(W, Hh - 14, s);
  })();
  (function gain() {
    const W = 460, rowH = 58, x0 = 150, x1 = W - 16, max = 35, X = function (v) { return x0 + v / max * (x1 - x0); };
    let s = '<line class="axis" x1="' + x0 + '" x2="' + x0 + '" y1="6" y2="' + (rowH * 3 + 8) + '"/>';
    [10, 20, 30].forEach(function (t) { s += '<line class="axis" x1="' + X(t) + '" x2="' + X(t) + '" y1="6" y2="' + (rowH * 3 + 8) + '" stroke-dasharray="2 5"/><text x="' + X(t) + '" y="' + (rowH * 3 + 28) + '" text-anchor="middle">+' + t + '</text>'; });
    s += '<text x="' + x0 + '" y="' + (rowH * 3 + 28) + '" text-anchor="middle">0</text>';
    ['B', 'C', 'D'].forEach(function (m, i) {
      const g = S.gain[m], y = 34 + i * rowH;
      s += '<text class="lab" x="0" y="' + (y + 5) + '"><tspan fill="' + COL[m] + '" font-weight="500">' + m + '</tspan>  ' + NAMES[m].replace('Isolation ', '') + '</text>' +
        '<rect class="growx" x="' + X(g[1]) + '" y="' + (y - 1) + '" width="' + (X(g[2]) - X(g[1])) + '" height="2" fill="rgba(' + INK + ',.5)" style="transition-delay:' + (i * 0.1) + 's"/>' +
        '<circle class="fade" cx="' + X(g[0]) + '" cy="' + y + '" r="7" fill="' + COL[m] + '"/>' +
        '<text class="v fade" x="' + X(g[0]) + '" y="' + (y - 14) + '" text-anchor="middle" style="font-size:20px">+' + g[0].toFixed(1) + '</text>';
    });
    $('#chart-gain').innerHTML = svg(W, rowH * 3 + 36, s);
  })();
  (function kinds() {
    const W = 640, rowH = 34, x0 = 170, x1 = W - 92, max = Math.max.apply(null, S.kinds.map(function (k) { return k[1]; }));
    let s = '';
    S.kinds.forEach(function (k, i) {
      const y = 6 + i * rowH, w = (k[1] / max) * (x1 - x0), wg = (k[2] / max) * (x1 - x0), un = k[0] === 'unclassified';
      s += '<text class="lab" x="0" y="' + (y + 15) + '">' + k[0].charAt(0).toUpperCase() + k[0].slice(1) + '</text>' +
        '<rect class="growx" x="' + x0 + '" y="' + y + '" width="' + w + '" height="20" fill="none" stroke="rgba(' + INK + ',.4)" style="transition-delay:' + (i * 0.06) + 's"/>' +
        '<rect class="growx" x="' + x0 + '" y="' + y + '" width="' + wg + '" height="20" fill="' + (un ? 'rgba(' + INK + ',.4)' : 'rgb(' + INK + ')') + '" style="transition-delay:' + (i * 0.06 + 0.1) + 's"/>' +
        '<text class="fade" x="' + (x0 + w + 12) + '" y="' + (y + 15) + '">' + k[2] + ' / ' + k[1] + '</text>';
    });
    $('#chart-kinds').innerHTML = svg(W, S.kinds.length * rowH + 6, s);
  })();

  /* ---------- explorer ---------- */
  (function explorer() {
    const canvas = $('#plot'), host = canvas.parentElement, hoverEl = $('#x-hover'), rangeEl = $('#x-range');
    const PANELS = [
      { key: 'V', name: 'Speed', unit: 'km/s' }, { key: 'N', name: 'Density', unit: 'cm⁻³' }, { key: 'TK', name: 'Temperature', unit: 'kK' },
      { key: 'B', name: 'Field', unit: 'nT' }, { key: 'Z', name: 'Bz', unit: 'nT', zero: true },
      { key: 'D', name: 'Dst', unit: 'nT', zero: true, mark: -50, color: EMBER },
    ];
    H.TK = H.T.map(function (v) { return v == null ? null : v / 1000; });
    const st = { a: 0, b: 0, policy: 0, on: [true, true, true, true], hover: null, rows: 10 };
    const ML = 62, MR = 10, LANES = 30, AXIS = 26;
    const big = H.storms.slice().sort(function (a, b) { return a[2] - b[2]; })[0];
    st.a = big[0] - 72; st.b = big[0] + 120;

    const chips = $('#chips');
    MODELS.forEach(function (m, i) {
      const b = document.createElement('button'); b.className = 'chip on'; b.style.setProperty('--c', COL[m]);
      b.innerHTML = '<i></i>' + m; b.title = NAMES[m]; b.setAttribute('aria-pressed', 'true');
      b.addEventListener('click', function () { st.on[i] = !st.on[i]; b.classList.toggle('on', st.on[i]); b.setAttribute('aria-pressed', st.on[i]); refresh(); });
      chips.append(b);
    });
    $$('.seg button').forEach(function (b) {
      b.addEventListener('click', function () { st.policy = +b.dataset.policy; $$('.seg button').forEach(function (o) { o.classList.toggle('on', o === b); }); menus(); refresh(); });
    });
    const who = function (mask) { const s = MODELS.filter(function (_, i) { return mask & (1 << i); }).join(' '); return s || 'missed by all'; };
    function menus() {
      const xs = $('#x-storm'), xi = $('#x-icme');
      xs.replaceChildren(new Option('Choose…', '')); xi.replaceChildren(new Option('Choose…', ''));
      H.storms.forEach(function (s, i) { xs.add(new Option(fIso(s[0]).slice(0, 10) + '  ·  ' + minus(s[2]) + ' nT  ·  ' + who(s[4 + st.policy]), i)); });
      H.icmes.forEach(function (c, i) { xi.add(new Option(fIso(c[0]).slice(0, 10) + '  ·  ' + who(c[2 + st.policy]), i)); });
    }
    menus();
    $('#x-storm').addEventListener('change', function (e) { if (e.target.value === '') return; const s = H.storms[+e.target.value]; $('#x-icme').value = ''; glide(s[0] - 60, s[1] + 84); });
    $('#x-icme').addEventListener('change', function (e) { if (e.target.value === '') return; const c = H.icmes[+e.target.value]; $('#x-storm').value = ''; glide(c[0] - 60, c[1] + 60); });

    function setView(a, b) {
      let span = clamp(b - a, 12, H.n - 1);
      a = clamp(a, 0, H.n - 1 - span); st.a = a; st.b = a + span;
    }
    let anim = 0;
    function glide(a, b) {
      cancelAnimationFrame(anim);
      const a0 = st.a, b0 = st.b, t0 = performance.now(), dur = reduce ? 0 : 900;
      // when the jump is far, zoom out mid-flight so the eye can follow
      const far = Math.abs((a + b) / 2 - (a0 + b0) / 2), lift = clamp(far / 6000, 0, 1);
      (function step(now) {
        const k = dur ? clamp((now - t0) / dur, 0, 1) : 1, e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const mid = ((a0 + b0) / 2) * (1 - e) + ((a + b) / 2) * e;
        const span = ((b0 - a0) * (1 - e) + (b - a) * e) * (1 + lift * 5 * Math.sin(Math.PI * k));
        setView(mid - span / 2, mid + span / 2); refresh(k === 1);
        if (k < 1) anim = requestAnimationFrame(step);
      })(t0);
    }
    const zoom = function (f, cx) { const c = cx == null ? (st.a + st.b) / 2 : cx, s = (st.b - st.a) * f; const k = (c - st.a) / (st.b - st.a); glide(c - s * k, c + s * (1 - k)); };
    $('#x-in').addEventListener('click', function () { zoom(0.5); });
    $('#x-out').addEventListener('click', function () { zoom(2); });
    $('#x-prev').addEventListener('click', function () { const s = st.b - st.a; glide(st.a - s * 0.7, st.b - s * 0.7); });
    $('#x-next').addEventListener('click', function () { const s = st.b - st.a; glide(st.a + s * 0.7, st.b + s * 0.7); });
    $('#x-all').addEventListener('click', function () { glide(0, H.n - 1); });

    const visible = function () {
      return H.alerts.filter(function (a) { return a[3] === st.policy && st.on[a[2]] && a[0] < st.b && a[1] > st.a; });
    };

    function ticks(a, b, w) {
      const span = b - a, steps = [1, 3, 6, 12, 24, 48, 168], out = [];
      const target = span / Math.max(4, Math.floor(w / 120));
      if (target <= 168 * 1.5) {
        const step = steps.find(function (s) { return s >= target; }) || 168;
        for (let t = Math.ceil(a / step) * step; t <= b; t += step) {
          const d = dt(t);
          out.push([t, step < 24 ? (d.getUTCHours() === 0 ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] : p2(d.getUTCHours()) + ':00') : d.getUTCDate() + ' ' + MON[d.getUTCMonth()], step < 24 && d.getUTCHours() === 0]);
        }
        return out;
      }
      const months = target / 730, mstep = months <= 1 ? 1 : months <= 3 ? 3 : months <= 6 ? 6 : 12;
      const d = dt(a); let y = d.getUTCFullYear(), m = Math.ceil((d.getUTCMonth() + (d.getUTCDate() > 1 || d.getUTCHours() > 0 ? 1 : 0)) / mstep) * mstep;
      for (;;) {
        if (m > 11) { y += Math.floor(m / 12); m = m % 12; }
        const t = Date.UTC(y, m, 1) / 3600e3 - H.t0; if (t > b) break;
        out.push([t, m === 0 ? String(y) : mstep === 12 ? String(y) : MON[m], m === 0]); m += mstep;
      }
      return out;
    }

    function draw() {
      const g = fit(canvas), ctx = g.ctx, w = g.w, h = g.h, a = st.a, b = st.b;
      const pw = w - ML - MR, X = function (t) { return ML + (t - a) / (b - a) * pw; };
      ctx.clearRect(0, 0, w, h);
      const top = LANES + 10, ph = (h - top - AXIS) / PANELS.length;
      ctx.font = '11px "DM Sans",sans-serif';
      // time grid
      const tk = ticks(a, b, pw);
      tk.forEach(function (t) {
        ctx.fillStyle = 'rgba(' + INK + ',' + (t[2] ? 0.14 : 0.06) + ')'; ctx.fillRect(Math.round(X(t[0])), top, 1, h - top - AXIS);
        ctx.fillStyle = 'rgba(' + INK + ',' + (t[2] ? 0.8 : 0.45) + ')'; ctx.textAlign = 'center'; ctx.fillText(t[1], X(t[0]), h - 8);
      });
      ctx.save(); ctx.beginPath(); ctx.rect(ML, 0, pw, h - AXIS); ctx.clip();
      // ejecta
      H.icmes.forEach(function (c) { if (c[0] < b && c[1] > a) { ctx.fillStyle = 'rgba(' + INK + ',.07)'; ctx.fillRect(X(c[0]), top, Math.max(1, X(c[1]) - X(c[0])), h - top - AXIS); } });
      // alerts
      const vis = visible(), tint = (b - a) < 24 * 45;
      vis.forEach(function (al) {
        const x = X(al[0]), ww = Math.max(1.5, X(al[1]) - x), c = COL[MODELS[al[2]]];
        ctx.globalAlpha = 0.95; ctx.fillStyle = c; ctx.fillRect(x, 4 + al[2] * 7, ww, 4.5);
        if (tint) { ctx.globalAlpha = 0.07; ctx.fillRect(x, top, ww, h - top - AXIS); }
      });
      ctx.globalAlpha = 1; ctx.restore();
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(' + INK + ',.56)'; ctx.font = '11px "DM Sans",sans-serif'; ctx.fillText('ALERTS', ML - 10, 21);
      // panels
      const i0 = Math.max(0, Math.floor(a)), i1 = Math.min(H.n - 1, Math.ceil(b)), dense = (i1 - i0) > pw * 1.5;
      PANELS.forEach(function (p, k) {
        const arr = H[p.key], y0 = top + k * ph, y1 = y0 + ph - 12;
        let lo = Infinity, hi = -Infinity;
        for (let i = i0; i <= i1; i++) { const v = arr[i]; if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } }
        if (!isFinite(lo)) { lo = 0; hi = 1; }
        if (p.zero) { lo = Math.min(lo, p.mark != null ? p.mark - 10 : -5); hi = Math.max(hi, 5); }
        if (hi - lo < 1e-6) hi = lo + 1;
        const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
        const Y = function (v) { return y1 - (v - lo) / (hi - lo) * (y1 - y0 - 24); };
        ctx.fillStyle = 'rgba(' + INK + ',.1)'; ctx.fillRect(ML, Math.round(y1) + 6, pw, 1);
        ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(' + INK + ',.9)'; ctx.font = '500 11.5px "DM Sans",sans-serif'; ctx.fillText(p.name, ML + 10, y0 + 13);
        const nw = ctx.measureText(p.name).width; ctx.font = '11px "DM Sans",sans-serif'; ctx.fillStyle = 'rgba(' + INK + ',.56)'; ctx.fillText(p.unit, ML + 17 + nw, y0 + 13);
        ctx.textAlign = 'right'; ctx.fillText(minus(Math.round(hi - pad)), ML - 10, Y(hi - pad) + 4); ctx.fillText(minus(Math.round(lo + pad)), ML - 10, Y(lo + pad) + 4);
        ctx.save(); ctx.beginPath(); ctx.rect(ML, y0, pw, ph); ctx.clip();
        if (p.zero && lo < 0 && hi > 0) { ctx.fillStyle = 'rgba(' + INK + ',.14)'; ctx.fillRect(ML, Math.round(Y(0)), pw, 1); }
        if (p.mark != null) { ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(226,100,58,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ML, Y(p.mark) + 0.5); ctx.lineTo(w - MR, Y(p.mark) + 0.5); ctx.stroke(); ctx.setLineDash([]); }
        ctx.strokeStyle = p.color || 'rgba(' + INK + ',.92)'; ctx.lineWidth = dense ? 1 : 1.5; ctx.lineJoin = 'round'; ctx.beginPath();
        if (!dense) {
          let pen = false;
          for (let i = i0; i <= i1; i++) { const v = arr[i]; if (v == null) { pen = false; continue; } if (pen) ctx.lineTo(X(i), Y(v)); else { ctx.moveTo(X(i), Y(v)); pen = true; } }
        } else {
          const per = (b - a) / pw;
          for (let px = 0; px < pw; px++) {
            const s = Math.max(i0, Math.floor(a + px * per)), e = Math.min(i1, Math.floor(a + (px + 1) * per));
            let mn = Infinity, mx = -Infinity;
            for (let i = s; i <= e; i++) { const v = arr[i]; if (v != null) { if (v < mn) mn = v; if (v > mx) mx = v; } }
            if (mn === Infinity) continue;
            ctx.moveTo(ML + px + 0.5, Y(mx)); ctx.lineTo(ML + px + 0.5, Y(mn) + 1);
          }
        }
        ctx.stroke(); ctx.restore();
        p._Y = Y; p._y0 = y0; p._y1 = y1;
      });
      // hover
      if (st.hover != null && st.hover >= a && st.hover <= b) {
        const i = Math.round(st.hover), x = X(i);
        ctx.fillStyle = 'rgba(' + INK + ',.5)'; ctx.fillRect(Math.round(x), top, 1, h - top - AXIS);
        PANELS.forEach(function (p) { const v = H[p.key][i]; if (v == null) return; ctx.beginPath(); ctx.arc(x, p._Y(v), 3.5, 0, 7); ctx.fillStyle = p.color || 'rgb(' + INK + ')'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#0a0908'; ctx.stroke(); });
      }
    }

    function table() {
      const vis = visible(), body = $('#x-table tbody');
      $('#x-count').textContent = vis.length.toLocaleString('en-US');
      body.replaceChildren();
      vis.slice(0, st.rows).forEach(function (a) {
        const tr = body.insertRow(), m = MODELS[a[2]];
        const cells = [fIso(a[0]), fIso(a[1]).slice(5), '<span class="mk" style="background:' + COL[m] + '">' + m + '</span>', H.types[a[4]], a[1] - a[0], a[7], a[8], a[10], minus(a[11]), minus(a[6]), a[5] ? 'Yes' : '—'];
        cells.forEach(function (c, i) { const td = tr.insertCell(); td.innerHTML = c; if (i === 10 && a[5]) td.className = 'yes'; });
        tr.addEventListener('click', function () { glide(a[0] - 72, a[1] + 72); host.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); });
      });
      const more = $('#x-more'); more.hidden = vis.length <= st.rows;
      more.textContent = 'Show more · ' + (vis.length - st.rows).toLocaleString('en-US') + ' remaining';
    }
    $('#x-more').addEventListener('click', function () { st.rows += 25; table(); });
    $('#x-csv').addEventListener('click', function () {
      const head = 'start_utc,end_utc,detector,policy,type,duration_h,max_speed_kms,max_density_cm3,max_temperature_kK,max_field_nT,min_bz_nT,min_dst_nT,geoeffective';
      const rows = visible().map(function (a) { return [fIso(a[0]), fIso(a[1]), MODELS[a[2]], a[3] ? 'adaptive' : 'fixed', H.types[a[4]], a[1] - a[0], a[7], a[8], a[9], a[10], a[11], a[6], a[5] ? 'yes' : 'no'].join(','); });
      const url = URL.createObjectURL(new Blob([[head].concat(rows).join('\r\n')], { type: 'text/csv' }));
      const link = document.createElement('a'); link.href = url; link.download = 'helios-alerts.csv'; link.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      tip(rows.length.toLocaleString('en-US') + ' alerts exported');
    });

    let tableTimer = 0;
    function refresh(settled) {
      draw();
      rangeEl.textContent = fDay(Math.round(st.a)) + ' – ' + fDay(Math.round(st.b));
      clearTimeout(tableTimer);
      if (settled === false) tableTimer = setTimeout(function () { st.rows = 10; table(); }, 140); else { st.rows = 10; table(); }
    }

    // pointer: drag to pan, hover for values
    let drag = null;
    const toHour = function (e) { const r = canvas.getBoundingClientRect(); return st.a + (e.clientX - r.left - ML) / (r.width - ML - MR) * (st.b - st.a); };
    host.addEventListener('pointerdown', function (e) { cancelAnimationFrame(anim); drag = { x: e.clientX, a: st.a, b: st.b }; host.classList.add('drag'); host.setPointerCapture(e.pointerId); });
    host.addEventListener('pointermove', function (e) {
      if (drag) {
        const r = canvas.getBoundingClientRect(), dh = (e.clientX - drag.x) / (r.width - ML - MR) * (drag.b - drag.a);
        setView(drag.a - dh, drag.b - dh); st.hover = null; refresh(false); return;
      }
      const t = toHour(e); st.hover = t; draw();
      const i = clamp(Math.round(t), 0, H.n - 1), val = function (k, d) { const v = H[k][i]; return v == null ? '—' : minus(d ? v.toFixed(1) : v); };
      hoverEl.innerHTML = '<b style="font:inherit;color:var(--ink)">' + fIso(i) + '</b><u>V</u>' + val('V') + '<u>n</u>' + val('N', 1) + '<u>T</u>' + (H.TK[i] == null ? '—' : Math.round(H.TK[i]) + ' kK') + '<u>|B|</u>' + val('B', 1) + '<u>Bz</u>' + val('Z', 1) + '<u>Dst</u>' + val('D');
    });
    const end = function () { if (drag) { drag = null; host.classList.remove('drag'); refresh(); } };
    host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
    host.addEventListener('pointerleave', function () { st.hover = null; draw(); hoverEl.textContent = 'Hover the chart for values'; });
    host.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault(); cancelAnimationFrame(anim);
      const c = toHour(e), f = Math.exp(e.deltaY * 0.0022), k = (c - st.a) / (st.b - st.a), s = (st.b - st.a) * f;
      setView(c - s * k, c + s * (1 - k)); refresh(false);
    }, { passive: false });
    host.addEventListener('dblclick', function (e) { zoom(0.5, toHour(e)); });
    new ResizeObserver(function () { draw(); }).observe(host);
    refresh();
  })();

  /* ---------- toast ---------- */
  let tipTimer = 0;
  function tip(text) { const el = $('#tip'); el.textContent = text; el.classList.add('on'); clearTimeout(tipTimer); tipTimer = setTimeout(function () { el.classList.remove('on'); }, 2200); }

  /* ---------- start ---------- */
  const ok = Scene.init($('#scene'));
  if (!ok) document.body.classList.add('no-webgl');
  onScroll();
  (function boot() {
    const n = $('#loader-n'), line = $('.loader-line i'), total = S.hours_total, t0 = performance.now(), dur = reduce ? 200 : 1700;
    let opened = false;
    function open() {
      if (opened) return; opened = true;
      n.textContent = total.toLocaleString('en-US'); line.style.transform = 'scaleX(1)';
      document.body.classList.remove('loading');
      setTimeout(function () { armReveals(); onScroll(); replay.redraw(); if (!reduce) Scene.burst(); }, 250);
    }
    /* entry screen: the counter finishes, then the visitor enters with or without sound.
       That click is what lets the browser play the music. ?still=1 skips it for layout checks. */
    const loader = $('#loader'), enterBtn = $('#enter'), quietBtn = $('#enter-quiet');
    let shown = false;
    function ready() {
      if (shown) return; shown = true;
      n.textContent = total.toLocaleString('en-US'); line.style.transform = 'scaleX(1)';
      if (still || !enterBtn) return open();
      // a build without the music track has no sound to offer: one plain Enter button (sound.js loads after this file)
      if (!window.HeliosSound) { enterBtn.firstChild.textContent = 'Enter '; quietBtn.hidden = true; }
      loader.classList.add('ready'); enterBtn.focus({ preventScroll: true });
    }
    function enter(sound) {
      if (window.HeliosSound && HeliosSound.enter) HeliosSound.enter(sound);
      open();
    }
    if (enterBtn) { enterBtn.addEventListener('click', function () { enter(true); }); quietBtn.addEventListener('click', function () { enter(false); }); }
    // animation frames pause in a background tab, so a timer guarantees the buttons appear
    setTimeout(ready, dur + 1200);
    (function step(now) {
      if (opened) return;
      const k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      n.textContent = Math.round(total * e).toLocaleString('en-US'); line.style.transform = 'scaleX(' + e + ')';
      if (k < 1) return requestAnimationFrame(step);
      const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 800); })]).then(ready);
    })(t0);
  })();
})();

/* blind-run figure in the stress-test chapter */
(function () {
  var rb = window.HELIOS && window.HELIOS.S.rb, bars = document.getElementById('blind-bars'), strip = document.getElementById('blind-strip');
  if (!rb || !rb.blind_by || !bars) return;
  var css = getComputedStyle(document.documentElement), M = ['A', 'B', 'C', 'D'], n = rb.blind_storms;
  bars.innerHTML = M.map(function (m, k) {
    var r = rb.blind_by[k], c = css.getPropertyValue('--' + m).trim();
    return '<div class="bb"><b style="color:' + c + '">' + m + '</b><div class="bb-track"><i style="width:' + (r[0] / n * 100).toFixed(1) + '%;background:' + c + '"></i><u style="left:' + (r[1] / n * 100).toFixed(1) + '%"></u></div><span><strong>' + r[0] + '</strong> of ' + n + '<em>chance ' + r[1].toFixed(1) + '</em></span></div>';
  }).join('') + '<p class="blind-key"><i class="tick"></i>expected by chance</p>';
  var span = rb.blind_span, deep = Math.min.apply(null, rb.blind_strip.map(function (s) { return s[1]; }));
  strip.innerHTML = rb.blind_strip.map(function (s) {
    return '<i class="' + (s[2] ? 'hit' : 'miss') + '" style="left:' + (s[0] / span * 100).toFixed(2) + '%;height:' + (14 + 86 * s[1] / deep).toFixed(0) + '%" title="' + s[3] + ' UTC, Dst ' + String(s[1]).replace('-', '−') + ' nT, ' + (s[2] ? 'matched' : 'missed') + '"></i>';
  }).join('') + '<span style="left:0">Jan 2025</span><span style="left:' + (8760 / span * 100).toFixed(1) + '%">Jan 2026</span><span style="right:0">Nov 2026</span>';
})();

/* model-family figure */
(function () {
  var rb = window.HELIOS && window.HELIOS.S.rb, el = document.getElementById('model-bars');
  if (!rb || !rb.models || !el) return;
  var css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--dim').trim();
  var rows = rb.models.slice().sort(function (a, b) { return b[2] - a[2]; });
  el.innerHTML = rows.map(function (r) {
    var own = 'ABCD'.indexOf(r[0]) >= 0, c = own ? css.getPropertyValue('--' + r[0]).trim() : ink;
    return '<div class="bb wide"><b style="color:' + (own ? c : 'inherit') + '">' + (own ? r[0] + ' · ' : '') + r[1] + '</b><div class="bb-track"><i style="width:' + (r[2] / 93 * 100).toFixed(1) + '%;background:' + c + '"></i></div><span><strong>' + r[2] + '</strong> of 93</span></div>';
  }).join('');
})();
