/* Ripple Routines: the water. One fixed canvas under the page draws every
   ring. Hero and pointer rings run on time; the tension, chain and close rings
   are pure functions of their act's --sc-p, so scrolling back runs them
   backwards. No libraries, no network. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var cv = document.querySelector('.water canvas');
  var ctx = cv.getContext('2d');
  var sheen = document.querySelector('.water__sheen');
  var W = 0, H = 0, mobile = false;

  var $ = function (s) { return document.querySelector(s); };
  var hero = $('#top'), heroDrop = $('[data-anchor="hero"]');
  var minute = $('#minute'), minuteDrop = $('[data-anchor="minute"]');
  var chainAct = $('#ripple'), chainStage = $('.chain');
  var nodes = [].slice.call(document.querySelectorAll('.chain__node'));
  var steps = [].slice.call(document.querySelectorAll('.chain__steps li'));
  var callAct = $('#call'), callBtn = $('[data-anchor="call"]');
  var rail = [].slice.call(document.querySelectorAll('.rail a'));
  var railTargets = rail.map(function (a) { return $(a.getAttribute('href')); });

  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var pOf = function (el) { return parseFloat(el.style.getPropertyValue('--sc-p')) || 0; };
  var centre = function (el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  var onScreen = function (el) { var r = el.getBoundingClientRect(); return r.bottom > -H * 0.2 && r.top < H * 1.2; };

  /* ---- chain geometry: node i sits on ring i, spread by the golden angle */
  var chain = { cx: 0, cy: 0, R: 0, r: [] };
  function layoutChain() {
    mobile = W < 861;
    chain.cx = W * (mobile ? 0.5 : 0.63);
    chain.cy = H * (mobile ? 0.66 : 0.52);
    chain.R = mobile ? Math.min(W * 0.44, H * 0.28) : Math.min(W * 0.27, H * 0.4);
    nodes.forEach(function (n, i) {
      var r = i ? chain.R * (0.2 + 0.76 * (i - 1) / 5) : 0, a = (-90 + i * 137.5) * Math.PI / 180;
      var x = chain.cx + r * Math.cos(a), y = chain.cy + r * Math.sin(a);
      chain.r[i] = r;
      n.style.left = x + 'px'; n.style.top = y + 'px';
      n.classList.toggle('is-left', i > 0 && ((x < chain.cx - 4 && x > 180) || x > W - 180));
    });
  }

  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutChain();
  }

  /* ---- drawing: a ring is a lit crest, a shadowed trough and a soft body */
  function ell(x, y, r, k) { ctx.beginPath(); ctx.ellipse(x, y, r, r * k, 0, 0, 6.2832); ctx.stroke(); }
  function ring(x, y, r, k, a) {
    if (r < 1 || a < 0.005) return;
    ctx.lineWidth = 9;    ctx.strokeStyle = 'rgba(111,177,221,' + (a * 0.06) + ')'; ell(x, y, r, k);
    ctx.lineWidth = 2;    ctx.strokeStyle = 'rgba(0,6,12,' + (a * 0.6) + ')';      ell(x, y + 1.5 * k, Math.max(r - 3, 0.5), k);
    ctx.lineWidth = 1.25; ctx.strokeStyle = 'rgba(200,230,247,' + (a * 0.8) + ')';  ell(x, y, r, k);
  }
  function packet(x, y, R, k, a) {           // a wavefront and two trailing rings
    var gap = Math.max(10, R * 0.11);
    for (var j = 0; j < 3; j++) ring(x, y, R - j * gap, k, a * (1 - j * 0.32));
  }
  function splash(x, y, a) {
    if (a < 0.01) return;
    ctx.fillStyle = 'rgba(220,240,250,' + a + ')';
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 6.2832); ctx.fill();
  }

  /* ---- time-driven drops (hero and pointer), anchored to page coordinates */
  var drops = [];
  function drop(x, docY, o) {
    drops.push({ x: x, y: docY, t: performance.now(), speed: o.speed, life: o.life, a: o.a, k: o.k });
    if (drops.length > 40) drops.shift();
  }
  function heroDropNow(a) {
    var c = centre(heroDrop);
    drop(c[0], c[1] + scrollY, { speed: mobile ? 75 : 120, life: 7.5, a: a, k: 0.34 });
  }

  var lastPointer = 0, lx = -999, ly = -999;
  if (fine && !reduce) {
    addEventListener('pointermove', function (e) {
      var now = performance.now();
      if (now - lastPointer < 90 || Math.hypot(e.clientX - lx, e.clientY - ly) < 30) return;
      var inHero = hero.contains(e.target), inCall = callAct.contains(e.target);
      if (!inHero && !inCall) return;
      lastPointer = now; lx = e.clientX; ly = e.clientY;
      drop(e.clientX, e.clientY + scrollY, { speed: 55, life: 2.4, a: 0.32, k: inHero ? 0.34 : 1 });
    }, { passive: true });
  }

  /* ---- the frame */
  function frame(now) {
    ctx.clearRect(0, 0, W, H);
    var y = scrollY;
    if (sheen) sheen.style.transform = 'translate3d(0,' + (-y * 0.12) + 'px,0)';

    // hero and pointer rings
    if (reduce) {
      if (onScreen(hero)) { var c = centre(heroDrop); packet(c[0], c[1], W * 0.22, 0.34, 0.55); ring(c[0], c[1], W * 0.42, 0.34, 0.25); }
    } else {
      for (var i = drops.length - 1; i >= 0; i--) {
        var d = drops[i], age = (now - d.t) / 1000;
        if (age > d.life) { drops.splice(i, 1); continue; }
        if (age < 0) continue;
        var f = 1 - age / d.life, sy = d.y - y;
        packet(d.x, sy, 6 + d.speed * age, d.k, d.a * f * f);
        splash(d.x, sy, d.a * clamp(1 - age / 0.35));
      }
    }

    // the unanswered 7:04 pm message: one ring that spreads and dies
    if (onScreen(minute)) {
      var p = pOf(minute), m = centre(minuteDrop);
      packet(m[0], m[1], 6 + p * Math.max(W, H) * 0.8, 0.5, 0.95 * Math.pow(1 - p, 1.6));
      splash(m[0], m[1], 0.9 * clamp(1 - p / 0.3));
    }

    // the chain: the wavefront lights each step in turn, and each lit step rings
    if (onScreen(chainAct)) {
      var cp = pOf(chainAct), sr = chainStage.getBoundingClientRect();
      var cx = sr.left + chain.cx, cy = sr.top + chain.cy, R = chain.R;
      var front = R * 1.12 * clamp((cp - 0.03) / 0.9);
      for (var g = 1; g < 7; g++) ring(cx, cy, chain.r[g], 1, 0.09);      // where the steps sit
      packet(cx, cy, front, 1, 0.9 * clamp((R * 1.12 - front) / (R * 0.3) + 0.15));
      splash(cx, cy, 0.9);
      var lit = 0;
      for (var n = 0; n < 7; n++) {
        var on = n === 0 || front >= chain.r[n];
        if (on) lit = n;
        if (nodes[n].classList.contains('is-lit') !== on) nodes[n].classList.toggle('is-lit', on);
        if (on && n > 0) {
          var past = front - chain.r[n], nx = cx + parseFloat(nodes[n].style.left) - chain.cx, ny = cy + parseFloat(nodes[n].style.top) - chain.cy;
          ring(nx, ny, 5 + past * 0.45, 1, 0.75 * clamp(1 - past / (R * 0.55)));
        }
      }
      for (var z = 0; z < 7; z++) {
        if (nodes[z].classList.contains('is-now') !== (z === lit)) nodes[z].classList.toggle('is-now', z === lit);
      }
      for (var s = 0; s < steps.length; s++) {
        if (steps[s].classList.contains('is-on') !== (s === lit)) steps[s].classList.toggle('is-on', s === lit);
      }
    }

    // the close: rings draw back in and settle around the button
    if (onScreen(callAct)) {
      var q = pOf(callAct), b = centre(callBtn), base = mobile ? 110 : 150;
      for (var j = 0; j < 3; j++) {
        ring(b[0], b[1], base * (1 + j * 0.55) + (1 - q) * Math.max(W, H) * (0.5 + j * 0.2), 1, (0.25 + 0.4 * q) * (1 - j * 0.28));
      }
    }

    // rail: where you are, and where you have been
    var here = -1;
    for (var t = 0; t < railTargets.length; t++) {
      var rr = railTargets[t].getBoundingClientRect();
      if (rr.top < H * 0.5 && rr.bottom > H * 0.5) here = t;
      if (rr.top < H * 0.5) rail[t].classList.add('is-seen');
    }
    for (var u = 0; u < rail.length; u++) {
      if (rail[u].classList.contains('is-here') !== (u === here)) rail[u].classList.toggle('is-here', u === here);
    }

    requestAnimationFrame(frame);
  }

  size();
  addEventListener('resize', size);
  if (!reduce) {
    setTimeout(function () { heroDropNow(0.95); }, 840);   // lands with the droplet
    setInterval(function () {
      if (!document.hidden && onScreen(hero) && scrollY < H * 0.8) heroDropNow(0.5);
    }, 4200);
  }
  requestAnimationFrame(frame);
})();
