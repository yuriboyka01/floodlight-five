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

function clearRun(game) {
  var run = game.world.calledRun;
  if (run) { run.runner.runCalled = false; run.runner.runTarget = null; }
  game.world.calledRun = null;
}

function homeHasBall(game) {
  var o = game.world.ball.owner;
  return !!o && o.team === 0 && !o.isGK && game.match.state === 'live';
}

// Cover: a live attack with a teammate called into the channel and the lane still open.
function scenarioAttack(game) {
  var w = game.world;
  w.autoHome = true;
  play(game, 54);
  var guard = 0;
  while (guard++ < 2600 && !game.match.ended) {
    play(game, 1 / 30);
    if (homeHasBall(game) && w.ball.owner.x > 300 && w.ball.owner.x < 760) break;
  }
  if (!homeHasBall(game)) {
    w.autoHome = true;
    play(game, 20);
    return finish(game, 'attack');
  }
  w.autoHome = false;
  w.controlled = w.ball.owner;
  var goUp = w.controlled.y > centreY;
  game.input.held.right = true;
  if (goUp) game.input.held.up = true; else game.input.held.down = true;
  // Wait for a genuinely open lane, exactly as a player would.
  var found = false;
  for (var attempt = 0; attempt < 14 && !found && homeHasBall(game); attempt++) {
    var carrier = w.ball.owner;
    var lanes = [
      { x: carrier.x + 250, y: goUp ? 128 : FIELD.h - 128 },
      { x: carrier.x + 300, y: goUp ? 196 : FIELD.h - 196 },
      { x: carrier.x + 200, y: centreY + (goUp ? -150 : 150) },
      { x: carrier.x + 340, y: centreY + (goUp ? -60 : 60) },
      { x: carrier.x + 180, y: goUp ? 96 : FIELD.h - 96 },
      { x: carrier.x + 280, y: centreY }
    ];
    for (var i = 0; i < lanes.length && !found; i++) {
      if (!homeHasBall(game)) break;
      var wx = clamp(lanes[i].x, 120, FIELD.w - 70);
      var wy = clamp(lanes[i].y, 46, FIELD.h - 46);
      clearRun(game);
      game.act('callRun', { wx: wx, wy: wy });
      play(game, 0.1);
      var run = w.calledRun;
      if (run && run.openness > 0.76 && dist(run.runner.x, run.runner.y, w.ball.x, w.ball.y) > 110) found = true;
    }
    if (!found) play(game, 0.22);
  }
  if (!found) {
    clearRun(game);
    if (homeHasBall(game)) {
      game.act('callRun', { wx: clamp(w.ball.x + 230, 120, FIELD.w - 70), wy: 150 });
      play(game, 0.22);
    }
  }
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
    var want = MATCH.goalWait - 1.25;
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
      if (clean && inbound && keeper.diveTimer > 0.10 && keeper.diveTimer < 0.40 && closing &&
          d > 26 && d < 104 && ball.z > 4 && ball.z < 52 && Math.abs(ball.x - goalX) > 20 &&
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