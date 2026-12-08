/* Floodlight Five — boots the game; ?shot= plays a seeded scenario for repeatable screenshots. */
(function (FF) {
'use strict';

var MATCH = FF.MATCH, FIELD = FF.FIELD;
var clamp = FF.clamp, dist = FF.dist;
var centreY = FIELD.h / 2;

// Advance the simulation and its effects together, off the render clock.
function play(game, seconds) {
  var n = Math.max(1, Math.round(seconds / MATCH.step));
  for (var i = 0; i < n; i++) {
    if (game.match.ended) break;
    game.step(MATCH.step);
    FF.Effects.update(game.fx, MATCH.step, game.rng, game.ui.reduced);
  }
  game.ui.time = game.simTime;
}

function releaseKeys(game) {
  game.input.held.up = false;
  game.input.held.down = false;
  game.input.held.left = false;
  game.input.held.right = false;
  game.input.held.ShiftLeft = false;
}

function homeHasBall(game) {
  var o = game.world.ball.owner;
  return !!o && o.team === 0 && !o.isGK && game.match.state === 'live';
}

function bestOpenLane(game) {
  var w = game.world, o = w.ball.owner;
  if (!o || o.isGK || o.team !== 0 || game.match.state !== 'live' || o.x <= 300 || o.x >= 720 || o.shield > 0.6) return null;
  var foes = FF.Tactics.opponentsOf(w.players, 0), best = null;
  var dys = [-150, -100, 100, 150], dxs = [240, 340, 440];
  for (var i = 0; i < dys.length; i++) {
    for (var j = 0; j < dxs.length; j++) {
      var wx = clamp(o.x + dxs[j], 140, FIELD.w - 110);
      var wy = clamp(centreY + dys[i], 72, FIELD.h - 72);
      var r = FF.Tactics.pickRunner(w.players, 0, wx, wy, o, w.ball);
      if (!r || dist(r.x, r.y, w.ball.x, w.ball.y) <= 110) continue;
      var lead = FF.Tactics.leadPointFor(r, wx, wy, w.ball);
      var arc = FF.Tactics.leadArc(dist(w.ball.x, w.ball.y, lead.x, lead.y));
      var arcT = FF.Tactics.leadArc(dist(w.ball.x, w.ball.y, wx, wy));
      var open = FF.Tactics.laneOpenness(w.ball.x, w.ball.y, lead.x, lead.y, foes, FF.RUN.laneRadius, FF.BALL.leadSpeed, arc.peak);
      var openT = FF.Tactics.laneOpenness(w.ball.x, w.ball.y, wx, wy, foes, FF.RUN.laneRadius, FF.BALL.leadSpeed, arcT.peak);
      var fwd = wx - r.x;
      if (open > 0.78 && openT > 0.78 && fwd > 25) {
        var sc = open + openT + clamp(fwd, 0, 240) / 300;
        if (!best || sc > best.sc) best = { wx: wx, wy: wy, sc: sc };
      }
    }
  }
  return best;
}

// Cover: a live attack with a teammate called into the channel and the lane still open.
function scenarioAttack(game) {
  var w = game.world, best = null, guard = 0;
  w.autoHome = true;
  play(game, 54);
  while (guard++ < 3600 && !game.match.ended) {
    play(game, 1 / 30);
    best = bestOpenLane(game);
    if (best) break;
  }
  if (!best && !homeHasBall(game)) {
    w.autoHome = true;
    play(game, 20);
    return finish(game, 'attack');
  }
  w.autoHome = false;
  w.controlled = w.ball.owner;
  game.input.held.right = w.controlled.x < FIELD.w - 220;
  var wx = best ? best.wx : clamp(w.ball.x + 260, 140, FIELD.w - 110);
  var wy = best ? best.wy : 160;
  game.act('callRun', { wx: wx, wy: wy });
  play(game, 0.28);
  releaseKeys(game);
  finish(game, 'attack');
}

// A goal straight from open play: run the match until one side scores, then hold the celebration.
function scenarioGoal(game) {
  var w = game.world;
  w.autoHome = true;
  var guard = 0;
  while (guard++ < 16000 && !game.match.ended) {
    play(game, 1 / 60);
    if (game.match.state === 'goal') break;
  }
  if (game.match.state === 'goal') {
    var want = MATCH.goalWait - 0.90;
    var g2 = 0;
    while (game.match.timer > want && g2++ < 600) play(game, 1 / 60);
  }
  finish(game, 'goal');
}

// A shot beating the keeper's shape: catch the dive while the ball is still in the air.
function scenarioSave(game) {
  var w = game.world;
  w.autoHome = true;
  play(game, 6);
  var guard = 0;
  var caught = false;
  while (guard++ < 15000 && !game.match.ended) {
    play(game, MATCH.step);
    var ball = w.ball;
    if (ball.flight && ball.flight.kind === 'shot') {
      var keeper = ball.lastTouchTeam === 1 ? w.players[0] : w.players[5];
      var d = dist(keeper.x, keeper.y, ball.x, ball.y);
      var goalX = ball.lastTouchTeam === 0 ? FIELD.w : 0;
      var closing = (ball.x - keeper.x) * ball.vx + (ball.y - keeper.y) * ball.vy < 0;
      var inbound = (goalX - ball.x) * ball.vx > 0;
      var clean = true;
      for (var q = 0; q < game.fx.popups.length; q++) if (game.fx.popups[q].text === 'POST') clean = false;
      if (clean && inbound && keeper.diveTimer > 0.08 && keeper.diveTimer < 0.40 && closing &&
          d > 34 && d < 104 && ball.z > 4 && ball.z < 52 && ball.vz > 60 && Math.abs(ball.x - goalX) > 20 &&
          Math.abs(ball.y - centreY) < FIELD.goalMouth / 2 - 4) {
        caught = true;
        break;
      }
    }
    if (game.match.state === 'goal') {
      var g2 = 0;
      while (game.match.state === 'goal' && g2++ < 600) play(game, 1 / 60);
    }
  }
  finish(game, 'save');
  window.__ffShot.caught = caught;
}

// Full time from a complete simulated match, result card and all.
function scenarioFullTime(game) {
  game.world.autoHome = true;
  play(game, MATCH.seconds + 6);
  var guard = 0;
  while (!game.match.ended && guard++ < 4000) play(game, 1 / 30);
  finish(game, 'fulltime');
}

function finish(game, name) {
  releaseKeys(game);
  game.ui.charging = false;
  game.shotReady = true;
  game.shotName = name;
  window.__ffShot = {
    name: name,
    ready: true,
    score: game.match.score.slice(),
    clock: Math.round(game.match.clock * 100) / 100,
    state: game.match.state,
    seed: game.cfg.seed,
    simTime: Math.round(game.simTime * 1000) / 1000,
    calledRun: !!game.world.calledRun,
    openness: game.world.calledRun ? Math.round(game.world.calledRun.openness * 100) / 100 : null
  };
}

var SCENARIOS = {
  attack: scenarioAttack,
  goal: scenarioGoal,
  save: scenarioSave,
  fulltime: scenarioFullTime
};

function boot() {
  var game = new FF.Game();
  FF.game = game;
  window.__ff = { game: game, version: '1.0.0' };
  var shot = game.cfg.shot;
  if (shot && SCENARIOS[shot]) {
    game.directed = true;
    game.audio.setMuted(true);
    SCENARIOS[shot](game);
  } else if (shot) {
    finish(game, shot);
  }
  window.__ff.booted = true;
}

FF.Director = { boot: boot, play: play, scenarios: SCENARIOS };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})(window.FF = window.FF || {});