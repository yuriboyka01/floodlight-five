/* Floodlight Five — fixed-step simulation, player control, the called run and all feedback. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, MATCH = FF.MATCH, PLAYER = FF.PLAYER, BALL = FF.BALL, RUN = FF.RUN, P = FF.PALETTE;
var clamp = FF.clamp, dist = FF.dist, norm = FF.norm, lerp = FF.lerp;
var centreY = FIELD.h / 2, mouthHalf = FIELD.goalMouth / 2;
var Physics = FF.Physics, Tactics = FF.Tactics, Effects = FF.Effects;

function params() {
  var q = new URLSearchParams(window.location.search);
  return {
    seed: parseInt(q.get('seed') || '7', 10) || 7,
    shot: q.get('shot') || '',
    level: q.get('level') || 'club',
    tempo: parseFloat(q.get('tempo') || '1') || 1,
    muted: q.get('mute') === '1',
    autoplay: q.get('autoplay') === '1'
  };
}

function Game() {
  var cfg = params();
  this.cfg = cfg;
  this.canvas = document.getElementById('pitch');
  this.stage = document.getElementById('stage');
  this.render = FF.Render.create(this.canvas);
  this.hud = FF.Hud.create();
  this.input = new FF.Input(this.canvas);
  this.audio = new FF.AudioEngine();
  this.fx = Effects.create();
  this.rng = new FF.Rng(cfg.seed);
  this.world = {
    players: FF.createSquads(),
    ball: FF.createBall(),
    rng: this.rng,
    events: [],
    controlled: null,
    calledRun: null,
    shotRecovery: [0, 0],
    level: FF.LEVELS[cfg.level] || FF.LEVELS.club,
    possessingTeam: -1,
    interceptor: null,
    interceptPoint: null,
    autoHome: cfg.autoplay,
    celebrate: null
  };
  this.world.controlled = FF.Match.strikerOf(this.world, 0);
  this.match = FF.Match.create();
  this.ui = {
    time: 0, paused: false, muted: cfg.muted, charging: false, charge: 0, aim: null,
    tempo: clamp(cfg.tempo, 0.25, 3), reduced: false, switchTimer: 0, exciteTimer: 0, excitement: 0.1, manualLock: 0
  };
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  this.ui.reduced = mq.matches;
  var self = this;
  if (mq.addEventListener) mq.addEventListener('change', function (e) { self.ui.reduced = e.matches; });
  this.audio.setMuted(this.ui.muted);
  this.input.onFirstGesture = function () { self.audio.unlock(); };
  this.acc = 0;
  this.last = 0;
  this.frames = 0;
  this.simTime = 0;
  this.ready = false;
  this.shotReady = false;
  FF.Match.reset(this.match, this.world, 0);
  this.bindUi();
  this.resize();
  this._watchResize();
  this._loop = this._loop.bind(this);
  window.requestAnimationFrame(this._loop);
}

// wiring

Game.prototype.bindUi = function () {
  var self = this;
  this.hud.soundBtn.addEventListener('click', function () { self.toggleMute(); });
  this.hud.pauseBtn.addEventListener('click', function () { self.togglePause(); });
  this.hud.restartBtn.addEventListener('click', function () { self.restart(); });
  this.hud.difficulty.addEventListener('change', function (e) {
    self.world.level = FF.LEVELS[e.target.value] || FF.LEVELS.club;
    self.audio.unlock(); self.audio.ui();
  });
  this.hud.tempo.addEventListener('change', function (e) {
    self.ui.tempo = clamp(parseFloat(e.target.value) || 1, 0.25, 3);
    self.audio.unlock(); self.audio.ui();
  });
  this.hud.difficulty.value = this.cfg.level in FF.LEVELS ? this.cfg.level : 'club';
  this.hud.tempo.value = String(this.ui.tempo);
  if (!this.hud.tempo.value) this.hud.tempo.value = '1';
  this.hud.bannerCard.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    self.audio.unlock();
    if (btn.getAttribute('data-act') === 'restart') self.restart();
    else if (btn.getAttribute('data-act') === 'resume') {
      if (self.match.state === 'fulltime') { self.ui.paused = false; self.hud.bannerKey = ''; self.match.state = 'fulltime'; self.hideFullTime = true; }
      else self.togglePause();
    }
  });
  this.hideFullTime = false;
};

Game.prototype._watchResize = function () {
  var self = this;
  var apply = function () { self.resize(); };
  if (window.ResizeObserver) new ResizeObserver(apply).observe(this.stage);
  window.addEventListener('resize', apply);
};

Game.prototype.resize = function () {
  var rect = this.stage.getBoundingClientRect();
  FF.Render.resize(this.render, rect.width, rect.height);
};

Game.prototype.toggleMute = function () {
  this.ui.muted = !this.ui.muted;
  this.audio.unlock();
  this.audio.setMuted(this.ui.muted);
  if (!this.ui.muted) this.audio.ui();
};

Game.prototype.togglePause = function () {
  if (this.match.state === 'fulltime') return;
  this.ui.paused = !this.ui.paused;
  this.ui.charging = false;
  this.input.clear();
  this.audio.unlock();
  this.audio.ui();
  if (this.ui.paused) this.audio.setExcitement(0);
};

Game.prototype.restart = function () {
  this.rng = new FF.Rng(this.cfg.seed);
  this.world.rng = this.rng;
  this.world.calledRun = null;
  this.world.shotRecovery = [0, 0];
  this.world.celebrate = null;
  this.world.autoHome = this.cfg.autoplay;
  this.match = FF.Match.create();
  FF.Match.reset(this.match, this.world, 0);
  this.world.controlled = FF.Match.strikerOf(this.world, 0);
  Effects.clear(this.fx);
  this.ui.paused = false;
  this.ui.charging = false;
  this.ui.charge = 0;
  this.hideFullTime = false;
  this.hud.bannerKey = '';
  this.hud.lastScore = [0, 0];
  this.hud.scoreHome.textContent = '0';
  this.hud.scoreAway.textContent = '0';
  this.simTime = 0;
  this.acc = 0;
  this.audio.unlock();
  this.audio.whistle(false);
};

// actions

Game.prototype.act = function (type, data) {
  var world = this.world, match = this.match;
  if (type === 'mute') { this.toggleMute(); return; }
  if (type === 'pause') { this.togglePause(); return; }
  if (type === 'restart') { this.restart(); return; }
  if (this.ui.paused) return;
  if (type === 'callRun') {
    var wx, wy;
    if (data && data.wx !== undefined) { wx = data.wx; wy = data.wy; }
    else {
      var w = FF.Render.screenToWorld(this.render, data.x, data.y);
      wx = w.x; wy = w.y;
    }
    this.callRun(clamp(wx, 16, FIELD.w - 16), clamp(wy, 16, FIELD.h - 16), data && data.drag);
    return;
  }
  if (match.state !== 'live') return;
  switch (type) {
    case 'pass': this.doPass(); break;
    case 'chargeStart':
      if (world.ball.owner === world.controlled) { this.ui.charging = true; this.ui.charge = 0; }
      break;
    case 'chargeRelease': this.doShoot(); break;
    case 'switch': this.switchPlayer(true); break;
    default: break;
  }
};

Game.prototype.callRun = function (wx, wy, drag) {
  var world = this.world;
  if (this.match.state !== 'live') return;
  var existing = world.calledRun;
  if (drag && existing && existing.runner.runCalled) {
    existing.target.x = wx; existing.target.y = wy;
    existing.runner.runTarget.x = wx; existing.runner.runTarget.y = wy;
    existing.life = Math.max(existing.life, RUN.life * 0.6);
    return;
  }
  var runner = Tactics.pickRunner(world.players, 0, wx, wy, world.controlled, world.ball);
  if (!runner) {
    Effects.popup(this.fx, wx, wy, 'NO RUNNER', P.muted, 15, 0.7);
    return;
  }
  if (existing) { existing.runner.runCalled = false; existing.runner.runTarget = null; }
  runner.runCalled = true;
  runner.runTarget = { x: wx, y: wy };
  runner.runTimer = RUN.life;
  runner.stamina = Math.max(runner.stamina, 34);
  var lead = Tactics.leadPointFor(runner, wx, wy, world.ball);
  world.calledRun = {
    runner: runner, target: { x: wx, y: wy }, lead: lead,
    openness: 1, age: 0, life: RUN.life
  };
  this.audio.cue();
  Effects.ring(this.fx, wx, wy, P.cue, 6, 34, 0.42, 2.4);
};

Game.prototype.doPass = function () {
  var world = this.world, p = world.controlled, ball = world.ball;
  if (!p || ball.owner !== p) return;
  var run = world.calledRun;
  var nx, ny, speed, target, kind, lift, aim;
  if (run && run.runner !== p && run.openness > 0.06) {
    var lead = run.lead;
    var n = norm(lead.x - p.x, lead.y - p.y);
    nx = n.x; ny = n.y;
    var d = dist(p.x, p.y, lead.x, lead.y);
    speed = BALL.leadSpeed * clamp(d / 300, 0.86, 1.24);
    lift = Tactics.leadArc(d).lift;
    target = run.runner;
    kind = 'lead';
    aim = lead;
  } else {
    var outlet = Tactics.bestPass(p, world, false);
    if (outlet) {
      var n2 = norm(outlet.to.x - p.x, outlet.to.y - p.y);
      nx = n2.x; ny = n2.y;
      speed = BALL.passSpeed * clamp(dist(p.x, p.y, outlet.to.x, outlet.to.y) / 300, 0.78, 1.28);
      lift = 10;
      target = outlet.player;
      kind = 'pass';
      aim = outlet.to;
    } else {
      nx = Math.cos(p.facing); ny = Math.sin(p.facing);
      speed = BALL.passSpeed * 0.9;
      lift = 10;
      target = null;
      kind = 'pass';
      aim = { x: p.x + nx * 220, y: p.y + ny * 220 };
    }
  }
  Physics.kick(ball, p, nx, ny, speed, lift, kind, target, aim);
  this.match.stats[0].passes++;
  this.audio.pass();
  Effects.spark(this.fx, ball.x, ball.y, kind === 'lead' ? P.cue : '#ffffff', 6, 130, this.rng);
  Effects.ring(this.fx, ball.x, ball.y, kind === 'lead' ? P.cue : '#ffffff', 4, 22, 0.26, 2);
  if (kind === 'lead') Effects.kick(this.fx, 1.6, this.ui.reduced);
};

Game.prototype.aimPoint = function (p) {
  var goalX = FF.targetGoalX(p.team);
  var keeper = null;
  for (var i = 0; i < this.world.players.length; i++) {
    var q = this.world.players[i];
    if (q.team !== p.team && q.isGK) keeper = q;
  }
  var side = keeper && keeper.y > centreY ? -1 : 1;
  var aimY = centreY + side * (mouthHalf - 15);
  aimY += clamp(p.vy * 0.055, -30, 30);
  aimY = clamp(aimY, centreY - mouthHalf + 6, centreY + mouthHalf - 6);
  return { x: goalX, y: aimY };
};

Game.prototype.doShoot = function () {
  var world = this.world, p = world.controlled, ball = world.ball;
  if (!this.ui.charging) return;
  this.ui.charging = false;
  var power = clamp(this.ui.charge, 0.2, 1);
  this.ui.charge = 0;
  if (!p || ball.owner !== p) return;
  var aim = this.aimPoint(p);
  var n = norm(aim.x - p.x, aim.y - p.y);
  var speed = BALL.shotMin + power * (BALL.shotMax - BALL.shotMin);
  var lift = BALL.shotLift + power * (BALL.shotLiftMax - BALL.shotLift);
  Physics.kick(ball, p, n.x, n.y, speed, lift, 'shot', null);
  this.match.stats[0].shots++;
  var t = Math.abs(n.x) > 1e-4 ? (aim.x - ball.x) / (n.x * speed) : 0;
  var crossY = ball.y + n.y * speed * t;
  if (Math.abs(crossY - centreY) < mouthHalf) this.match.stats[0].onTarget++;
  this.audio.shot(power);
  Effects.spark(this.fx, ball.x, ball.y, P.warn, 12, 220, this.rng);
  Effects.grass(this.fx, p.x, p.y, this.rng, 7);
  Effects.ring(this.fx, ball.x, ball.y, '#ffffff', 5, 34, 0.3, 2.6);
  Effects.kick(this.fx, 3 + power * 5, this.ui.reduced);
  Effects.popup(this.fx, p.x, p.y - 26, power > 0.82 ? 'FULL BLOOD' : 'SHOT', P.warn, 15, 0.7);
  this.ui.excitement = Math.max(this.ui.excitement, 0.6);
};

Game.prototype.switchPlayer = function (manual) {
  var world = this.world, ball = world.ball;
  var best = null, bestD = Infinity;
  for (var i = 0; i < world.players.length; i++) {
    var p = world.players[i];
    if (p.team !== 0 || p.isGK || p === world.controlled) continue;
    var d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return;
  if (!manual && world.controlled) {
    var cur = dist(world.controlled.x, world.controlled.y, ball.x, ball.y);
    if (cur - bestD < 70) return;
  }
  world.controlled = best;
  this.ui.charging = false;
  if (manual) {
    this.ui.manualLock = 0.9;
    this.audio.ui();
    Effects.ring(this.fx, best.x, best.y, P.home, 6, 26, 0.3, 2);
  }
};

Game.prototype.autoSwitch = function (dt) {
  var world = this.world, ball = world.ball;
  if (this.ui.manualLock > 0) { this.ui.manualLock -= dt; return; }
  if (world.autoHome) {
    if (ball.owner && ball.owner.team === 0 && !ball.owner.isGK) world.controlled = ball.owner;
    return;
  }
  if (ball.owner && ball.owner.team === 0 && !ball.owner.isGK) {
    if (world.controlled !== ball.owner) { world.controlled = ball.owner; this.ui.charging = false; }
    return;
  }
  // Let the called runner finish the run under AI; control transfers when they collect it.
  var run = world.calledRun;
  if (run && ball.flight && ball.flight.target === run.runner) return;
  this.ui.switchTimer -= dt;
  if (this.ui.switchTimer > 0) return;
  this.ui.switchTimer = 0.22;
  if (!ball.owner) this.switchPlayer(false);
};

// simulation

Game.prototype.updateCalledRun = function (dt) {
  var world = this.world, run = world.calledRun;
  if (!run) return;
  var runner = run.runner;
  run.age += dt;
  run.life -= dt;
  runner.runTimer = run.life;
  if (!runner.runTarget) { world.calledRun = null; return; }
  run.target.x = runner.runTarget.x;
  run.target.y = runner.runTarget.y;
  run.lead = Tactics.leadPointFor(runner, run.target.x, run.target.y, world.ball);
  var foes = Tactics.opponentsOf(world.players, runner.team);
  var arc = Tactics.leadArc(dist(world.ball.x, world.ball.y, run.lead.x, run.lead.y));
  run.openness = Tactics.laneOpenness(world.ball.x, world.ball.y, run.lead.x, run.lead.y, foes, RUN.laneRadius, BALL.leadSpeed, arc.peak);
  if (world.ball.flight && world.ball.flight.target === runner) {
    // The ball is already on its way: run onto it rather than stopping at the called spot.
    runner.runTarget.x = clamp(world.ball.x + world.ball.vx * 0.35, 20, FIELD.w - 20);
    runner.runTarget.y = clamp(world.ball.y + world.ball.vy * 0.35, 20, FIELD.h - 20);
    run.life = Math.max(run.life, 0.9);
    return;
  }
  var arrived = dist(runner.x, runner.y, run.target.x, run.target.y) < 20;
  if (arrived) run.life = Math.min(run.life, 0.4);
  if (run.life <= 0 || world.ball.owner === runner) {
    runner.runCalled = false;
    runner.runTarget = null;
    world.calledRun = null;
  }
};

Game.prototype.driveControlled = function (dt) {
  var world = this.world, p = world.controlled;
  if (!p) return;
  if (world.autoHome) { p.desired = p.desired || { x: 0, y: 0, sprint: false }; return; }
  if (this.ui.charging && world.ball.owner !== p) { this.ui.charging = false; this.ui.charge = 0; }
  if (!this.ui.charging && this.input.charging() && world.ball.owner === p) { this.ui.charging = true; this.ui.charge = 0; }
  var axis = this.input.axis();
  var sprint = this.input.sprinting() && p.stamina > 2;
  var pressing = this.input.pressing();
  p.pressTimer = pressing ? 0.2 : Math.max(0, p.pressTimer - dt);
  var mul = pressing ? 1.16 : 1;
  p.desired = { x: axis.x * mul, y: axis.y * mul, sprint: sprint };
  if (this.ui.charging) {
    this.ui.charge = clamp(this.ui.charge + dt * 1.4, 0, 1);
    this.ui.aim = this.aimPoint(p);
    p.desired.x *= 0.55; p.desired.y *= 0.55;
  } else {
    this.ui.aim = null;
  }
};

Game.prototype.settle = function (dt) {
  var world = this.world, match = this.match;
  for (var i = 0; i < world.players.length; i++) {
    var p = world.players[i];
    var dx = 0, dy = 0, sprint = false;
    if (match.state === 'goal' && world.celebrate) {
      var c = world.celebrate;
      if (p.team === c.team) {
        var ang = (p.id % 5) * 1.256;
        var tx = c.x + Math.cos(ang) * 46, ty = c.y + Math.sin(ang) * 40;
        var n = norm(tx - p.x, ty - p.y);
        var d = dist(p.x, p.y, tx, ty);
        if (d > 12) { dx = n.x; dy = n.y; sprint = true; }
      } else {
        var spot = FF.shapeSpot(p, world.ball, -1);
        var n2 = norm(spot.x - p.x, spot.y - p.y);
        if (dist(p.x, p.y, spot.x, spot.y) > 20) { dx = n2.x * 0.6; dy = n2.y * 0.6; }
      }
    }
    p.desired = { x: dx, y: dy, sprint: sprint };
    Physics.movePlayer(p, dx, dy, sprint, dt, 1);
  }
  Physics.separatePlayers(world.players);
};

Game.prototype.step = function (dt) {
  var world = this.world, match = this.match, ball = world.ball;
  world.events.length = 0;
  this.simTime += dt;
  if (world.shotRecovery) {
    for (var recoveryTeam = 0; recoveryTeam < 2; recoveryTeam++) {
      world.shotRecovery[recoveryTeam] = Math.max(0, world.shotRecovery[recoveryTeam] - dt);
    }
  }
  if (match.state === 'live') {
    this.updateCalledRun(dt);
    Tactics.update(world, dt);
    this.driveControlled(dt);
    for (var i = 0; i < world.players.length; i++) {
      var p = world.players[i];
      var d = p.desired || { x: 0, y: 0, sprint: false };
      var mul = p.team === 1 ? world.level.speed : 1;
      if (p.runCalled) mul *= RUN.speedBoost;
      Physics.movePlayer(p, d.x, d.y, d.sprint, dt, mul);
    }
    Physics.separatePlayers(world.players);
    if (ball.owner) Physics.dribble(ball.owner, ball, dt);
    else Physics.integrateBall(ball, dt, world.events);
    Physics.claimLooseBall(world.players, ball, dt, this.rng, world.events);
    Physics.contestPossession(world.players, ball, dt, this.rng, world.events, world.level);
    var scorer = Physics.goalScored(ball);
    if (scorer) this.onGoal(scorer === 'home' ? 0 : 1);
    else {
      var out = Physics.ballOutOfPlay(ball);
      if (out) this.onOut(out);
    }
    this.autoSwitch(dt);
  } else {
    this.settle(dt);
  }
  var transition = FF.Match.update(match, world, dt);
  if (transition === 'whistle') this.audio.whistle(false);
  if (transition === 'fulltime') this.onFullTime();
  if (transition === 'kickoff') {
    var next = match.kickingTeam === 0 ? FF.Match.strikerOf(world, 0) : FF.nearestPlayer(world.players, 0, world.ball.x, world.ball.y, null);
    world.controlled = next && !next.isGK ? next : FF.Match.strikerOf(world, 0);
    world.celebrate = null;
  }
  this.processEvents();
  this.updateExcitement(dt);
};

Game.prototype.onGoal = function (team) {
  var world = this.world, ball = world.ball;
  var scorer = ball.lastTouch;
  FF.Match.scoreGoal(this.match, world, team);
  ball.x = team === 0 ? FIELD.w + FIELD.goalDepth * 0.6 : -FIELD.goalDepth * 0.6;
  ball.y = clamp(ball.y, centreY - mouthHalf + 14, centreY + mouthHalf - 14);
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.owner = null;
  world.celebrate = { x: clamp(ball.x, 60, FIELD.w - 60), y: clamp(ball.y, 60, FIELD.h - 60), team: team };
  this.ui.charging = false;
  this.audio.goal();
  this.audio.whistle(false);
  var col = FF.TEAMS[team].colour;
  Effects.confetti(this.fx, world.celebrate.x, world.celebrate.y - 60, [col, P.chalk, P.cue, FF.TEAMS[team].deep], this.rng, this.ui.reduced ? 24 : 90);
  Effects.crowdFlash(this.fx, this.rng, this.ui.reduced ? 10 : 46, { w: FIELD.w, h: FIELD.h });
  Effects.ring(this.fx, ball.x, ball.y, col, 8, 150, 0.7, 4);
  Effects.spark(this.fx, ball.x, ball.y, col, 26, 300, this.rng);
  Effects.popup(this.fx, FIELD.w / 2, centreY - 96, 'GOAL', col, 52, 0.95);
  Effects.kick(this.fx, 12, this.ui.reduced);
  this.fx.goalFlash = 1;
  this.ui.excitement = 1;
  this.audio.setExcitement(1);
  if (scorer) Effects.popup(this.fx, scorer.x, scorer.y - 34, '#' + scorer.number + ' ' + scorer.name, P.chalk, 18, 1.8);
};

Game.prototype.onOut = function (out) {
  var world = this.world;
  FF.Match.placeRestart(this.match, world, out);
  this.audio.whistle(false);
  this.ui.charging = false;
  Effects.popup(this.fx, world.ball.x, world.ball.y - 24, this.match.headline, P.lane, 18, 1.0);
  if (world.controlled && world.controlled.team !== (out.kind === 'corner' ? 1 - out.defendingTeam : out.defendingTeam)) {
    var taker = this.match.restartTaker;
    if (taker && taker.team === 0 && !taker.isGK) world.controlled = taker;
  }
};

Game.prototype.onFullTime = function () {
  this.audio.whistle(true);
  this.ui.charging = false;
  this.ui.paused = false;
  Effects.crowdFlash(this.fx, this.rng, this.ui.reduced ? 8 : 30, { w: FIELD.w, h: FIELD.h });
  this.audio.setExcitement(0.45);
};

Game.prototype.processEvents = function () {
  var world = this.world, evs = world.events;
  for (var i = 0; i < evs.length; i++) {
    var e = evs[i];
    switch (e.type) {
      case 'aiKick': {
        var p = e.player;
        if (world.ball.owner !== p) break;
        Physics.kick(world.ball, p, e.nx, e.ny, e.speed, e.lift, e.kind, e.target, e.aim);
        if (e.kind === 'shot') {
          this.match.stats[p.team].shots++;
          var goalX = FF.targetGoalX(p.team);
          var t = Math.abs(e.nx) > 1e-4 ? (goalX - world.ball.x) / (e.nx * e.speed) : 0;
          var cy = world.ball.y + e.ny * e.speed * t;
          if (Math.abs(cy - centreY) < mouthHalf && t > 0) this.match.stats[p.team].onTarget++;
          this.audio.shot(e.power || 0.6);
          Effects.spark(this.fx, world.ball.x, world.ball.y, P.warn, 9, 190, this.rng);
          Effects.kick(this.fx, 3, this.ui.reduced);
          this.ui.excitement = Math.max(this.ui.excitement, 0.62);
        } else {
          this.match.stats[p.team].passes++;
          this.audio.pass();
        }
        break;
      }
      case 'save': {
        this.match.stats[e.player.team].saves++;
        if (!world.shotRecovery) world.shotRecovery = [0, 0];
        world.shotRecovery[1 - e.player.team] = 2;
        this.audio.save();
        Effects.ring(this.fx, e.x, e.y, P.lane, 6, 46, 0.42, 3);
        Effects.spark(this.fx, e.x, e.y, '#ffffff', 12, 190, this.rng);
        Effects.popup(this.fx, e.player.x, e.player.y - 32, 'SAVED', P.lane, 20, 1.0);
        Effects.kick(this.fx, 4, this.ui.reduced);
        this.ui.excitement = Math.max(this.ui.excitement, 0.7);
        break;
      }
      case 'post': {
        this.audio.post();
        Effects.ring(this.fx, e.x, e.y, '#ffffff', 4, 40, 0.4, 3);
        Effects.spark(this.fx, e.x, e.y, P.warn, 14, 230, this.rng);
        Effects.popup(this.fx, e.x, e.y - 26, 'POST', P.warn, 20, 1.0);
        Effects.kick(this.fx, 7, this.ui.reduced);
        this.ui.excitement = Math.max(this.ui.excitement, 0.75);
        break;
      }
      case 'tackle': {
        this.match.stats[e.player.team].tackles++;
        this.audio.tackle();
        Effects.grass(this.fx, e.x, e.y, this.rng, this.ui.reduced ? 3 : 8);
        Effects.spark(this.fx, e.x, e.y, FF.TEAMS[e.player.team].colour, 6, 140, this.rng);
        if (e.player.team === 1) Effects.popup(this.fx, e.x, e.y - 26, 'DISPOSSESSED', P.danger, 15, 0.8);
        break;
      }
      case 'received': {
        var flight = e.flight;
        if (flight && flight.kind === 'lead' && e.player.runCalled) {
          this.match.stats[e.player.team].throughBalls++;
          e.player.controlBonus = 1.3;
          this.audio.through();
          var home = e.player.team === 0;
          Effects.popup(this.fx, e.player.x, e.player.y - 34, home ? 'LINE BROKEN' : 'NOCTIS BREAK', home ? P.cue : P.away, home ? 22 : 18, 1.1);
          Effects.ring(this.fx, e.x, e.y, home ? P.cue : P.away, 6, 60, 0.5, 3);
          Effects.spark(this.fx, e.x, e.y, home ? P.cue : P.away, 16, 210, this.rng);
          this.ui.excitement = Math.max(this.ui.excitement, home ? 0.8 : 0.6);
        }
        break;
      }
      case 'board': {
        if (e.strength > 0.12) {
          this.audio.bounce(e.strength);
          Effects.spark(this.fx, e.x, e.y, P.lane, 3, 90 * e.strength, this.rng);
        }
        break;
      }
      case 'bounce': {
        if (e.strength > 0.16) {
          this.audio.bounce(e.strength * 0.7);
          Effects.grass(this.fx, e.x, e.y, this.rng, 3);
        }
        break;
      }
      case 'deflection': {
        this.audio.bounce(0.4);
        Effects.spark(this.fx, e.x, e.y, '#ffffff', 4, 110, this.rng);
        break;
      }
      default: break;
    }
  }
  evs.length = 0;
};

Game.prototype.updateExcitement = function (dt) {
  var world = this.world, ball = world.ball;
  var target = 0.1;
  if (this.match.state === 'goal') target = 1;
  else if (this.match.state === 'fulltime') target = 0.4;
  else if (ball.owner) {
    var gx = ball.x < FIELD.w / 2 ? 0 : FIELD.w;
    target += clamp(1 - dist(ball.x, ball.y, gx, centreY) / 520, 0, 1) * 0.42;
  }
  this.ui.excitement = lerp(this.ui.excitement, target, 1 - Math.exp(-1.6 * dt));
  this.ui.exciteTimer -= dt;
  if (this.ui.exciteTimer <= 0) {
    this.ui.exciteTimer = 0.16;
    this.audio.setExcitement(this.ui.excitement);
  }
};

// frame

Game.prototype._loop = function (now) {
  window.requestAnimationFrame(this._loop);
  if (!this.last) this.last = now;
  var real = Math.min((now - this.last) / 1000, 0.1);
  this.last = now;
  if (!this.directed) this.ui.time += real;
  this.frames++;
  var actions = this.input.drain();
  for (var i = 0; i < actions.length; i++) this.act(actions[i].type, actions[i].data);
  if (this.directed) {
    // The shot director owns the clock; the frame only paints the state it left behind.
  } else if (!this.ui.paused && !this.match.ended) {
    this.acc += real * this.ui.tempo;
    var steps = 0;
    while (this.acc >= MATCH.step && steps < MATCH.maxStepsPerFrame) {
      this.step(MATCH.step);
      this.acc -= MATCH.step;
      steps++;
    }
    if (steps >= MATCH.maxStepsPerFrame) this.acc = 0;
    Effects.update(this.fx, real, this.rng, this.ui.reduced);
  } else if (this.match.ended) {
    this.settle(real);
    Effects.update(this.fx, real, this.rng, this.ui.reduced);
  } else {
    Effects.update(this.fx, real, this.rng, this.ui.reduced);
  }
  if (this.hideFullTime && this.match.state === 'fulltime') {
    this.hud.banner.hidden = true;
  }
  FF.Render.draw(this.render, this.world, this.match, this.fx, this.ui);
  FF.Hud.sync(this.hud, this.world, this.match, this.ui);
  this.ready = true;
  if (this.onFrame) this.onFrame(real);
};

// Run the simulation without rendering: used by the shot director and by tests.
Game.prototype.advance = function (seconds) {
  var n = Math.round(seconds / MATCH.step);
  for (var i = 0; i < n; i++) {
    if (this.match.ended) break;
    this.step(MATCH.step);
  }
};

FF.Game = Game;
FF.params = params;
})(window.FF = window.FF || {});