/* On-screen touch controls for landscape phones. Feeds window.TOUCH, read by PadReader for player 1. */
(function () {
  'use strict';
  var T = window.TOUCH = { left: false, right: false, up: false, down: false, S: false, T: false, X: false, O: false, l2: false, l1: false, r1: false, start: false, active: false };
  var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad/i.test(navigator.userAgent);
  var forced = /[?&]touch=1/.test(location.search);

  function gamepadConnected() {
    var gp = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < gp.length; i++) if (gp[i] && gp[i].connected) return true;
    return false;
  }

  var root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML =
    '<div id="stick"><div id="knob"></div></div>' +
    '<div class="tb tb-t" data-b="T">&#9651;</div>' +
    '<div class="tb tb-s" data-b="S">&#9633;</div>' +
    '<div class="tb tb-o" data-b="O">&#9675;</div>' +
    '<div class="tb tb-x" data-b="X">&#10005;</div>' +
    '<div class="tb tb-l2" data-b="l2">L2</div>' +
    '<div class="tb tb-l1" data-b="l1">L1</div>' +
    '<div class="tb tb-r1" data-b="r1">R1</div>' +
    '<div class="tb tb-menu" data-b="start">&#9776;</div>';
  document.body.appendChild(root);

  var prompt = document.createElement('div');
  prompt.id = 'fsPrompt';
  prompt.innerHTML = '<div class="fsBox"><div class="fsTitle">Play in landscape</div><div class="fsText">Tap to go fullscreen and lock landscape.</div><div class="fsBtn">Tap to start</div><div class="fsSkip">Not now</div></div>';
  document.body.appendChild(prompt);

  // Layout: keep controls off the fighters and the HUD.
  // Wide screens (Fold cover, ~21:9): controls live in the side margins beside the game.
  // Tall screens (Fold unfolded, ~10:9): controls live in a band under the game.
  // 16:9 screens: small controls tucked into the bottom corners.
  function place(el, cx, cy, size, font) {
    el.style.width = size + 'px'; el.style.height = size + 'px';
    el.style.left = (cx - size / 2) + 'px'; el.style.top = (cy - size / 2) + 'px';
    el.style.fontSize = (font || size * 0.45) + 'px';
  }
  var q = function (sel) { return root.querySelector(sel); };
  var lastKey = '';
  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var aspect = vw / vh;
    var body = document.body;
    var mode = aspect >= 1.95 ? 'side' : (aspect <= 1.5 ? 'band' : 'corner');
    var side = 0, band = 0;
    if (mode === 'side') {
      var natural = (vw - vh * 16 / 9) / 2;
      var want = Math.min(vw * 0.17, vh * 0.42);
      if (natural < want) side = Math.round(want);
    }
    if (mode === 'band') band = Math.round(Math.min(vh * 0.34, vw * 0.26));
    var key = [vw, vh, mode, T.active, side, band].join(',');
    if (key === lastKey) return;
    lastKey = key;
    body.classList.toggle('touchSide', mode === 'side' && T.active);
    body.classList.toggle('touchBand', mode === 'band' && T.active);
    body.style.setProperty('--side', side + 'px');
    body.style.setProperty('--band', band + 'px');
    if (window.SFGAME && window.SFGAME.scale) { try { window.SFGAME.scale.refresh(); } catch (e) {} }

    var stick = q('#stick'), l2 = q('.tb-l2'), r1 = q('.tb-r1'), l1 = q('.tb-l1'), menu = q('.tb-menu');
    var bt = { T: q('.tb-t'), S: q('.tb-s'), O: q('.tb-o'), X: q('.tb-x') };
    if (mode === 'side') {
      // margin actually available beside the 16:9 canvas
      var gw = vw - 2 * side;
      var cw = Math.min(gw, vh * 16 / 9);
      var m = side + (gw - cw) / 2;
      var pad = 6;
      var cxL = m / 2, cxR = vw - m / 2;
      var ss = Math.min(m - 2 * pad, vh * 0.40);
      place(stick, cxL, vh * 0.50, ss);
      var ls = Math.min(m * 0.52, vh * 0.19);
      place(l2, cxL, vh - pad - ls / 2, ls, ls * 0.36);
      place(l1, cxL, (vh - pad - ls / 2) - ls - 8, ls, ls * 0.36);
      // right column top to bottom: menu, R1, then diamond (S left, O right, T top, X bottom)
      var ms = Math.min(m * 0.36, vh * 0.13);
      place(menu, cxR, pad + ms / 2, ms, ms * 0.5);
      var bs = Math.min((m - 2 * pad) / 3.2, vh * 0.17);
      var gap = bs * 1.1;
      var rs = bs * 0.72;
      var top0 = pad + ms + pad;
      place(r1, cxR, top0 + rs / 2, rs, rs * 0.4);
      var cy = top0 + rs + pad + bs / 2 + gap;
      var maxCy = vh - pad - bs / 2 - gap;
      if (cy > maxCy) cy = maxCy;
      place(bt.T, cxR, cy - gap, bs);
      place(bt.X, cxR, cy + gap, bs);
      place(bt.S, cxR - gap, cy, bs);
      place(bt.O, cxR + gap, cy, bs);
    } else if (mode === 'band') {
      var top = vh - band, pad2 = 8;
      var ss2 = Math.min(band - 2 * pad2, vw * 0.2);
      place(stick, pad2 + ss2 / 2 + vw * 0.02, top + band / 2, ss2);
      var ls2 = ss2 * 0.55;
      place(l2, pad2 + ss2 + vw * 0.02 + ls2 * 0.7, top + band / 2, ls2, ls2 * 0.36);
      place(l1, pad2 + ss2 + vw * 0.02 + ls2 * 0.7 + ls2 + 10, top + band / 2, ls2, ls2 * 0.36);
      var bs2 = Math.min((band - 2 * pad2) / 3.2, vw * 0.1);
      var gap2 = bs2 * 1.1;
      var cx2 = vw - pad2 - vw * 0.02 - bs2 / 2 - gap2;
      var cy2 = top + band / 2;
      place(bt.T, cx2, cy2 - gap2, bs2);
      place(bt.X, cx2, cy2 + gap2, bs2);
      place(bt.S, cx2 - gap2, cy2, bs2);
      place(bt.O, cx2 + gap2, cy2, bs2);
      var rs2 = bs2 * 0.85;
      place(r1, cx2 - gap2 - bs2 / 2 - rs2 * 0.75, cy2, rs2, rs2 * 0.4);
      // menu sits in the top margin above the game if there is room, else top-right corner
      var ms2 = Math.min(56, Math.max(36, top * 0.5));
      place(menu, vw - ms2 * 0.75, Math.max(ms2 * 0.7, top / 2), ms2, ms2 * 0.5);
    } else {
      var u = Math.min(vw, vh);
      var ss3 = u * 0.22;
      place(stick, ss3 * 0.6, vh - ss3 * 0.6, ss3);
      var ls3 = ss3 * 0.48;
      place(l2, ss3 * 1.2 + ls3 * 0.6, vh - ls3 * 0.65, ls3, ls3 * 0.36);
      place(l1, ss3 * 1.2 + ls3 * 0.6, (vh - ls3 * 0.65) - ls3 - 8, ls3, ls3 * 0.36);
      var bs3 = u * 0.105;
      var gap3 = bs3 * 1.08;
      var cx3 = vw - bs3 * 0.58 - gap3, cy3 = vh - bs3 * 0.58 - gap3;
      place(bt.T, cx3, cy3 - gap3, bs3);
      place(bt.X, cx3, cy3 + gap3, bs3);
      place(bt.S, cx3 - gap3, cy3, bs3);
      place(bt.O, cx3 + gap3, cy3, bs3);
      var rs3 = bs3 * 0.72;
      place(r1, cx3 - gap3 - bs3 * 0.5 - rs3 * 0.65, cy3 + gap3 * 0.2, rs3, rs3 * 0.4);
      var ms3 = Math.min(u * 0.065, 46);
      place(menu, vw - ms3 * 0.75, ms3 * 0.75, ms3, ms3 * 0.5);
    }
    root.setAttribute('data-layout', mode);
  }
  function refresh() {
    var show = (isTouch || forced) && !gamepadConnected();
    root.style.display = show ? 'block' : 'none';
    var changed = T.active !== show;
    T.active = show;
    if (changed) lastKey = '';
    layout();
  }
  window.addEventListener('resize', function () { setTimeout(layout, 50); });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });
  window.addEventListener('load', function () { setTimeout(layout, 100); });
  refresh();
  window.addEventListener('gamepadconnected', refresh);
  window.addEventListener('gamepaddisconnected', refresh);
  setInterval(refresh, 1000);

  // fullscreen + landscape lock on tap
  var asked = false;
  function goFull() {
    var el = document.documentElement;
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    var p = Promise.resolve();
    try { if (req && !document.fullscreenElement) p = Promise.resolve(req.call(el)); } catch (e) {}
    p.catch(function () {}).then(function () {
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {}); } catch (e) {}
    });
    prompt.style.display = 'none';
  }
  prompt.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (e.target.classList.contains('fsSkip')) { prompt.style.display = 'none'; return; }
    goFull();
  });
  if (isTouch || forced) prompt.style.display = 'flex';
  // leaving fullscreen then tapping again can re-offer; keep simple.

  // buttons
  var btnTouch = {}; // touch id -> button
  function setBtn(el, on) {
    var b = el.getAttribute('data-b');
    T[b] = on;
    el.classList.toggle('on', on);
  }
  var buttons = root.querySelectorAll('.tb');
  function btnAt(x, y) {
    for (var i = 0; i < buttons.length; i++) {
      var r = buttons[i].getBoundingClientRect();
      var pad = 8;
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return buttons[i];
    }
    return null;
  }

  // stick
  var stick = document.getElementById('stick');
  var knob = document.getElementById('knob');
  var stickId = null;
  function stickUpdate(x, y) {
    var r = stick.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var dx = x - cx, dy = y - cy;
    var max = r.width / 2;
    var len = Math.sqrt(dx * dx + dy * dy);
    var kx = dx, ky = dy;
    if (len > max * 0.8) { kx = dx / len * max * 0.8; ky = dy / len * max * 0.8; }
    knob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
    var dead = max * 0.25;
    T.left = dx < -dead; T.right = dx > dead;
    T.up = dy < -dead && Math.abs(dy) > Math.abs(dx) * 0.6;
    T.down = dy > dead && Math.abs(dy) > Math.abs(dx) * 0.6;
  }
  function stickReset() {
    stickId = null;
    knob.style.transform = 'translate(0,0)';
    T.left = T.right = T.up = T.down = false;
  }
  function inStickZone(x, y) {
    return x < window.innerWidth * 0.42 && y > window.innerHeight * 0.3;
  }

  function onStart(e) {
    if (root.style.display === 'none') return;
    var list = e.changedTouches || [e];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var id = t.identifier === undefined ? 'mouse' : t.identifier;
      var b = btnAt(t.clientX, t.clientY);
      if (b) { btnTouch[id] = b; setBtn(b, true); if (e.cancelable) e.preventDefault(); }
      else if (stickId === null && inStickZone(t.clientX, t.clientY)) { stickId = id; stickUpdate(t.clientX, t.clientY); if (e.cancelable) e.preventDefault(); }
    }
  }
  function onMove(e) {
    var list = e.changedTouches || [e];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var id = t.identifier === undefined ? 'mouse' : t.identifier;
      if (id === stickId) { stickUpdate(t.clientX, t.clientY); if (e.cancelable) e.preventDefault(); }
      else if (btnTouch[id]) {
        // slide off a button releases it; slide onto another switches
        var b = btnAt(t.clientX, t.clientY);
        if (b !== btnTouch[id]) { setBtn(btnTouch[id], false); if (b) { btnTouch[id] = b; setBtn(b, true); } else delete btnTouch[id]; }
      }
    }
  }
  function onEnd(e) {
    var list = e.changedTouches || [e];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var id = t.identifier === undefined ? 'mouse' : t.identifier;
      if (id === stickId) stickReset();
      if (btnTouch[id]) { setBtn(btnTouch[id], false); delete btnTouch[id]; }
    }
  }
  root.addEventListener('touchstart', onStart, { passive: false });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onEnd, { passive: false });
  window.addEventListener('touchcancel', onEnd, { passive: false });
  root.addEventListener('mousedown', onStart);
  window.addEventListener('mousemove', function (e) { if (stickId !== null || Object.keys(btnTouch).length) onMove(e); });
  window.addEventListener('mouseup', onEnd);
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { if (T.active) e.preventDefault(); });
})();
