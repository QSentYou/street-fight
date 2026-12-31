// Sprite loader/picker for Street Fight.
// Order: game/sprites/v3/<char>/<anim>/ (manifest) -> existing sheet game/sprites/<char>/frames -> null (code-drawn body).
(function () {
  'use strict';
  var C = window.SFCombat;
  var CHARS = ['executive', 'bruiser'];
  var S = window.SFSprites = { chars: {}, images: {}, v3Loaded: {} };

  function loadImage(src) {
    if (S.images[src]) return S.images[src];
    var rec = { img: new Image(), ok: false, done: false };
    rec.img.onload = function () { rec.ok = true; rec.done = true; };
    rec.img.onerror = function () { rec.done = true; };
    rec.img.src = src;
    S.images[src] = rec;
    return rec;
  }
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }


  var combined = getJSON('sprites/v3/manifest.json');

  CHARS.forEach(function (ch) {
    var entry = S.chars[ch] = { base: {}, v3: {} };
    getJSON('sprites/' + ch + '/sheet.json').then(function (j) {
      if (!j || !j.animations) return;
      Object.keys(j.animations).forEach(function (a) {
        var an = j.animations[a];
        entry.base[a] = { frames: an.frames.map(function (f) { return 'sprites/' + ch + '/' + f.file; }), fps: an.fps || 8, loop: !!an.loop };
      });
      Object.keys(entry.base).forEach(function (a) { entry.base[a].frames.forEach(loadImage); });
    });
    combined.then(function (j) {
      if (!j) return; // no manifest yet: use the existing sheets
      var norm = C.normalizeV3Manifest(j, ch);
      Object.keys(norm).forEach(function (a) {
        var n = norm[a];
        entry.v3[a] = { name: a, frames: n.frames.map(function (p) { return 'sprites/v3/' + ch + '/' + p; }), fps: n.fps, loop: n.loop, offsets: n.offsets, pair: n.pair };
        entry.v3[a].frames.forEach(loadImage);
      });
      S.v3Loaded[ch] = true;
    });
  });

  function usable(anim) {
    return anim && anim.frames.length && anim.frames.every(function (p) { var r = S.images[p]; return r && r.ok; });
  }

  // Returns { img, flip?, anim, frame, source } or null.
  S.pick = function (ch, want, t) {
    var e = S.chars[ch];
    if (!e) return null;
    var chain = C.fallbackChain(want);
    var chosen = null, src = null, name = null;
    for (var i = 0; i < chain.length && !chosen; i++) {
      if (usable(e.v3[chain[i]])) { chosen = e.v3[chain[i]]; src = 'v3'; name = chain[i]; }
    }
    for (var k = 0; k < chain.length && !chosen; k++) {
      if (usable(e.base[chain[k]])) { chosen = e.base[chain[k]]; src = 'base'; name = chain[k]; }
    }
    if (!chosen) return null;
    var n = chosen.frames.length;
    var idx = Math.floor(Math.max(0, t) * chosen.fps);
    if (chosen.loop || src === 'base' && (want === 'idle' || want === 'walk' || want === 'limp_walk' || want === 'dazed_idle')) idx = idx % n;
    else idx = Math.min(n - 1, idx);
    // get_up fallback uses knockdown frames in reverse
    if (want === 'get_up' && src === 'base') idx = n - 1 - idx;
    var rec = S.images[chosen.frames[idx]];
    if (arguments.length > 3 && arguments[3] !== null && arguments[3] !== undefined && src === 'v3') {
      idx = Math.max(0, Math.min(n - 1, arguments[3]));
      rec = S.images[chosen.frames[idx]];
    }
    return { img: rec.img, anim: chosen, name: name, frame: idx, source: src };
  };

  // Which animation a fighter wants right now.
  S.want = function (f) {
    if (f.pairAnim) return f.pairAnim;
    if (f.state === 'ko') return 'knockdown';
    if (f.getUp > 0) return 'get_up';
    if (f.down > 0 || f.state === 'down') return 'knockdown';
    if (f.parriedT > 0) return 'parried_stagger';
    if (f.parryPose > 0) return 'parry';
    if ((f.state === 'hit' || f.stun > 0) && !f.attack && f.stun > 0 && f.reactAnim && f.reactT > 0) return f.reactAnim;
    if (f.state === 'hit' && f.reactAnim) return f.reactAnim;
    if (f.guardBrokenT > 0) return 'parried_stagger';
    if (f.windLockT > 0) return 'hit_body_heavy';
    if (f.blocking || f.state === 'block') return (f.crouch || f.blockLow) ? 'block_low' : 'block_high';
    if (f.attack) {
      var a = f.attack;
      if (a.grapple) return a.grapple === 'tackle' ? 'tackle_shoot' : 'hip_toss';
      var id = a.moveId;
      if (a.kind === 'kick') return (a.button === 'X') ? 'kick_l' : 'kick_r';
      if (id === 'jab' || id === 'bodyBlow') return 'jab';
      if (id === 'hook' || id === 'haymaker' || id === 'wild_swing') return 'wild_swing';
      return 'cross';
    }
    if (f.crouch || f.state === 'crouch') return 'crouch';
    var limp = window.SFLogic.moveSpeedMultiplier(f) < 0.85;
    if (f.state === 'walk') return limp ? 'limp_walk' : 'walk';
    if (f.status && f.status.daze > 0) return 'dazed_idle';
    return 'idle';
  };
})();
