// Data-driven layered stages. Spec: DESIGN-STAGES.md
(function (root) {
  'use strict';

  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  function pickRand(a) { return a[Math.floor(Math.random() * a.length)]; }

  // Article-free simulation step for a thrown object. Returns the position at time t.
  function projectileAt(p, t) {
    var u = t / p.duration;
    return {
      x: p.x0 + (p.x1 - p.x0) * u,
      y: p.y0 + (p.y1 - p.y0) * u - 4 * p.arc * u * (1 - u),
      ground: p.g0 + (p.g1 - p.g0) * u,
      rot: p.spin * t * p.dir
    };
  }
  function crowdWave(waves, x, ageOffset) {
    var v = 0;
    for (var i = 0; i < waves.length; i++) {
      var w = waves[i];
      var age = w.t - Math.abs(x - w.x) / w.speed;
      if (age >= 0 && age <= w.duration) v = Math.max(v, Math.sin(Math.PI * age / w.duration) * w.power);
    }
    return Math.min(1.3, v);
  }

  function canvasTex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) return key;
    var tex = scene.textures.createCanvas(key, w, h);
    var c = tex.getContext();
    draw(c, w, h);
    tex.refresh();
    return key;
  }

  function drawPlaceholder(c, w, h, kind) {
    var r = rng(kind.length * 97 + 11);
    var g, i;
    if (kind === 'sky') {
      g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#070c1b'); g.addColorStop(0.55, '#151f3b'); g.addColorStop(1, '#34405e');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (i = 0; i < 90; i++) { c.fillStyle = 'rgba(220,230,255,' + (0.15 + r() * 0.45) + ')'; c.fillRect(r() * w, r() * h * 0.4, 1.5, 1.5); }
      g = c.createRadialGradient(1190, 150, 8, 1190, 150, 170);
      g.addColorStop(0, 'rgba(220,230,255,.22)'); g.addColorStop(1, 'rgba(220,230,255,0)');
      c.fillStyle = g; c.fillRect(1000, 0, 400, 340);
      c.fillStyle = 'rgba(225,230,240,.75)'; c.beginPath(); c.arc(1190, 150, 25, 0, Math.PI * 2); c.fill();
      for (var tier = 0; tier < 2; tier++) {
        var x = -20;
        while (x < w) {
          var bw = 55 + r() * 110, bh = (tier ? 150 : 230) + r() * (tier ? 180 : 230);
          var top = h - 80 - bh;
          c.fillStyle = tier ? '#121a2e' : '#1d2945';
          c.fillRect(x, top, bw, h - top);
          if (r() > 0.65) { c.fillRect(x + bw * 0.25, top - 22, bw * 0.5, 22); c.fillRect(x + bw * 0.47, top - 60, 3, 40); }
          for (var wy = top + 14; wy < h - 90; wy += 19) for (var wx = x + 10; wx < x + bw - 9; wx += 16) {
            if (r() > 0.68) { c.fillStyle = r() > 0.3 ? 'rgba(242,196,128,.48)' : 'rgba(150,190,240,.4)'; c.fillRect(wx, wy, 5, 8); }
          }
          x += bw + 4;
        }
      }
    } else if (kind === 'storefronts') {
      var cols = ['#3b3034', '#30343f', '#44352f', '#2d3840', '#3d303d'];
      var glow = ['#e8ad63', '#d9785c', '#73b8b0', '#d6c08a', '#8ca9d8'];
      var sx = 0, n = 0;
      while (sx < w) {
        var sw = 190 + r() * 100;
        c.fillStyle = cols[n % cols.length]; c.fillRect(sx, 18 + r() * 25, sw - 5, h);
        c.fillStyle = 'rgba(0,0,0,.18)';
        for (var by = 35; by < h; by += 16) c.fillRect(sx, by, sw - 5, 2);
        for (var ux = sx + 22; ux < sx + sw - 40; ux += 48) {
          c.fillStyle = r() > 0.45 ? 'rgba(235,185,120,.55)' : '#151a27'; c.fillRect(ux, 55, 25, 40);
          c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(ux - 3, 95, 31, 4);
        }
        var gc = glow[n % glow.length];
        g = c.createLinearGradient(0, 150, 0, h); g.addColorStop(0, gc); g.addColorStop(1, '#5b4638');
        c.globalAlpha = 0.68; c.fillStyle = g; c.fillRect(sx + 16, 158, sw - 80, 132); c.globalAlpha = 1;
        c.fillStyle = '#171923'; c.fillRect(sx + sw - 57, 158, 37, 142);
        c.fillStyle = 'rgba(20,18,22,.7)';
        c.fillRect(sx + 16, 220, sw - 80, 4);
        for (var mx = sx + 16; mx < sx + sw - 64; mx += 55) c.fillRect(mx, 158, 4, 132);
        c.fillStyle = n % 2 ? '#6d3c3c' : '#31575a';
        c.beginPath(); c.moveTo(sx + 8, 128); c.lineTo(sx + sw - 13, 128); c.lineTo(sx + sw - 4, 158); c.lineTo(sx, 158); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,240,220,.16)';
        for (var ax = sx + 8; ax < sx + sw - 16; ax += 32) c.fillRect(ax, 130, 14, 27);
        sx += sw; n++;
      }
      // street lamps
      for (var lx = 150; lx < w; lx += 440) {
        c.fillStyle = '#0b0e16'; c.fillRect(lx, 20, 7, h - 20); c.fillRect(lx - 4, 18, 42, 6);
        g = c.createRadialGradient(lx + 30, 27, 2, lx + 30, 27, 110);
        g.addColorStop(0, 'rgba(255,211,145,.65)'); g.addColorStop(1, 'rgba(255,211,145,0)');
        c.fillStyle = g; c.fillRect(lx - 85, 0, 230, 140);
      }
      c.fillStyle = '#292b34'; c.fillRect(0, h - 16, w, 16);
    } else if (kind === 'ground') {
      g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#30333e'); g.addColorStop(0.35, '#22252f'); g.addColorStop(1, '#11131b');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (i = 0; i < 65; i++) {
        var px = r() * w, py = 20 + r() * (h - 25), pw = 30 + r() * 150;
        g = c.createRadialGradient(px, py, 1, px, py, pw);
        g.addColorStop(0, r() > 0.5 ? 'rgba(230,180,120,.13)' : 'rgba(120,150,210,.13)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.save(); c.translate(px, py); c.scale(1, 0.12); c.translate(-px, -py);
        c.fillStyle = g; c.fillRect(px - pw, py - pw, pw * 2, pw * 2); c.restore();
      }
      c.fillStyle = 'rgba(180,180,170,.12)';
      for (i = 40; i < w; i += 210) c.fillRect(i, 150, 100, 4);
    } else if (kind === 'cars') {
      var cars = [[70, '#5d3035'], [350, '#263d52'], [1030, '#4b4b52'], [1320, '#3b4d43'], [690, '#302f3a']];
      cars.forEach(function (car, ci) {
        var x = car[0], y = h - 12;
        c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(x + 125, y + 3, 140, 10, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = car[1];
        c.beginPath(); c.moveTo(x, y - 22); c.lineTo(x + 5, y - 62); c.lineTo(x + 48, y - 75);
        c.lineTo(x + 80, y - 116); c.lineTo(x + 170, y - 116); c.lineTo(x + 207, y - 76);
        c.lineTo(x + 245, y - 65); c.lineTo(x + 250, y - 22); c.closePath(); c.fill();
        c.fillStyle = '#111827';
        c.beginPath(); c.moveTo(x + 65, y - 76); c.lineTo(x + 87, y - 107); c.lineTo(x + 122, y - 107); c.lineTo(x + 122, y - 76); c.fill();
        c.beginPath(); c.moveTo(x + 130, y - 107); c.lineTo(x + 165, y - 107); c.lineTo(x + 190, y - 76); c.lineTo(x + 130, y - 76); c.fill();
        c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + 10, y - 57, 230, 3);
        c.fillStyle = ci < 2 ? '#ffe9bb' : '#b94b45';
        c.fillRect(ci < 2 ? x + 235 : x + 2, y - 57, 13, 10);
        [x + 53, x + 198].forEach(function (wx) {
          c.fillStyle = '#090b10'; c.beginPath(); c.arc(wx, y - 18, 23, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#454955'; c.beginPath(); c.arc(wx, y - 18, 10, 0, Math.PI * 2); c.fill();
        });
      });
    } else if (kind === 'foreground') {
      // low dark silhouettes at the outer corners only, keeping the fighters readable
      [[0, 1], [w, -1]].forEach(function (side) {
        var x0 = side[0], d = side[1];
        c.save(); c.translate(x0, 0); c.scale(d, 1);
        c.fillStyle = 'rgba(5,7,12,.88)';
        c.fillRect(0, h - 35, 230, 35);
        for (var k = 0; k < 4; k++) c.fillRect(20 + k * 58, h - 92 + k * 8, 13, 92 - k * 8);
        c.fillRect(0, h - 77, 220, 10);
        c.restore();
      });
    }
  }

  function personTex(scene, variant, react) {
    var key = 'stage_person_' + variant + '_' + (react ? 1 : 0);
    return canvasTex(scene, key, 128, 192, function (c) {
      var coats = ['#6b4b45', '#3f5870', '#65603f', '#5c4768', '#3d6560', '#775b37'];
      var skins = ['#a8795f', '#6f4c3c', '#c49a7c', '#8a5d45', '#4f382f', '#b98568'];
      var coat = coats[variant % 6];
      c.lineCap = 'round';
      c.strokeStyle = '#171a23'; c.lineWidth = 17;
      c.beginPath(); c.moveTo(52, 126); c.lineTo(49, 183); c.moveTo(76, 126); c.lineTo(80, 183); c.stroke();
      c.strokeStyle = coat; c.lineWidth = 15;
      c.beginPath();
      if (react) { c.moveTo(43, 76); c.lineTo(24, 47); c.lineTo(18, 22); c.moveTo(85, 76); c.lineTo(106, 46); c.lineTo(111, 18); }
      else { c.moveTo(43, 76); c.lineTo(32, 105); c.lineTo(35, 132); c.moveTo(85, 76); c.lineTo(95, 106); c.lineTo(92, 130); }
      c.stroke();
      c.fillStyle = coat; c.beginPath(); c.moveTo(42, 65); c.quadraticCurveTo(64, 53, 86, 65); c.lineTo(94, 139); c.lineTo(34, 139); c.closePath(); c.fill();
      c.fillStyle = skins[variant % 6]; c.beginPath(); c.arc(64, 43, 17, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#17151a'; c.beginPath(); c.arc(64, 39, 17, Math.PI, Math.PI * 2); c.fill();
      if (variant % 3 === 0) { c.fillStyle = '#2c3445'; c.fillRect(46, 24, 36, 12); c.fillRect(60, 34, 29, 5); }
      if (react) { c.fillStyle = '#211719'; c.beginPath(); c.ellipse(64, 51, 4, 5, 0, 0, Math.PI * 2); c.fill(); }
    });
  }

  function softTex(scene) {
    return canvasTex(scene, 'stage_soft', 128, 128, function (c) {
      var g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
  }

  function Stage(scene, data, base) {
    this.scene = scene; this.data = data; this.base = base;
    this.time = 0; this.cam = 0; this.zoom = 0; this.waves = []; this.items = [];
    this.crowd = []; this.lights = []; this.projectiles = []; this.art = {};
    this.throwT = data.thrown ? data.thrown.firstDelay || 5 : 99;
    var self = this;
    scene.bg.clear();
    scene.bg.setVisible(false);
    this.soft = softTex(scene);

    var paths = [];
    function want(p) { if (p && paths.indexOf(p) < 0) paths.push(p); }
    (data.layers || []).forEach(function (l) {
      if (scene.sfStageArt.indexOf(l.image) >= 0) want(l.image);
      if (l.sprite) l.sprite.variants.forEach(function (v) { (v.idle || []).concat(v.react || []).forEach(function (p) { if (scene.sfStageArt.indexOf(p) >= 0) want(p); }); });
    });
    if (data.thrown) data.thrown.objects.forEach(function (o) { if (scene.sfStageArt.indexOf(o.image) >= 0) want(o.image); });

    (data.layers || []).forEach(function (l) {
      if (l.type === 'crowd') self.buildCrowd(l);
      else if (l.type === 'lights') self.buildLights(l);
      else {
        var key = canvasTex(scene, 'stage_' + data.id + '_' + l.id, Math.min(l.width, 1760), l.height, function (c, w, h) { drawPlaceholder(c, w, h, l.placeholder); });
        var im = scene.add.image(l.x, l.y, key).setOrigin(l.anchor[0], l.anchor[1]).setDepth(l.depth);
        im.setDisplaySize(l.width, l.height);
        self.items.push({ obj: im, x: l.x, y: l.y, parallax: l.parallax, alpha: l.alpha == null ? 1 : l.alpha });
        if (paths.indexOf(l.image) >= 0) self.load(l.image, function (k) { im.setTexture(k).setDisplaySize(l.width, l.height); });
      }
    });

    // Fade reflections toward the bottom of the screen.
    var fade = canvasTex(scene, 'stage_refl_fade', 4, 128, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(17,19,27,0)'); g.addColorStop(1, 'rgba(17,19,27,.92)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    var gy = data.groundY || 612;
    this.reflFade = scene.add.image(640, gy, fade).setOrigin(0.5, 0).setDisplaySize(1760, 720 - gy).setDepth((data.reflection || {}).depth + 0.5 || 8.5);
    this.reflections = [scene.add.image(0, 0, this.soft), scene.add.image(0, 0, this.soft)];
    this.reflections.forEach(function (im) { im.setDepth((data.reflection || {}).depth || 8).setVisible(false); });

    this.haze = [];
    var r = rng(42);
    if (data.haze && data.haze.enabled) for (var i = 0; i < data.haze.count; i++) {
      var h = scene.add.image(r() * 1280, 440 + r() * 190, this.soft).setDepth(data.haze.depth).setAlpha(data.haze.alpha);
      h.setTint(parseInt(data.haze.color.slice(1), 16)).setDisplaySize(380 + r() * 300, 70 + r() * 70);
      this.haze.push({ obj: h, x: h.x, speed: 8 + r() * 14 });
    }
    this.steam = [];
    (data.steam || []).forEach(function (s) {
      for (var j = 0; j < 9; j++) {
        var im = scene.add.image(s.x, s.y, self.soft).setDepth(6.5).setTint(0xc6cedb);
        self.steam.push({ obj: im, src: s, phase: j / 9 });
      }
    });
    this.rainG = scene.add.graphics().setDepth((data.rain || {}).depth || 21);
    this.rain = [];
    if (data.rain && data.rain.enabled) for (var k = 0; k < data.rain.count; k++) this.rain.push({ x: r() * 1500 - 110, y: r() * 720, v: 480 + r() * 260, l: 9 + r() * 13 });
    this.objG = scene.add.graphics().setDepth(18);

    // Separate camera keeps the HUD fixed while the world camera pans and zooms.
    this.main = scene.cameras.main;
    this.ui = scene.cameras.add(0, 0, 1280, 720);
    this.splitCameras();
    scene.events.on('postupdate', this.splitCameras, this);
    scene.events.on('prerender', this.splitCameras, this);
  }

  Stage.prototype.load = function (path, cb) {
    var self = this, key = 'stage_art_' + this.data.id + '_' + path;
    if (this.scene.textures.exists(key)) { cb(key); return; }
    if (!this.art[path]) {
      this.art[path] = [];
      var img = new Image();
      img.onload = function () {
        if (!self.scene.textures.exists(key)) self.scene.textures.addImage(key, img);
        self.art[path].forEach(function (f) { f(key); });
        self.art[path] = { key: key };
      };
      img.src = this.base + path;
    }
    if (Array.isArray(this.art[path])) this.art[path].push(cb);
    else cb(this.art[path].key);
  };

  Stage.prototype.isUI = function (o) {
    return o.depth >= 30 || !!o.sfUI;
  };
  Stage.prototype.splitCameras = function () {
    var list = this.scene.children.list;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      o.cameraFilter = this.isUI(o) ? this.main.id : this.ui.id;
    }
  };

  Stage.prototype.buildCrowd = function (l) {
    var self = this, r = rng(l.count * 31 + l.depth), s = l.sprite;
    var avail = this.scene.sfStageArt;
    var positions = [];
    var left = -80, right = 1360;
    for (var i = 0; i < l.count; i++) {
      var x;
      if (l.gapCenter) {
        var half = Math.ceil(l.count / 2);
        if (i < half) x = 640 - l.gapCenter / 2 - i * (640 - l.gapCenter / 2) / Math.max(1, half - 1);
        else x = 640 + l.gapCenter / 2 + (i - half) * (640 - l.gapCenter / 2) / Math.max(1, l.count - half - 1);
      } else x = left + (right - left) * i / Math.max(1, l.count - 1);
      positions.push(x + (r() - 0.5) * 28);
    }
    positions.forEach(function (x, i) {
      var v = Math.floor(r() * 6), vi = i % s.variants.length, def = s.variants[vi];
      var im = self.scene.add.image(x, l.y, personTex(self.scene, v, false)).setOrigin(s.anchor[0], s.anchor[1]).setDepth(l.depth);
      var m = { obj: im, x: x, y: l.y + (r() - 0.5) * 8, layer: l, v: v, phase: r() * 6.28, scale: l.scale * (0.9 + r() * 0.2), idle: [], react: [] };
      if (l.tint) im.setTint(parseInt(l.tint, 16)).setTintMode ? null : null;
      im.setFlipX(x > 640);
      ['idle', 'react'].forEach(function (kind) {
        var arr = def[kind] || [];
        if (arr.length && arr.every(function (p) { return avail.indexOf(p) >= 0; })) {
          arr.forEach(function (p, j) { self.load(p, function (k) { m[kind][j] = k; }); });
        }
      });
      self.crowd.push(m);
      self.items.push({ obj: im, x: x, y: m.y, parallax: l.parallax, crowd: m });
    });
    // Crowd textures above are full color; darken them with a multiply tint that keeps detail.
    self.crowd.forEach(function (m) {
      if (m.layer !== l) return;
      m.obj.setTint(l.tint ? 0x8a91a5 : 0xb0b4c0);
    });
  };

  Stage.prototype.buildLights = function (l) {
    var self = this, scene = this.scene;
    var add = Phaser.BlendModes.ADD;
    var key = canvasTex(scene, 'stage_' + this.data.id + '_' + l.id, l.width, l.height, function (c, w, h) {
      (l.cones || []).forEach(function (cone) {
        var x = cone.x + (w - 1280) / 2, y = cone.y + (h - 720);
        for (var ring = 12; ring >= 1; ring--) {
          var sp = cone.spread * ring / 12;
          var len = cone.length;
          var ex = x + Math.cos(cone.angle) * len, ey = y + Math.sin(cone.angle) * len;
          var g = c.createLinearGradient(x, y, ex, ey);
          var rgb = [1, 3, 5].map(function (i) { return parseInt(cone.color.slice(i, i + 2), 16); }).join(',');
          g.addColorStop(0, 'rgba(' + rgb + ',' + (cone.alpha * 0.16) + ')');
          g.addColorStop(0.45, 'rgba(' + rgb + ',' + (cone.alpha * 0.09) + ')');
          g.addColorStop(1, 'rgba(' + rgb + ',0)');
          c.fillStyle = g; c.beginPath(); c.moveTo(x, y);
          c.lineTo(x + Math.cos(cone.angle - sp) * len, y + Math.sin(cone.angle - sp) * len);
          c.lineTo(x + Math.cos(cone.angle + sp) * len, y + Math.sin(cone.angle + sp) * len);
          c.closePath(); c.fill();
        }
        var rgb2 = [1, 3, 5].map(function (i) { return parseInt(cone.color.slice(i, i + 2), 16); }).join(',');
        var gl = c.createRadialGradient(x, y, 1, x, y, 65);
        gl.addColorStop(0, 'rgba(' + rgb2 + ',.9)'); gl.addColorStop(0.2, 'rgba(' + rgb2 + ',.35)'); gl.addColorStop(1, 'rgba(' + rgb2 + ',0)');
        c.fillStyle = gl; c.fillRect(x - 65, y - 65, 130, 130);
      });
    });
    var im = scene.add.image(l.x, l.y, key).setOrigin(l.anchor[0], l.anchor[1]).setDepth(l.depth).setBlendMode(add).setAlpha(l.alpha == null ? 1 : l.alpha);
    im.setDisplaySize(l.width, l.height);
    this.items.push({ obj: im, x: l.x, y: l.y, parallax: l.parallax, light: true, alpha: l.alpha == null ? 1 : l.alpha });
    if (l.image && scene.sfStageArt.indexOf(l.image) >= 0) this.load(l.image, function (k) { im.setTexture(k).setDisplaySize(l.width, l.height); });
    // Light pools reflected on the wet street.
    (l.cones || []).forEach(function (cone) {
      var endX = cone.x + Math.cos(cone.angle) * cone.length * 0.55;
      var pool = scene.add.image(endX, (self.data.groundY || 612) + 20, self.soft).setDepth(7).setBlendMode(add).setAlpha(0.18);
      pool.setTint(parseInt(cone.color.slice(1), 16)).setDisplaySize(620, 90);
      self.items.push({ obj: pool, x: endX, y: pool.y, parallax: 1 });
      var streak = scene.add.image(cone.x, (self.data.groundY || 612) + 38, self.soft).setDepth(7.1).setBlendMode(add).setAlpha(0.14);
      streak.setTint(parseInt(cone.color.slice(1), 16)).setDisplaySize(45, 120);
      self.items.push({ obj: streak, x: cone.x, y: streak.y, parallax: l.parallax });
    });
  };

  Stage.prototype.reset = function () {
    var self = this;
    this.projectiles.forEach(function (p) { if (p.img) p.img.destroy(); });
    this.projectiles = []; this.waves = []; this.zoom = 0;
    this.throwT = this.data.thrown ? (this.data.thrown.firstDelay || 5) : 99;
    if (this.objG) this.objG.clear();
    [this.scene.p1, this.scene.p2].forEach(function () {});
    return self;
  };

  Stage.prototype.react = function (x, kind) {
    var c = this.data.crowdReaction || {};
    var ko = kind === 'ko';
    this.waves.push({ x: x, t: 0, speed: c.waveSpeed || 1100, duration: ko ? (c.koDuration || 2.2) : (c.duration || 0.9), power: ko ? 1.3 : 1 });
    if (this.waves.length > 6) this.waves.shift();
    var cam = this.data.camera || {};
    var z = ko ? cam.koZoom : kind === 'knockdown' ? cam.knockdownZoom : cam.heavyZoom;
    this.zoom = Math.max(this.zoom, z || 0);
    if (root.SFStageSound) root.SFStageSound('crowd');
  };

  Stage.prototype.throwObject = function (typeId) {
    var d = this.data.thrown, s = this.scene;
    if (!d || !s.p1) return null;
    var def = d.objects.filter(function (o) { return o.id === typeId; })[0] || pickRand(d.objects);
    var dir = Math.random() < 0.5 ? 1 : -1;
    var target = pickRand([s.p1, s.p2]);
    var gy = this.data.groundY || 612;
    var aim = Math.random() < 0.7;
    var x0 = dir > 0 ? -40 : 1320;
    var y0 = 420 + Math.random() * 70;
    var p = { def: def, t: 0, duration: d.flightTime, dir: dir, x0: x0, y0: y0,
      x1: dir > 0 ? 1320 : -40, y1: 430 + Math.random() * 100,
      arc: d.arcHeight, spin: def.spin, g0: gy - 35, g1: gy + 5, done: false };
    if (aim) {
      // Cross the whole screen, passing through the target fighter's body height.
      var u = Math.max(0.15, Math.min(0.85, (target.x - x0) / (p.x1 - x0)));
      var desired = target.y - 140 - (Math.random() < 0.3 ? 45 : 0);
      p.y1 = (desired - y0 * (1 - u) + 4 * p.arc * u * (1 - u)) / u;
      p.y1 = Math.max(250, Math.min(650, p.y1));
    }
    if (def.image && s.sfStageArt.indexOf(def.image) >= 0) {
      p.img = s.add.image(-100, -100, this.soft).setDepth(19).setVisible(false);
      this.load(def.image, function (k) { if (p.img && p.img.active) p.img.setTexture(k).setOrigin(def.anchor[0], def.anchor[1]).setDisplaySize(def.width, def.height).setVisible(true); });
    }
    this.projectiles.push(p);
    if (root.SFX) root.SFX.play('whiff', { strength: 0.5 });
    return p;
  };

  Stage.prototype.impact = function (p, f) {
    p.done = true;
    var pos = projectileAt(p, p.t);
    if (root.SFX) root.SFX.play(f ? 'hit_body' : 'step', { strength: 0.65 });
    this.scene.spark(pos.x, pos.y, f ? 0xcfe6ff : 0x8a8175);
    if (f) {
      // Crowd objects never knock a fighter out.
      f.health = Math.max(1, f.health - p.def.damage);
      f.attack = null; f.blocking = false; f.parry = null;
      f.state = 'hit'; f.stun = 0.22; f.reactT = 0.27; f.hitAnimDur = 0.22;
      f.reactAnim = 'hit_body_light'; f.react = 'body'; f.animKey = '';
      f.vx = p.dir * 60;
    }
  };

  Stage.prototype.update = function (dt) {
    var s = this.scene, d = this.data, self = this;
    if (s.settingsOpen) dt = 0;
    this.time += dt;
    var t = this.time;
    var fighters = [s.p1, s.p2].filter(Boolean);

    var active = s.mode === 'fight' && !s.roundOver && s.intro <= 0 && !s.grapple && !s.bq && !s.gun;
    if (d.thrown && d.thrown.enabled && active && dt > 0) {
      this.throwT -= dt;
      if (this.throwT <= 0) {
        if (this.projectiles.length < d.thrown.maxActive) this.throwObject();
        this.throwT = d.thrown.interval[0] + Math.random() * (d.thrown.interval[1] - d.thrown.interval[0]);
      }
    }
    if (active && dt > 0) {
      this.projectiles.forEach(function (p) {
        p.t += dt;
        var q = projectileAt(p, p.t);
        for (var i = 0; i < fighters.length; i++) {
          var f = fighters[i];
          if (f.down > 0 || f.getUp > 0 || f.invuln > 0 || f.inGrapple || f.state === 'ko') continue;
          var top = f.y - (f.crouch ? 165 : 235);
          if (Math.abs(q.x - f.x) < 38 && q.y > top && q.y < f.y - 15) { self.impact(p, f); return; }
        }
        if (q.y >= q.ground) self.impact(p, null);
        else if (p.t >= p.duration) p.done = true;
      });
      this.projectiles = this.projectiles.filter(function (p) { if (p.done && p.img) p.img.destroy(); return !p.done; });
    }

    // Camera follows the midpoint between fighters.
    var cm = d.camera || {};
    if (fighters.length === 2) {
      var mid = (fighters[0].x + fighters[1].x) / 2;
      var target = Math.max(-cm.maxPan, Math.min(cm.maxPan, (mid - 640) * cm.follow));
      this.cam += (target - this.cam) * (1 - Math.exp(-(cm.smoothing || 4) * dt));
    }
    this.zoom *= Math.exp(-4.5 * dt);
    if (this.zoom < 0.0005) this.zoom = 0;
    var z = 1 + this.zoom;
    this.main.setZoom(z);
    this.main.scrollX = this.cam;
    // Anchor zoom near the ground so the floor stays in frame.

    this.waves.forEach(function (w) { w.t += dt; });
    this.waves = this.waves.filter(function (w) { return w.t < w.duration + 2; });

    this.items.forEach(function (it) {
      var o = it.obj;
      // Camera already moves every object by -cam; compensate for slower/faster layers.
      o.x = it.x + self.cam * (1 - it.parallax);
      if (it.light) o.setAlpha(it.alpha * (0.96 + Math.sin(t * 3.1) * 0.025 + Math.sin(t * 7.3) * 0.015));
      if (it.crowd) {
        var m = it.crowd, wv = crowdWave(self.waves, m.x);
        o.y = it.y - wv * 13 + Math.sin(t * 2.2 + m.phase) * 1.5;
        o.setAngle(Math.sin(t * 1.7 + m.phase) * 1.8 + (wv ? Math.sin(t * 15 + m.phase) * 5 * wv : 0));
        var idle = m.idle, react = m.react;
        var key;
        if (wv > 0.15 && react.length) key = react[Math.floor(t * m.layer.sprite.fps + m.phase) % react.length];
        else if (wv <= 0.15 && idle.length) key = idle[Math.floor(t * m.layer.sprite.fps + m.phase) % idle.length];
        else if (wv > 0.15) key = personTex(s, m.v, true);
        else key = personTex(s, m.v, false);
        if (key && o.texture.key !== key) o.setTexture(key);
        o.setDisplaySize(m.layer.sprite.frameWidth * m.scale, m.layer.sprite.frameHeight * m.scale);
      }
    });

    this.haze.forEach(function (h) {
      h.x += h.speed * dt; if (h.x > 1600) h.x -= 1920;
      h.obj.x = h.x + self.cam * 0.3;
    });
    this.steam.forEach(function (st) {
      var u = (t * 0.22 + st.phase) % 1;
      st.obj.x = st.src.x + Math.sin(u * 5 + st.phase * 6) * 15 + u * 35 + self.cam * 0.2;
      st.obj.y = st.src.y - u * 190;
      st.obj.setDisplaySize(35 + u * 110, 35 + u * 110);
      st.obj.setAlpha(Math.sin(Math.PI * u) * 0.19);
    });

    var gy = d.groundY || 612;
    this.reflections.forEach(function (im, i) {
      var f = fighters[i];
      if (!f || !d.reflection || !d.reflection.enabled || !f.sprite.visible) { im.setVisible(false); return; }
      im.setTexture(f.sprite.texture.key).setOrigin(f.sprite.originX, f.sprite.originY).setFlipX(f.sprite.flipX);
      im.setDisplaySize(f.sprite.displayWidth, f.sprite.displayHeight * d.reflection.scaleY);
      im.setScale(im.scaleX, -Math.abs(im.scaleY));
      im.setPosition(f.x, gy + (gy - f.y) * 0.3).setAlpha(d.reflection.alpha).setVisible(true);
      im.setTint(0x9aacc8);
    });
    this.reflFade.x = 640;

    this.rainG.clear();
    if (d.rain && d.rain.enabled) {
      this.rainG.lineStyle(1.2, parseInt(d.rain.color.slice(1), 16), d.rain.alpha);
      this.rain.forEach(function (p) {
        p.y += p.v * dt; p.x -= p.v * 0.16 * dt;
        if (p.y > 730) { p.y = -20; p.x = Math.random() * 1500 - 110; }
        var x = p.x + self.cam * 0.1;
        self.rainG.lineBetween(x, p.y, x - p.l * 0.16, p.y + p.l);
      });
    }

    var g = this.objG; g.clear();
    this.projectiles.forEach(function (p) {
      var q = projectileAt(p, p.t);
      var h = Math.max(0, q.ground - q.y);
      g.fillStyle(0x000000, d.thrown.shadowAlpha * Math.max(0.25, 1 - h / 450));
      g.fillEllipse(q.x, q.ground, Math.max(12, 34 - h * 0.04), 7);
      if (p.img && p.img.visible) { p.img.setPosition(q.x, q.y).setRotation(q.rot); return; }
      var co = Math.cos(q.rot), si = Math.sin(q.rot);
      var pts = function (arr) { return arr.map(function (a) { return { x: q.x + a[0] * co - a[1] * si, y: q.y + a[0] * si + a[1] * co }; }); };
      if (p.def.id === 'water_bottle') {
        g.fillStyle(parseInt(p.def.color.slice(1), 16), 0.9);
        g.fillPoints(pts([[-7,-12],[7,-12],[7,16],[-7,16]]), true);
        g.fillStyle(0x2e6f9e, 1); g.fillPoints(pts([[-4,-19],[4,-19],[4,-12],[-4,-12]]), true);
        g.fillStyle(0xe8f4fa, 0.8); g.fillPoints(pts([[-7,0],[7,0],[7,5],[-7,5]]), true);
      } else {
        g.fillStyle(parseInt(p.def.color.slice(1), 16), 1);
        g.fillPoints(pts([[-14,-5],[-7,-15],[5,-13],[15,-4],[12,10],[0,15],[-12,10]]), true);
        g.lineStyle(2, 0x51483c, 0.9); g.lineBetween(q.x - 6, q.y - 5, q.x + 6, q.y + 5);
      }
    });
    this.splitCameras();
  };

  function mount(scene, id) {
    id = id || 'chicago';
    var base = 'stages/' + id + '/';
    return fetch(base + 'stage.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('stage ' + r.status); return r.json(); }).then(function (data) {
      // Optional art.json lists delivered art. Absence means use the built-in scenery.
      var art = data.availableArt || [];
      var ready = data.artManifest ? fetch(base + data.artManifest, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
      return ready.then(function (m) {
        scene.sfStageArt = m && Array.isArray(m.files) ? m.files : art;
        scene.stage = new Stage(scene, data, base);
        // Pointer checks: the UI camera is separate, so route it as well.
        return scene.stage;
      });
    }).catch(function (e) { console.warn('Stage unavailable; using default background.', e); return null; });
  }

  var lastCrowd = 0;
  root.SFStageSound = function () {
    var now = Date.now();
    if (now - lastCrowd < 700 || !root.SFX) return;
    lastCrowd = now;
    root.SFX.play('crowd_ooh', { strength: 0.65 });
  };
  root.SFAudioSamples = ['crowd_ooh'];

  var api = { mount: mount, projectileAt: projectileAt, crowdWave: crowdWave };
  root.SFStages = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
