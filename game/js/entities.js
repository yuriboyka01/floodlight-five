/* Floodlight Five — the squad, the ball, and where a player belongs in the shape. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, PLAYER = FF.PLAYER, FORMATION = FF.FORMATION, TEAMS = FF.TEAMS;
var clamp = FF.clamp;

function attackDir(team) { return TEAMS[team].attacksRight ? 1 : -1; }
function ownGoalX(team) { return TEAMS[team].attacksRight ? 0 : FIELD.w; }
function targetGoalX(team) { return TEAMS[team].attacksRight ? FIELD.w : 0; }
function mirrorX(team, fx) { return TEAMS[team].attacksRight ? fx : 1 - fx; }

function createPlayer(team, index) {
  var spec = TEAMS[team].squad[index];
  var slot = FORMATION[index];
  return {
    id: team * 5 + index,
    team: team,
    index: index,
    number: spec.n,
    name: spec.name,
    role: spec.role,
    isGK: spec.role === 'GK',
    slot: slot,
    x: mirrorX(team, slot.x) * FIELD.w,
    y: slot.y * FIELD.h,
    vx: 0,
    vy: 0,
    facing: attackDir(team) > 0 ? 0 : Math.PI,
    stamina: PLAYER.staminaMax,
    state: 'shape',
    aiX: 0,
    aiY: 0,
    aiTimer: 0,
    runTarget: null,
    runTimer: 0,
    runCalled: false,
    runLead: 0,
    stun: 0,
    kickCooldown: 0,
    tackleCooldown: 0,
    pressTimer: 0,
    recoverTimer: 0,
    controlBonus: 0,
    shield: 0,
    stride: 0,
    lean: 0,
    diveTimer: 0,
    diveDir: 0,
    flash: 0
  };
}

function createSquads() {
  var players = [];
  for (var t = 0; t < 2; t++) for (var i = 0; i < 5; i++) players.push(createPlayer(t, i));
  return players;
}

function createBall() {
  return {
    x: FIELD.w / 2,
    y: FIELD.h / 2,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    spin: 0,
    owner: null,
    lastTouch: null,
    lastTouchTeam: -1,
    looseTimer: 0,
    flight: null,
    trail: []
  };
}

function shapeSpot(p, ball, possessingTeam) {
  var dir = attackDir(p.team);
  var fx = mirrorX(p.team, p.slot.x);
  var baseX = fx * FIELD.w;
  var push = (ball.x / FIELD.w - 0.5) * FIELD.w * 0.46;
  if (possessingTeam === p.team) push += dir * FIELD.w * 0.075;
  else if (possessingTeam >= 0) push -= dir * FIELD.w * 0.045;
  var x = clamp(baseX + push, FIELD.w * 0.07, FIELD.w * 0.93);
  var y = clamp(p.slot.y * FIELD.h + (ball.y / FIELD.h - 0.5) * FIELD.h * 0.3, 34, FIELD.h - 34);
  return { x: x, y: y };
}

function placeKickoff(players, ball, kickingTeam) {
  var cx = FIELD.w / 2, cy = FIELD.h / 2;
  ball.x = cx; ball.y = cy; ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.owner = null; ball.lastTouch = null; ball.lastTouchTeam = -1;
  ball.flight = null; ball.trail.length = 0; ball.spin = 0;
  for (var i = 0; i < players.length; i++) {
    var p = players[i];
    var dir = attackDir(p.team);
    var own = ownGoalX(p.team);
    p.vx = 0; p.vy = 0;
    p.stun = 0; p.kickCooldown = 0; p.tackleCooldown = 0;
    p.runTarget = null; p.runTimer = 0; p.runCalled = false;
    p.recoverTimer = 0; p.controlBonus = 0; p.diveTimer = 0;
    p.state = 'shape';
    p.facing = dir > 0 ? 0 : Math.PI;
    if (p.isGK) {
      p.x = own + dir * 26;
      p.y = cy;
    } else if (p.role === 'PIVOT') {
      p.x = own + dir * FIELD.w * 0.24;
      p.y = cy + (p.index === 1 ? 0 : 0);
    } else if (p.role === 'STRIKER') {
      if (p.team === kickingTeam) { p.x = cx - dir * 18; p.y = cy; }
      else { p.x = own + dir * FIELD.w * 0.26; p.y = cy - 52; }
    } else {
      var side = p.role === 'LEFT WING' ? -1 : 1;
      p.x = own + dir * FIELD.w * 0.34;
      p.y = cy + side * FIELD.h * 0.24;
    }
    p.aiX = p.x; p.aiY = p.y;
    p.shield = 0;
  }
  // The restart belongs to the kicking side: their striker starts on the ball and the
  // opponents may not tackle until the first touch has had time to happen.
  var kicker = null;
  for (var k = 0; k < players.length; k++) {
    var q = players[k];
    if (q.team === kickingTeam && q.role === 'STRIKER') kicker = q;
    if (q.team !== kickingTeam) q.tackleCooldown = 1.15;
  }
  if (kicker) {
    ball.owner = kicker;
    ball.lastTouch = kicker;
    ball.lastTouchTeam = kickingTeam;
    ball.x = kicker.x + attackDir(kickingTeam) * 13;
    ball.y = kicker.y;
    kicker.shield = 1.15;
    kicker.controlBonus = 0.8;
  }
}

function outfielders(players, team) {
  var out = [];
  for (var i = 0; i < players.length; i++) if (players[i].team === team && !players[i].isGK) out.push(players[i]);
  return out;
}

function nearestPlayer(players, team, x, y, exclude) {
  var best = null, bestD = Infinity;
  for (var i = 0; i < players.length; i++) {
    var p = players[i];
    if (p.team !== team || p === exclude) continue;
    var d = FF.dist2(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

FF.attackDir = attackDir;
FF.ownGoalX = ownGoalX;
FF.targetGoalX = targetGoalX;
FF.mirrorX = mirrorX;
FF.createSquads = createSquads;
FF.createBall = createBall;
FF.shapeSpot = shapeSpot;
FF.placeKickoff = placeKickoff;
FF.outfielders = outfielders;
FF.nearestPlayer = nearestPlayer;
})(window.FF = window.FF || {});