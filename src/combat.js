// Combat systems for Street Fight: hit-reaction checklist, grapples, block/parry, guard stamina.
// Pure logic (no Phaser/DOM) so node can unit test it. See DESIGN-COMBAT.md.
(function (root) {
  'use strict';
  var ST = root.SFStyles || (typeof require !== 'undefined' ? require('./styles.js') : null);
  var L = root.SFLogic || (typeof require !== 'undefined' ? require('./logic.js') : null);

  var PAIR = ['executive', 'bruiser'];
  var ZONES = ['head', 'body', 'arm_L', 'arm_R', 'leg_L', 'leg_R'];
  var STRENGTHS = ['light', 'heavy'];

  // Per-body feel. Same hit, different reaction.
  var BODY = {
    executive: { taken: { head: 1.10, body: 1.05, arm: 1.00, leg: 1.00 }, stun: 1.10, daze: 1.25, knock: 1.15, heavyKnockdown: true, guardMax: 90, tackleStartup: 0.18, tackleDmg: 1.0, mass: 0.85 },
    bruiser:   { taken: { head: 0.90, body: 0.85, arm: 0.95, leg: 0.95 }, stun: 0.85, daze: 0.75, knock: 0.70, heavyKnockdown: false, guardMax: 120, tackleStartup: 0.22, tackleDmg: 1.2, mass: 1.35 }
  };
  function body(char) { return BODY[char] || BODY.executive; }

  var GRAPPLES = {
    tackle:   { id: 'tackle', name: 'Tackle', kind: 'grapple', dmg: 8, limb: 4, level: 'mid' },
    hip_toss: { id: 'hip_toss', name: 'Hip toss', kind: 'grapple', dmg: 12, limb: 4, level: 'mid' }
  };

  // Every move a character can throw: normals, crouch normals, command normals, specials, grapples.
  function movesFor(char) {
    var style = ST.getStyle(ST.FIGHTER_STYLE[char]);
    var ids = [];
    function add(id) { if (id && ids.indexOf(id) < 0) ids.push(id); }
    ['S', 'T', 'X', 'O'].forEach(function (b) { add(style.normals[b]); add(style.crouch[b]); });
    Object.keys(style.commands).forEach(function (k) { add(style.commands[k]); });
    var out = ids.map(function (id) {
      var m = ST.moveById(id);
      var btn = m.button;
      // find the button this style actually uses for the move
      ['S', 'T', 'X', 'O'].forEach(function (b) { if (style.normals[b] === id || style.crouch[b] === id) btn = b; });
      Object.keys(style.commands).forEach(function (k) { if (style.commands[k] === id) btn = k.split('+')[1]; });
      m.button = btn;
      m.special = false;
      return m;
    });
    (style.specials || []).forEach(function (sp) {
      var m = ST.moveById(sp.move, sp.button || sp.buttons[0]);
      m.id = 'special:' + sp.name;
      m.name = sp.name;
      m.dmg *= sp.dmg || 1.5;
      m.special = true;
      out.push(m);
    });
    out.push(Object.assign({}, GRAPPLES.tackle));
    out.push(Object.assign({}, GRAPPLES.hip_toss));
    return out;
  }

  function leftSide(button) { return button === 'S' || button === 'X'; }

  // Zones a move can reach (L2 aiming lets any strike go high/mid/low).
  function zonesFor(move) {
    if (move.kind === 'grapple') return ['body'];
    var z = ['head', 'body'];
    if (leftSide(move.button)) z.push('leg_R'); else z.push('leg_L');
    // the other leg is reachable when the same button is a kick from the other side? keep both legs reachable via L2 low + side
    z.push(leftSide(move.button) ? 'leg_L' : 'leg_R');
    if (move.kind !== 'kick') { z.push('arm_L'); z.push('arm_R'); }
    else { /* mid kicks can catch an extended kicking leg: already covered by leg zones */ }
    return ZONES.filter(function (x) { return z.indexOf(x) >= 0; });
  }

  function zoneGroup(zone) { return zone.split('_')[0]; }

  // Pick the zone a strike lands on.
  // level: high|mid|low. defender: { attack: {button, kind}|null }
  function resolveZone(move, level, button, defender) {
    level = level || move.level || 'mid';
    var left = leftSide(button || move.button);
    if (level === 'low') return left ? 'leg_R' : 'leg_L';
    if (level === 'high') return 'head';
    var da = defender && defender.attack;
    if (da && !da.grapple) {
      var dLeft = leftSide(da.button);
      if (move.kind !== 'kick' && (da.kind === 'punch' || da.kind === 'special')) return dLeft ? 'arm_L' : 'arm_R';
      if (move.kind === 'kick' && da.kind === 'kick') return dLeft ? 'leg_L' : 'leg_R';
    }
    return 'body';
  }

  function isHeavy(move, defender, zone) {
    if (move.special || move.dmg >= 10) return true;
    if (defender && defender.limbs && zone !== 'head' && zone !== 'body') {
      var key = zone.charAt(zone.length - 1).toLowerCase() + (zone.indexOf('arm') === 0 ? 'Arm' : 'Leg');
      var st = L.limbStage(defender.limbs[key]);
      if (st === 'damaged' || st === 'broken') return true;
    }
    return false;
  }

  function reactionAnim(zone, strength) { return 'hit_' + zone + '_' + strength; }

  function hinderFor(move, zone, strength, defenderChar) {
    var g = zoneGroup(zone);
    if (move.knockdown || move.launch) return 'knockdown';
    if (strength === 'heavy' && (move.id === 'haymaker' || move.id === 'backKick') ) return body(defenderChar).heavyKnockdown ? 'knockdown' : (g === 'head' ? 'daze' : 'stagger');
    if (g === 'head') return strength === 'heavy' ? 'daze' : 'none';
    if (g === 'body') return strength === 'heavy' ? 'winded' : 'none';
    if (g === 'leg') return 'limp';
    if (g === 'arm') return 'arm_weakness';
    return 'none';
  }

  // Build the full checklist: attacker -> move -> zone -> defender -> row.
  function buildReactionTable(chars) {
    chars = chars || PAIR;
    var table = {};
    chars.forEach(function (att) {
      table[att] = {};
      movesFor(att).forEach(function (m) {
        table[att][m.id] = {};
        zonesFor(m).forEach(function (zone) {
          table[att][m.id][zone] = {};
          chars.forEach(function (def) {
            var cell = {};
            STRENGTHS.forEach(function (strength) {
              var b = body(def);
              var g = zoneGroup(zone);
              if (m.kind === 'grapple') {
                cell[strength] = {
                  anim: m.id === 'tackle' ? 'tackled_takedown' : 'hip_tossed',
                  attackerAnim: m.id === 'tackle' ? 'tackle_shoot' : 'hip_toss',
                  damage: round1(m.dmg * b.taken.body * (m.id === 'tackle' ? b.tackleDmg : 1)),
                  hitstun: 0, hinder: 'knockdown', failAnim: 'hip_toss_sprawl', failAttackerAnim: m.id === 'tackle' ? 'parried_stagger' : 'hip_toss_fail'
                };
                return;
              }
              var dmg = m.dmg * b.taken[g] * (g === 'head' ? 1.1 : g === 'arm' ? 0.8 : g === 'leg' ? 0.9 : 1);
              var hinder = hinderFor(m, zone, strength, def);
              cell[strength] = {
                anim: hinder === 'knockdown' ? 'tackled_takedown' : reactionAnim(zone, strength),
                damage: round1(dmg),
                hitstun: round2((m.hitstun || 0.3) * b.stun * (strength === 'heavy' ? 1.15 : 1)),
                knock: Math.round((m.knock || 100) * b.knock),
                hinder: hinder
              };
            });
            table[att][m.id][zone][def] = cell;
          });
        });
      });
    });
    return table;
  }
  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }

  var TABLE = null;
  function reactionTable() { if (!TABLE) TABLE = buildReactionTable(PAIR); return TABLE; }

  // Look up a row; falls back to body/light if something is unknown so the game never crashes.
  function lookupReaction(attChar, moveId, zone, defChar, strength) {
    var t = reactionTable();
    var a = t[attChar] || t.executive;
    var m = a[moveId] || a[Object.keys(a)[0]];
    var z = m[zone] || m.body || m[Object.keys(m)[0]];
    var d = z[defChar] || z.executive;
    return d[strength] || d.light;
  }

  // Returns list of gaps: every attacker x move x reachable zone x defender x strength must exist.
  function findGaps(chars) {
    chars = chars || PAIR;
    var t = buildReactionTable(chars);
    var gaps = [];
    chars.forEach(function (att) {
      movesFor(att).forEach(function (m) {
        zonesFor(m).forEach(function (zone) {
          chars.forEach(function (def) {
            STRENGTHS.forEach(function (s) {
              var row = t[att] && t[att][m.id] && t[att][m.id][zone] && t[att][m.id][zone][def] && t[att][m.id][zone][def][s];
              if (!row || !row.anim || !(row.damage >= 0) || !row.hinder) gaps.push([att, m.id, zone, def, s].join(' | '));
            });
          });
        });
      });
    });
    return gaps;
  }

  // ---------------- Guard / block / parry ----------------
  var GUARD = { chipFrac: 0.05, regen: 22, regenDelay: 0.6, breakStun: 0.9, parryWindow: 0.15, parryRecover: 0.3, parryStagger: 0.55, punishMult: 1.25 };
  var STAGE_COST = { fresh: 1, bruised: 1.25, damaged: 1.6, broken: 2 };
  var STAGE_PARRY = { fresh: 1, bruised: 0.85, damaged: 0.7, broken: 0 };

  function makeGuard(char) { var m = body(char).guardMax; return { stamina: m, max: m, sinceBlock: 99, broken: 0 }; }

  // Does this guard stop this level? guard: 'high'|'low'|null
  function guardStops(guard, level) {
    if (!guard) return false;
    if (level === 'low') return guard === 'low';
    if (level === 'high') return guard === 'high';
    return true;
  }

  function guardLimbStage(fighter, guard) {
    var keys = guard === 'low' ? ['lLeg', 'rLeg'] : ['lArm', 'rArm'];
    var order = ['fresh', 'bruised', 'damaged', 'broken'];
    var best = 'broken';
    keys.forEach(function (k) { var s = L.limbStage(fighter.limbs[k]); if (order.indexOf(s) < order.length && order.indexOf(s) < order.indexOf(best)) best = s; });
    return best;
  }

  function blockHit(guard, fighter, attackDmg, level) {
    var cost = (6 + 0.8 * attackDmg) * STAGE_COST[guardLimbStage(fighter, guard)];
    guard.stamina = Math.max(0, guard.stamina - cost);
    guard.sinceBlock = 0;
    var chip = attackDmg * GUARD.chipFrac;
    var broke = guard.stamina <= 0;
    if (broke) { guard.broken = GUARD.breakStun; guard.stamina = guard.max * 0.4; }
    return { chip: Math.round(chip * 100) / 100, broke: broke, stamina: guard.stamina };
  }

  function regenGuard(guard, dt, winded) {
    guard.sinceBlock += dt;
    if (guard.broken > 0) guard.broken -= dt;
    if (guard.sinceBlock >= GUARD.regenDelay) guard.stamina = Math.min(guard.max, guard.stamina + GUARD.regen * (winded ? 0.5 : 1) * dt);
  }

  function parryWindow(fighter, guard, dazed) {
    var w = GUARD.parryWindow * STAGE_PARRY[guardLimbStage(fighter, guard)];
    if (dazed) w *= 0.7;
    return w;
  }
  // parry: { t, guard } started when R1 tapped; t = seconds since tap
  function parryCatches(parry, fighter, level, dazed) {
    if (!parry) return false;
    var w = parryWindow(fighter, parry.guard, dazed);
    if (w <= 0 || parry.t > w) return false;
    return guardStops(parry.guard, level);
  }

  // ---------------- Grapples ----------------
  var GR = { tackleRange: 150, clinchRange: 105, tackleCounter: 0.18, tossAttempt: 0.3, tackleDown: 1.2, tossDown: 1.3 };

  // Defender state for tackle: { crouch, down, airborne, attack, dist }
  function resolveTackle(attChar, def) {
    if (def.dist > GR.tackleRange || def.down || def.airborne || def.getUp) return { result: 'whiff' };
    if (def.attack) return { result: 'stuffed' };
    if (def.sprawl) return { result: 'countered' };
    var b = body(def.char);
    return { result: 'takedown', damage: round1(GRAPPLES.tackle.dmg * b.taken.body * body(attChar).tackleDmg), down: GR.tackleDown };
  }

  // Hip toss: fails if stuffed, arms hurt, or lighter fighter tries to toss a heavier one who is not stunned or dazed.
  function resolveHipToss(att, def) {
    if (def.dist > GR.clinchRange || def.down || def.airborne || def.getUp) return { result: 'whiff' };
    if (def.attack || def.struck) return { result: 'fail', reason: 'stuffed' };
    var arms = ['lArm', 'rArm'].map(function (k) { return L.limbStage(att.limbs[k]); });
    if (arms.some(function (s) { return s === 'damaged' || s === 'broken'; })) return { result: 'fail', reason: 'weak_arms' };
    if (body(att.char).mass < body(def.char).mass && !(def.stun > 0 || def.dazed)) return { result: 'fail', reason: 'too_heavy' };
    return { result: 'success', damage: round1(GRAPPLES.hip_toss.dmg * body(def.char).taken.body), down: GR.tossDown };
  }

  // Paired animation frame for a shared clock.
  function pairedFrame(t, fps, frameCount) {
    return Math.max(0, Math.min(frameCount - 1, Math.floor(t * fps)));
  }

  // ---------------- Getting up: mashing ----------------
  // Each new face-button press removes 10% of the total lying + rising time, up to 40%.
  var GETUP_TIME = 0.5;
  var MASH_STEP = 0.10;
  var MASH_CAP = 0.40;
  function mashCount(inp) {
    if (!inp) return 0;
    return (inp.facePressed || []).filter(function (b) { return ['S', 'T', 'X', 'O'].indexOf(b) >= 0; }).length;
  }
  function mashGetUp(f, presses) {
    if (!f.recovery || f.recovery.done) {
      f.recovery = { total: Math.max(0, f.down) + (f.down > 0 ? GETUP_TIME : Math.max(0, f.getUp)), saved: 0, done: false };
    }
    var r = f.recovery;
    if (!presses) return 0;
    var cut = Math.min(r.total * MASH_STEP * presses, r.total * MASH_CAP - r.saved);
    if (cut <= 0) return 0;
    r.saved += cut;
    var left = cut;
    if (f.down > 0) {
      var d = Math.min(f.down, left);
      f.down -= d; left -= d;
      if (f.down <= 0) { f.down = 0; f.state = 'getup'; f.getUp = GETUP_TIME; }
    }
    if (left > 0 && f.getUp > 0) f.getUp = Math.max(0.0001, f.getUp - left);
    return cut;
  }

  // Shared paired-grapple frame and placement. Offsets come from the attacker's animation.
  function pairedPose(att, def, t, scale, minX, maxX) {
    if (!att || !att.pair || !att.offsets || !att.offsets.length) return null;
    var n = att.frames.length;
    var idx = Math.max(0, Math.min(n - 1, Math.floor((t + 1e-6) * att.fps)));
    var off = att.offsets[Math.min(idx, att.offsets.length - 1)];
    return { index: idx, defIndex: def ? Math.min(def.frames.length - 1, Math.round(idx * (def.frames.length - 1) / Math.max(1, n - 1))) : 0,
      dx: off.dx * scale, dy: off.dy * scale, front: off.front || 'attacker', defenderFlipX: att.pair.defenderFlipX !== false };
  }

  function placePair(ax, facing, pose) {
    var x = ax, ox = ax + facing * pose.dx;
    var lo = Math.min(x, ox), hi = Math.max(x, ox);
    var shift = 0;
    if (lo < 70) shift = 70 - lo;
    else if (hi > 1210) shift = 1210 - hi;
    return { ax: x + shift, dx: ox + shift };
  }

  // ---------------- Hinders ----------------
  function makeStatus() { return { headDmg: 0, daze: 0, winded: 0, windLock: 0, bodyHits: [] }; }
  // Apply hinder from a reaction row. Returns list of effects started.
  function applyHinder(f, hinder, dmg, zone, defChar) {
    var s = f.status || (f.status = makeStatus());
    var started = [];
    if (zone === 'head') {
      s.headDmg = Math.min(100, s.headDmg + dmg * 2);
      if (hinder === 'daze' || s.headDmg >= 30) { s.daze = 2.5 * body(defChar).daze; started.push('daze'); }
    }
    if (zone === 'body') {
      s.bodyHits.push(0);
      if (hinder === 'winded' || s.bodyHits.length >= 3) { s.windLock = 0.45; s.winded = 2.0; s.bodyHits = []; started.push('winded'); }
    }
    if (hinder === 'daze' && zone !== 'head' && s.daze <= 0) { s.daze = 2.5 * body(defChar).daze; started.push('daze'); }
    return started;
  }
  function tickStatus(f, dt) {
    var s = f.status; if (!s) return;
    if (s.daze > 0) s.daze -= dt;
    if (s.winded > 0) s.winded -= dt;
    if (s.windLock > 0) s.windLock -= dt;
    s.bodyHits = s.bodyHits.map(function (t) { return t + dt; }).filter(function (t) { return t < 2.5; });
    s.headDmg = Math.max(0, s.headDmg - 3 * dt);
  }

  // ---------------- Input mapping ----------------
  // Decide grapple intent from an input snapshot. Returns 'tackle' | 'hip_toss' | null.
  function grappleInput(inp, dir) {
    var fd = inp.faceDown || [];
    if ((fd.indexOf('S') >= 0 && fd.indexOf('X') >= 0) || (inp.pressed && inp.pressed.S && inp.X) || (inp.pressed && inp.pressed.X && inp.S)) return 'tackle';
    if ((fd.indexOf('T') >= 0 && fd.indexOf('O') >= 0) || (inp.pressed && inp.pressed.T && inp.O) || (inp.pressed && inp.pressed.O && inp.T)) return 'hip_toss';
    if (inp.pressed && inp.pressed.l1) return (dir === 'b' || dir === 'f' || dir === 'db' || dir === 'df') ? 'hip_toss' : 'tackle';
    return null;
  }

  // ---------------- Sprite manifest helpers ----------------
  // Normalize a v3 manifest into { anim: { frames: [paths relative to v3/<char>/], fps, loop, offsets } }
  function normalizeV3Manifest(json, char) {
    var out = {};
    if (!json) return out;
    var anims = json.characters ? ((json.characters[char] || {}).animations || {}) : (json.animations || json);
    Object.keys(anims).forEach(function (name) {
      var a = anims[name];
      if (!a || typeof a !== 'object') return;
      var frames = [];
      if (Array.isArray(a.files)) frames = a.files.slice();
      else if (Array.isArray(a.frames)) frames = a.frames.map(function (fr) { return typeof fr === 'string' ? fr : (fr.file || ''); });
      else if (typeof a.frames === 'number') for (var i = 0; i < a.frames; i++) frames.push(name + '/' + i + '.png');
      else if (typeof a.frameCount === 'number') for (var j = 0; j < a.frameCount; j++) frames.push(name + '/' + j + '.png');
      frames = frames.filter(Boolean).map(function (p) { return p.replace(/^\/?sprites\//, '').replace(new RegExp('^v3/' + char + '/'), '').replace(new RegExp('^' + char + '/'), ''); });
      if (frames.length) out[name] = { frames: frames, fps: a.fps || 12, loop: !!a.loop, offsets: (a.pair && a.pair.offsets) || a.offsets || null, pair: a.pair || null };
    });
    return out;
  }

  // Fallback chain from a wanted anim to existing sheet anims.
  var FALLBACK = {
    block_high: ['block'], block_low: ['block'], parry: ['block'], parried_stagger: ['hit_body', 'hit_head'],
    tackle_shoot: ['cross', 'jab'], tackled_takedown: ['knockdown', 'hit_body'],
    hip_toss: ['cross', 'wild_swing'], hip_tossed: ['knockdown'], hip_toss_fail: ['hit_body'], hip_toss_sprawl: ['block', 'idle'],
    tackle_sprawl: ['hip_toss_sprawl', 'block', 'idle'],
    limp_walk: ['walk'], dazed_idle: ['idle'], get_up: ['knockdown'], knockdown: ['tackled_takedown', 'knockdown'], crouch: ['block', 'idle']
  };
  function fallbackChain(anim) {
    if (FALLBACK[anim]) return [anim].concat(FALLBACK[anim]);
    var m = /^hit_(head|body|arm_[LR]|leg_[LR])_(light|heavy)$/.exec(anim);
    if (m) {
      var z = m[1];
      if (z === 'head') return [anim, 'hit_head', 'hit_body'];
      return [anim, 'hit_body', 'hit_head'];
    }
    return [anim, 'idle'];
  }

  var api = {
    PAIR: PAIR, ZONES: ZONES, BODY: BODY, GUARD: GUARD, GR: GR, GRAPPLES: GRAPPLES,
    movesFor: movesFor, zonesFor: zonesFor, resolveZone: resolveZone, isHeavy: isHeavy,
    buildReactionTable: buildReactionTable, reactionTable: reactionTable, lookupReaction: lookupReaction, findGaps: findGaps,
    makeGuard: makeGuard, guardStops: guardStops, blockHit: blockHit, regenGuard: regenGuard, parryWindow: parryWindow, parryCatches: parryCatches,
    resolveTackle: resolveTackle, resolveHipToss: resolveHipToss, pairedFrame: pairedFrame,
    makeStatus: makeStatus, applyHinder: applyHinder, tickStatus: tickStatus,
    pairedPose: pairedPose, placePair: placePair, mashGetUp: mashGetUp, mashCount: mashCount, grappleInput: grappleInput, normalizeV3Manifest: normalizeV3Manifest, fallbackChain: fallbackChain, body: body
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SFCombat = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
