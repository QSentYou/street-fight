/* Street Fight - first playable core. Phaser 3, landscape 1280x720. */
(function () {
  'use strict';
  var L = window.SFLogic;
  var ST = window.SFStyles;
  var C = window.SFCombat;
  var W = 1280, H = 720, GROUND = 612;
  var FONT = 'Arial, Helvetica, sans-serif';
  // Text weight is set below for a cleaner HUD.
  // Items 5 (weapons, bleeding, quick rag) and 6 (gun last stand, crowd fatality) are ON HOLD.
  var FEATURES = { weapons: false, gun: false };

  // ---------------- Input ----------------
  // Actions: left right up down, S T X O, l2 r1 r2 l1, start, special, pickup, gun
  var KEYMAPS = [
    { left: 'A', right: 'D', up: 'W', down: 'S', S: 'U', T: 'I', X: 'J', O: 'K', l2: 'SHIFT', r1: 'E', r2: 'Q', l1: 'F', start: 'ENTER', gun: 'G' },
    { left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', S: 'NUMPAD_ONE', T: 'NUMPAD_TWO', X: 'NUMPAD_FOUR', O: 'NUMPAD_FIVE', l2: 'NUMPAD_ZERO', r1: 'NUMPAD_THREE', r2: 'NUMPAD_SIX', l1: 'NUMPAD_SEVEN', start: 'NUMPAD_ENTER', gun: 'NUMPAD_NINE' }
  ];
  var PAD_BTN = { S: 2, T: 3, X: 0, O: 1, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, gun: 8 };
  var FACE = ['S', 'T', 'X', 'O'];

  function PadReader(scene) {
    this.scene = scene;
    this.keys = KEYMAPS.map(function (m) {
      var o = {};
      Object.keys(m).forEach(function (a) { o[a] = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes[m[a]], true, false); });
      return o;
    });
    this.prev = [{}, {}];
    this.padIndexFor = [null, null];
  }
  PadReader.prototype.pads = function () {
    var gp = navigator.getGamepads ? navigator.getGamepads() : [];
    var out = [];
    for (var i = 0; i < gp.length; i++) if (gp[i] && gp[i].connected) out.push(gp[i]);
    return out;
  };
  PadReader.prototype.padCount = function () { return this.pads().length; };
  // player 0 uses first pad, player 1 uses second pad if present
  PadReader.prototype.read = function (player) {
    var pads = this.pads();
    var pad = pads[player] || null;
    var k = this.keys[player];
    var s = {};
    var down = function (key) { return !!(key && key.isDown); };
    var pb = function (i) { return !!(pad && pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.4)); };
    var ax = function (i) { return pad && pad.axes.length > i ? pad.axes[i] : 0; };
    var lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
    s.left = down(k.left) || lx < -0.4 || pb(14);
    s.right = down(k.right) || lx > 0.4 || pb(15);
    s.up = down(k.up) || ly < -0.5 || pb(12);
    s.down = down(k.down) || ly > 0.5 || pb(13);
    ['S', 'T', 'X', 'O', 'l1', 'r1', 'r2', 'l2', 'start', 'gun'].forEach(function (a) {
      s[a] = down(k[a]) || pb(PAD_BTN[a]);
    });
    // L2 target: right stick up/down, or keyboard W/S while holding L2 (Shift)
    var tgt = 0;
    if (ry < -0.5) tgt = -1; else if (ry > 0.5) tgt = 1;
    if (s.l2 && !pad) { if (down(k.up)) tgt = -1; else if (down(k.down)) tgt = 1; }
    if (s.l2 && pad && tgt === 0) { if (pb(12)) tgt = -1; else if (pb(13)) tgt = 1; }
    s.target = tgt; // -1 high, 0 mid, 1 low
    // on-screen touch controls drive player 1
    var TT = window.TOUCH;
    if (player === 0 && TT && TT.active) {
      ['left', 'right', 'up', 'down', 'S', 'T', 'X', 'O', 'l2', 'r1', 'start'].forEach(function (k2) { if (TT[k2]) s[k2] = true; });
      if (s.l2 && TT.active) { if (TT.up) s.target = -1; else if (TT.down) s.target = 1; }
    }
    if (player === 0 && TT && TT.active && TT.l1) s.l1 = true;
    s.padName = pad ? pad.id : null;
    var p = this.prev[player];
    s.pressed = {};
    var self = this;
    Object.keys(s).forEach(function (a) { if (typeof s[a] === 'boolean') s.pressed[a] = s[a] && !p[a]; });
    this.prev[player] = s;
    // face buttons newly pressed this frame
    s.facePressed = FACE.filter(function (b) { return s.pressed[b]; });
    s.faceDown = FACE.filter(function (b) { return s[b]; });
    return s;
  };

  // ---------------- Fighter ----------------
  var LOOKS = {
    executive: { name: 'The Executive', skin: 0xd9a27a, top: 0x1d2f5e, sleeve: 0x1d2f5e, pants: 0x1a2a52, shoe: 0x0b0b0d, hair: 0x1a1410, shirt: 0xf4f4f4, tie: 0x1b2a55, bulk: 1.0, belt: 0x2a2118 },
    bruiser: { name: 'The Bruiser', skin: 0xc98a62, top: 0xc98a62, sleeve: 0xc98a62, pants: 0x1c1c1e, shoe: 0xc98a62, hair: 0x15100c, bulk: 1.38, beard: true, chain: 0xd4af37, bareChest: true, bareArms: true, bareLegs: true, angry: true, shortsTrim: 0xd8d8d8 },
    jarhead: { name: 'The Jarhead', skin: 0xd2a07a, top: 0x4f5a32, sleeve: 0x4f5a32, pants: 0x5b5a3a, shoe: 0xb08a55, hair: 0x2a2118, bulk: 1.2, buzz: true, camo: true, boots: true, belt: 0x8a7448, angry: true },
    cornerKid: { name: 'Corner Kid', skin: 0x7a4e34, top: 0x7a4e34, sleeve: 0x7a4e34, pants: 0x8e929a, shoe: 0xf2f2f2, shoeAccent: 0x2a5bd7, sole: 0xf7f7f7, hair: 0x120e0b, bulk: 1.0, locs: true, bareChest: true, bareArms: true, belt: 0x151515 }
  };
  // Fred 12/30: focus on two characters only.
  var ROSTER = ['executive', 'bruiser'];

  function Fighter(scene, id, look, x, facing, human) {
    this.scene = scene;
    this.id = id;
    this.look = LOOKS[look];
    this.lookKey = look;
    this.x = x; this.y = GROUND;
    this.vx = 0; this.vy = 0;
    this.facing = facing;
    this.human = human;
    this.maxHealth = 100;
    this.health = 100;
    this.limbs = L.makeLimbs();
    this.state = 'idle'; // idle walk crouch attack hit block jump down ko win
    this.stateT = 0;
    this.attack = null;
    this.weapon = null; // 'knife' | 'katana'
    this.bleed = 0;
    this.rag = null; // { seq, idx }
    this.stun = 0;
    this.blocking = false;
    this.height = 'mid';
    this.crouch = false;
    this.wins = 0;
    this.gunUsed = false;
    this.specialBuf = [];
    this.specialT = 0;
    this.flash = 0;
    this.severedParts = [];
    this.style = ST.getStyle(ST.FIGHTER_STYLE[look]);
    this.maxHealth = this.style.health; this.health = this.maxHealth;
    this.buffer = []; this.combo = 0; this.comboT = 0;
    this.react = null; this.reactT = 0; this.sway = 0; this.down = 0;
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(10);
    this.guard = C.makeGuard(look);
    this.status = C.makeStatus();
    this.parry = null; this.parryPose = 0; this.parriedT = 0; this.parryRecoverT = 0;
    this.guardBrokenT = 0; this.windLockT = 0; this.getUp = 0; this.downed = false;
    this.pairAnim = null; this.reactAnim = null; this.grappleCd = 0; this.punishable = false;
    this.sprite = scene.add.image(0, 0, '__DEFAULT').setVisible(false).setDepth(10);
    this.animT = 0; this.animKey = '';
  }

  Fighter.prototype.stage = function (limb) { return L.limbStage(this.limbs[limb]); };

  // ---------------- Scene ----------------
  class FightScene extends Phaser.Scene { constructor() { super('fight'); } }

  FightScene.prototype.create = function () {
    var self = this;
    this.input2 = new PadReader(this);
    this.bg = this.add.graphics().setDepth(0);
    this.fx = this.add.graphics().setDepth(20);
    this.hud = this.add.graphics().setDepth(30);
    this.texts = {};
    this.mode = 'title'; // title fight queue rag gun over settings
    this.hotseat = false;
    this.round = 1;
    this.drawBackground();
    this.makeTexts();
    this.resetMatch();
    this.buildSettings();
    this.showBanner('STREET FIGHT', 'Press Enter or Cross to start   |   Options / Esc: settings');
    this.particles = [];
    if (window.SFStages) {
      var qs = new URLSearchParams(window.location.search);
      SFStages.mount(this, qs.get('stage') || 'chicago');
    }
  };

  FightScene.prototype.makeTexts = function () {
    var mk = function (x, y, size, color, origin) {
      var t = this.add.text(x, y, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size + 'px', color: color, stroke: '#000000', strokeThickness: 3 }).setDepth(40);
      if (origin) t.setOrigin(origin[0], origin[1]);
      return t;
    }.bind(this);
    this.t = {
      p1name: mk(40, 62, 18, '#dfe9ff'),
      p2name: mk(W - 40, 62, 18, '#dfe9ff', [1, 0]),
      timer: mk(W / 2, 30, 40, '#f4f7ff', [0.5, 0]),
      round: mk(W / 2, 80, 16, '#9fb4d8', [0.5, 0]),
      banner: mk(W / 2, 250, 64, '#ffffff', [0.5, 0.5]),
      sub: mk(W / 2, 320, 22, '#c9d6ee', [0.5, 0.5]),
      msg: mk(W / 2, 560, 22, '#ffe08a', [0.5, 0.5]),
      hint: mk(W / 2, 690, 15, '#8fa3c4', [0.5, 0.5]),
      qTitle: mk(W / 2, 150, 26, '#ffd166', [0.5, 0.5]),
      qInfo: mk(W / 2, 300, 20, '#ffffff', [0.5, 0.5]),
      rag: mk(W / 2, 470, 22, '#ff6b6b', [0.5, 0.5]),
      p1w: mk(40, 90, 14, '#c9d6ee'),
      p2w: mk(W - 40, 90, 14, '#c9d6ee', [1, 0])
    };
    this.t.banner.setStroke('#000', 8);
  };

  FightScene.prototype.drawBackground = function () {
    var g = this.bg;
    g.clear();
    // night sky
    g.fillGradientStyle(0x070b16, 0x070b16, 0x1a1f33, 0x1a1f33, 1);
    g.fillRect(0, 0, W, H);
    // skyline
    var seed = 7;
    var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    var x = 0;
    while (x < W) {
      var bw = 50 + rnd() * 90, bh = 120 + rnd() * 220;
      g.fillStyle(0x0e1424, 1);
      g.fillRect(x, 470 - bh, bw, bh);
      g.fillStyle(0xf2c66d, 0.55);
      for (var wy = 470 - bh + 14; wy < 450; wy += 26) {
        for (var wx = x + 8; wx < x + bw - 10; wx += 20) if (rnd() > 0.55) g.fillRect(wx, wy, 8, 10);
      }
      x += bw + 6;
    }
    // back wall / alley
    g.fillStyle(0x151a27, 1);
    g.fillRect(0, 400, W, 150);
    g.lineStyle(1, 0x20283a, 1);
    for (var by = 404; by < 550; by += 18) g.lineBetween(0, by, W, by);
    // neon sign
    g.lineStyle(4, 0xff3b6b, 0.9); g.strokeRoundedRect(90, 420, 200, 54, 8);
    g.lineStyle(4, 0x38bdf8, 0.9); g.strokeRoundedRect(990, 420, 200, 54, 8);
    // crowd silhouettes
    for (var cx = 10; cx < W; cx += 46) {
      var ch = 60 + ((cx * 13) % 30);
      g.fillStyle(0x05070c, 1);
      g.fillCircle(cx + 18, 548 - ch + 14, 15);
      g.fillRoundedRect(cx, 548 - ch + 30, 36, ch - 20, 10);
    }
    // ground
    g.fillGradientStyle(0x23262e, 0x23262e, 0x0c0d11, 0x0c0d11, 1);
    g.fillRect(0, 548, W, H - 548);
    g.lineStyle(2, 0x3a4050, 1); g.lineBetween(0, 548, W, 548);
    g.lineStyle(1, 0x2c313c, 0.8);
    for (var gx = -200; gx < W + 200; gx += 80) g.lineBetween(W / 2 + (gx - W / 2) * 1.6, H, gx, 548);
  };

  FightScene.prototype.resetMatch = function () {
    if (this.p1) { this.p1.gfx.destroy(); this.p2.gfx.destroy(); if (this.p1.sprite) this.p1.sprite.destroy(); if (this.p2.sprite) this.p2.sprite.destroy(); }
    this.p1 = new Fighter(this, 0, 'executive', 400, 1, true);
    this.p2 = new Fighter(this, 1, 'bruiser', 880, -1, this.hotseat);
    this.fighters = [this.p1, this.p2];
    this.timer = 99;
    this.timerAcc = 0;
    this.weapons = FEATURES.weapons ? [
      { type: 'knife', x: 560, y: GROUND - 6, taken: false },
      { type: 'katana', x: 740, y: GROUND - 6, taken: false }
    ] : [];
    this.bq = null;
    this.grapple = null;
    this.gun = null;
    if (this.stage) this.stage.reset();
    this.roundOver = false;
    this.roundOverT = 0;
    this.intro = 1.6;
    this.crowd = null;
    this.exhaustT = 0;
    this.msgT = 0;
    this.aiT = 0;
  };

  FightScene.prototype.say = function (s, t) { this.t.msg.setText(s); this.msgT = t || 1.6; };

  FightScene.prototype.showBanner = function (a, b) {
    this.t.banner.setText(a); this.t.sub.setText(b || '');
  };

  // ---------------- Settings ----------------
  FightScene.prototype.buildSettings = function () {
    var c = this.add.container(0, 0).setDepth(100).setVisible(false);
    var g = this.add.graphics();
    g.fillStyle(0x000000, 0.6); g.fillRect(0, 0, W, H);
    g.fillStyle(0x10151f, 0.98); g.fillRoundedRect(300, 120, 680, 470, 18);
    g.lineStyle(2, 0x2f4a6e, 1); g.strokeRoundedRect(300, 120, 680, 470, 18);
    c.add(g);
    var title = this.add.text(340, 150, 'Settings', { fontFamily: FONT, fontSize: '34px', color: '#e8f0ff' });
    c.add(title);
    var body = [
      'Move: left stick or D-pad.   Jump: up.   Crouch: down.',
      'Square: left punch    Triangle: right punch',
      'X: left kick    Circle: right kick',
      'Hold L2 + right stick up / middle / down: aim high, mid, low',
      'Back: high block    Back + down: low block    R1: parry',
      'L1: tackle    L1 + direction: hip toss    Down: sprawl',
      'R2: Battle Queue.   Tap punches or kicks to get up faster.',
      '',
      'Keyboard P1: WASD, U I J K attack, F tackle, E parry, Q Battle Queue',
      'Keyboard P2: arrows, numpad 1 2 4 5, 7 tackle, 3 parry, 6 Battle Queue'
    ].join('\n');
    c.add(this.add.text(340, 205, body, { fontFamily: 'Arial, sans-serif', fontSize: '17px', color: '#c9d6ee', lineSpacing: 5 }));
    c.add(this.add.text(340, 520, 'About\n© 2026 FRED. All Rights Reserved.\nAnon. Patriot. Miles Christi.', { fontFamily: 'Arial, sans-serif', fontSize: '14px', color: '#6f7f9c', lineSpacing: 3 }));
    // plain red X, top right of the panel
    var x = this.add.text(950, 134, '✕', { fontFamily: 'Arial, sans-serif', fontSize: '30px', color: '#ff2a2a' }).setOrigin(0.5, 0.5).setInteractive({ useHandCursor: true });
    var self = this;
    x.on('pointerdown', function () { self.toggleSettings(false); });
    c.add(x);
    this.settings = c;
    this.settingsOpen = false;
  };
  FightScene.prototype.toggleSettings = function (open) {
    this.settingsOpen = open === undefined ? !this.settingsOpen : open;
    this.settings.setVisible(this.settingsOpen);
  };

  // ---------------- Update ----------------
  FightScene.prototype.update = function (time, deltaMs) {
    var dt = Math.min(0.05, deltaMs / 1000);
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      // still read inputs so presses during hit-stop are buffered, not lost
      var b1 = this.input2.read(0), b2 = this.input2.read(1);
      [[this.p1, b1], [this.p2, this.p2.human ? b2 : null]].forEach(function (pair) {
        var mf = pair[0], mi = pair[1];
        if (mi && (mf.down > 0 || mf.getUp > 0)) mf.pendingMash = (mf.pendingMash || 0) + C.mashCount(mi);
      });
      this.bufferPress(this.p1, b1);
      if (this.p2.human) this.bufferPress(this.p2, b2);
      this.drawAll(0);
      return;
    }
    var in1 = this.input2.read(0);
    var in2 = this.input2.read(1);
    var pads = this.input2.padCount();
    if (pads >= 2 && !this.hotseat) { this.hotseat = true; this.p2.human = true; this.say('Second controller found: 2 player mode', 2); }

    var kb = this.input.keyboard;
    if (Phaser.Input.Keyboard.JustDown(kb.addKey('ESC'))) this.toggleSettings();
    if (in1.pressed.start && this.mode !== 'title') this.toggleSettings();

    if (this.settingsOpen) {
      if (in1.pressed.X || in1.pressed.O) this.toggleSettings(false);
      this.drawAll(dt);
      return;
    }

    if (this.mode === 'title') {
      if (in1.pressed.X || in1.pressed.start || in1.facePressed.length) {
        this.mode = 'fight';
        this.showBanner('', '');
      }
      this.drawAll(dt);
      return;
    }

    if (this.mode === 'over') {
      if (in1.pressed.X || in1.pressed.start || in1.facePressed.length) {
        this.round = 1; this.p1.wins = 0; this.p2.wins = 0;
        var w1 = this.p1.wins;
        this.resetMatch();
        this.mode = 'fight';
        this.showBanner('', '');
      }
      this.drawAll(dt);
      return;
    }

    if (this.intro > 0) {
      this.intro -= dt;
      this.showBanner(this.intro > 0.6 ? 'ROUND ' + this.round : 'FIGHT', '');
      if (this.intro <= 0) this.showBanner('', '');
      this.drawAll(dt);
      return;
    }

    if (this.roundOver) {
      this.roundOverT -= dt;
      this.updateFighterPassive(this.p1, dt);
      this.updateFighterPassive(this.p2, dt);
      if (this.crowd) this.updateCrowd(dt);
      if (this.roundOverT <= 0) this.nextRound();
      this.drawAll(dt);
      return;
    }

    // timer
    if (!this.bq && !this.gun) {
      this.timerAcc += dt;
      if (this.timerAcc >= 1) { this.timerAcc -= 1; this.timer--; if (this.timer <= 0) this.endRound(this.timeUpWinner(), 'TIME UP'); }
    }
    if (this.exhaustT > 0) this.exhaustT -= dt;
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.t.msg.setText(''); }

    var inputs = [in1, this.p2.human ? in2 : this.aiInput(dt)];

    if (this.gun) {
      this.updateGun(dt, inputs);
    } else if (this.grapple) {
      this.updateGrapple(dt, inputs);
    } else if (this.bq) {
      this.updateQueue(dt, inputs);
    } else {
      for (var i = 0; i < 2; i++) this.updateFighter(this.fighters[i], this.fighters[1 - i], inputs[i], dt);
      this.separate();
      if (FEATURES.weapons) this.checkPickups(inputs);
    }
    if (FEATURES.weapons) for (var j = 0; j < 2; j++) this.updateBleed(this.fighters[j], inputs[j], dt);
    this.checkKO();
    this.drawAll(dt);
  };

  FightScene.prototype.timeUpWinner = function () {
    if (this.p1.health === this.p2.health) return null;
    return this.p1.health > this.p2.health ? this.p1 : this.p2;
  };

  FightScene.prototype.updateFighterPassive = function (f, dt) {
    f.stateT += dt;
    if (f.state === 'ko' || f.state === 'down') { f.vy += 1800 * dt; f.y += f.vy * dt; if (f.y > GROUND) { f.y = GROUND; f.vy = 0; } }
  };

  // ---------------- Fighter control ----------------
  FightScene.prototype.bufferPress = function (f, inp) {
    if (!inp || !inp.facePressed) return;
    var self = this;
    inp.facePressed.forEach(function (b) { f.buffer.push({ b: b, t: 0, inp: inp }); });
  };

  FightScene.prototype.relDir = function (f, inp) {
    var fwd = f.facing === 1 ? inp.right : inp.left;
    var back = f.facing === 1 ? inp.left : inp.right;
    if (inp.down && fwd) return 'df';
    if (inp.down && back) return 'db';
    if (inp.down) return 'd';
    if (inp.up && fwd) return 'uf';
    if (inp.up) return 'u';
    if (fwd) return 'f';
    if (back) return 'b';
    return '';
  };

  FightScene.prototype.updateFighter = function (f, o, inp, dt) {
    f.stateT += dt;
    var airborne = f.y < GROUND;
    f.buffer.forEach(function (e) { e.t += dt; });
    f.buffer = f.buffer.filter(function (e) { return e.t < 0.22; });
    this.bufferPress(f, inp);
    this.trackMotion(f, inp, dt);
    if (f.comboT > 0) { f.comboT -= dt; if (f.comboT <= 0) f.combo = 0; }
    if (f.reactT > 0) f.reactT -= dt;
    if (f.style.quirks.sway) f.sway += dt;

    if (f.inGrapple) return;
    if (f.down > 0 || f.getUp > 0) {
      var mashes = C.mashCount(inp) + (f.pendingMash || 0);
      f.pendingMash = 0;
      f.buffer = []; // mashing must not turn into an attack on standing up
      C.mashGetUp(f, mashes);
    }
    if (f.down > 0) {
      f.down -= dt;
      f.x += f.vx * dt; f.vx *= 0.92;
      f.state = 'down';
      if (f.down <= 0) { f.state = 'getup'; f.getUp = 0.5; }
      this.clampX(f);
      return;
    }
    if (f.getUp > 0) {
      f.getUp -= dt;
      f.state = 'getup';
      if (f.getUp <= 0) { f.getUp = 0; f.state = 'idle'; f.invuln = 0.3; f.recovery = null; }
      return;
    }
    if (f.inGrapple) return;
    if (f.invuln > 0) f.invuln -= dt;
    ['parryPose', 'parriedT', 'parryRecoverT', 'guardBrokenT'].forEach(function (k) { if (f[k] > 0) f[k] -= dt; });
    if (f.parriedT <= 0) f.punishable = false;
    if (f.grappleCd > 0) f.grappleCd -= dt;
    C.tickStatus(f, dt);
    f.windLockT = f.status.windLock;
    C.regenGuard(f.guard, dt, f.status.winded > 0);
    if (f.parry) { f.parry.t += dt; if (f.parry.t > 0.4) f.parry = null; }

    if (f.stun > 0) {
      f.stun -= dt;
      f.x += f.vx * dt; f.vx *= 0.86;
      if (f.stun <= 0 && f.state === 'hit') f.state = 'idle';
    } else if (f.attack && f.attack.grapple) {
      this.updateGrappleMove(f, o, dt);
    } else if (f.attack) {
      this.updateAttack(f, o, dt);
      // chain cancel: buffered button during cancel window after contact
      var a = f.attack;
      if (a && f.buffer.length && a.contact && a.t >= a.startup + a.active * 0.5 && a.t <= a.startup + a.active + a.recover * 0.8) {
        var nb = f.buffer[0].b;
        var nx = ST.findChain(f.style, a.moveId, nb);
        if (nx && L.canAttackWith(f, nb)) {
          f.buffer.shift();
          this.startAttack(f, nb, a.height, nx, true);
        }
      }
    } else {
      // parry: tap R1 (hold down = low parry)
      if (inp.pressed.r1 && !airborne && f.parryRecoverT <= 0 && f.windLockT <= 0) {
        f.parry = { t: 0, guard: inp.down ? 'low' : 'high' };
        f.parryPose = 0.22;
        f.parryRecoverT = C.GUARD.parryRecover;
        f.blocking = false;
      }
      // battle queue call: R2
      if (inp.pressed.r2 && !airborne && this.exhaustT <= 0 && Math.abs(o.x - f.x) < 260 && !(o.down > 0)) {
        f.buffer = [];
        this.startQueue(f, o);
        return;
      }
      // grapples
      var gi = !airborne && f.grappleCd <= 0 && f.windLockT <= 0 ? C.grappleInput(inp, this.relDir(f, inp)) : null;
      if (gi) {
        f.buffer = [];
        this.startGrapple(f, o, gi);
        this.physics(f, dt); this.clampX(f);
        return;
      }
      if (f.windLockT > 0) { f.buffer = []; f.blocking = false; f.state = 'hit'; this.physics(f, dt); this.clampX(f); return; }
      // buffered attack
      if (f.buffer.length && !airborne) {
        var btns = f.buffer.map(function (bb) { return bb.b; });
        var held = (inp.faceDown || []).slice();
        btns.forEach(function (bb) { if (held.indexOf(bb) < 0) held.push(bb); });
        var sp = this.detectSpecial(f, held);
        if (sp) { f.buffer = []; this.startStyleSpecial(f, sp); this.physics(f, dt); this.clampX(f); return; }
        var e = f.buffer.shift();
        var btn = e.b;
        var src = e.inp || inp;
        if (L.canAttackWith(f, btn)) {
          var height = 'mid';
          if (src.l2) height = src.target < 0 ? 'high' : src.target > 0 ? 'low' : 'mid';
          var dir = this.relDir(f, src);
          var crouch = src.down && !src.l2;
          var mv = ST.resolveMove(f.style, btn, dir, crouch);
          if (src.l2) mv.level = height;
          else if (crouch && mv.level !== 'low') mv.level = mv.level === 'high' ? 'mid' : mv.level;
          if (crouch && !src.l2 && (btn === 'X' || btn === 'O')) mv.level = 'low';
          this.startAttack(f, btn, mv.level, mv, false);
        } else this.say(L.LIMB_NAMES[L.BUTTON_LIMB[btn]] + ' is out of action', 0.8);
      } else {
        var back = f.facing === 1 ? inp.left : inp.right;
        f.blocking = back && !airborne;
        f.crouch = inp.down && !airborne;
        if (f.crouch) f.blockLow = true; else f.blockLow = false;
        var spd = 250 * f.style.speed * L.moveSpeedMultiplier(f) * (f.status.daze > 0 ? 0.8 : 1);
        if (f.blocking || f.crouch) spd = 0;
        var mvx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        if (!airborne) f.vx = mvx * spd;
        if (inp.pressed.up && !inp.l2 && !airborne && !f.crouch) { f.vy = -820; } // holding L2 + up aims high instead of jumping
        if (!airborne) {
          if (f.blocking) f.state = 'block';
          else if (f.crouch) f.state = 'crouch';
          else f.state = mvx !== 0 ? 'walk' : 'idle';
        }
      }
    }
    this.physics(f, dt);
    this.clampX(f);
    if (!f.attack && f.stun <= 0 && !airborne && f.down <= 0) f.facing = o.x >= f.x ? 1 : -1;
  };

  FightScene.prototype.physics = function (f, dt) {
    if (f.y < GROUND || f.vy < 0) {
      f.vy += 2700 * dt;
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      if (f.y >= GROUND) { f.y = GROUND; f.vy = 0; if (f.state === 'jump') f.state = 'idle'; }
      else f.state = 'jump';
    } else if (!f.attack && f.stun <= 0) {
      f.x += f.vx * dt;
    }
  };
  FightScene.prototype.clampX = function (f) { f.x = Math.max(70, Math.min(W - 70, f.x)); };
  FightScene.prototype.separate = function () {
    var a = this.p1, b = this.p2;
    var minD = 90;
    var d = b.x - a.x;
    if (Math.abs(d) < minD && Math.abs(a.y - b.y) < 80) {
      var push = (minD - Math.abs(d)) / 2;
      var s = d >= 0 ? 1 : -1;
      a.x -= push * s; b.x += push * s;
      this.clampX(a); this.clampX(b);
    }
  };


  // Direction history for motion inputs. Tokens relative to facing: d, df, f, b, db, u, n.
  FightScene.prototype.trackMotion = function (f, inp, dt) {
    if (!f.motion) f.motion = [];
    f.motion.forEach(function (m) { m.t += dt; });
    f.motion = f.motion.filter(function (m) { return m.t < 0.7; });
    var d = this.relDir(f, inp) || 'n';
    if (!f.motion.length || f.motion[f.motion.length - 1].d !== d) f.motion.push({ d: d, t: 0 });
  };
  function seqHas(motion, seq) {
    // seq must appear in order (not necessarily consecutive) in motion history
    var i = 0;
    for (var k = 0; k < motion.length && i < seq.length; k++) {
      var d = motion[k].d;
      if (d === seq[i] || (seq[i] === 'df' && false)) i++;
      else if (seq[i] === 'df' && (d === 'd' || d === 'f')) { /* skip */ }
    }
    return i >= seq.length;
  }
  FightScene.prototype.detectSpecial = function (f, buttons) {
    var list = f.style.specials || [];
    if (this.exhaustT > 0) return null;
    for (var i = 0; i < list.length; i++) {
      var sp = list[i];
      if (sp.buttons) {
        if (buttons.indexOf(sp.buttons[0]) >= 0 && buttons.indexOf(sp.buttons[1]) >= 0) return sp;
      }
    }
    if (buttons.length !== 1) return null;
    var btn = buttons[0];
    for (var j = 0; j < list.length; j++) {
      var sp2 = list[j];
      if (sp2.button !== btn || !sp2.motion) continue;
      var seq = sp2.motion === 'qcf' ? ['d', 'df', 'f'] : ['f', 'd', 'df'];
      if (seqHas(f.motion || [], seq)) return sp2;
      // lenient: qcf also accepted as d then f
      if (sp2.motion === 'qcf' && seqHas(f.motion || [], ['d', 'f'])) return sp2;
      if (sp2.motion === 'dp' && seqHas(f.motion || [], ['f', 'd', 'f'])) return sp2;
    }
    return null;
  };
  FightScene.prototype.startStyleSpecial = function (f, sp) {
    var btn = sp.button || sp.buttons[0];
    if (!L.canAttackWith(f, btn)) { this.say(sp.name + ' needs your ' + L.LIMB_NAMES[L.BUTTON_LIMB[btn]].toLowerCase(), 1); return; }
    var m = ST.moveById(sp.move, btn);
    this.startAttack(f, btn, m.level, m, false);
    var a = f.attack;
    a.special = sp;
    a.kind = 'special';
    a.dmg *= sp.dmg || 1.5;
    a.limb *= sp.limb || 1.2;
    if (sp.knock) a.knock *= sp.knock;
    a.reach += 20;
    a.hitsLeft = (sp.hits || 1) - 1;
    f.vx = f.facing * 220;
    f.motion = [];
    this.say(f.look.name + ': ' + sp.name + '!', 1.1);
    if (window.SFX) SFX.play('whiff', { strength: 1.2 });
  };

  FightScene.prototype.startAttack = function (f, button, height, move, chained) {
    var m = move || ST.resolveMove(f.style, button, '', false);
    var sp = L.attackSpeedMultiplier(f, button) * (f.style.quirks.speedBonus || 1);
    var jitter = 1;
    if (f.style.quirks.timingJitter) jitter = 1 + (Math.random() * 2 - 1) * f.style.quirks.timingJitter;
    var power = f.style.power * (m.kind === 'kick' && f.style.quirks.legPower ? f.style.quirks.legPower : 1);
    f.attack = {
      button: button, moveId: m.id, name: m.name, height: height || m.level, level: height || m.level,
      t: 0, hit: false, contact: false, whiffed: false, special: null, chained: !!chained,
      startup: m.startup / sp * jitter, active: m.active, recover: m.recover / sp * jitter,
      dmg: m.dmg * power * L.attackMultiplier(f, button),
      limb: m.limb * L.attackMultiplier(f, button),
      reach: m.reach * f.style.reach,
      hitstun: m.hitstun, knock: m.knock, knockdown: !!m.knockdown, launch: !!m.launch,
      step: m.step || 0,
      blade: false,
      kind: m.kind
    };
    f.state = 'attack';
    f.vx = 0;
    f.blocking = false;
    f.attack.stepped = false;
  };

  FightScene.prototype.updateAttack = function (f, o, dt) {
    var a = f.attack;
    a.t += dt;
    if (a.step && !a.stepped && a.t >= a.startup * 0.5) { a.stepped = true; f.x += f.facing * a.step * 0.35; }
    if (!a.hit && a.t >= a.startup && a.t <= a.startup + a.active) {
      var dist = (o.x - f.x) * f.facing;
      if (dist > -20 && dist < a.reach + 34 && Math.abs(o.y - f.y) < 120 && !(o.down > 0) && !(o.invuln > 0)) {
        // drunken slip
        if (o.style.quirks.dodgeChance && !o.blocking && Math.random() < o.style.quirks.dodgeChance) {
          a.hit = true; o.x += f.facing * 30;
          if (window.SFX) SFX.play('whiff', { strength: 0.8 });
        } else {
          a.hit = true;
          this.applyHit(f, o, a);
        }
      }
    }
    if (!a.hit && !a.whiffed && a.t > a.startup + a.active) {
      a.whiffed = true;
      if (window.SFX) SFX.play('whiff', { strength: a.kind === 'kick' ? 1.1 : 0.8 });
    }
    if (a.special && a.hitsLeft > 0 && a.hit && a.t > a.startup + a.active) { a.hitsLeft--; a.hit = false; a.t = a.startup; a.dmg *= 0.6; }
    if (a.special) f.x += f.facing * 120 * dt;
    if (a.t >= a.startup + a.active + a.recover) { f.attack = null; f.state = 'idle'; f.vx = 0; }
  };


  // ---------------- Grapples: tackle takedown + hip toss ----------------
  FightScene.prototype.startGrapple = function (f, o, kind) {
    f.blocking = false;
    f.vx = 0;
    f.state = 'attack';
    f.attack = { grapple: kind, button: kind === 'tackle' ? 'X' : 'O', moveId: kind, kind: 'grapple', t: 0, hit: false, contact: false,
      startup: kind === 'tackle' ? C.body(f.lookKey).tackleStartup : 0.12, active: 0.1, recover: 0.45, level: 'mid', dmg: 0 };
    f.grappleCd = 0.4;
    if (window.SFX) SFX.play('whiff', { strength: 1 });
  };

  FightScene.prototype.updateGrappleMove = function (f, o, dt) {
    var a = f.attack;
    a.t += dt;
    var speed = a.grapple === 'tackle' ? 620 : 260;
    if (a.t < a.startup + a.active) f.x += f.facing * speed * dt;
    this.clampX(f);
    if (!a.hit && a.t >= a.startup && a.t <= a.startup + a.active) {
      var dist = Math.abs(o.x - f.x);
      var range = a.grapple === 'tackle' ? C.GR.tackleRange : C.GR.clinchRange;
      if (dist <= range) {
        a.hit = true;
        this.beginPair(f, o, a.grapple);
        return;
      }
    }
    if (a.t >= a.startup + a.active + a.recover) { f.attack = null; f.state = 'idle'; }
  };

  FightScene.prototype.beginPair = function (f, o, kind) {
    f.attack = null;
    this.grapple = { kind: kind, att: f, def: o, t: 0, phase: 'window', result: null, struck: false };
    f.inGrapple = true; o.inGrapple = true;
    f.vx = 0; o.vx = 0;
    f.facing = o.x >= f.x ? 1 : -1;
    o.facing = -f.facing;
  };

  FightScene.prototype.endPair = function (G) {
    G.att.inGrapple = false; G.def.inGrapple = false;
    G.att.pairAnim = null; G.def.pairAnim = null;
    [G.att, G.def].forEach(function (q) { q.pairFrame = null; q.pairDepth = null; q.y = GROUND; });
    G.def.facing = G.att.x >= G.def.x ? 1 : -1;
    this.grapple = null;
  };

  FightScene.prototype.updateGrapple = function (dt, inputs) {
    var G = this.grapple, f = G.att, o = G.def;
    var din = inputs[o.id] || {};
    G.t += dt;
    if (G.phase === 'window') {
      // counter window before the grab locks in
      if (din.facePressed && din.facePressed.length) G.struck = true;
      if (din.pressed && din.pressed.l1) G.struck = true;
      var windowLen = G.kind === 'tackle' ? C.GR.tackleCounter : C.GR.tossAttempt;
      f.pairAnim = G.kind === 'tackle' ? 'tackle_shoot' : 'hip_toss';
      f.pairT = 0;
      f.pairFrame = 0;
      if (G.t < windowLen) return;
      var dist = Math.abs(o.x - f.x);
      var res;
      if (G.kind === 'tackle') {
        res = C.resolveTackle(f.lookKey, { char: o.lookKey, dist: dist, sprawl: !!din.down, attack: o.attack || (G.struck ? {} : null), down: o.down > 0, airborne: o.y < GROUND, getUp: o.getUp > 0 });
      } else {
        res = C.resolveHipToss({ char: f.lookKey, limbs: f.limbs }, { char: o.lookKey, dist: dist, struck: G.struck, attack: o.attack, down: o.down > 0, airborne: o.y < GROUND, getUp: o.getUp > 0,
         stun: o.stun, dazed: o.status.daze });
      }
      G.result = res;
      G.phase = 'play';
      G.t = 0;
      G.baseX = f.x;
      o.attack = null;
      if (res.result === 'takedown' || res.result === 'success') {
        // snap defender into place in front of attacker
        var gap = G.kind === 'tackle' ? 70 : 64;
        o.x = f.x + f.facing * gap;
        this.clampX(o);
        o.health = Math.max(0, o.health - res.damage);
        this.say(f.look.name + (G.kind === 'tackle' ? ': TAKEDOWN' : ': HIP TOSS'), 1);
        if (window.SFX) SFX.play('heavy', { strength: 1.2 });
        this.shake(6);
        if (this.stage) this.stage.react(o.x, 'knockdown');
      } else {
        var why = res.result === 'countered' ? 'SPRAWL!' : res.result === 'stuffed' ? 'STUFFED' : res.reason === 'too_heavy' ? 'TOO HEAVY' : res.reason === 'weak_arms' ? 'WEAK ARMS' : 'MISSED';
        this.say(why, 0.9);
      }
      return;
    }
    // play phase: both fighters use the same clock and the attacker's manifest offsets
    var r = G.result.result;
    if (r === 'takedown') { f.pairAnim = 'tackle_shoot'; o.pairAnim = 'tackled_takedown'; }
    else if (r === 'success') { f.pairAnim = 'hip_toss'; o.pairAnim = 'hip_tossed'; }
    else if (G.kind === 'hip_toss') { f.pairAnim = 'hip_toss_fail'; o.pairAnim = 'hip_toss_sprawl'; }
    else if (r === 'countered') { f.pairAnim = 'hip_toss_fail'; o.pairAnim = 'hip_toss_sprawl'; }
    else { f.pairAnim = 'hit_body_light'; o.pairAnim = null; }
    var SP = window.SFSprites;
    var va = SP && SP.chars[f.lookKey] && SP.chars[f.lookKey].v3[f.pairAnim];
    var vd = SP && o.pairAnim && SP.chars[o.lookKey] && SP.chars[o.lookKey].v3[o.pairAnim];
    var pose = va && vd ? C.pairedPose(va, vd, G.t, 0.92) : null;
    var dur = pose ? va.frames.length / va.fps : ((r === 'takedown' || r === 'success') ? 0.9 : 0.6);
    if (pose) {
      var placed = C.placePair(G.baseX === undefined ? f.x : G.baseX, f.facing, pose);
      f.x = placed.ax; o.x = placed.dx;
      o.y = GROUND + pose.dy;
      o.facing = pose.defenderFlipX ? -f.facing : f.facing;
      f.pairFrame = o.pairFrame = null;
      f.pairFrame = pose.index; o.pairFrame = pose.defIndex;
      f.pairDepth = pose.front === 'defender' ? 9 : 10;
      o.pairDepth = pose.front === 'defender' ? 10 : 9;
    } else if (r === 'success') {
      var k = Math.min(1, G.t / 0.6);
      o.x = f.x + f.facing * (64 - 154 * k);
    }
    f.pairT = G.t; o.pairT = G.t;
    this.clampX(o);
    if (G.t < dur) return;
    if (r === 'takedown' || r === 'success') {
      o.down = G.kind === 'tackle' ? C.GR.tackleDown : C.GR.tossDown; o.recovery = null; o.downSeen = true;
      o.state = 'down'; o.vx = 0;
      f.stun = 0.35;
    } else {
      // failed attempt: attacker is open
      f.stun = 0.7; f.state = 'hit'; f.reactAnim = 'parried_stagger'; f.reactT = 0.7;
    }
    f.grappleCd = 0.6;
    this.endPair(G);
  };

  FightScene.prototype.applyHit = function (f, o, a) {
    var level = a.level || 'mid';
    // parry
    if (o.parry && o.stun <= 0 && !o.attack && o.down <= 0 && C.parryCatches(o.parry, o, level, o.status.daze > 0)) {
      a.contact = true;
      o.parry = null; o.parryPose = 0.3; o.state = 'block';
      f.attack = null; f.parriedT = C.GUARD.parryStagger; f.stun = C.GUARD.parryStagger; f.state = 'hit'; f.punishable = true; f.vx = -f.facing * 60;
      this.spark(o.x + f.facing * 30, o.y - (level === 'low' ? 50 : 140), 0xffffff);
      this.hitstop = 0.09;
      this.say('PARRY!', 0.8);
      if (window.SFX) SFX.play('block', { strength: 1.3 });
      return;
    }
    var blocked = o.blocking && o.stun <= 0 && !o.attack && o.down <= 0 && !(o.guardBrokenT > 0) && !(o.parriedT > 0);
    if (blocked) {
      // crouch block stops lows; standing block stops high/mid. Low attacks beat standing block less? keep simple: crouch block needed for low.
      if (level === 'low' && !o.crouch) blocked = false;
      if (level !== 'low' && o.crouch && level === 'high') blocked = true;
    }
    a.contact = true;
    var dmg = a.dmg;
    var limbDmg = a.limb;
    var strength = Math.max(0.4, Math.min(1.4, dmg / 9));
    var moveId = a.special ? 'special:' + a.special.name : a.moveId;
    var zone = C.resolveZone({ kind: a.kind, button: a.button }, level, a.button, o);
    var stren = C.isHeavy({ dmg: a.dmg, special: !!a.special }, o, zone) ? 'heavy' : 'light';
    var row = C.lookupReaction(f.lookKey, moveId, zone, o.lookKey, stren);
    var limb = zone === 'head' ? 'head' : zone === 'body' ? L.targetLimb('mid', a.button) : zone.charAt(zone.length - 1).toLowerCase() + (zone.indexOf('arm') === 0 ? 'Arm' : 'Leg');
    var guardKind = o.crouch ? 'low' : 'high';
    if (blocked && !C.guardStops(guardKind, level)) blocked = false;
    if (blocked) {
      var br = C.blockHit(o.guard, o, a.dmg, level);
      dmg = br.chip;
      if (o.health - dmg < 1) dmg = Math.max(0, o.health - 1);
      limbDmg *= 0.3;
      o.vx = f.facing * (60 + a.knock * 0.35);
      o.stun = stren === 'heavy' ? 0.2 : 0.12;
      o.state = 'block';
      o.react = 'block'; o.reactT = 0.16;
      if (br.broke) {
        o.guardBrokenT = C.GUARD.breakStun; o.stun = C.GUARD.breakStun; o.blocking = false; o.state = 'hit';
        this.say(o.look.name + ': GUARD BREAK', 1.1);
      }
      this.spark(o.x - f.facing * 30, o.y - (level === 'low' ? 50 : 130), 0x9fd0ff);
      if (window.SFX) SFX.play('block', { strength: strength });
      this.hitstop = 0.04;
      this.shake(2 + strength * 2);
      f.combo = 0;
    } else {
      var wasPunish = o.punishable && o.parriedT > 0;
      dmg = row.damage * (wasPunish ? C.GUARD.punishMult : 1);
      o.stun = row.hitstun * (level === 'low' ? 0.9 : 1);
      o.state = 'hit';
      o.flash = 0.07;
      o.vx = f.facing * row.knock;
      o.attack = null;
      o.reactAnim = row.anim;
      o.animKey = '';
      o.react = zone === 'head' ? 'head' : zone.indexOf('leg') === 0 ? 'leg' : 'body';
      o.reactLimb = limb;
      o.reactT = o.stun + 0.05;
      o.hitAnimDur = o.stun;
      o.blocking = false;
      var hinders = C.applyHinder(o, row.hinder, dmg, zone, o.lookKey);
      if (hinders.indexOf('daze') >= 0) this.say(o.look.name + ' is dazed', 1);
      if (hinders.indexOf('winded') >= 0) this.say(o.look.name + ': wind knocked out', 1);
      if (this.stage && (row.hinder === 'knockdown' || a.knockdown || a.launch)) this.stage.react(o.x, 'knockdown');
      else if (this.stage && stren === 'heavy') this.stage.react(o.x, 'heavy');
      if (row.hinder === 'knockdown' || a.knockdown || a.launch) { o.down = 0.9; o.recovery = null; o.downSeen = false; o.stun = 0; o.vy = a.launch ? -380 : 0; if (a.launch) o.y -= 1; o.vx = f.facing * (row.knock + 80); o.reactAnim = 'knockdown'; }
      if (wasPunish) {
        o.punishable = false;
        this.say('PUNISH! Battle Queue', 1);
        var self2 = this;
        setTimeout(function () { if (!self2.bq && !self2.roundOver && o.health > 0 && f.health > 0) self2.startQueue(f, o); }, 350);
      }
      this.spark(o.x - f.facing * 30, o.y - (level === 'low' ? 50 : level === 'high' ? 180 : 125), 0xffd166);
      if (window.SFX) {
        SFX.play(dmg >= 12 ? 'heavy' : limb === 'head' ? 'hit_face' : level === 'low' ? 'hit_leg' : 'hit_body', { strength: strength });
        if (Math.random() < 0.7) setTimeout(function () { SFX.play('grunt', { strength: strength }); }, 40);
      }
      this.hitstop = 0.045 + strength * 0.045;
      this.shake(3 + strength * 6);
      f.combo = (f.comboT > 0 ? f.combo : 0) + 1;
      f.comboT = 1.2;
      if (f.combo >= 2) this.say(f.combo + ' hits', 0.8);
    }
    o.health = Math.max(0, o.health - dmg);
    if (limb !== 'head') {
      var before = o.stage(limb);
      var after = L.damageLimb(o, limb, limbDmg);
      if (after !== before) this.say(o.look.name + ': ' + L.LIMB_NAMES[limb] + ' ' + after, 1.2);
    } else {
      // head shots still wear down the guard arms a little
      L.damageLimb(o, L.targetLimb('high', a.button), limbDmg * 0.3);
    }
  };

  FightScene.prototype.shake = function (amount) {
    this.cameras.main.shake(90 + amount * 8, Math.min(0.012, amount / 900));
  };

  FightScene.prototype.spark = function (x, y, color) {
    this.particles.push({ x: x, y: y, t: 0.25, color: color });
  };

  // ---------------- Weapons ----------------
  FightScene.prototype.checkPickups = function (inputs) {
    for (var i = 0; i < 2; i++) {
      var f = this.fighters[i];
      if (!inputs[i].pressed.l1) continue;
      if (f.weapon) {
        this.weapons.push({ type: f.weapon, x: f.x - f.facing * 50, y: GROUND - 6, taken: false });
        f.weapon = null;
        continue;
      }
      for (var w = 0; w < this.weapons.length; w++) {
        var wp = this.weapons[w];
        if (!wp.taken && Math.abs(wp.x - f.x) < 60) {
          wp.taken = true; f.weapon = wp.type;
          this.say(f.look.name + ' picked up the ' + wp.type, 1.2);
          break;
        }
      }
    }
  };

  // ---------------- Bleeding ----------------
  FightScene.prototype.updateBleed = function (f, inp, dt) {
    if (!f.bleed || !f.rag) return;
    f.health = Math.max(0, f.health - 2.2 * dt);
    var fp = inp.facePressed;
    if (!f.human && this.bq === null) {
      // AI rags after a moment, occasionally
      f.aiRagT = (f.aiRagT || 0) + dt;
      if (f.aiRagT > 0.7) { f.aiRagT = 0; fp = [f.rag.seq[f.rag.idx]]; }
    }
    if (this.bq || this.gun) return;
    for (var i = 0; i < fp.length; i++) {
      if (fp[i] === f.rag.seq[f.rag.idx]) {
        f.rag.idx++;
        if (f.rag.idx >= f.rag.seq.length) { f.bleed = 0; f.rag = null; this.say(f.look.name + ' wrapped the wound', 1.2); break; }
      } else f.rag.idx = 0;
    }
  };

  // ---------------- Battle Queue ----------------
  FightScene.prototype.startQueue = function (att, def) {
    var q = new L.BattleQueue({ baseWindow: 1100 });
    q.start(att.id, def.id, 4);
    this.bq = { q: q, t: 0, phase: att.human ? 'call' : 'intro', pressedLog: [], windowLeft: 0, resultT: 0, lastResult: null, callIdx: 0, callWindow: 1400, called: [] };
    att.attack = null; def.attack = null;
    att.vx = 0; def.vx = 0;
    this.say('', 0);
  };

  FightScene.prototype.queueFighter = function (id) { return this.fighters[id]; };

  FightScene.prototype.updateQueue = function (dt, inputs) {
    var B = this.bq, q = B.q;
    B.t += dt;
    var def = this.queueFighter(q.defender);
    var att = this.queueFighter(q.attacker);
    if (B.phase === 'call') {
      // attacker taps the combo (Square Square Triangle X or any combination)
      var ain = inputs[att.id];
      B.callWindow -= dt * 1000;
      if (ain.facePressed.length) {
        B.called.push(ain.facePressed[0]);
        B.callIdx++;
        B.callWindow = 1400;
      }
      if (B.callIdx >= 4 || (B.callWindow <= 0 && B.called.length > 0)) {
        q.setSequence(B.called.slice());
        B.phase = 'intro'; B.t = 0;
      } else if (B.callWindow <= 0) {
        this.bq = null; this.say('Battle Queue fizzled', 1);
      }
      return;
    }
    if (B.phase === 'intro') {
      // pops up at the last second for the defender
      if (B.t > 0.7) { B.phase = 'input'; B.t = 0; this.beginPrompt(); }
      return;
    }
    if (B.phase === 'result') {
      B.resultT -= dt;
      if (B.resultT <= 0) {
        if (!q.active) {
          if (q.exhausted) { this.exhaustT = 8; this.say('Exhaustion! Back to basic and mid-tier moves', 2.5); }
          this.bq = null;
        } else {
          var na = this.queueFighter(q.attacker);
          B.called = []; B.callIdx = 0; B.callWindow = 1400;
          B.phase = na.human ? 'call' : 'intro'; B.t = 0;
        }
      }
      return;
    }
    // input phase
    var inp = inputs[def.id];
    B.windowLeft -= dt * 1000;
    var done = false;
    var pressed = null;
    if (def.human) {
      if (inp.facePressed.length) {
        // chord: include any face buttons currently held
        pressed = inp.faceDown.slice();
        inp.facePressed.forEach(function (b) { if (pressed.indexOf(b) < 0) pressed.push(b); });
      }
    } else {
      // AI defender reacts with skill
      B.aiT = (B.aiT || 0) + dt;
      var react = 0.32;
      if (B.aiT > react) {
        B.aiT = 0;
        var req = q.seq[q.index];
        if (Math.random() < 0.6) {
          pressed = [req];
          if (def.stage(L.BUTTON_LIMB[req]) === 'broken') pressed = Math.random() < 0.5 ? [req, q.partners[q.index]] : [req];
        } else pressed = [L.BUTTONS[Math.floor(Math.random() * 4)]];
      }
    }
    if (pressed) {
      done = q.answer(def, pressed);
      var last = q.answers[q.answers.length - 1];
      this.spark(def.x, def.y - 130, last.ok ? 0x7cf29a : 0xff4d4d);
      if (!last.ok) this.queueHit(att, def);
      else { def.state = 'block'; def.stateT = 0; }
      B.windowLeft = this.promptWindow();
      B.t = 0;
    } else if (B.windowLeft <= 0) {
      done = q.answer(def, []);
      this.queueHit(att, def);
      B.windowLeft = this.promptWindow();
    }
    if (done) {
      var r = q.finishExchange();
      B.lastResult = r;
      B.phase = 'result';
      B.resultT = 1.6;
      var dname = def.look.name;
      var txt = dname + ' matched ' + r.matched + ' of ' + (r.matched + r.hits);
      if (r.swap) txt += '. Counter with ' + r.returns + ' button' + (r.returns === 1 ? '' : 's') + '!';
      else if (r.exhausted) txt += '.';
      else txt += '. No counter.';
      B.resultText = txt;
    }
  };

  FightScene.prototype.promptWindow = function () {
    var q = this.bq.q;
    var def = this.queueFighter(q.defender);
    var idx = Math.min(q.index, q.seq.length - 1);
    return L.inputWindow(q.baseWindow, def, q.seq[idx]);
  };
  FightScene.prototype.beginPrompt = function () { this.bq.windowLeft = this.promptWindow(); this.bq.aiT = 0; };

  FightScene.prototype.queueHit = function (att, def) {
    var dmg = 5;
    if (att.weapon) dmg += 2;
    def.health = Math.max(0, def.health - dmg);
    var limb = L.LIMBS[Math.floor(Math.random() * 4)];
    L.damageLimb(def, limb, 5);
    if (att.weapon && !def.rag) { def.bleed = 1; def.rag = { seq: L.ragSequence(), idx: 0 }; }
    def.flash = 0.12; def.state = 'hit'; def.stateT = 0;
  };

  // ---------------- Gun last stand ----------------
  FightScene.prototype.startGun = function (shooter, defender) {
    shooter.gunUsed = true;
    var q = new L.BattleQueue({ baseWindow: 1000 });
    q.start(shooter.id, defender.id, 3);
    // defender is winning, so their dodge is slower / easier: longer window
    this.gun = { q: q, shooter: shooter, defender: defender, phase: 'intro', t: 0, windowLeft: 0, resultT: 0 };
    this.say(shooter.look.name + ' pulls a gun!', 1.5);
  };

  FightScene.prototype.updateGun = function (dt, inputs) {
    var G = this.gun, q = G.q;
    G.t += dt;
    if (G.phase === 'intro') { if (G.t > 1.2) { G.phase = 'shooter'; G.t = 0; G.shooterIdx = 0; G.shooterWindow = 1100; G.shotOk = true; } return; }
    if (G.phase === 'shooter') {
      // shooter must enter the shot sequence
      var inp = inputs[G.shooter.id];
      G.shooterWindow -= dt * 1000;
      var p = null;
      if (G.shooter.human) { if (inp.facePressed.length) p = inp.facePressed[0]; }
      else { G.aiT = (G.aiT || 0) + dt; if (G.aiT > 0.4) { G.aiT = 0; p = Math.random() < 0.75 ? q.seq[G.shooterIdx] : 'S'; } }
      if (p) {
        if (p !== q.seq[G.shooterIdx]) G.shotOk = false;
        G.shooterIdx++; G.shooterWindow = 1100;
      } else if (G.shooterWindow <= 0) { G.shotOk = false; G.shooterIdx++; G.shooterWindow = 1100; }
      if (G.shooterIdx >= q.seq.length) {
        if (!G.shotOk) { this.gunMiss(); }
        else { G.phase = 'dodge'; G.t = 0; G.windowLeft = 1700; G.aiT = 0; }
      }
      return;
    }
    if (G.phase === 'dodge') {
      var d = G.defender;
      var di = inputs[d.id];
      G.windowLeft -= dt * 1000;
      var pressed = null;
      if (d.human) { if (di.facePressed.length) pressed = di.faceDown.slice(); }
      else { G.aiT += dt; if (G.aiT > 0.45) { G.aiT = 0; pressed = Math.random() < 0.7 ? [q.seq[q.index]] : ['O']; } }
      var done = false;
      if (pressed) done = q.answer(d, pressed);
      else if (G.windowLeft <= 0) done = q.answer(d, []);
      if (pressed || G.windowLeft <= 0) G.windowLeft = 1700;
      if (done) {
        var r = L.resolveDefense(q.answers);
        if (r.hits === 0) { // fully dodged = miss
          this.gunMiss();
        } else {
          G.defender.health = Math.max(0, G.defender.health - 45);
          G.defender.flash = 0.3; G.defender.state = 'hit';
          this.say('Shot hits! Big damage', 1.6);
          G.phase = 'result'; G.resultT = 1.4;
        }
      }
      return;
    }
    if (G.phase === 'result') {
      G.resultT -= dt;
      if (G.resultT <= 0) this.gun = null;
    }
  };

  FightScene.prototype.gunMiss = function () {
    var G = this.gun;
    this.say('Missed!', 1);
    G.phase = 'result'; G.resultT = 2.6;
    // crowd humiliation fatality
    this.crowd = { t: 0, target: G.shooter, people: [] };
    for (var i = 0; i < 10; i++) this.crowd.people.push({ x: i % 2 ? W + 40 + i * 30 : -40 - i * 30, side: i % 2 ? 1 : -1 });
    G.shooter.health = 0;
    this.endRound(G.defender, 'HUMILIATION');
  };

  FightScene.prototype.updateCrowd = function (dt) {
    var c = this.crowd;
    c.t += dt;
    var tx = c.target.x;
    c.people.forEach(function (p, i) {
      var goal = tx + (p.side * (30 + (i % 5) * 14));
      p.x += (goal - p.x) * Math.min(1, dt * 3);
    });
    c.target.state = 'down';
  };

  // ---------------- Rounds ----------------
  FightScene.prototype.checkKO = function () {
    if (this.roundOver) return;
    if (this.p1.health <= 0 || this.p2.health <= 0) {
      var winner = this.p1.health <= 0 && this.p2.health <= 0 ? null : (this.p1.health <= 0 ? this.p2 : this.p1);
      if (this.crowd) return;
      this.endRound(winner, 'K.O.');
    }
  };

  FightScene.prototype.endRound = function (winner, label) {
    if (this.roundOver) return;
    this.roundOver = true;
    if (this.stage) {
      var loser = winner === this.p1 ? this.p2 : this.p1;
      this.stage.react(loser.x, 'ko');
    }
    if (this.grapple) this.endPair(this.grapple);
    this.roundOverT = this.crowd ? 4 : 3;
    this.bq = null;
    if (!this.crowd) this.gun = null;
    this.roundWinner = winner;
    if (winner) { winner.wins++; winner.state = 'win'; }
    [this.p1, this.p2].forEach(function (f) { if (f !== winner && f.health <= 0) { f.state = 'ko'; } });
    this.showBanner(label, winner ? winner.look.name + ' wins the round' : 'Draw');
  };

  FightScene.prototype.nextRound = function () {
    var w1 = this.p1.wins, w2 = this.p2.wins;
    if (w1 >= 2 || w2 >= 2) {
      this.mode = 'over';
      var champ = w1 >= 2 ? this.p1 : this.p2;
      this.showBanner(champ.look.name.toUpperCase() + ' WINS', 'Press Cross or Enter to fight again');
      return;
    }
    this.round++;
    var keep = [w1, w2];
    this.resetMatch();
    this.p1.wins = keep[0]; this.p2.wins = keep[1];
    this.showBanner('', '');
  };

  // ---------------- AI ----------------
  // Smarter AI: guards high/low, spaces, punishes whiffs, uses its style's chains, command moves and specials.
  // Personality comes from style.ai: block, aggression, spacing, punish, combo, reaction, retreat, random.
  function blankInput() {
    var s = { left: false, right: false, up: false, down: false, l2: false, target: 0, pressed: {}, facePressed: [], faceDown: [] };
    ['S', 'T', 'X', 'O', 'l1', 'r1', 'r2', 'gun', 'start'].forEach(function (a) { s[a] = false; s.pressed[a] = false; });
    return s;
  }
  function aiPress(s, b) { s[b] = true; s.pressed[b] = true; if (s.facePressed.indexOf(b) < 0) s.facePressed.push(b); }

  FightScene.prototype.aiInput = function (dt) {
    var f = this.p2, o = this.p1;
    var A = f.style.ai || { block: 0.5, aggression: 0.6, spacing: 150, punish: 0.6, combo: 0.6, reaction: 0.2, retreat: 0.2 };
    var s = blankInput();
    var ai = f.ai || (f.ai = { think: 0, plan: [], hold: 0, blockT: 0, blockLow: false, wantBlock: false, reactDelay: 0, seenAtk: null, queue: [] });
    var towardRight = o.x > f.x;
    var fwd = function () { if (towardRight) s.right = true; else s.left = true; };
    var back = function () { if (towardRight) s.left = true; else s.right = true; };
    var dist = Math.abs(o.x - f.x);
    var rnd = Math.random();
    var jitter = A.random ? (0.5 + Math.random() * 1.2) : 1;

    // continue held movement / block from last decision
    if (ai.hold > 0 && !(o.attack && ai.wantBlock && ai.act !== 'block')) {
      ai.hold -= dt;
      if (ai.act === 'fwd') fwd();
      else if (ai.act === 'back') back();
      else if (ai.act === 'block') { back(); if (ai.blockLow) s.down = true; }
      else if (ai.act === 'crouch') s.down = true;
    }

    // queued button sequence (combos, command moves, specials)
    if (ai.queue.length) {
      ai.queueT -= dt;
      if (ai.queueT <= 0) {
        var step = ai.queue.shift();
        if (step.dir === 'f') fwd();
        if (step.dir === 'd') s.down = true;
        if (step.dir === 'df') { s.down = true; fwd(); }
        if (step.dir === 'b') back();
        if (step.b) aiPress(s, step.b);
        if (step.b2) aiPress(s, step.b2);
        ai.queueT = step.wait || 0.16;
        ai.hold = 0;
      } else {
        var cur = ai.queue[0];
        if (cur && cur.holdDir === 'd') s.down = true;
      }
      return s;
    }

    // reaction: opponent attacking. A guard decided on an earlier swing carries into the next one
    // if it comes soon (tight guard), otherwise each swing gets a fresh decision.
    var oa = o.attack;
    if (!oa) ai.guardGap = (ai.guardGap || 0) + dt; else ai.guardGap = 0;
    if (oa && ai.seenAtk !== oa) {
      ai.seenAtk = oa;
      // guard comes up during the opponent's wind-up; fast jabs can still beat a slow reaction
      ai.reactDelay = Math.min(A.reaction * jitter, Math.max(0.03, oa.startup * 0.75));
      var low = oa.level === 'low';
      var carry = ai.guardUntil > 0 && Math.random() < A.block;
      ai.wantBlock = carry || Math.random() < A.block * 0.8;
      ai.blockLow = low;
      // stop a planned combo so the guard can come up, unless already committed to a swing
      if (ai.wantBlock && !f.attack) ai.queue = [];
    }
    if (!oa && ai.guardGap > 0.7) ai.guardUntil = 0;
    if (ai.guardUntil > 0) ai.guardUntil -= dt;
    if (oa && ai.wantBlock && dist < 230 && !f.attack) {
      ai.reactDelay -= dt;
      if (ai.reactDelay <= 0) {
        s.left = false; s.right = false;
        back(); if (ai.blockLow) s.down = true;
        ai.hold = 0; ai.act = 'block';
        ai.guardUntil = 0.7;
        return s;
      }
    }
    // after blocking, punish the attacker during their recovery
    if (ai.guardUntil > 0 && !oa && o.stun > 0 && dist < 190 && !f.attack && f.stun <= 0 && Math.random() < A.punish * dt * 10) {
      ai.guardUntil = 0;
      this.aiCombo(f, ai, true);
      return s;
    }

    // punish a whiff: opponent recovering from a missed attack
    if (oa && oa.whiffed && !oa.contact && o.stun <= 0 && dist < 200 && f.stun <= 0 && !f.attack) {
      if (Math.random() < A.punish * dt * 12) {
        this.aiCombo(f, ai, true);
        return s;
      }
    }
    // punish opponent recovery generally
    if (oa && oa.contact && oa.t > oa.startup + oa.active && dist < 170 && Math.random() < A.punish * dt * 3) {
      this.aiCombo(f, ai, false);
      return s;
    }

    ai.think -= dt * (A.random ? (0.6 + Math.random()) : 1);
    if (ai.think > 0) return s;
    ai.think = (0.18 + Math.random() * 0.22) * jitter;

    var pref = A.spacing;
    if (dist > pref + 40) {
      // approach, sometimes with a dash-like longer walk
      fwd(); ai.act = 'fwd'; ai.hold = 0.2 + Math.random() * 0.2;
      return s;
    }
    if (dist < pref - 50 && Math.random() < A.retreat + 0.2) {
      back(); ai.act = 'back'; ai.hold = 0.18;
      return s;
    }
    // battle queue sometimes
    if (Math.random() < 0.06 && this.exhaustT <= 0 && dist < 240) { s.pressed.r1 = true; return s; }
    if (Math.random() < A.aggression) {
      if (Math.random() < 0.22 && this.exhaustT <= 0) this.aiSpecial(f, ai);
      else this.aiCombo(f, ai, false);
      return s;
    }
    if (Math.random() < 0.3) { back(); if (Math.random() < A.block) { ai.act = 'block'; } else ai.act = 'back'; ai.hold = 0.2; }
    return s;
  };

  FightScene.prototype.aiCombo = function (f, ai, punish) {
    var st = f.style;
    var A = st.ai;
    var btns = ['S', 'T', 'X', 'O'].filter(function (b) { return L.canAttackWith(f, b); });
    if (!btns.length) return;
    var q = [];
    // command move sometimes
    if (Math.random() < (punish ? 0.5 : 0.25)) {
      var keys = Object.keys(st.commands);
      if (keys.length) {
        var k = keys[Math.floor(Math.random() * keys.length)].split('+');
        if (L.canAttackWith(f, k[1])) {
          q.push({ dir: k[0], b: k[1] });
          ai.queue = q; ai.queueT = 0;
          return;
        }
      }
    }
    var start = btns[Math.floor(Math.random() * btns.length)];
    if (punish) { var heavy = ['T', 'O'].filter(function (b) { return btns.indexOf(b) >= 0; }); if (heavy.length) start = heavy[0]; }
    q.push({ b: start });
    var crouch = st.crouch[start];
    var moveId = crouch && false ? crouch : st.normals[start];
    var len = 1;
    while (len < 3 && Math.random() < A.combo) {
      var nexts = st.chains.filter(function (c) { return c.from === moveId && L.canAttackWith(f, c.next); });
      if (!nexts.length) break;
      var c = nexts[Math.floor(Math.random() * nexts.length)];
      q.push({ b: c.next, wait: 0.2 });
      moveId = c.move;
      len++;
    }
    ai.queue = q; ai.queueT = 0;
  };

  FightScene.prototype.aiSpecial = function (f, ai) {
    var list = f.style.specials || [];
    if (!list.length) return;
    var sp = list[Math.floor(Math.random() * list.length)];
    var q = [];
    if (sp.motion === 'qcf') { q.push({ dir: 'd', wait: 0.05 }); q.push({ dir: 'df', wait: 0.05 }); q.push({ dir: 'f', b: sp.button }); }
    else if (sp.motion === 'dp') { q.push({ dir: 'f', wait: 0.05 }); q.push({ dir: 'd', wait: 0.05 }); q.push({ dir: 'df', b: sp.button }); }
    else if (sp.buttons) { q.push({ b: sp.buttons[0], b2: sp.buttons[1] }); }
    ai.queue = q; ai.queueT = 0;
  };

  // ---------------- Drawing ----------------
  var STAGE_TINT = { fresh: null, bruised: 0x7b4fa8, damaged: 0x8e1b1b, broken: 0x000000 };

  FightScene.prototype.drawAll = function (dt) {
    this.fx.clear();
    [this.p1, this.p2].forEach(function (f) { if (f.flash > 0) f.flash -= dt; if (f.state === 'hit' && f.flash <= 0 && !f.attack && !(f.stun > 0) && !(f.windLockT > 0)) f.state = 'idle'; });
    if (FEATURES.weapons) this.drawWeapons();
    this.drawFighter(this.p1);
    this.drawFighter(this.p2);
    this.drawParticles(dt);
    if (this.crowd) this.drawCrowd();
    if (this.stage) this.stage.update(dt);
    this.drawHud();
  };

  FightScene.prototype.drawWeapons = function () {
    var g = this.fx;
    this.weapons.forEach(function (w) {
      if (w.taken) return;
      var len = w.type === 'katana' ? 70 : 30;
      g.lineStyle(w.type === 'katana' ? 5 : 4, 0xdfe7f2, 1);
      g.lineBetween(w.x - len / 2, w.y, w.x + len / 2, w.y - 3);
      g.lineStyle(5, 0x3a2a1a, 1);
      g.lineBetween(w.x - len / 2 - 12, w.y + 1, w.x - len / 2, w.y);
      g.lineStyle(2, 0xffffff, 0.25 + 0.25 * Math.sin(performance.now() / 200));
      g.strokeEllipse(w.x, w.y + 4, len + 30, 12);
    });
  };

  FightScene.prototype.drawParticles = function (dt) {
    var g = this.fx;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.t -= dt;
      if (p.t <= 0) { this.particles.splice(i, 1); continue; }
      var r = 30 * (1 - p.t / 0.25) + 8;
      g.lineStyle(4, p.color, p.t / 0.25);
      g.strokeCircle(p.x, p.y, r);
      g.lineStyle(2, 0xffffff, p.t / 0.25);
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3;
        g.lineBetween(p.x + Math.cos(a) * r * 0.6, p.y + Math.sin(a) * r * 0.6, p.x + Math.cos(a) * r * 1.3, p.y + Math.sin(a) * r * 1.3);
      }
    }
  };

  FightScene.prototype.drawCrowd = function () {
    var g = this.fx;
    var c = this.crowd;
    g.fillStyle(0x020305, 1);
    c.people.forEach(function (p, i) {
      var bob = Math.sin(c.t * 12 + i) * 4;
      g.fillCircle(p.x, GROUND - 150 + bob, 16);
      g.fillRoundedRect(p.x - 20, GROUND - 132 + bob, 40, 132, 12);
    });
  };


  // limb segment drawing, side view facing right, feet at y=0. Profile heads so facing is always clear.
  FightScene.prototype.drawSpriteFighter = function (f) {
    var SP = window.SFSprites;
    if (!SP) return false;
    var want = SP.want(f);
    if (want !== f.animKey) { f.animKey = want; f.animT = 0; }
    var t = f.pairAnim ? (f.pairT || 0) : f.animT;
    var frame = f.pairAnim && f.pairFrame !== null && f.pairFrame !== undefined ? f.pairFrame : null;
    if (!f.pairAnim) {
      // Fit non-looping v3 reactions and getting up to the time the fighter spends in that state.
      var ve = SP.chars[f.lookKey] && SP.chars[f.lookKey].v3;
      var vn = ve && ve[want] ? want : (want === 'knockdown' && ve && ve.tackled_takedown ? 'tackled_takedown' : null);
      if (vn && !ve[vn].loop) {
        var va = ve[vn], n = va.frames.length;
        if (want === 'get_up') frame = Math.min(n - 1, Math.floor((1 - Math.max(0, f.getUp) / 0.5) * n));
        else if (want === 'knockdown') { if (f.ko || f.state === 'ko' || f.downSeen) frame = n - 1; else frame = Math.min(n - 1, Math.floor(f.animT * va.fps * 1.5)); }
        else if (/^hit_/.test(want) && f.stun > 0) frame = Math.min(n - 1, Math.floor(t * Math.max(va.fps, n / Math.max(0.2, f.hitAnimDur || 0.5))));
      }
    }
    var pick = SP.pick(f.lookKey, want, t, frame);
    if (!pick) { f.sprite.setVisible(false); return false; }
    var key = 'sf_' + pick.img.src;
    if (!this.textures.exists(key)) this.textures.addImage(key, pick.img);
    var sc = 0.92;
    f.sprite.setTexture(key).setVisible(true);
    f.sprite.setOrigin(200 / 400, 340 / 360);
    f.sprite.setScale(sc);
    f.sprite.setFlipX(f.facing < 0);
    var bob = 0;
    f.sprite.setPosition(f.x, f.y + bob);
    f.sprite.setAlpha(f.invuln > 0 && Math.floor(f.invuln * 20) % 2 ? 0.6 : 1);
    if (f.flash > 0) f.sprite.setTintFill(0xffffff); else f.sprite.clearTint();
    f.sprite.setDepth(f.pairAnim && f.pairDepth ? f.pairDepth : 10);
    var g = f.gfx;
    g.clear();
    g.fillStyle(0x000000, 0.38);
    g.fillEllipse(f.x, GROUND + 6, 120 * f.look.bulk, 16);
    return true;
  };

  FightScene.prototype.drawFighter = function (f) {
    f.animT += 1 / 60;
    if (this.drawSpriteFighter(f)) return;
    var g = f.gfx;
    g.clear();
    var lk = f.look;
    var b = lk.bulk;
    var face = f.facing;
    var X = f.x, Y = f.y;
    var now = performance.now();
    var limp = 1 - L.moveSpeedMultiplier(f);
    var bob = f.state === 'walk' ? Math.abs(Math.sin(now / 110)) * -3 : Math.sin(now / 420) * 1.5;
    var crouch = (f.state === 'crouch' || (f.crouch && !f.attack)) ? 1 : 0;
    var down = f.state === 'ko' || f.state === 'down';

    g.fillStyle(0x000000, 0.38);
    g.fillEllipse(X, GROUND + 6, 120 * b, 16);

    var ox = X, oy = Y + bob + limp * 5;
    var rot = 0;
    if (down) { rot = -face * Math.PI / 2 * 0.94; oy = GROUND - 24; }
    var react = f.reactT > 0 ? f.react : null;
    var headDx = 0;
    if (!down) {
      if (react === 'head') { headDx = -18; rot = -face * 0.12; }
      else if (react === 'body') { headDx = -6; rot = -face * 0.14; oy += 6; }
      else if (react === 'leg') { oy += 12; rot = face * 0.06; }
    }
    if (f.style && f.style.quirks.sway && !f.attack && !down) ox += Math.sin(f.sway * 3.2) * 7;
    var flash = f.flash > 0;

    var P = function (lx, ly) {
      var x = lx * face, y = ly;
      return { x: ox + x * Math.cos(rot) - y * Math.sin(rot), y: oy + x * Math.sin(rot) + y * Math.cos(rot) };
    };
    var seg = function (x1, y1, x2, y2, w1, w2, color) {
      // tapered limb: quad + round joints
      var a = P(x1, y1), c = P(x2, y2);
      var dx = c.x - a.x, dy = c.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      g.fillStyle(color, 1);
      g.beginPath();
      g.moveTo(a.x + nx * w1 / 2, a.y + ny * w1 / 2);
      g.lineTo(c.x + nx * w2 / 2, c.y + ny * w2 / 2);
      g.lineTo(c.x - nx * w2 / 2, c.y - ny * w2 / 2);
      g.lineTo(a.x - nx * w1 / 2, a.y - ny * w1 / 2);
      g.closePath(); g.fillPath();
      g.fillCircle(a.x, a.y, w1 / 2);
      g.fillCircle(c.x, c.y, w2 / 2);
    };
    var poly = function (pts, color) {
      g.fillStyle(color, 1);
      g.beginPath();
      pts.forEach(function (p, i) { var q = P(p[0], p[1]); if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y); });
      g.closePath(); g.fillPath();
    };
    var tint = function (color, limb) {
      if (flash) return 0xffffff;
      var st = f.stage(limb);
      if (st === 'bruised') return mix(color, 0x6d3fa0, 0.42);
      if (st === 'damaged') return mix(color, 0x9b1c1c, 0.58);
      return color;
    };
    var shade = function (color, k) { return mix(color, 0x000000, k); };

    var drop = crouch ? 46 : 0;
    var hipY = -104 + drop * 0.8;
    var shoulderY = -178 + drop;
    var headY = -214 + drop;
    var atk = f.attack;
    var guard = f.state === 'block' || f.blocking || react === 'block';

    // ---------- legs ----------
    var drawLeg = function (side) {
      // side -1 = back leg (left limb), +1 = front leg (right limb)
      var limb = side < 0 ? 'lLeg' : 'rLeg';
      var col = tint(lk.pants, limb);
      var skin = tint(lk.skin, limb);
      var lower = lk.bareLegs ? skin : col;
      var hip = { x: side * 5, y: hipY };
      if (f.stage(limb) === 'broken') {
        seg(hip.x, hip.y, hip.x + side * 3, hip.y + 30, 24 * b, 18 * b, col);
        var s = P(hip.x + side * 3, hip.y + 31);
        g.fillStyle(0x7a0d0d, 1); g.fillCircle(s.x, s.y, 8 * b);
        return;
      }
      var kicking = atk && atk.kind !== 'punch' && ((atk.button === 'X' && side < 0) || (atk.button === 'O' && side > 0));
      var knee, ankle;
      if (kicking && atk.t >= atk.startup * 0.45) {
        var ext = atk.t <= atk.startup + atk.active + 0.06 ? 1 : 0.35;
        var ky = atk.level === 'high' ? -176 : atk.level === 'low' ? -26 : -104;
        if (atk.t < atk.startup) { knee = { x: 34, y: hipY + 10 }; ankle = { x: 10, y: hipY + 60 }; }
        else { knee = { x: 26 + 16 * ext, y: (hipY + ky) / 2 + 6 }; ankle = { x: 44 + 78 * ext, y: ky }; }
      } else {
        var stride = f.state === 'walk' ? Math.sin(now / 110 + (side < 0 ? 0 : Math.PI)) * 16 : 0;
        if (crouch) {
          knee = { x: side < 0 ? -30 : 36, y: hipY + 26 };
          ankle = { x: side < 0 ? -34 : 22, y: -8 };
        } else {
          knee = { x: (side < 0 ? -20 : 22) + stride * 0.5, y: hipY / 2 - 2 };
          ankle = { x: (side < 0 ? -30 : 30) + stride, y: -10 };
        }
      }
      var thighW = (lk.bareLegs ? 27 : 26) * b, kneeW = 19 * b, ankleW = 13 * b;
      seg(hip.x, hip.y, knee.x, knee.y, thighW, kneeW, col);
      seg(knee.x, knee.y, ankle.x, ankle.y, kneeW, ankleW, lower);
      if (lk.camo) {
        // woodland blotches
        var m1 = P((hip.x + knee.x) / 2 + 3, (hip.y + knee.y) / 2);
        var m2 = P((knee.x + ankle.x) / 2 - 3, (knee.y + ankle.y) / 2);
        if (!flash) { g.fillStyle(0x2f3a22, 0.9); g.fillEllipse(m1.x, m1.y, 12, 8); g.fillStyle(0x6b5a3a, 0.9); g.fillEllipse(m2.x, m2.y, 10, 7); g.fillStyle(0x1d1f18, 0.8); g.fillCircle(m1.x - 6 * face, m1.y + 8, 4); }
      }
      if (lk.shortsTrim && !lk.bareLegs) {}
      // shoe / foot
      var shoeCol = tint(lk.shoe, limb);
      var toe = P(ankle.x + 17, ankle.y + 5), heel = P(ankle.x - 8, ankle.y + 5);
      g.fillStyle(shoeCol, 1);
      g.fillEllipse((toe.x + heel.x) / 2, (toe.y + heel.y) / 2, 30, 12);
      if (lk.sole) { var so = P(ankle.x + 4, ankle.y + 11); g.fillStyle(flash ? 0xffffff : lk.sole, 1); g.fillEllipse(so.x, so.y, 30, 4); }
      if (lk.shoeAccent) { var ac = P(ankle.x + 6, ankle.y + 3); g.fillStyle(flash ? 0xffffff : lk.shoeAccent, 1); g.fillEllipse(ac.x, ac.y, 12, 6); }
      if (lk.boots) { var bt = P(ankle.x - 1, ankle.y - 12); g.fillStyle(shoeCol, 1); g.fillRect(bt.x - 8 * face - (face < 0 ? 8 : 0), bt.y, 17, 16); }
    };
    drawLeg(-1);

    // ---------- back arm ----------
    var drawArm = function (side) {
      var limb = side < 0 ? 'lArm' : 'rArm';
      var sleeve = tint(lk.sleeve, limb);
      var skin = tint(lk.skin, limb);
      var foreCol = lk.bareArms ? skin : sleeve;
      var sh = { x: side < 0 ? -12 : 10, y: shoulderY + 8 };
      if (f.stage(limb) === 'broken') {
        seg(sh.x, sh.y, sh.x - 2, sh.y + 28, 17 * b, 13 * b, sleeve);
        var st = P(sh.x - 2, sh.y + 29);
        g.fillStyle(0x7a0d0d, 1); g.fillCircle(st.x, st.y, 6 * b);
        return;
      }
      var punching = atk && (atk.kind === 'punch' || atk.kind === 'special') && ((atk.button === 'S' && side < 0) || (atk.button === 'T' && side > 0) || (atk.special && side > 0));
      var elbow, hand;
      if (punching && atk.t >= atk.startup * 0.35) {
        var ext2 = (atk.t >= atk.startup && atk.t <= atk.startup + atk.active + 0.06) ? 1 : (atk.t < atk.startup ? 0.15 : 0.3);
        var hy = atk.level === 'high' ? headY + 2 : atk.level === 'low' ? -78 : shoulderY + 12;
        if (atk.moveId === 'uppercut') { hy = headY - 20; }
        elbow = { x: 14 + 16 * ext2, y: (sh.y + hy) / 2 + 16 * (1 - ext2) };
        hand = { x: 22 + 72 * ext2, y: hy };
        if (atk.moveId === 'uppercut') { elbow = { x: 24, y: sh.y + 30 }; hand = { x: 40 + 10 * ext2, y: sh.y - 10 - 50 * ext2 }; }
      } else if (guard) {
        elbow = { x: side < 0 ? 6 : 16, y: sh.y + 30 };
        hand = { x: side < 0 ? 14 : 24, y: headY + (side < 0 ? 16 : 4) };
      } else if (react && (f.state === 'hit')) {
        elbow = { x: side < 0 ? -22 : -4, y: sh.y + 30 };
        hand = { x: side < 0 ? -30 : -12, y: sh.y + 4 };
      } else if (crouch) {
        elbow = { x: side < 0 ? 4 : 14, y: sh.y + 28 };
        hand = { x: side < 0 ? 16 : 26, y: sh.y - 2 };
      } else {
        var sw = Math.sin(now / 320 + side) * 2.5;
        // fighting guard: elbows tucked, fists up by the chin
        elbow = { x: side < 0 ? 4 : 18, y: sh.y + 34 + sw };
        hand = { x: side < 0 ? 24 : 36, y: sh.y - 14 + sw };
      }
      seg(sh.x, sh.y, elbow.x, elbow.y, 18 * b + 3, 14 * b + 3, flash ? 0xffffff : shade(sleeve, 0.45));
      seg(sh.x, sh.y, elbow.x, elbow.y, 18 * b, 14 * b, sleeve);
      seg(elbow.x, elbow.y, hand.x, hand.y, 14 * b + 3, 11 * b + 3, flash ? 0xffffff : shade(foreCol, 0.45));
      seg(elbow.x, elbow.y, hand.x, hand.y, 14 * b, 11 * b, foreCol);
      var hp = P(hand.x + 2, hand.y);
      g.fillStyle(skin, 1);
      g.fillCircle(hp.x, hp.y, 8.5 * b);
      if (f.weapon && side > 0 && FEATURES.weapons) {
        var len = f.weapon === 'katana' ? 95 : 36;
        var tip = P(hand.x + len, hand.y - 8);
        g.lineStyle(f.weapon === 'katana' ? 5 : 4, 0xe6edf7, 1);
        g.lineBetween(hp.x, hp.y, tip.x, tip.y);
      }
    };
    drawArm(-1);

    // ---------- torso (profile) ----------
    var torsoCol = flash ? 0xffffff : lk.top;
    var sw = 20 * b; // half depth
    poly([
      [-sw - 4, shoulderY - 2], [sw + 6, shoulderY - 4], [sw + 8, shoulderY + 18],
      [sw * 0.8, hipY - 10], [sw * 0.75 + 2, hipY + 12], [-sw * 0.8, hipY + 12],
      [-sw - 2, hipY - 14], [-sw - 6, shoulderY + 20]
    ], torsoCol);
    if (lk.shirt) {
      poly([[-2, shoulderY - 3], [sw + 6, shoulderY - 4], [sw * 0.7, hipY + 4], [-2, hipY + 4]], flash ? 0xffffff : lk.shirt);
      poly([[sw * 0.25, shoulderY - 2], [sw * 0.55, shoulderY - 2], [sw * 0.5, shoulderY + 46], [sw * 0.3, shoulderY + 52], [sw * 0.2, shoulderY + 44]], flash ? 0xffffff : lk.tie);
      // lapel
      poly([[-2, shoulderY - 3], [sw * 0.3, shoulderY - 2], [sw * 0.1, shoulderY + 40]], flash ? 0xffffff : shade(lk.top, 0.2));
    }
    if (lk.bareChest && !flash) {
      var pc = P(sw * 0.45, shoulderY + 24);
      g.lineStyle(2, shade(lk.skin, 0.35), 0.7);
      g.lineBetween(pc.x - 8, pc.y + 10, pc.x + 8, pc.y + 12);
      for (var ab = 0; ab < 3; ab++) { var ap = P(sw * 0.3, shoulderY + 44 + ab * 11); g.lineBetween(ap.x - 5, ap.y, ap.x + 7, ap.y); }
    }
    if (lk.chain) {
      var c1 = P(-sw * 0.4, shoulderY + 2), c2 = P(sw + 2, shoulderY + 4), cm = P(sw * 0.4, shoulderY + 30);
      g.lineStyle(4, flash ? 0xffffff : lk.chain, 1);
      g.beginPath(); g.moveTo(c1.x, c1.y); g.lineTo(cm.x, cm.y); g.lineTo(c2.x, c2.y); g.strokePath();
    }
    if (lk.belt) {
      poly([[-sw * 0.85, hipY + 2], [sw * 0.85, hipY + 2], [sw * 0.85, hipY + 11], [-sw * 0.85, hipY + 11]], flash ? 0xffffff : lk.belt);
    }
    if (lk.shortsTrim) {
      // shorts hem trim
    }
    if (FEATURES.weapons && f.bleed) {
      var bl = P(8, shoulderY + 30);
      g.fillStyle(0xb00020, 0.9); g.fillCircle(bl.x, bl.y, 6);
    }

    drawLeg(1);
    if (lk.shortsTrim) {
      // redraw nothing; trim drawn as small bands near knees of shorts
    }
    drawArm(1);

    // ---------- head (profile) ----------
    var hx = 8 + headDx, hy = headY;
    var hr = 20 * (b > 1.2 ? 1.08 : 1);
    // neck
    seg(2, shoulderY + 2, hx - 2, hy + hr - 6, 14 * b, 13 * b, tint(lk.skin, 'lArm') === 0xffffff ? 0xffffff : lk.skin);
    var hc = P(hx, hy);
    var skinH = flash ? 0xffffff : lk.skin;
    g.fillStyle(skinH, 1);
    g.fillCircle(hc.x, hc.y, hr);
    // nose and brow toward facing
    poly([[hx + hr - 4, hy - 6], [hx + hr + 7, hy + 2], [hx + hr - 3, hy + 6]], skinH);
    // jaw / chin
    poly([[hx + 2, hy + hr - 8], [hx + hr - 2, hy + 6], [hx + hr - 4, hy + hr - 2], [hx + 4, hy + hr + 3]], skinH);
    var hair = flash ? 0xffffff : lk.hair;
    if (lk.locs) {
      g.fillStyle(hair, 1);
      g.fillEllipse(P(hx - 3, hy - 12).x, P(hx - 3, hy - 12).y, hr * 2.1, hr * 1.2);
      for (var li = 0; li < 6; li++) {
        var lx0 = hx - 14 + li * 4.5;
        var sway2 = Math.sin(now / 260 + li) * 2;
        seg(lx0, hy - 14, lx0 - 8 + sway2 - li, hy + 22 + (li % 3) * 8, 6, 4, hair);
      }
    } else if (lk.buzz) {
      g.fillStyle(hair, 1);
      g.fillEllipse(P(hx - 2, hy - 11).x, P(hx - 2, hy - 11).y, hr * 1.9, hr * 0.95);
    } else {
      g.fillStyle(hair, 1);
      g.fillEllipse(P(hx - 3, hy - 12).x, P(hx - 3, hy - 12).y, hr * 2.0, hr * 1.15);
      poly([[hx - hr - 1, hy - 12], [hx - hr + 4, hy + 8], [hx - hr + 9, hy - 4]], hair);
    }
    if (lk.beard) {
      g.fillStyle(hair, 1);
      poly([[hx - 8, hy + 4], [hx + hr - 1, hy + 6], [hx + hr - 3, hy + hr + 2], [hx + 2, hy + hr + 9], [hx - 10, hy + hr - 2]], hair);
      // mustache
      poly([[hx + 8, hy + 5], [hx + hr + 1, hy + 5], [hx + hr - 1, hy + 9], [hx + 8, hy + 9]], hair);
    }
    // eye and brow
    var eye = P(hx + 9, hy - 3);
    g.fillStyle(0x0d0d0d, 1);
    if (f.state === 'hit' || react === 'head') { g.lineStyle(2.5, 0x111111, 1); g.lineBetween(eye.x - 4, eye.y - 3, eye.x + 4, eye.y + 3); g.lineBetween(eye.x + 4, eye.y - 3, eye.x - 4, eye.y + 3); }
    else g.fillCircle(eye.x, eye.y, 2.6);
    var brow = P(hx + 8, hy - 9);
    g.lineStyle(3, hair, 1);
    g.lineBetween(brow.x - 5 * face, brow.y + (lk.angry ? 2 : 0), brow.x + 6 * face, brow.y - (lk.angry ? 2 : 0));
    // mouth
    var mo = P(hx + 13, hy + 11);
    g.lineStyle(2, lk.beard ? 0x2a1a12 : 0x5a2a22, 1);
    g.lineBetween(mo.x - 4 * face, mo.y, mo.x + 3 * face, mo.y + (f.state === 'hit' ? 2 : 0));
    if (this.gun && this.gun.shooter === f) {
      var gp = P(40, shoulderY + 10), ge = P(80, shoulderY + 6);
      g.lineStyle(8, 0x22262b, 1); g.lineBetween(gp.x, gp.y, ge.x, ge.y);
    }
  };

  function mix(c1, c2, t) {
    var r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
    var r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
    return (Math.round(r1 + (r2 - r1) * t) << 16) | (Math.round(g1 + (g2 - g1) * t) << 8) | Math.round(b1 + (b2 - b1) * t);
  }

  var STAGE_COLOR = { fresh: 0x4fd18b, bruised: 0xb58cff, damaged: 0xff5a4d, broken: 0x3a3d45 };
  var BTN_COLOR = { S: 0xf08ad0, T: 0x4fd1a5, X: 0x6aa8ff, O: 0xff6b6b };
  var BTN_GLYPH = { S: '□', T: '△', X: '✕', O: '○' };

  FightScene.prototype.drawHud = function () {
    var g = this.hud;
    g.clear();
    var self = this;
    if (this.qlabels) Object.keys(this.qlabels).forEach(function (k) { self.qlabels[k].setVisible(false); });
    this.t.qTitle.setVisible(false);
    this.t.qInfo.setVisible(false);
    // top panel
    g.fillGradientStyle(0x05070c, 0x05070c, 0x05070c, 0x05070c, 0.86, 0.86, 0, 0); g.fillRect(0, 0, W, 140);
    this.healthBar(g, 36, 26, 520, this.p1, false);
    this.healthBar(g, W - 36 - 520, 26, 520, this.p2, true);
    this.t.p1name.setText(this.p1.look.name.toUpperCase());
    this.t.p2name.setText(this.p2.look.name.toUpperCase());
    this.t.timer.setText(this.mode === 'title' ? '' : String(Math.max(0, this.timer)));
    this.t.round.setText(this.mode === 'title' ? '' : 'ROUND ' + this.round);
    this.t.p1w.setText(this.winsText(this.p1));
    this.t.p2w.setText(this.winsText(this.p2));
    // Thin guard meters beneath the health bars.
    [[this.p1, false], [this.p2, true]].forEach(function (e) {
      var f = e[0], right = e[1], gw = 520, x = right ? W - 36 - gw : 36;
      var fill = gw * Math.max(0, Math.min(1, f.guard.stamina / f.guard.max));
      g.fillStyle(0x05070c, 0.65); g.fillRect(x, 56, gw, 4);
      g.fillStyle(0x8fb8e8, 0.9); g.fillRect(right ? x + gw - fill : x, 56, fill, 4);
      var labels = [];
      if (f.status.daze > 0) labels.push('DAZED');
      if (f.status.winded > 0) labels.push('WINDED');
      if (L.moveSpeedMultiplier(f) < 0.85) labels.push('LIMPING');
      var st = self.statusTexts ? self.statusTexts[right ? 1 : 0] : null;
      if (!self.statusTexts) {
        self.statusTexts = [
          self.add.text(176, 92, '', { fontFamily: FONT, fontSize: '13px', color: '#e7d7b5' }).setDepth(40),
          self.add.text(W - 176, 92, '', { fontFamily: FONT, fontSize: '13px', color: '#e7d7b5' }).setOrigin(1, 0).setDepth(40)
        ];
        st = self.statusTexts[right ? 1 : 0];
      }
      st.setText(self.mode === 'title' ? '' : labels.join('   '));
    });
    this.limbIcons(g, 36, 92, this.p1, false);
    this.limbIcons(g, W - 36, 92, this.p2, true);

    if (this.mode === 'title') {
      g.fillStyle(0x000000, 0.55); g.fillRect(0, 0, W, H);
      this.t.banner.setText('STREET FIGHT');
      this.t.sub.setText('Press Cross or Enter to start');
      this.t.hint.setText('Square / Triangle punch    X / Circle kick    L1 tackle    R1 parry    R2 Battle Queue    Options settings');
    } else {
      this.t.hint.setText(this.exhaustT > 0 ? 'Exhausted: Battle Queue locked for ' + Math.ceil(this.exhaustT) + 's' : '');
    }
    if (this.bq) this.drawQueue(g);
    if (this.gun) this.drawGun(g);
    this.drawRag();
    if (this.crowd && this.roundOver) {
      // banner already says HUMILIATION
    }
    // settings gear hint: small button top center? Use Options. Draw nothing else.
  };

  FightScene.prototype.winsText = function (f) {
    var s = '';
    for (var i = 0; i < 2; i++) s += i < f.wins ? '● ' : '○ ';
    var w = f.weapon ? '  Holding ' + f.weapon : '';
    return s + w;
  };

  FightScene.prototype.healthBar = function (g, x, y, w, f, right) {
    g.fillStyle(0x0b0e15, 0.92); g.fillRoundedRect(x - 3, y - 3, w + 6, 30, 4);
    g.lineStyle(1, 0xc7b58c, 0.55); g.strokeRoundedRect(x - 3, y - 3, w + 6, 30, 4);
    var pct = f.health / f.maxHealth;
    var fw = Math.max(0, (w) * pct);
    var col = pct > 0.5 ? 0xf2c14e : pct > 0.25 ? 0xf28c28 : 0xe63946;
    if (f.bleed) col = 0xd62839;
    if (!right) { g.fillStyle(0x5a1a1a, 1); g.fillRect(x, y, w, 24); g.fillStyle(col, 1); g.fillRect(x, y, fw, 24); }
    else { g.fillStyle(0x5a1a1a, 1); g.fillRect(x, y, w, 24); g.fillStyle(col, 1); g.fillRect(x + w - fw, y, fw, 24); }
    g.fillStyle(0xffffff, 0.18); g.fillRect(x, y, w, 6);
  };

  // limb icons: small body diagram with 4 limbs colored by stage
  FightScene.prototype.limbIcons = function (g, x, y, f, right) {
    var order = ['lArm', 'rArm', 'lLeg', 'rLeg'];
    var labels = ['LA', 'RA', 'LL', 'RL'];
    for (var i = 0; i < 4; i++) {
      var ix = right ? x - (i + 1) * 30 : x + i * 30;
      var st = f.stage(order[i]);
      g.fillStyle(STAGE_COLOR[st], 1);
      g.fillRoundedRect(ix, y, 24, 18, 4);
      g.lineStyle(1, 0x000000, 0.6); g.strokeRoundedRect(ix, y, 24, 18, 4);
      if (st === 'broken') { g.lineStyle(2, 0xff3b3b, 1); g.lineBetween(ix + 4, y + 4, ix + 20, y + 14); g.lineBetween(ix + 20, y + 4, ix + 4, y + 14); }
      this.iconLabel(f.id + '_' + i, ix + 12, y + 9, labels[i]);
    }
  };
  FightScene.prototype.iconLabel = function (key, x, y, s) {
    if (!this.labels) this.labels = {};
    if (!this.labels[key]) this.labels[key] = this.add.text(x, y, s, { fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#05070c', fontStyle: 'bold' }).setOrigin(0.5).setDepth(41);
    this.labels[key].setPosition(x, y).setText(s);
  };

  FightScene.prototype.buttonIcon = function (g, x, y, b, r, dim, mark) {
    g.fillStyle(0x0b0e15, 0.95); g.fillCircle(x, y, r);
    g.lineStyle(4, dim ? 0x555a66 : BTN_COLOR[b], 1); g.strokeCircle(x, y, r);
    this.qLabel(x + ',' + y, x, y, BTN_GLYPH[b], dim ? '#666b77' : '#ffffff', Math.round(r * 1.1));
    if (mark === 'ok') { g.lineStyle(4, 0x7cf29a, 1); g.strokeCircle(x, y, r + 6); }
    if (mark === 'bad') { g.lineStyle(4, 0xff4d4d, 1); g.lineBetween(x - r, y - r, x + r, y + r); }
  };
  FightScene.prototype.qLabel = function (key, x, y, s, color, size) {
    if (!this.qlabels) this.qlabels = {};
    if (!this.qlabels[key]) this.qlabels[key] = this.add.text(x, y, '', { fontFamily: 'Arial, sans-serif', fontStyle: 'bold' }).setOrigin(0.5).setDepth(45);
    var t = this.qlabels[key];
    t.setVisible(true).setPosition(x, y).setText(s).setColor(color).setFontSize(size);
    this.usedLabels = this.usedLabels || {};
    this.usedLabels[key] = true;
  };

  FightScene.prototype.drawQueue = function (g) {
    var B = this.bq, q = B.q;
    var att = this.fighters[q.attacker], def = this.fighters[q.defender];
    // hide unused labels later
    g.fillStyle(0x05070c, 0.82); g.fillRoundedRect(240, 125, 800, 230, 18);
    g.lineStyle(3, 0xf2c14e, 1); g.strokeRoundedRect(240, 125, 800, 230, 18);
    var title = 'BATTLE QUEUE   ' + att.look.name + ' attacks   |   chain ' + Math.min(q.chain + 1, 3) + ' of 3';
    if (B.phase === 'call') {
      this.t.qTitle.setText('BATTLE QUEUE   ' + att.look.name + ', tap your combo   |   chain ' + Math.min(q.chain + 1, 3) + ' of 3').setVisible(true);
      var want = q.attacker === q.defender ? 4 : (B.called.length, 4);
      var slots = q.chain === 0 ? 4 : Math.max(1, q.seq.length);
      var gp = Math.min(110, 700 / slots);
      var sx = W / 2 - (slots - 1) * gp / 2;
      for (var c = 0; c < slots; c++) {
        var cxp = sx + c * gp;
        if (c < B.called.length) this.buttonIcon(g, cxp, 225, B.called[c], 34, false, null);
        else { g.lineStyle(3, 0x555a66, 1); g.strokeCircle(cxp, 225, 34); }
      }
      this.t.qInfo.setText(slots + ' buttons. Each one you land is a hit unless it is matched.').setVisible(true);
      return;
    }
    this.t.qTitle.setText(title).setVisible(true);
    var n = q.seq.length;
    var gap = Math.min(110, 700 / n);
    var startX = W / 2 - (n - 1) * gap / 2;
    for (var i = 0; i < n; i++) {
      var x = startX + i * gap, y = 225;
      var mark = null, dim = false;
      if (i < q.answers.length) mark = q.answers[i].ok ? 'ok' : 'bad';
      else if (i > q.index || B.phase !== 'input') dim = B.phase === 'intro';
      this.buttonIcon(g, x, y, q.seq[i], 34, dim, mark);
      if (i === q.index && B.phase === 'input') { g.lineStyle(3, 0xffffff, 0.9); g.strokeCircle(x, y, 44); }
      // lost limb chord hint
      var req = q.seq[i];
      if (def.stage(L.BUTTON_LIMB[req]) === 'broken') {
        this.buttonIcon(g, x + 30, y + 36, q.partners[i], 16, false, null);
        this.qLabel('plus' + i, x + 8, y + 36, '+', '#ffd166', 20);
      }
    }
    var info = '';
    if (B.phase === 'intro') info = def.look.name + ', get ready to match!';
    else if (B.phase === 'input') {
      info = def.look.name + ': match each button to block';
      var req2 = q.seq[Math.min(q.index, n - 1)];
      if (def.stage(L.BUTTON_LIMB[req2]) === 'broken') info = def.look.name + ': lost limb! Press both buttons together';
      // timer bar
      var win = this.promptWindow();
      var frac = Math.max(0, Math.min(1, B.windowLeft / win));
      g.fillStyle(0x222836, 1); g.fillRect(340, 330, 600, 10);
      g.fillStyle(frac < 0.3 ? 0xff4d4d : 0x7cf29a, 1); g.fillRect(340, 330, 600 * frac, 10);
    } else if (B.phase === 'result') info = B.resultText || '';
    this.t.qInfo.setText(info).setVisible(true);
  };

  FightScene.prototype.drawGun = function (g) {
    var G = this.gun, q = G.q;
    g.fillStyle(0x05070c, 0.85); g.fillRoundedRect(240, 125, 800, 230, 18);
    g.lineStyle(3, 0xff4d4d, 1); g.strokeRoundedRect(240, 125, 800, 230, 18);
    var who = G.phase === 'dodge' ? G.defender.look.name + ': dodge the shot!' : G.shooter.look.name + ': pull the trigger';
    this.t.qTitle.setText('LAST STAND   ' + who).setVisible(true);
    var n = q.seq.length;
    var gap = 110;
    var startX = W / 2 - (n - 1) * gap / 2;
    for (var i = 0; i < n; i++) {
      var mark = null;
      var idx = G.phase === 'shooter' ? G.shooterIdx : q.index;
      if (G.phase === 'dodge' && i < q.answers.length) mark = q.answers[i].ok ? 'ok' : 'bad';
      if (G.phase === 'shooter' && i < G.shooterIdx) mark = 'ok';
      this.buttonIcon(g, startX + i * gap, 225, q.seq[i], 34, G.phase === 'intro', mark);
      if (i === idx && (G.phase === 'dodge' || G.phase === 'shooter')) { g.lineStyle(3, 0xffffff, 0.9); g.strokeCircle(startX + i * gap, 225, 44); }
    }
    var info = G.phase === 'dodge' ? 'You are ahead, so your dodge is slower and easier' : '';
    if (G.phase === 'result') info = '';
    this.t.qInfo.setText(info).setVisible(true);
  };

  FightScene.prototype.drawRag = function () {
    var parts = [];
    [this.p1, this.p2].forEach(function (f) {
      if (f.rag) parts.push(f.look.name + ' bleeding: ' + f.rag.seq.map(function (b, i) { return (i < f.rag.idx ? '·' : '') + BTN_GLYPH[b]; }).join(' '));
    });
    this.t.rag.setText(parts.join('     '));
  };

  FightScene.prototype.preHide = function () {};

  var config = {
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#05070b',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { gamepad: true },
    scene: [FightScene],
    banner: false
  };
  window.addEventListener('load', function () {
    window.SFGAME = new Phaser.Game(config);
  });
  window.SFScenes = { FightScene: FightScene };
})();
