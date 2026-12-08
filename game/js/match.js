/* Floodlight Five — the match itself: kick off, live play, goals, restarts, the clock and full time. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, MATCH = FF.MATCH, TEAMS = FF.TEAMS;
var clamp = FF.clamp;
var centreY = FIELD.h / 2;

function blankStats() {
  return {
    goals: 0, shots: 0, onTarget: 0, saves: 0, passes: 0,
    throughBalls: 0, tackles: 0, corners: 0, possession: 0
  };
}

function create() {
  return {
    state: 'kickoff',
    timer: MATCH.kickoffWait,
    clock: 0,
    score: [0, 0],
    stats: [blankStats(), blankStats()],
    kickingTeam: 0,
    restart: null,
    restartTaker: null,
    lastScorer: null,
    lastScorerTeam: -1,
    headline: 'KICK OFF',
    detail: '',
    possessionTeam: -1,
    ended: false,
    goalCount: 0
  };
}

function reset(match, world, kickingTeam) {
  match.state = 'kickoff';
  match.timer = MATCH.kickoffWait;
  match.clock = 0;
  match.score = [0, 0];
  match.stats = [blankStats(), blankStats()];
  match.kickingTeam = kickingTeam || 0;
  match.restart = null;
  match.restartTaker = null;
  match.lastScorer = null;
  match.lastScorerTeam = -1;
  match.headline = 'KICK OFF';
  match.detail = TEAMS[match.kickingTeam].full + ' to start';
  match.ended = false;
  match.goalCount = 0;
  FF.placeKickoff(world.players, world.ball, match.kickingTeam);
  world.calledRun = null;
}

function beginKickoff(match, world, kickingTeam) {
  match.kickingTeam = kickingTeam;
  match.state = 'kickoff';
  match.timer = MATCH.kickoffWait;
  match.restart = null;
  match.restartTaker = null;
  match.headline = 'KICK OFF';
  match.detail = TEAMS[kickingTeam].full + ' to restart';
  FF.placeKickoff(world.players, world.ball, kickingTeam);
  world.calledRun = null;
}

function strikerOf(world, team) {
  for (var i = 0; i < world.players.length; i++) {
    var p = world.players[i];
    if (p.team === team && p.role === 'STRIKER') return p;
  }
  return null;
}

function scoreGoal(match, world, team) {
  match.score[team]++;
  match.stats[team].goals++;
  match.goalCount++;
  var scorer = world.ball.lastTouch;
  match.lastScorer = scorer ? { name: scorer.name, number: scorer.number, team: team } : null;
  match.lastScorerTeam = team;
  match.state = 'goal';
  match.timer = MATCH.goalWait;
  match.headline = 'GOAL';
  match.detail = scorer ? '#' + scorer.number + ' ' + scorer.name + ' · ' + TEAMS[team].full : TEAMS[team].full;
  match.kickingTeam = 1 - team;
  world.calledRun = null;
  world.ball.owner = null;
  world.ball.vx *= 0.2;
  world.ball.vy *= 0.2;
}

function placeRestart(match, world, info) {
  var ball = world.ball;
  var defTeam = info.defendingTeam;
  var attTeam = 1 - defTeam;
  var dir = FF.attackDir(defTeam);
  var goalX = FF.ownGoalX(defTeam);
  var taker = null;
  ball.owner = null;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.flight = null;
  ball.trail.length = 0;
  if (info.kind === 'goalKick') {
    ball.x = goalX + dir * 46;
    ball.y = centreY;
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i].team === defTeam && world.players[i].isGK) taker = world.players[i];
    }
    match.headline = 'GOAL KICK';
    match.detail = TEAMS[defTeam].full;
  } else {
    var left = info.side === 'left';
    var top = ball.y < centreY;
    ball.x = left ? 12 : FIELD.w - 12;
    ball.y = top ? 12 : FIELD.h - 12;
    taker = FF.nearestPlayer(world.players, attTeam, ball.x, ball.y, null);
    match.stats[attTeam].corners++;
    match.headline = 'CORNER';
    match.detail = TEAMS[attTeam].full;
  }
  if (taker) {
    taker.x = ball.x - FF.attackDir(taker.team) * 18;
    taker.y = ball.y;
    taker.vx = 0; taker.vy = 0;
    taker.stun = 0;
    taker.kickCooldown = 0;
    taker.facing = FF.attackDir(taker.team) > 0 ? 0 : Math.PI;
  }
  for (var k = 0; k < world.players.length; k++) {
    var p = world.players[k];
    p.runCalled = false; p.runTarget = null; p.runTimer = 0;
    if (p === taker) continue;
    var spot = FF.shapeSpot(p, ball, -1);
    if (info.kind === 'goalKick') {
      p.x = FF.lerp(p.x, spot.x, 0.85);
      p.y = FF.lerp(p.y, spot.y, 0.85);
    } else {
      var boxX = FF.ownGoalX(defTeam) + FF.attackDir(defTeam) * FIELD.boxW * 0.6;
      if (p.team === defTeam && !p.isGK) { p.x = FF.lerp(p.x, boxX, 0.7); p.y = FF.lerp(p.y, centreY + (p.y - centreY) * 0.6, 0.7); }
      else if (!p.isGK) { p.x = FF.lerp(p.x, boxX + FF.attackDir(defTeam) * 40, 0.5); }
    }
  }
  match.restart = info;
  match.restartTaker = taker;
  match.state = 'restart';
  match.timer = MATCH.restartWait;
  world.calledRun = null;
}

function fullTime(match) {
  match.state = 'fulltime';
  match.ended = true;
  match.timer = 0;
  var h = match.score[0], a = match.score[1];
  match.headline = 'FULL TIME';
  match.detail = h === a ? 'Honours even under the lights' : (h > a ? TEAMS[0].full + ' take it' : TEAMS[1].full + ' take it');
}

function possessionPercent(match) {
  var h = match.stats[0].possession, a = match.stats[1].possession;
  var total = h + a;
  if (total < 0.5) return [50, 50];
  var hp = Math.round((h / total) * 100);
  return [hp, 100 - hp];
}

function update(match, world, dt) {
  if (match.state === 'live') {
    match.clock += dt;
    if (world.ball.owner) {
      match.stats[world.ball.owner.team].possession += dt;
      match.possessionTeam = world.ball.owner.team;
    }
    if (match.clock >= MATCH.seconds) {
      match.clock = MATCH.seconds;
      fullTime(match);
      return 'fulltime';
    }
    return null;
  }
  if (match.state === 'fulltime') return null;
  match.timer -= dt;
  if (match.timer > 0) return null;
  if (match.state === 'kickoff') {
    match.state = 'live';
    match.headline = 'LIVE';
    match.detail = '';
    var taker = strikerOf(world, match.kickingTeam);
    if (taker) {
      world.ball.owner = taker;
      world.ball.lastTouch = taker;
      world.ball.lastTouchTeam = taker.team;
      taker.kickCooldown = 0;
      taker.shield = 2.0;
      taker.controlBonus = 0.9;
    }
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i].team !== match.kickingTeam) world.players[i].tackleCooldown = 1.6;
    }
    return 'whistle';
  }
  if (match.state === 'goal') {
    beginKickoff(match, world, match.kickingTeam);
    return 'kickoff';
  }
  if (match.state === 'restart') {
    match.state = 'live';
    match.headline = 'LIVE';
    match.detail = '';
    if (match.restartTaker) {
      world.ball.owner = match.restartTaker;
      world.ball.lastTouch = match.restartTaker;
      world.ball.lastTouchTeam = match.restartTaker.team;
      match.restartTaker.kickCooldown = 0;
      match.restartTaker.shield = 1.1;
    }
    match.restart = null;
    return 'whistle';
  }
  return null;
}

FF.Match = {
  create: create,
  reset: reset,
  beginKickoff: beginKickoff,
  scoreGoal: scoreGoal,
  placeRestart: placeRestart,
  fullTime: fullTime,
  update: update,
  possessionPercent: possessionPercent,
  strikerOf: strikerOf,
  clamp: clamp
};
})(window.FF = window.FF || {});