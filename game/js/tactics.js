/* Floodlight Five — the football brain: shape, pressing, marking, keeping, the called run. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, PLAYER = FF.PLAYER, RUN = FF.RUN, TEAMS = FF.TEAMS;
var clamp = FF.clamp, dist = FF.dist, norm = FF.norm, damp = FF.damp;
var attackDir = FF.attackDir, ownGoalX = FF.ownGoalX, targetGoalX = FF.targetGoalX;
var centreY = FIELD.h / 2;

// How clear the straight line from a to b is: 1 is an open lane, 0 is shut. A defender only
// shuts it if they can reach the line before the ball gets there, so a fast ball into space
// behind the defence is open even when a marker is nominally near the line.
function laneOpenness(ax, ay, bx, by, opponents, radius, ballSpeed, peak) {
  var r = radius || RUN.laneRadius;
  var speed = ballSpeed || FF.BALL.leadSpeed;
  var segLen = dist(ax, ay, bx, by);
  var arc = peak || 0;
  var worst = 1;
  for (var i = 0; i < opponents.length; i++) {
    var o = opponents[i];
    var c = FF.closestOnSegment(o.x, o.y, ax, ay, bx, by);
    if (!o.isGK && arc > 0 && 4 * arc * c.t * (1 - c.t) > PLAYER.controlZ) continue;
    var reach = PLAYER.sprint * 0.92 * (c.t * segLen / speed) + PLAYER.r * 0.6;
    var slack = c.d - reach;
    var open = clamp(0.5 + slack / (r * 0.9), 0, 1);
    if (open < worst) worst = open;
  }
  return worst;
}

// The lead pass is played into the runner's path, not at their feet: solve the lead so the
// ball's flight time matches the time the runner needs to reach the same point.
function leadPointFor(runner, tx, ty, ball) {
  var dir = norm(tx - runner.x, ty - runner.y);
  if (dir.x === 0 && dir.y === 0) dir = { x: attackDir(runner.team), y: 0 };
  var runSpeed = Math.max(Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy), PLAYER.walk) * RUN.speedBoost;
  var lead = RUN.leadMin;
  var px = runner.x, py = runner.y;
  for (var i = 0; i < 4; i++) {
    px = clamp(runner.x + dir.x * lead, 20, FIELD.w - 20);
    py = clamp(runner.y + dir.y * lead, 20, FIELD.h - 20);
    var flight = dist(ball.x, ball.y, px, py) / FF.BALL.leadSpeed;
    lead = clamp(runSpeed * flight + 16, RUN.leadMin, RUN.leadMax);
  }
  return { x: px, y: py, dir: dir, lead: lead };
}

function leadArc(d) {
  var lift = clamp(FF.BALL.gravity * 0.5 * d / FF.BALL.leadSpeed, 74, 330);
  return { lift: lift, peak: lift * lift / (2 * FF.BALL.gravity) };
}

function opponentsOf(players, team) {
  var out = [];
  for (var i = 0; i < players.length; i++) if (players[i].team !== team) out.push(players[i]);
  return out;
}

function teammatesOf(players, team) {
  var out = [];
  for (var i = 0; i < players.length; i++) if (players[i].team === team) out.push(players[i]);
  return out;
}

function pickRunner(players, team, tx, ty, exclude, ball) {
  var mates = teammatesOf(players, team);
  var foes = opponentsOf(players, team);
  var best = null, bestScore = -Infinity;
  for (var i = 0; i < mates.length; i++) {
    var p = mates[i];
    if (p.isGK || p === exclude || p === ball.owner) continue;
    var d = dist(p.x, p.y, tx, ty);
    if (d < 24 || d > RUN.maxCallDist) continue;
    var forward = (tx - ball.x) * attackDir(team);
    var level = (p.x - ball.x) * attackDir(team);
    var lane = laneOpenness(ball.x, ball.y, tx, ty, foes, RUN.laneRadius, FF.BALL.leadSpeed, leadArc(dist(ball.x, ball.y, tx, ty)).peak);
    var score = lane * 2.2 + forward / 260 + level / 300 - d / 420 + (p.stamina / 100) * 0.4;
    if (p.runCalled) score -= 0.6;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

function steerTo(p, tx, ty, sprintAllowed) {
  var dx = tx - p.x, dy = ty - p.y;
  var d = Math.sqrt(dx * dx + dy * dy);
  if (d < 3) return { x: 0, y: 0, sprint: false };
  var n = norm(dx, dy);
  var arrive = clamp(d / 26, 0.25, 1);
  var sprint = !!sprintAllowed && d > 90 && p.stamina > 22;
  return { x: n.x * arrive, y: n.y * arrive, sprint: sprint };
}

function predictedBallY(ball, atX) {
  if (Math.abs(ball.vx) < 12) return ball.y;
  var t = (atX - ball.x) / ball.vx;
  if (t < 0 || t > 2.2) return ball.y;
  return ball.y + ball.vy * t;
}

function keeperAI(p, world, dt) {
  var ball = world.ball;
  var dir = attackDir(p.team);
  var goalX = ownGoalX(p.team);
  var foes = opponentsOf(world.players, p.team);
  if (ball.owner === p) {
    p.aiX = goalX + dir * 30;
    p.aiY = centreY;
    p.holdTimer = (p.holdTimer || 0) + dt;
    if (p.holdTimer > 0.62) {
      p.holdTimer = 0;
      var outlet = bestPass(p, world, true);
      if (outlet) {
        var n = norm(outlet.to.x - p.x, outlet.to.y - p.y);
        world.events.push({ type: 'aiKick', player: p, nx: n.x, ny: n.y, speed: FF.BALL.passSpeed * 0.94, lift: 40, kind: 'pass', target: outlet.player, aim: outlet.to });
      } else {
        world.events.push({ type: 'aiKick', player: p, nx: dir, ny: -0.25, speed: FF.BALL.passSpeed, lift: 120, kind: 'pass', target: null, aim: { x: p.x + dir * 420, y: p.y - 105 } });
      }
    }
    return steerTo(p, p.aiX, p.aiY, false);
  }
  p.holdTimer = 0;
  var boxW = FIELD.boxW;
  var inBox = Math.abs(ball.x - goalX) < boxW && Math.abs(ball.y - centreY) < FIELD.boxH / 2;
  var loose = !ball.owner;
  var nearestFoe = Infinity;
  for (var i = 0; i < foes.length; i++) nearestFoe = Math.min(nearestFoe, dist(foes[i].x, foes[i].y, ball.x, ball.y));
  var tx, ty, rush = false;
  if (ball.flight && ball.flight.kind === 'shot' && ball.lastTouchTeam !== p.team) {
    if (p.readFlight !== ball.flight) {
      p.readFlight = ball.flight;
      p.keeperBias = world.rng.range(-1, 1);
    }
    var py = predictedBallY(ball, goalX + dir * 12);
    var kd = dist(p.x, p.y, ball.x, ball.y);
    var readErr = (1 - world.level.mark) * 70 + clamp(kd / 220, 0, 1) * 44;
    tx = goalX + dir * 15;
    ty = clamp(py + p.keeperBias * readErr, centreY - FIELD.goalMouth / 2 - 12, centreY + FIELD.goalMouth / 2 + 12);
    if (kd < 150 && p.diveTimer <= 0 && (ball.flight.time > world.level.react * 0.5 || kd < 80)) {
      p.diveTimer = 0.42;
      p.diveDir = ty > p.y ? 1 : -1;
    }
    rush = true;
  } else if (loose && inBox && dist(p.x, p.y, ball.x, ball.y) < nearestFoe * 1.25) {
    tx = ball.x; ty = ball.y; rush = true;
  } else {
    var bd = dist(ball.x, ball.y, goalX, centreY);
    var depth = clamp(bd / FIELD.w, 0, 1);
    var advance = 16 + (1 - depth) * 44;
    var tracked = 0.62;
    if (ball.owner && ball.owner.team !== p.team && inBox) {
      // Come off the line to narrow the angle, but never past the ball.
      advance = Math.min(48, bd * 0.34);
      tracked = 0.8;
      rush = true;
    }
    tx = goalX + dir * advance;
    ty = clamp(centreY + (ball.y - centreY) * tracked, centreY - 78, centreY + 78);
  }
  p.aiX = tx; p.aiY = ty;
  var s = steerTo(p, tx, ty, rush);
  if (p.diveTimer > 0) { s.x *= 1.5; s.y *= 1.5; s.sprint = true; }
  return s;
}

function bestPass(p, world, fromKeeper) {
  var mates = teammatesOf(world.players, p.team);
  var foes = opponentsOf(world.players, p.team);
  var dir = attackDir(p.team);
  var best = null, bestScore = -Infinity;
  for (var i = 0; i < mates.length; i++) {
    var t = mates[i];
    if (t === p || (t.isGK && !fromKeeper)) continue;
    if (t.isGK && fromKeeper) continue;
    // Playing out to a man inside your own box just hands the rebound back.
    if (fromKeeper && Math.abs(t.x - ownGoalX(p.team)) < FIELD.boxW && Math.abs(t.y - centreY) < FIELD.boxH / 2) continue;
    var d = dist(p.x, p.y, t.x, t.y);
    if (d < 62 || d > 540) continue;
    var lane = laneOpenness(p.x, p.y, t.x, t.y, foes, RUN.laneRadius, FF.BALL.passSpeed);
    if (lane < 0.34) continue;
    var forward = (t.x - p.x) * dir;
    var score = lane * 1.5 + forward / 150 - d / 700 + (t.runCalled ? 0.7 : 0) + (t.stamina / 100) * 0.25;
    if (forward < -30) score -= 0.9;
    if (score > bestScore) { bestScore = score; best = { player: t, to: { x: t.x + t.vx * 0.22, y: t.y + t.vy * 0.22 }, score: score, lane: lane }; }
  }
  return best;
}

function throughBall(p, world) {
  var mates = teammatesOf(world.players, p.team);
  var foes = opponentsOf(world.players, p.team);
  var dir = attackDir(p.team);
  var best = null, bestScore = -Infinity;
  for (var i = 0; i < mates.length; i++) {
    var t = mates[i];
    if (t === p || t.isGK || t.runCalled) continue;
    var forward = (t.x - p.x) * dir;
    if (forward < 40 || forward > 330) continue;
    var lead = leadPointFor(t, t.x + dir * 150, clamp(t.y, 90, FIELD.h - 90), world.ball);
    var d = dist(p.x, p.y, lead.x, lead.y);
    if (d < 90 || d > 520) continue;
    var arc = leadArc(d);
    var lane = laneOpenness(p.x, p.y, lead.x, lead.y, foes, RUN.laneRadius, FF.BALL.leadSpeed, arc.peak);
    if (lane < 0.52) continue;
    var score = lane * 1.6 + forward / 200 - Math.abs(t.y - centreY) / 400;
    if (score > bestScore) { bestScore = score; best = { player: t, to: lead, lift: arc.lift, lane: lane, score: score }; }
  }
  return best;
}

function shotChance(p, world) {
  var goalX = targetGoalX(p.team);
  var d = dist(p.x, p.y, goalX, centreY);
  if (d > 340) return 0;
  // The angle the mouth actually subtends: from a tight corner there is nothing to shoot at.
  var half = FIELD.goalMouth / 2;
  var angle = Math.abs(Math.atan2(half - (p.y - centreY), goalX - p.x) - Math.atan2(-half - (p.y - centreY), goalX - p.x));
  if (angle > Math.PI) angle = 2 * Math.PI - angle;
  if (angle < 0.34) return 0;
  var foes = opponentsOf(world.players, p.team);
  var keeper = foes.find(function (opponent) { return opponent.isGK; });
  var side = keeper && keeper.y > centreY ? -1 : 1;
  var aimY = centreY + side * (half - 17);
  var lane = laneOpenness(p.x, p.y, goalX, aimY, foes, 34, FF.BALL.shotMax * 0.85);
  var close = clamp(1 - d / 340, 0, 1);
  return clamp((close * 0.5 + lane * 0.45 + 0.14) * clamp(angle / 0.8, 0.3, 1) - 0.1, 0, 1);
}

function aimShot(p, world, rng) {
  var goalX = targetGoalX(p.team);
  var keeper = null;
  for (var i = 0; i < world.players.length; i++) {
    var q = world.players[i];
    if (q.team !== p.team && q.isGK) keeper = q;
  }
  var side = keeper && keeper.y > centreY ? -1 : 1;
  if (rng.chance(0.22)) side = -side;
  var aimY = centreY + side * (FIELD.goalMouth / 2 - 17);
  var spread = (1 - world.level.shot) * 78 + (1 - p.stamina / 100) * 34;
  aimY += rng.range(-spread, spread);
  return norm(goalX - p.x, aimY - p.y);
}

function playThroughBall(p, world, through) {
  var runner = through.player;
  runner.runCalled = true;
  runner.runTarget = { x: through.to.x, y: through.to.y };
  runner.runTimer = RUN.life;
  runner.stamina = Math.max(runner.stamina, 34);
  var leadDir = norm(through.to.x - p.x, through.to.y - p.y);
  world.events.push({
    type: 'aiKick', player: p, nx: leadDir.x, ny: leadDir.y,
    speed: FF.BALL.leadSpeed * clamp(dist(p.x, p.y, through.to.x, through.to.y) / 300, 0.86, 1.24),
    lift: through.lift, kind: 'lead', target: runner, aim: through.to
  });
  return { x: 0, y: 0, sprint: false };
}

function carrierAI(p, world, dt) {
  var goalX = targetGoalX(p.team);
  var dir = attackDir(p.team);
  var dGoal = dist(p.x, p.y, goalX, centreY);
  var foes = opponentsOf(world.players, p.team);
  var pressure = Infinity, nearestFoe = null;
  for (var i = 0; i < foes.length; i++) {
    var d = dist(foes[i].x, foes[i].y, p.x, p.y);
    if (d < pressure) { pressure = d; nearestFoe = foes[i]; }
  }
  p.aiTimer -= dt;
  if (p.aiTimer <= 0) {
    p.aiTimer = 0.14;
    var chance = shotChance(p, world);
    var through = p.shield <= 0.05 ? throughBall(p, world) : null;
    if (through && through.score >= 1.55) return playThroughBall(p, world, through);
    var recovering = world.shotRecovery && world.shotRecovery[p.team] > 0;
    if (!recovering && chance > 0.44 && (pressure < 130 || dGoal < 210) && world.rng.chance(chance * world.level.shot + 0.06)) {
      var aim = aimShot(p, world, world.rng);
      var power = clamp(0.42 + dGoal / 460, 0.4, 1);
      world.events.push({
        type: 'aiKick', player: p, nx: aim.x, ny: aim.y,
        speed: FF.BALL.shotMin + power * (FF.BALL.shotMax - FF.BALL.shotMin),
        lift: FF.BALL.shotLift + power * (FF.BALL.shotLiftMax - FF.BALL.shotLift),
        kind: 'shot', target: null, power: power
      });
      return { x: 0, y: 0, sprint: false };
    }
    if (through && world.rng.chance(0.34)) return playThroughBall(p, world, through);
    if (pressure < 72 && p.shield <= 0.05) {
      var outlet = bestPass(p, world, false);
      if (outlet && outlet.score > 0.2 && world.rng.chance(0.62)) {
        var n = norm(outlet.to.x - p.x, outlet.to.y - p.y);
        world.events.push({
          type: 'aiKick', player: p, nx: n.x, ny: n.y,
          speed: FF.BALL.passSpeed * clamp(dist(p.x, p.y, outlet.to.x, outlet.to.y) / 300, 0.78, 1.25),
          lift: 12, kind: 'pass', target: outlet.player, aim: outlet.to
        });
        return { x: 0, y: 0, sprint: false };
      }
    }
  }
  var tx = goalX - dir * 110;
  var ty = centreY + (p.y - centreY) * 0.35;
  if (nearestFoe && pressure < 130) {
    var away = norm(p.x - nearestFoe.x, p.y - nearestFoe.y);
    tx = p.x + dir * 130 + away.x * 70;
    ty = p.y + away.y * 120;
  }
  // Hugging the touchline kills the shooting angle, so keep a corridor to the mouth.
  var band = clamp(dGoal * 0.5, 58, 190);
  tx = clamp(tx, 30, FIELD.w - 30);
  ty = clamp(ty, centreY - band, centreY + band);
  var safeX = goalX - dir * 120;
  tx = dir > 0 ? Math.min(tx, safeX) : Math.max(tx, safeX);
  p.aiX = tx; p.aiY = ty;
  return steerTo(p, tx, ty, pressure > 60 || dGoal > 300);
}

// Defensive shape: one presses, one cuts the lane, the rest mark goal-side.
function defendAI(p, world, dt, rank, presser, coverer) {
  var ball = world.ball;
  var carrier = ball.owner;
  var dir = attackDir(p.team);
  var goalX = ownGoalX(p.team);
  var tx, ty, sprint = false;
  if (p === presser && carrier) {
    tx = carrier.x + carrier.vx * 0.2 - dir * 6;
    ty = carrier.y + carrier.vy * 0.2;
    sprint = dist(p.x, p.y, tx, ty) > 60;
    p.pressTimer = 0.2;
  } else if (p === coverer) {
    var threat = mostDangerousOpponent(world, p.team);
    if (threat) {
      tx = FF.lerp(ball.x, threat.x, 0.58) - dir * 8;
      ty = FF.lerp(ball.y, threat.y, 0.58);
    } else {
      var spot = FF.shapeSpot(p, ball, -1);
      tx = spot.x; ty = spot.y;
    }
    sprint = true;
  } else if (p === world.interceptor) {
    tx = world.interceptPoint.x;
    ty = world.interceptPoint.y;
    sprint = true;
    p.pressTimer = 0.2;
  } else {
    var mark = assignedMark(world, p);
    var base = FF.shapeSpot(p, ball, carrier ? carrier.team : -1);
    if (mark) {
      tx = FF.lerp(mark.x, goalX, 0.24);
      ty = FF.lerp(mark.y, centreY, 0.14);
      tx = FF.lerp(tx, base.x, 0.28);
      ty = FF.lerp(ty, base.y, 0.28);
    } else {
      tx = base.x; ty = base.y;
    }
    sprint = dist(p.x, p.y, tx, ty) > 130;
  }
  p.aiX = clamp(tx, 14, FIELD.w - 14);
  p.aiY = clamp(ty, 20, FIELD.h - 20);
  return steerTo(p, p.aiX, p.aiY, sprint);
}

function mostDangerousOpponent(world, team) {
  var foes = opponentsOf(world.players, team);
  var dir = attackDir(team);
  var best = null, bestScore = -Infinity;
  for (var i = 0; i < foes.length; i++) {
    var f = foes[i];
    if (f.isGK || f === world.ball.owner) continue;
    var advance = (f.x - world.ball.x) * -dir;
    var goalDist = dist(f.x, f.y, ownGoalX(team), centreY);
    var score = advance / 200 + (1 - clamp(goalDist / 600, 0, 1)) * 1.6 + (f.runCalled ? 1.4 : 0);
    if (score > bestScore) { bestScore = score; best = f; }
  }
  return best;
}

function assignedMark(world, p) {
  var foes = opponentsOf(world.players, p.team).filter(function (f) { return !f.isGK && f !== world.ball.owner; });
  var best = null, bestD = Infinity;
  for (var i = 0; i < foes.length; i++) {
    var d = dist(p.x, p.y, foes[i].x, foes[i].y) + (foes[i].runCalled ? -120 : 0);
    if (d < bestD) { bestD = d; best = foes[i]; }
  }
  return best;
}

function supportAI(p, world, dt) {
  var ball = world.ball;
  var carrier = ball.owner;
  var spot = FF.shapeSpot(p, ball, p.team);
  var dir = attackDir(p.team);
  var tx = spot.x, ty = spot.y;
  if (carrier && carrier.team === p.team) {
    tx += dir * 46;
    var crowd = dist(p.x, p.y, carrier.x, carrier.y);
    if (crowd < 96) {
      var away = norm(p.x - carrier.x, p.y - carrier.y);
      tx += away.x * 70;
      ty += away.y * 70;
    }
    if (p.role === 'STRIKER') tx += dir * 40;
  }
  p.aiX = clamp(tx, 24, FIELD.w - 24);
  p.aiY = clamp(ty, 26, FIELD.h - 26);
  return steerTo(p, p.aiX, p.aiY, dist(p.x, p.y, p.aiX, p.aiY) > 150);
}

function calledRunAI(p, world, dt) {
  var ball = world.ball;
  var t = p.runTarget;
  var tx = t.x, ty = t.y;
  if (ball.owner === p) { p.runCalled = false; p.runTarget = null; return supportAI(p, world, dt); }
  if (!ball.owner && dist(p.x, p.y, ball.x, ball.y) < 150) {
    tx = FF.lerp(t.x, ball.x, 0.55);
    ty = FF.lerp(t.y, ball.y, 0.55);
  }
  p.aiX = tx; p.aiY = ty;
  var s = steerTo(p, tx, ty, true);
  s.x *= 1.06; s.y *= 1.06;
  return s;
}

function chaseLoose(p, world) {
  var ball = world.ball;
  var lead = clamp(dist(p.x, p.y, ball.x, ball.y) / 260, 0.08, 0.42);
  var tx = clamp(ball.x + ball.vx * lead, 12, FIELD.w - 12);
  var ty = clamp(ball.y + ball.vy * lead, 12, FIELD.h - 12);
  p.aiX = tx; p.aiY = ty;
  return steerTo(p, tx, ty, true);
}

// An AI-called run expires on its own clock and tracks the ball once it is in flight.
function ageAiRun(p, world, dt) {
  var ball = world.ball;
  p.runTimer -= dt;
  if (ball.flight && ball.flight.target === p) {
    p.runTarget.x = clamp(ball.x + ball.vx * 0.35, 20, FIELD.w - 20);
    p.runTarget.y = clamp(ball.y + ball.vy * 0.35, 20, FIELD.h - 20);
    p.runTimer = Math.max(p.runTimer, 0.9);
    return;
  }
  if (p.runTimer <= 0 || ball.owner === p) {
    p.runCalled = false;
    p.runTarget = null;
  }
}

function update(world, dt) {
  var ball = world.ball;
  var players = world.players;
  var possessing = ball.owner ? ball.owner.team : (ball.lastTouchTeam >= 0 ? ball.lastTouchTeam : -1);
  world.possessingTeam = possessing;
  var interceptTeam = world.calledRun ? 1 - world.calledRun.runner.team : -1;
  world.interceptor = null;
  world.interceptPoint = null;
  if (world.calledRun && interceptTeam >= 0 && world.calledRun.age > world.level.react) {
    var lp = world.calledRun.lead;
    var foes = opponentsOf(players, world.calledRun.runner.team);
    var best = null, bestD = Infinity;
    for (var i = 0; i < foes.length; i++) {
      if (foes[i].isGK) continue;
      var c = FF.closestOnSegment(foes[i].x, foes[i].y, ball.x, ball.y, lp.x, lp.y);
      if (c.d < bestD) { bestD = c.d; best = foes[i]; }
    }
    if (best) {
      var c2 = FF.closestOnSegment(best.x, best.y, ball.x, ball.y, lp.x, lp.y);
      world.interceptor = best;
      world.interceptPoint = { x: c2.x, y: c2.y };
    }
  }
  for (var t = 0; t < 2; t++) {
    var side = players.filter(function (p) { return p.team === t && !p.isGK; });
    var defending = possessing !== t;
    var presser = null, coverer = null;
    if (defending) {
      var anchorX = ball.owner ? ball.owner.x : ball.x;
      var anchorY = ball.owner ? ball.owner.y : ball.y;
      side.sort(function (a, b) { return dist(a.x, a.y, anchorX, anchorY) - dist(b.x, b.y, anchorX, anchorY); });
      presser = side[0] || null;
      coverer = side[1] || null;
      if (world.interceptor && world.interceptor.team === t) {
        if (presser === world.interceptor) presser = side[1] || null;
        if (coverer === world.interceptor) coverer = side[2] || null;
      }
    }
    var chaser = null;
    if (!ball.owner) {
      var chaseD = Infinity;
      for (var q = 0; q < side.length; q++) {
        var cand = side[q];
        if (cand === world.controlled && !world.autoHome) continue;
        if (cand.kickCooldown > 0.14 || cand.stun > 0) continue;
        var cd = dist(cand.x, cand.y, ball.x, ball.y);
        if (cd < chaseD) { chaseD = cd; chaser = cand; }
      }
    }
    for (var k = 0; k < side.length; k++) {
      var p = side[k];
      if (p.runCalled && (!world.calledRun || world.calledRun.runner !== p)) ageAiRun(p, world, dt);
      if (p === world.controlled && !world.autoHome) continue;
      if (p.pressTimer > 0) p.pressTimer = Math.max(0, p.pressTimer - dt);
      var s;
      if (ball.owner === p) s = carrierAI(p, world, dt);
      else if (p === chaser) s = chaseLoose(p, world);
      else if (p.runCalled && p.runTarget) s = calledRunAI(p, world, dt);
      else if (defending) s = defendAI(p, world, dt, k, presser, coverer);
      else s = supportAI(p, world, dt);
      p.desired = s;
    }
  }
  for (var g = 0; g < players.length; g++) {
    var keeper = players[g];
    if (!keeper.isGK || (keeper === world.controlled && !world.autoHome)) continue;
    keeper.desired = keeperAI(keeper, world, dt);
  }
}

FF.Tactics = {
  laneOpenness: laneOpenness,
  opponentsOf: opponentsOf,
  teammatesOf: teammatesOf,
  pickRunner: pickRunner,
  leadPointFor: leadPointFor,
  leadArc: leadArc,
  steerTo: steerTo,
  predictedBallY: predictedBallY,
  bestPass: bestPass,
  throughBall: throughBall,
  shotChance: shotChance,
  aimShot: aimShot,
  update: update
};
})(window.FF = window.FF || {});