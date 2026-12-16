/* Background music: one licensed track, shaped by the chapter in view.
   On by default; browsers hold audio until the visitor's first click, tap or
   key press. The sound button turns it off, and that choice is remembered. Track: "Liminal Rest" by
   Lux-aeterna, Pixabay Content License (see LICENSES.txt). */
(function () {
  'use strict';
  var btn = document.getElementById('sound');
  var SRC = window.HELIOS_MUSIC || 'assets/liminal-rest.mp3';
  if (!btn) return;
  /* chapter targets: loudness and how open the sound is (low-pass cutoff in Hz) */
  var SCENE = { top: [1, 18000], wind: [0.9, 10000], detectors: [0.85, 6000], storm: [1, 16000],
    evidence: [0.65, 2600], explorer: [0.6, 2200], lab: [0.6, 2200], limits: [0.85, 11000], foot: [0.8, 8000] };
  var ids = Object.keys(SCENE), ctx = null, out, filt, buffer = null, on = false, loading = false, nextAt = 0, timer = null, swell = 0;
  var MAX = 0.95, FADE = 4, KEY = 'helios-sound', live = [];

  function sections() { return ids.map(function (id) { return document.getElementById(id); }).filter(Boolean); }
  function target() {
    var list = sections(), mid = window.scrollY + window.innerHeight * 0.5, i = 0;
    while (i < list.length - 1 && list[i + 1].offsetTop <= mid) i++;
    var a = SCENE[list[i].id], nx = list[i + 1];
    if (!nx) return a;
    var span = nx.offsetTop - list[i].offsetTop, f = Math.max(0, Math.min(1, (mid - (nx.offsetTop - span * 0.25)) / (span * 0.25)));
    var b = SCENE[nx.id];
    return [a[0] + (b[0] - a[0]) * f, Math.exp(Math.log(a[1]) + (Math.log(b[1]) - Math.log(a[1])) * f)];
  }
  function shape(tau) {
    if (!ctx || !on) return;
    var t = target(), now = ctx.currentTime;
    out.gain.setTargetAtTime(MAX * Math.min(1, t[0] + swell), now, tau || 1.2);
    filt.frequency.setTargetAtTime(t[1], now, tau || 1.2);
  }
  /* seamless loop: each pass fades out over FADE seconds while the next fades in */
  function pass(when) {
    var s = ctx.createBufferSource(), g = ctx.createGain(), d = buffer.duration;
    s.buffer = buffer; s.connect(g); g.connect(filt);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + FADE);
    g.gain.setValueAtTime(1, when + d - FADE); g.gain.linearRampToValueAtTime(0, when + d);
    s.start(when); s.stop(when + d + 0.1); live.push(s);
    s.onended = function () { live.splice(live.indexOf(s), 1); };
    nextAt = when + d - FADE;
  }
  function schedule() {
    if (!on) return;
    while (nextAt < ctx.currentTime + 8) pass(nextAt);
    timer = setTimeout(schedule, 2000);
  }
  function load() {
    loading = true; btn.classList.add('wait');
    var src = SRC.indexOf('data:') === 0 ? Promise.resolve(Uint8Array.from(atob(SRC.split(',')[1]), function (c) { return c.charCodeAt(0); }).buffer)
      : fetch(SRC).then(function (r) { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); });
    return src.then(function (ab) { return ctx.decodeAudioData(ab); }).then(function (b) { buffer = b; loading = false; btn.classList.remove('wait'); });
  }
  function start() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = 0.5; filt.frequency.value = 18000;
      out = ctx.createGain(); out.gain.value = 0;
      filt.connect(out); out.connect(ctx.destination);
      ctx.onstatechange = sync;
    }
    if (ctx.state === 'suspended') ctx.resume();
    var go = function () { if (!wanted()) return; on = true; nextAt = ctx.currentTime + 0.05; schedule(); shape(1.5); };
    if (buffer) go(); else if (!loading) load().then(go, function () { btn.classList.remove('wait'); btn.hidden = true; });
  }
  function stop() {
    on = false; clearTimeout(timer);
    if (ctx) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      setTimeout(function () { if (on) return; live.slice().forEach(function (x) { try { x.stop(); } catch (e) {} }); ctx.suspend(); }, 2500); }
  }
  function wanted() { return btn.getAttribute('aria-pressed') === 'true'; }
  function mark(want) {
    btn.setAttribute('aria-pressed', String(want));
    btn.setAttribute('aria-label', want ? 'Turn background music off' : 'Turn background music on');
    sync();
  }
  /* 'held': music is wanted but the browser has not let it play yet (no click or key press so far) */
  function sync() {
    var held = wanted() && (!ctx || ctx.state !== 'running');
    btn.classList.toggle('held', held);
    btn.title = held ? 'Music starts at your first click or key press' : 'Background music on/off';
  }
  function remember(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  btn.addEventListener('click', function () {
    var want = !wanted();
    mark(want); remember(want ? 'on' : 'off');
    if (want) start(); else stop();
  });
  /* on by default: start at load, and let the first gesture anywhere unlock the audio */
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved !== 'off') {
    mark(true);
    var unlock = function (e) {
      if (btn.contains(e.target)) return;
      if (wanted() && ctx && ctx.state !== 'running') ctx.resume();
      if (!wanted() || (ctx && ctx.state === 'running')) ['pointerdown', 'keydown', 'touchend'].forEach(function (t) { window.removeEventListener(t, unlock, true); });
    };
    ['pointerdown', 'keydown', 'touchend'].forEach(function (t) { window.addEventListener(t, unlock, true); });
    var boot = function () { if (wanted() && !ctx) start(); };
    if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
  }
  window.addEventListener('scroll', function () { shape(); }, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (!ctx || !on) return;
    if (document.hidden) ctx.suspend(); else { ctx.resume(); shape(0.3); }
  });
  /* the storm replay calls this at its first alert: a short swell */
  window.HeliosSound = { state: function () { return { on: on, audio: ctx ? ctx.state : 'none', loaded: !!buffer, seconds: buffer ? Math.round(buffer.duration) : 0, target: target().map(function (v) { return Math.round(v * 100) / 100; }), gain: out ? Math.round(out.gain.value * 1000) / 1000 : 0, cutoff: filt ? Math.round(filt.frequency.value) : 0 }; }, alert: function () { if (!on) return; swell = 0.25; shape(0.6); setTimeout(function () { swell = 0; shape(2.5); }, 5000); } };
})();
