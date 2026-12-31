// Sound: layered WebAudio synthesis for now. Real recorded SFX can drop in later:
// call SFX.loadSample('hit_body', 'sfx/hit_body.wav') and play() uses the sample instead.
(function (root) {
  'use strict';
  var ctx = null, master = null, noiseBuf = null;
  var samples = {};
  var enabled = true;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    var len = ctx.sampleRate * 1.0;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function noise(t, dur, type, freq, q, gain, attack) {
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function tone(t, dur, type, f0, f1, gain) {
    var o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  var synth = {
    // punchy body thud: low thump + mid slap + cloth rustle
    hit_body: function (t, s) {
      tone(t, 0.16, 'sine', 150, 48, 0.9 * s);
      noise(t, 0.07, 'lowpass', 900, 0.8, 0.7 * s);
      noise(t, 0.04, 'bandpass', 2200, 1.2, 0.25 * s);
    },
    // face: sharper crack on top of a thud
    hit_face: function (t, s) {
      tone(t, 0.12, 'sine', 190, 60, 0.7 * s);
      noise(t, 0.035, 'highpass', 1800, 0.7, 0.8 * s);
      noise(t, 0.09, 'bandpass', 700, 1.0, 0.5 * s);
    },
    hit_leg: function (t, s) {
      tone(t, 0.14, 'sine', 120, 42, 0.85 * s);
      noise(t, 0.08, 'lowpass', 600, 0.8, 0.6 * s);
    },
    heavy: function (t, s) {
      tone(t, 0.26, 'sine', 110, 34, 1.0 * s);
      noise(t, 0.12, 'lowpass', 700, 0.7, 0.8 * s);
      noise(t, 0.05, 'highpass', 1500, 0.7, 0.4 * s);
    },
    block: function (t, s) {
      noise(t, 0.06, 'bandpass', 1400, 2.0, 0.55 * s);
      tone(t, 0.07, 'triangle', 320, 180, 0.35 * s);
    },
    whiff: function (t, s) {
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5;
      f.frequency.setValueAtTime(500, t);
      f.frequency.exponentialRampToValueAtTime(1800, t + 0.08);
      f.frequency.exponentialRampToValueAtTime(400, t + 0.18);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35 * s, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + 0.2);
    },
    grunt: function (t, s) {
      // short voiced grunt: saw through two formant bandpasses, falling pitch
      var o = ctx.createOscillator(); o.type = 'sawtooth';
      var base = 105 + Math.random() * 40;
      o.frequency.setValueAtTime(base * 1.25, t);
      o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.2);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.28 * s, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      [520, 1150].forEach(function (fq) {
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 4;
        o.connect(bp); bp.connect(g);
      });
      g.connect(master);
      o.start(t); o.stop(t + 0.25);
      noise(t, 0.12, 'bandpass', 900, 1.0, 0.12 * s, 0.02);
    },
    ko: function (t, s) {
      synth.heavy(t, s);
      tone(t + 0.05, 0.5, 'sine', 80, 30, 0.6);
    },
    step: function (t, s) { noise(t, 0.05, 'lowpass', 400, 0.7, 0.15 * s); }
  };

  function play(name, opts) {
    if (!enabled) return;
    opts = opts || {};
    if (!ensure()) return;
    var s = Math.max(0.2, Math.min(1.4, opts.strength == null ? 1 : opts.strength));
    var t = ctx.currentTime + 0.001;
    if (samples[name]) {
      var src = ctx.createBufferSource(); src.buffer = samples[name];
      var g = ctx.createGain(); g.gain.value = Math.min(1, s);
      src.connect(g); g.connect(master); src.start(t);
      return;
    }
    if (synth[name]) synth[name](t, s);
  }

  function loadSample(name, url) {
    if (!ensure()) return Promise.reject(new Error('no audio'));
    return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return ctx.decodeAudioData(b); }).then(function (buf) { samples[name] = buf; return true; });
  }

  // unlock on first user gesture
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    root.addEventListener(ev, function () { ensure(); }, { passive: true });
  });

  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    root.addEventListener(ev, function once() {
      root.removeEventListener(ev, once);
      if (!samples.crowd_ooh) loadSample('crowd_ooh', 'audio/crowd_ooh.mp3').catch(function () {});
    });
  });
  root.SFX = { play: play, loadSample: loadSample, setEnabled: function (v) { enabled = !!v; }, names: function () { return Object.keys(synth); }, _ctx: function () { return ctx; } };
})(typeof window !== 'undefined' ? window : globalThis);
