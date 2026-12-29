/* On-screen touch controls for landscape phones. Feeds window.TOUCH, read by PadReader for player 1. */
(function () {
  'use strict';
  var T = window.TOUCH = { left: false, right: false, up: false, down: false, S: false, T: false, X: false, O: false, l2: false, r1: false, start: false, active: false };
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
    '<div class="tb tb-r1" data-b="r1">R1</div>' +
    '<div class="tb tb-menu" data-b="start">&#9776;</div>';
  document.body.appendChild(root);

  var prompt = document.createElement('div');
  prompt.id = 'fsPrompt';
  prompt.innerHTML = '<div class="fsBox"><div class="fsTitle">Play in landscape</div><div class="fsText">Tap to go fullscreen and lock landscape.</div><div class="fsBtn">Tap to start</div><div class="fsSkip">Not now</div></div>';
  document.body.appendChild(prompt);

  function refresh() {
    var show = (isTouch || forced) && !gamepadConnected();
    root.style.display = show ? 'block' : 'none';
    T.active = show;
  }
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
