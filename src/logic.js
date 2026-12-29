// Pure game logic for the street fighting game. No Phaser/DOM here, so node can unit test it.
(function (root) {
  'use strict';

  var BUTTONS = ['S', 'T', 'X', 'O']; // Square, Triangle, Cross, Circle
  var BUTTON_LIMB = { S: 'lArm', T: 'rArm', X: 'lLeg', O: 'rLeg' };
  var LIMBS = ['lArm', 'rArm', 'lLeg', 'rLeg'];
  var LIMB_NAMES = { lArm: 'Left arm', rArm: 'Right arm', lLeg: 'Left leg', rLeg: 'Right leg' };
  var BUTTON_NAMES = { S: 'Square', T: 'Triangle', X: 'X', O: 'Circle' };

  var LIMB_MAX = 100;
  var BRUISED_AT = 30;
  var DAMAGED_AT = 65;

  function makeLimbs() {
    var o = {};
    LIMBS.forEach(function (l) { o[l] = { dmg: 0, severed: false }; });
    return o;
  }

  // fresh | bruised | damaged | broken
  function limbStage(limb) {
    if (!limb || limb.severed) return 'broken';
    if (limb.dmg >= LIMB_MAX) return 'broken';
    if (limb.dmg >= DAMAGED_AT) return 'damaged';
    if (limb.dmg >= BRUISED_AT) return 'bruised';
    return 'fresh';
  }

  var STAGE_ATTACK = { fresh: 1, bruised: 0.7, damaged: 0, broken: 0 };
  var STAGE_SPEED = { fresh: 1, bruised: 0.75, damaged: 0.5, broken: 0 };
  var STAGE_TAKEN = { fresh: 1, bruised: 1.3, damaged: 1.6, broken: 1 };
  var STAGE_BLOCK = { fresh: 1, bruised: 0.8, damaged: 0.25, broken: 0 };

  function stageOf(fighter, limbKey) { return limbStage(fighter.limbs[limbKey]); }

  function attackMultiplier(fighter, button) {
    return STAGE_ATTACK[stageOf(fighter, BUTTON_LIMB[button])];
  }
  function attackSpeedMultiplier(fighter, button) {
    var s = STAGE_SPEED[stageOf(fighter, BUTTON_LIMB[button])];
    return s === 0 ? 0.5 : s;
  }
  function canAttackWith(fighter, button) {
    return STAGE_ATTACK[stageOf(fighter, BUTTON_LIMB[button])] > 0;
  }
  function limbAvailable(fighter, button) {
    return stageOf(fighter, BUTTON_LIMB[button]) !== 'broken';
  }

  // Apply limb damage. Returns new stage. Bleeding handled by caller.
  function damageLimb(fighter, limbKey, amount) {
    var limb = fighter.limbs[limbKey];
    if (limb.severed) return 'broken';
    var st = limbStage(limb);
    limb.dmg = Math.min(LIMB_MAX, limb.dmg + amount * STAGE_TAKEN[st]);
    return limbStage(limb);
  }

  function severLimb(fighter, limbKey) {
    fighter.limbs[limbKey].severed = true;
    fighter.limbs[limbKey].dmg = LIMB_MAX;
  }

  function brokenCount(fighter) {
    return LIMBS.filter(function (l) { return limbStage(fighter.limbs[l]) === 'broken'; }).length;
  }
  function hurtLimbCount(fighter) {
    return LIMBS.filter(function (l) { var s = limbStage(fighter.limbs[l]); return s === 'damaged' || s === 'broken'; }).length;
  }

  // Legs: limp grows with leg damage. 1 = normal.
  function moveSpeedMultiplier(fighter) {
    var legs = ['lLeg', 'rLeg'];
    var m = 1;
    legs.forEach(function (l) {
      var limb = fighter.limbs[l];
      var st = limbStage(limb);
      if (st === 'broken') m -= 0.35;
      else m -= 0.3 * (limb.dmg / LIMB_MAX);
    });
    return Math.max(0.3, m);
  }

  // Blocking uses the guard limbs. Arms guard high/mid, legs guard low.
  function blockEffectiveness(fighter, height) {
    var guard = height === 'low' ? ['lLeg', 'rLeg'] : ['lArm', 'rArm'];
    var best = 0;
    guard.forEach(function (l) { best = Math.max(best, STAGE_BLOCK[limbStage(fighter.limbs[l])]); });
    return best; // 0..1, fraction of damage prevented (before chip)
  }

  // Which limb a hit lands on, from attack height and the attacking button side.
  function targetLimb(height, button) {
    var left = button === 'S' || button === 'X';
    if (height === 'low') return left ? 'lLeg' : 'rLeg';
    if (height === 'high') return left ? 'lArm' : 'rArm';
    return left ? 'lArm' : 'rArm'; // mid hits the guard arm
  }

  // ---------- Battle queue ----------
  function rand(rng) { return rng ? rng() : Math.random(); }

  function makeSequence(len, rng) {
    var seq = [];
    for (var i = 0; i < len; i++) seq.push(BUTTONS[Math.floor(rand(rng) * BUTTONS.length)]);
    return seq;
  }

  // Input window for a prompt, shortened when the limb for that button is bruised/damaged.
  function inputWindow(baseMs, fighter, button) {
    var st = stageOf(fighter, BUTTON_LIMB[button]);
    if (st === 'bruised') return baseMs * 0.7;
    if (st === 'damaged') return baseMs * 0.55;
    return baseMs;
  }

  // Extra button a fighter must chord with when the required button's limb is lost.
  function chordPartner(seq, index, rng) {
    var req = seq[index];
    var pool = seq.filter(function (b, i) { return b !== req; });
    if (!pool.length) pool = BUTTONS.filter(function (b) { return b !== req; });
    return pool[Math.floor(rand(rng) * pool.length)];
  }

  // Evaluate one prompt.
  // pressed: array of buttons pressed together for this prompt.
  // Returns { ok: bool, reason: string }
  function judgePrompt(fighter, seq, index, pressed, partner) {
    var req = seq[index];
    pressed = pressed || [];
    var st = stageOf(fighter, BUTTON_LIMB[req]);
    if (st === 'broken') {
      var ok = pressed.indexOf(req) >= 0 && pressed.indexOf(partner) >= 0;
      return { ok: ok, reason: ok ? 'chord' : 'lost-limb' };
    }
    var ok2 = pressed.length >= 1 && pressed[0] === req;
    return { ok: ok2, reason: ok2 ? 'match' : 'miss' };
  }

  // Resolve a defender's answers against a sequence.
  // answers: array of { ok } per prompt.
  // Returns { matched, hits, returns }  returns = matched count (buttons granted for counter)
  function resolveDefense(answers) {
    var matched = answers.filter(function (a) { return a && a.ok; }).length;
    return { matched: matched, hits: answers.length - matched, returns: matched };
  }

  var MAX_CHAINS = 3;

  function BattleQueue(opts) {
    opts = opts || {};
    this.rng = opts.rng;
    this.baseWindow = opts.baseWindow || 900;
    this.reset();
  }
  BattleQueue.prototype.reset = function () {
    this.active = false;
    this.chain = 0;          // exchanges completed
    this.attacker = null;    // fighter id currently throwing the sequence
    this.defender = null;
    this.seq = [];
    this.index = 0;
    this.answers = [];
    this.partners = [];
    this.phase = 'idle';     // 'show' | 'input' | 'result' | 'idle'
    this.exhausted = false;
  };
  // Start: attacker throws a sequence of len.
  BattleQueue.prototype.start = function (attackerId, defenderId, len) {
    this.reset();
    this.active = true;
    this.attacker = attackerId;
    this.defender = defenderId;
    this.setSequence(makeSequence(len || 4, this.rng));
    this.phase = 'show';
  };
  BattleQueue.prototype.setSequence = function (seq, defenderFighter) {
    this.seq = seq.slice();
    this.index = 0;
    this.answers = [];
    var self = this;
    this.partners = seq.map(function (b, i) { return chordPartner(seq, i, self.rng); });
  };
  // Record defender answer for current prompt. Returns true when sequence finished.
  BattleQueue.prototype.answer = function (defenderFighter, pressed) {
    var res = judgePrompt(defenderFighter, this.seq, this.index, pressed, this.partners[this.index]);
    this.answers.push(res);
    this.index++;
    return this.index >= this.seq.length;
  };
  // Finish the exchange. Returns { matched, hits, returns, nextChain, exhausted, swap }
  BattleQueue.prototype.finishExchange = function () {
    var r = resolveDefense(this.answers);
    this.chain++;
    var exhausted = this.chain >= MAX_CHAINS;
    var swap = r.returns > 0 && !exhausted;
    var out = { matched: r.matched, hits: r.hits, returns: r.returns, chain: this.chain, exhausted: exhausted, swap: swap };
    if (swap) {
      var a = this.attacker; this.attacker = this.defender; this.defender = a;
      this.setSequence(makeSequence(r.returns, this.rng));
      this.phase = 'show';
    } else {
      this.active = false;
      this.phase = 'idle';
      this.exhausted = exhausted;
    }
    return out;
  };

  // Quick rag sequence for bleeding.
  function ragSequence(rng) { return makeSequence(3, rng); }

  // Gun last stand allowed when near full maim.
  function canLastStand(fighter) {
    return !fighter.gunUsed && (brokenCount(fighter) >= 2 || (fighter.health <= fighter.maxHealth * 0.2 && hurtLimbCount(fighter) >= 2));
  }

  var SPECIALS = {
    executive: [
      { name: 'Boardroom Rush', seq: ['S', 'S', 'T'], dmg: 16, limb: 14 },
      { name: 'Hostile Takeover', seq: ['T', 'X', 'O'], dmg: 18, limb: 12 },
      { name: 'Closing Bell', seq: ['X', 'S', 'O'], dmg: 14, limb: 20 }
    ],
    bruiser: [
      { name: 'Chain Swing', seq: ['T', 'T', 'S'], dmg: 18, limb: 16 },
      { name: 'Bear Hug Slam', seq: ['S', 'O', 'X'], dmg: 20, limb: 10 },
      { name: 'Back Alley Stomp', seq: ['X', 'X', 'T'], dmg: 15, limb: 22 }
    ]
  };

  var api = {
    BUTTONS: BUTTONS, BUTTON_LIMB: BUTTON_LIMB, LIMBS: LIMBS, LIMB_NAMES: LIMB_NAMES, BUTTON_NAMES: BUTTON_NAMES,
    LIMB_MAX: LIMB_MAX, BRUISED_AT: BRUISED_AT, DAMAGED_AT: DAMAGED_AT, MAX_CHAINS: MAX_CHAINS,
    makeLimbs: makeLimbs, limbStage: limbStage, stageOf: stageOf,
    attackMultiplier: attackMultiplier, attackSpeedMultiplier: attackSpeedMultiplier,
    canAttackWith: canAttackWith, limbAvailable: limbAvailable,
    damageLimb: damageLimb, severLimb: severLimb, brokenCount: brokenCount, hurtLimbCount: hurtLimbCount,
    moveSpeedMultiplier: moveSpeedMultiplier, blockEffectiveness: blockEffectiveness, targetLimb: targetLimb,
    makeSequence: makeSequence, inputWindow: inputWindow, chordPartner: chordPartner,
    judgePrompt: judgePrompt, resolveDefense: resolveDefense, BattleQueue: BattleQueue,
    ragSequence: ragSequence, canLastStand: canLastStand, SPECIALS: SPECIALS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SFLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
