// Fighting style profiles. Data-driven: each style sets speed, reach, power, defense,
// stance, move list, combo strings and quirks. Add a style by adding an entry here.
(function (root) {
  'use strict';

  // Base normals shared by every style. Style move lists scale or override these.
  // Frames are seconds. startup = wind-up, active = hit window, recover = return to guard.
  var BASE = {
    jab:        { name: 'Jab',            button: 'S', kind: 'punch', dmg: 4,  limb: 6,  reach: 118, startup: 0.06, active: 0.05, recover: 0.12, hitstun: 0.22, knock: 90,  level: 'mid' },
    straight:   { name: 'Straight',       button: 'T', kind: 'punch', dmg: 8,  limb: 10, reach: 132, startup: 0.11, active: 0.06, recover: 0.20, hitstun: 0.30, knock: 170, level: 'mid' },
    lowKick:    { name: 'Low kick',       button: 'X', kind: 'kick',  dmg: 6,  limb: 11, reach: 136, startup: 0.10, active: 0.06, recover: 0.18, hitstun: 0.26, knock: 120, level: 'low' },
    heavyKick:  { name: 'Heavy kick',     button: 'O', kind: 'kick',  dmg: 11, limb: 13, reach: 156, startup: 0.16, active: 0.07, recover: 0.26, hitstun: 0.36, knock: 260, level: 'mid' },
    // command normals (direction + button)
    fwdStraight:{ name: 'Lunging straight', button: 'T', kind: 'punch', dmg: 10, limb: 12, reach: 160, startup: 0.14, active: 0.07, recover: 0.24, hitstun: 0.34, knock: 240, level: 'mid', step: 90 },
    uppercut:   { name: 'Uppercut',       button: 'T', kind: 'punch', dmg: 12, limb: 10, reach: 110, startup: 0.12, active: 0.07, recover: 0.30, hitstun: 0.42, knock: 200, level: 'high', launch: true },
    hook:       { name: 'Hook',           button: 'S', kind: 'punch', dmg: 7,  limb: 8,  reach: 108, startup: 0.10, active: 0.06, recover: 0.18, hitstun: 0.30, knock: 150, level: 'high' },
    backKick:   { name: 'Back kick',      button: 'O', kind: 'kick',  dmg: 12, limb: 12, reach: 168, startup: 0.18, active: 0.07, recover: 0.30, hitstun: 0.40, knock: 340, level: 'mid' },
    sweep:      { name: 'Sweep',          button: 'O', kind: 'kick',  dmg: 9,  limb: 16, reach: 160, startup: 0.15, active: 0.08, recover: 0.30, hitstun: 0.30, knock: 160, level: 'low', knockdown: true },
    knee:       { name: 'Knee',           button: 'X', kind: 'kick',  dmg: 9,  limb: 9,  reach: 100, startup: 0.11, active: 0.06, recover: 0.20, hitstun: 0.32, knock: 120, level: 'mid' },
    axeKick:    { name: 'Axe kick',       button: 'X', kind: 'kick',  dmg: 10, limb: 10, reach: 130, startup: 0.17, active: 0.06, recover: 0.26, hitstun: 0.36, knock: 140, level: 'high' },
    haymaker:   { name: 'Haymaker',       button: 'T', kind: 'punch', dmg: 16, limb: 14, reach: 140, startup: 0.26, active: 0.08, recover: 0.38, hitstun: 0.50, knock: 380, level: 'high' },
    elbow:      { name: 'Elbow',          button: 'S', kind: 'punch', dmg: 8,  limb: 9,  reach: 96,  startup: 0.09, active: 0.05, recover: 0.16, hitstun: 0.30, knock: 130, level: 'high' },
    sideKick:   { name: 'Side kick',      button: 'O', kind: 'kick',  dmg: 12, limb: 12, reach: 176, startup: 0.15, active: 0.07, recover: 0.26, hitstun: 0.38, knock: 320, level: 'mid' },
    palm:       { name: 'Palm strike',    button: 'T', kind: 'punch', dmg: 9,  limb: 9,  reach: 124, startup: 0.10, active: 0.06, recover: 0.18, hitstun: 0.30, knock: 190, level: 'mid' },
    bodyBlow:   { name: 'Body blow',      button: 'S', kind: 'punch', dmg: 6,  limb: 8,  reach: 104, startup: 0.08, active: 0.05, recover: 0.14, hitstun: 0.26, knock: 100, level: 'mid' },
    shoulder:   { name: 'Shoulder charge',button: 'T', kind: 'punch', dmg: 11, limb: 10, reach: 120, startup: 0.18, active: 0.10, recover: 0.30, hitstun: 0.40, knock: 360, level: 'mid', step: 200 },
    stomp:      { name: 'Stomp',          button: 'X', kind: 'kick',  dmg: 8,  limb: 15, reach: 110, startup: 0.14, active: 0.06, recover: 0.24, hitstun: 0.30, knock: 100, level: 'low' }
  };

  // normals: which move each button throws standing / crouching.
  // commands: direction + button -> move. Directions are relative to facing: f b d u df db.
  // chains: target combos. from = move id just landed (hit or block), next = button, move = follow-up.
  var STYLES = {
    boxing: {
      ai: { block: 0.8, aggression: 0.6, spacing: 130, punish: 0.8, combo: 0.8, reaction: 0.16, retreat: 0.3 },
      specials: [{ name: 'Liver Shot', motion: 'qcf', button: 'S', move: 'bodyBlow', dmg: 1.6, limb: 1.4 }, { name: 'Corkscrew Uppercut', motion: 'dp', button: 'T', move: 'uppercut', dmg: 1.7 }, { name: 'One-Two Rush', buttons: ['S','T'], move: 'fwdStraight', dmg: 1.5, hits: 2 }],
      name: 'Boxing', speed: 1.1, reach: 0.95, power: 1.0, defense: 1.15, health: 100, stance: 'bladed',
      normals: { S: 'jab', T: 'straight', X: 'bodyBlow', O: 'hook' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'bodyBlow', O: 'bodyBlow' },
      commands: { 'f+T': 'fwdStraight', 'd+T': 'uppercut', 'f+S': 'hook', 'b+T': 'straight' },
      chains: [ { from: 'jab', next: 'S', move: 'jab' }, { from: 'jab', next: 'T', move: 'straight' }, { from: 'jab', next: 'X', move: 'bodyBlow' }, { from: 'bodyBlow', next: 'T', move: 'uppercut' }, { from: 'straight', next: 'O', move: 'hook' } ],
      quirks: { noKicks: true, note: 'Punches only. X and O throw body blows and hooks.' }
    },
    mma: {
      ai: { block: 0.6, aggression: 0.65, spacing: 150, punish: 0.7, combo: 0.7, reaction: 0.18, retreat: 0.25 },
      specials: [{ name: 'Superman Punch', motion: 'qcf', button: 'T', move: 'fwdStraight', dmg: 1.6 }, { name: 'Flying Knee', motion: 'dp', button: 'X', move: 'knee', dmg: 1.7 }, { name: 'Sprawl Kick', buttons: ['X','O'], move: 'heavyKick', dmg: 1.5 }],
      name: 'MMA', speed: 1.05, reach: 1.0, power: 1.0, defense: 1.05, health: 105, stance: 'square',
      normals: { S: 'jab', T: 'straight', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'lowKick', O: 'sweep' },
      commands: { 'f+T': 'fwdStraight', 'df+T': 'uppercut', 'f+X': 'knee', 'db+O': 'sweep', 'f+S': 'elbow' },
      chains: [ { from: 'jab', next: 'T', move: 'straight' }, { from: 'straight', next: 'X', move: 'lowKick' }, { from: 'lowKick', next: 'O', move: 'heavyKick' }, { from: 'jab', next: 'S', move: 'jab' }, { from: 'knee', next: 'S', move: 'elbow' } ],
      quirks: { note: 'Balanced hands and legs.' }
    },
    muayThai: {
      ai: { block: 0.6, aggression: 0.7, spacing: 160, punish: 0.7, combo: 0.7, reaction: 0.18, retreat: 0.2 },
      specials: [{ name: 'Teep Push', motion: 'qcf', button: 'O', move: 'sideKick', dmg: 1.5, knock: 1.5 }, { name: 'Jumping Knee', motion: 'dp', button: 'X', move: 'knee', dmg: 1.8 }, { name: 'Elbow Flurry', buttons: ['S','T'], move: 'elbow', dmg: 1.4, hits: 3 }],
      name: 'Muay Thai', speed: 0.95, reach: 1.08, power: 1.12, defense: 1.0, health: 105, stance: 'square',
      normals: { S: 'jab', T: 'elbow', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'lowKick', O: 'sweep' },
      commands: { 'f+X': 'knee', 'f+O': 'sideKick', 'df+S': 'elbow', 'b+O': 'backKick', 'd+O': 'sweep' },
      chains: [ { from: 'jab', next: 'T', move: 'elbow' }, { from: 'lowKick', next: 'O', move: 'heavyKick' }, { from: 'elbow', next: 'X', move: 'knee' }, { from: 'knee', next: 'T', move: 'elbow' }, { from: 'heavyKick', next: 'X', move: 'lowKick' } ],
      quirks: { legPower: 1.2, note: 'Kicks, knees and elbows hit harder.' }
    },
    wrestling: {
      ai: { block: 0.55, aggression: 0.75, spacing: 110, punish: 0.6, combo: 0.6, reaction: 0.2, retreat: 0.1 },
      specials: [{ name: 'Spear', motion: 'qcf', button: 'T', move: 'shoulder', dmg: 1.7, knock: 1.4 }, { name: 'Rising Uppercut', motion: 'dp', button: 'S', move: 'uppercut', dmg: 1.6 }, { name: 'Double Leg Drive', buttons: ['X','O'], move: 'shoulder', dmg: 1.6 }],
      name: 'Wrestling', speed: 0.95, reach: 0.9, power: 1.15, defense: 1.2, health: 115, stance: 'low',
      normals: { S: 'jab', T: 'shoulder', X: 'lowKick', O: 'stomp' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'stomp', O: 'sweep' },
      commands: { 'f+T': 'shoulder', 'df+T': 'uppercut', 'd+X': 'stomp', 'f+S': 'bodyBlow' },
      chains: [ { from: 'jab', next: 'T', move: 'shoulder' }, { from: 'shoulder', next: 'X', move: 'stomp' }, { from: 'jab', next: 'S', move: 'bodyBlow' }, { from: 'bodyBlow', next: 'T', move: 'uppercut' } ],
      quirks: { note: 'Tough, heavy, closes distance with shoulder charges.' }
    },
    karate: {
      ai: { block: 0.65, aggression: 0.55, spacing: 165, punish: 0.85, combo: 0.75, reaction: 0.16, retreat: 0.35 },
      specials: [{ name: 'Spear Hand', motion: 'qcf', button: 'T', move: 'fwdStraight', dmg: 1.6 }, { name: 'Rising Block Strike', motion: 'dp', button: 'S', move: 'uppercut', dmg: 1.6 }, { name: 'Crescent Kick', buttons: ['X','O'], move: 'axeKick', dmg: 1.6 }],
      name: 'Karate', speed: 1.08, reach: 1.06, power: 0.98, defense: 1.05, health: 100, stance: 'side',
      normals: { S: 'jab', T: 'straight', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'lowKick', O: 'sweep' },
      commands: { 'f+T': 'fwdStraight', 'df+T': 'uppercut', 'f+O': 'sideKick', 'b+O': 'backKick', 'b+X': 'axeKick', 'db+O': 'sweep', 'f+S': 'jab' },
      chains: [ { from: 'jab', next: 'S', move: 'jab' }, { from: 'jab', next: 'T', move: 'straight' }, { from: 'straight', next: 'O', move: 'heavyKick' }, { from: 'lowKick', next: 'T', move: 'straight' }, { from: 'straight', next: 'X', move: 'lowKick' }, { from: 'heavyKick', next: 'T', move: 'backKick' } ],
      quirks: { precise: true, note: 'Precise, clean lines, good reach.' }
    },
    kungFu: {
      ai: { block: 0.5, aggression: 0.6, spacing: 150, punish: 0.7, combo: 0.85, reaction: 0.17, retreat: 0.3 },
      specials: [{ name: 'Palm Rush', motion: 'qcf', button: 'T', move: 'palm', dmg: 1.4, hits: 3 }, { name: 'Crane Kick', motion: 'dp', button: 'O', move: 'axeKick', dmg: 1.6 }, { name: 'Twin Fists', buttons: ['S','T'], move: 'straight', dmg: 1.5, hits: 2 }],
      name: 'Kung Fu', speed: 1.12, reach: 1.0, power: 0.92, defense: 0.95, health: 95, stance: 'side',
      normals: { S: 'jab', T: 'palm', X: 'lowKick', O: 'sideKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'lowKick', O: 'sweep' },
      commands: { 'f+T': 'palm', 'f+O': 'sideKick', 'b+X': 'axeKick', 'df+S': 'uppercut', 'u+O': 'axeKick' },
      chains: [ { from: 'jab', next: 'T', move: 'palm' }, { from: 'palm', next: 'T', move: 'palm' }, { from: 'palm', next: 'O', move: 'sideKick' }, { from: 'jab', next: 'X', move: 'lowKick' }, { from: 'lowKick', next: 'S', move: 'jab' } ],
      quirks: { note: 'Fast flowing palm chains.' }
    },
    streetBrawler: {
      ai: { block: 0.4, aggression: 0.75, spacing: 135, punish: 0.6, combo: 0.6, reaction: 0.22, retreat: 0.15 },
      specials: [{ name: 'Haymaker Lunge', motion: 'qcf', button: 'T', move: 'haymaker', dmg: 1.5 }, { name: 'Uppercut Swing', motion: 'dp', button: 'T', move: 'uppercut', dmg: 1.7 }, { name: 'Headbutt Rush', buttons: ['S','T'], move: 'shoulder', dmg: 1.6 }],
      name: 'Street Brawler', speed: 0.92, reach: 1.0, power: 1.18, defense: 0.95, health: 115, stance: 'square',
      normals: { S: 'hook', T: 'straight', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'stomp', O: 'sweep' },
      commands: { 'f+T': 'haymaker', 'df+T': 'uppercut', 'b+S': 'hook', 'd+X': 'stomp', 'f+O': 'backKick' },
      chains: [ { from: 'hook', next: 'T', move: 'straight' }, { from: 'straight', next: 'S', move: 'hook' }, { from: 'hook', next: 'X', move: 'lowKick' }, { from: 'lowKick', next: 'T', move: 'uppercut' }, { from: 'straight', next: 'O', move: 'heavyKick' } ],
      quirks: { note: 'Heavy hands, rough and strong.' }
    },
    drunken: {
      ai: { block: 0.4, aggression: 0.55, spacing: 150, punish: 0.5, combo: 0.5, reaction: 0.24, retreat: 0.3, random: 0.6 },
      specials: [{ name: 'Stumbling Palm', motion: 'qcf', button: 'S', move: 'palm', dmg: 1.5 }, { name: 'Falling Kick', motion: 'dp', button: 'O', move: 'heavyKick', dmg: 1.6 }, { name: 'Bottle Swing', buttons: ['S','T'], move: 'hook', dmg: 1.7 }],
      name: 'Drunken', speed: 1.0, reach: 1.0, power: 1.0, defense: 0.9, health: 100, stance: 'sway',
      normals: { S: 'jab', T: 'palm', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'bodyBlow', T: 'uppercut', X: 'sweep', O: 'sweep' },
      commands: { 'b+T': 'uppercut', 'f+S': 'hook', 'db+O': 'sweep', 'f+O': 'axeKick' },
      chains: [ { from: 'jab', next: 'T', move: 'palm' }, { from: 'palm', next: 'S', move: 'hook' }, { from: 'lowKick', next: 'O', move: 'heavyKick' }, { from: 'hook', next: 'X', move: 'lowKick' } ],
      quirks: { sway: true, timingJitter: 0.35, dodgeChance: 0.12, note: 'Sways, timing is unpredictable, sometimes slips a punch.' }
    },
    wild: {
      ai: { block: 0.2, aggression: 0.95, spacing: 120, punish: 0.5, combo: 0.5, reaction: 0.22, retreat: 0.05 },
      specials: [{ name: 'Bull Rush', motion: 'qcf', button: 'T', move: 'haymaker', dmg: 1.7 }, { name: 'Wild Uppercut', motion: 'dp', button: 'T', move: 'uppercut', dmg: 1.8 }, { name: 'Double Haymaker', buttons: ['S','T'], move: 'haymaker', dmg: 1.6, hits: 2 }],
      name: 'Wild', speed: 1.0, reach: 1.02, power: 1.3, defense: 0.7, health: 105, stance: 'square',
      normals: { S: 'hook', T: 'haymaker', X: 'lowKick', O: 'heavyKick' },
      crouch: { S: 'hook', T: 'uppercut', X: 'stomp', O: 'sweep' },
      commands: { 'f+T': 'haymaker', 'f+S': 'haymaker', 'b+O': 'backKick' },
      chains: [ { from: 'hook', next: 'T', move: 'haymaker' }, { from: 'lowKick', next: 'T', move: 'haymaker' }, { from: 'hook', next: 'S', move: 'hook' } ],
      quirks: { reckless: true, note: 'Reckless haymakers, big power, poor defense.' }
    },
    frailDangerous: {
      ai: { block: 0.55, aggression: 0.6, spacing: 160, punish: 0.9, combo: 0.9, reaction: 0.13, retreat: 0.4 },
      specials: [{ name: 'Needle Jab', motion: 'qcf', button: 'S', move: 'jab', dmg: 1.4, hits: 3 }, { name: 'Snap Rising Kick', motion: 'dp', button: 'X', move: 'axeKick', dmg: 1.6 }, { name: 'Cross Counter', buttons: ['S','T'], move: 'straight', dmg: 1.8 }],
      name: 'Frail but Dangerous', speed: 1.25, reach: 0.95, power: 1.12, defense: 0.75, health: 75, stance: 'side',
      normals: { S: 'jab', T: 'straight', X: 'lowKick', O: 'sideKick' },
      crouch: { S: 'jab', T: 'uppercut', X: 'lowKick', O: 'sweep' },
      commands: { 'f+S': 'jab', 'df+T': 'uppercut', 'f+O': 'sideKick', 'b+X': 'axeKick' },
      chains: [ { from: 'jab', next: 'S', move: 'jab' }, { from: 'jab', next: 'T', move: 'straight' }, { from: 'straight', next: 'S', move: 'jab' }, { from: 'straight', next: 'X', move: 'lowKick' }, { from: 'lowKick', next: 'O', move: 'sideKick' }, { from: 'jab', next: 'O', move: 'sideKick' } ],
      quirks: { precise: true, speedBonus: 1.1, note: 'Low health, fast precise strikes.' }
    }
  };

  var FIGHTER_STYLE = { executive: 'karate', bruiser: 'streetBrawler', jarhead: 'boxing', cornerKid: 'streetBrawler' };

  function clone(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }

  function getStyle(id) { return STYLES[id] || STYLES.karate; }

  // Resolve the move for a button given direction and crouch state.
  // dir: '' | 'f' | 'b' | 'd' | 'u' | 'df' | 'db'
  function resolveMove(style, button, dir, crouching) {
    var id = null;
    if (dir && style.commands[dir + '+' + button]) id = style.commands[dir + '+' + button];
    else if (crouching && style.crouch[button]) id = style.crouch[button];
    else id = style.normals[button];
    var m = clone(BASE[id] || BASE.jab);
    m.id = id;
    m.button = button;
    return m;
  }

  function moveById(id, button) {
    var m = clone(BASE[id] || BASE.jab);
    m.id = id;
    if (button) m.button = button;
    return m;
  }

  // Find a chain follow-up.
  function findChain(style, fromId, button) {
    for (var i = 0; i < style.chains.length; i++) {
      var c = style.chains[i];
      if (c.from === fromId && c.next === button) return moveById(c.move, button);
    }
    return null;
  }

  var api = { BASE: BASE, STYLES: STYLES, FIGHTER_STYLE: FIGHTER_STYLE, getStyle: getStyle, resolveMove: resolveMove, moveById: moveById, findChain: findChain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SFStyles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
