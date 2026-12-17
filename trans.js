/* Page transitions: dark Earth <-> light pages. Iris wipe from the click point, Earth dive, header continuity, staggered arrival. */
(function () {
  'use strict';
  var R = document.documentElement, RM = window.matchMedia ? matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };
  var PAPER = '#E4DED3', INK = '#02040a', SF = '227,155,45';
  var busy = false, go = false, last = location.hash, ov, pn, rg, timer;
  var K = function () { return window.__txK || 1; };
  var norm = function (h) { return (h || '').replace(/^#\/?/, ''); };
  var darkHome = function () { return !!window.__gl2 && !window.__flyFail; };
  var small = function () { return innerWidth < 760; };

  function mk() {
    if (ov) return;
    ov = document.createElement('div'); ov.id = 'tx'; ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = '<div class="tp"></div><div class="tr"></div>';
    document.body.appendChild(ov); pn = ov.firstChild; rg = ov.lastChild;
  }
  function draw(r, x, y) {
    pn.style.clipPath = 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)';
    var a = Math.max(0, r - 2), e = Math.max(0, r * .8 - 1);
    rg.style.background =
      'radial-gradient(circle at ' + x + 'px ' + y + 'px,transparent 0,transparent ' + a + 'px,rgba(246,190,96,.95) ' + (a + 1) + 'px,rgba(' + SF + ',.85) ' + (r + 1.5) + 'px,rgba(' + SF + ',.22) ' + (r + 7) + 'px,rgba(' + SF + ',0) ' + (r + 90) + 'px),' +
      'radial-gradient(circle at ' + x + 'px ' + y + 'px,transparent 0,transparent ' + e + 'px,rgba(244,241,234,.30) ' + (e + 1) + 'px,transparent ' + (e + 3) + 'px)';
  }
  var ease = function (t) { return t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; };

  function cover(x, y, color, dur) {
    mk(); pn.style.background = color; ov.style.display = 'block'; ov.style.opacity = 1;
    var W = innerWidth, H = innerHeight, Rm = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 100, t0 = performance.now();
    draw(0, x, y);
    return new Promise(function (res) {
      (function tick(now) {
        var t = Math.min(1, (now - t0) / dur), r = ease(t) * Rm;
        draw(r, x, y);
        if (t < 1) requestAnimationFrame(tick); else { rg.style.background = 'none'; pn.style.clipPath = 'none'; res(); }
      })(t0);
    });
  }
  function instant(color) {
    mk(); pn.style.background = color; pn.style.clipPath = 'none'; rg.style.background = 'none';
    ov.style.display = 'block'; ov.style.opacity = 1;
  }
  function fade(dur) {
    return new Promise(function (res) {
      var a = ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
      var done = function () { try { a.cancel(); } catch (e) {} ov.style.display = 'none'; ov.style.opacity = 1; res(); };
      a.onfinish = done; setTimeout(done, dur + 200);
    });
  }
  function stage() {
    var p = document.getElementById('page'); if (!p || p.hidden) return;
    var k = 0;
    [].forEach.call(p.children, function (c) {
      c.removeAttribute('data-tx');
      if (k > 9) return;
      if (!c.classList.contains('rv')) { c.setAttribute('data-tx', ''); c.style.setProperty('--i', k); }
      k++;
    });
  }
  function arrive(toHome, dur) {
    stage();
    R.classList.remove('txo', 'txs'); R.classList.add('txin');
    if (toHome) {
      R.classList.add('txh');
      requestAnimationFrame(function () { requestAnimationFrame(function () { R.classList.remove('txh'); }); });
    }
    clearTimeout(timer); timer = setTimeout(function () { R.classList.remove('txin'); }, 2200 * K());
    return fade(dur * K()).then(function () { busy = false; });
  }
  function swap(to, toHome) {
    return new Promise(function (res) {
      var f = function () { res(); };
      addEventListener('hashchange', f, { once: true });
      go = true;
      if (toHome) { try { scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { scrollTo(0, 0); } }
      location.hash = to;
      setTimeout(res, 400);
    });
  }
  function fail() { busy = false; go = false; R.classList.remove('txo', 'txs', 'txin', 'txh'); if (ov) ov.style.display = 'none'; }

  function run(to, e, a) {
    busy = true;
    var toHome = !norm(to), fromHome = !norm(location.hash), k = K();
    try {
      if (!toHome && !fromHome) {                        // inner -> inner: quick lift
        R.classList.add('txs');
        setTimeout(function () { swap(to, false).then(function () { return arrive(false, 1); }).catch(fail); }, 230 * k);
        return;
      }
      var rc = a.getBoundingClientRect();
      var x = e.clientX || rc.left + rc.width / 2, y = e.clientY || rc.top + rc.height / 2;
      var col = toHome && darkHome() ? INK : PAPER;
      R.classList.add('txo');
      cover(x, y, col, (small() ? 640 : 820) * k).then(function () { return swap(to, toHome); })
        .then(function () { return arrive(toHome, small() ? 560 : 760); }).catch(fail);
    } catch (err) { fail(); }
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || busy) return;
    if (RM.matches || R.classList.contains('intro')) return;
    var a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (!a || a.target) return;
    var to = a.getAttribute('href');
    if (norm(to) === norm(location.hash)) return;
    e.preventDefault(); run(to, e, a);
  }, false);

  /* back / forward / typed links: cover instantly (same task as the route swap, so no flash) then reveal */
  addEventListener('hashchange', function () {
    var prev = last; last = location.hash;
    if (go) { go = false; return; }
    if (RM.matches || busy || R.classList.contains('intro')) return;
    var toHome = !norm(location.hash), fromHome = !norm(prev);
    if (!toHome && !fromHome) return;
    busy = true; R.classList.add('txo');
    instant(toHome && darkHome() ? INK : PAPER);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      arrive(toHome, 620).catch(fail);
    }); });
  }, false);
  window.__tx = { run: run };
})();
