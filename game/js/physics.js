/* Floodlight Five — movement, ball flight, collisions and possession at a fixed step. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, PLAYER = FF.PLAYER, BALL = FF.BALL;
var clamp = FF.clamp, dist = FF.dist, len = FF.len, approach = FF.approach, damp = FF.damp;

var mouthHalf = FIELD.goalMouth / 2;
var centreY = FIELD.h / 2;

function posts() {
  return [
    { x: 0, y: centreY - mouthHalf },
    { x: 0, y: centreY + mouthHalf },
    { x: FIELD.w, y: centreY - mouthHalf },
    { x: FIELD.w, y: centreY + mouthHalf }
  ];
}
var POSTS = posts();

function movePlayer(p, dx, dy, sprint, dt, speedMul) {
  var moving = dx !== 0 || dy !== 0;
  var tired = p.stamina < PLAYER.tiredAt;
  var base = sprint && p.stamina > 1 ? PLAYER.sprint : PLAYER.walk;
  var max = base * (speedMul || 1) * (tired ? PLAYER.tiredFactor : 1) * (p.stun > 0 ? 0.22 : 1);
  var rate = moving ? PLAYER.accel : PLAYER.decel;
  p.vx = approach(p.vx, dx * max, rate * dt);
  p.vy = approach(p.vy, dy * max, rate * dt);
  if (moving) {
    p.facing = FF.turnToward(p.facing, Math.atan2(dy, dx), PLAYER.turnRate, dt);
    p.stamina -= (sprint && p.stamina > 1 ? PLAYER.sprintDrain : PLAYER.runDrain) * dt;
  } else {
    p.stamina += PLAYER.idleRegen * dt;
  }
  if (p.vx !== 0 || p.vy !== 0) p.stamina += PLAYER.walkRegen * dt * 0.35;
  p.stamina = clamp(p.stamina, 0, PLAYER.staminaMax);
  p.x = clamp(p.x + p.vx * dt, 6, FIELD.w - 6);
  p.y = clamp(p.y + p.vy * dt, 8, FIELD.h - 8);
  var sp = len(p.vx, p.vy);
  p.stride += sp * dt * 0.055;
  p.lean = damp(p.lean, clamp(sp / PLAYER.sprint, 0, 1), 8, dt);
  if (p.stun > 0) p.stun = Math.max(0, p.stun - dt);
  if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  if (p.controlBonus > 0) p.controlBonus = Math.max(0, p.controlBonus - dt);
  if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
  if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
  if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
}

function separatePlayers(players) {
  var minD = PLAYER.r * 1.85;
  for (var i = 0; i < players.length; i++) {
    for (var j = i + 1; j < players.length; j++) {
      var a = players[i], b = players[j];
      var dx = b.x - a.x, dy = b.y - a.y;
      var d2 = dx * dx + dy * dy;
      if (d2 > minD * minD || d2 < 1e-6) continue;
      var d = Math.sqrt(d2);
      var push = (minD - d) * 0.5;
      var nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
}

function integrateBall(ball, dt, events) {
  if (ball.flight) ball.flight.time += dt;
  var airborne = ball.z > 0.01 || ball.vz > 0;
  if (airborne) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -55) {
        ball.vz = -ball.vz * BALL.bounce;
        events.push({ type: 'bounce', strength: clamp(-ball.vz / 400, 0, 1), x: ball.x, y: ball.y });
      } else {
        ball.vz = 0;
      }
    }
  }
  var drag = airborne ? BALL.airDrag : BALL.groundDrag;
  var f = Math.exp(-drag * dt);
  ball.vx *= f;
  ball.vy *= f;
  if (!airborne) {
    var sp = len(ball.vx, ball.vy);
    if (sp > 0) {
      var drop = Math.min(sp, BALL.rollResist * dt);
      ball.vx -= (ball.vx / sp) * drop;
      ball.vy -= (ball.vy / sp) * drop;
    }
  }
  var speed = len(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) { ball.vx *= BALL.maxSpeed / speed; ball.vy *= BALL.maxSpeed / speed; }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += (ball.vx * 0.004 + speed * 0.002) * dt * 6;
  // A pass is a delivery, not a clearance: it settles on the spot it was aimed at.
  var fl = ball.flight;
  if (fl && fl.to && (fl.kind === 'pass' || fl.kind === 'lead')) {
    var rx = ball.x - fl.to.x, ry = ball.y - fl.to.y;
    if (rx * fl.nx + ry * fl.ny > -30 || rx * rx + ry * ry < 676) {
      var brake = Math.exp(-16 * dt);
      ball.vx *= brake;
      ball.vy *= brake;
    }
  }
  // Side boards keep the ball alive; the goal lines are real boundaries.
  if (ball.y < BALL.r) {
    ball.y = BALL.r;
    ball.vy = Math.abs(ball.vy) * BALL.boardBounce;
    events.push({ type: 'board', strength: clamp(speed / 700, 0, 1), x: ball.x, y: ball.y });
  } else if (ball.y > FIELD.h - BALL.r) {
    ball.y = FIELD.h - BALL.r;
    ball.vy = -Math.abs(ball.vy) * BALL.boardBounce;
    events.push({ type: 'board', strength: clamp(speed / 700, 0, 1), x: ball.x, y: ball.y });
  }
  for (var i = 0; i < POSTS.length; i++) {
    var post = POSTS[i];
    var dx = ball.x - post.x, dy = ball.y - post.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var minD = FIELD.postR + BALL.r;
    if (d < minD && d > 1e-4 && ball.z < FIELD.crossbarZ + 10) {
      var nx = dx / d, ny = dy / d;
      ball.x = post.x + nx * minD;
      ball.y = post.y + ny * minD;
      var dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * BALL.postBounce;
      ball.vy = (ball.vy - 2 * dot * ny) * BALL.postBounce;
      events.push({ type: 'post', x: post.x, y: post.y, strength: clamp(speed / 900, 0, 1) });
    }
  }
  if (speed > 340 || ball.z > 6) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 0.3 });
    if (ball.trail.length > 16) ball.trail.shift();
  }
  for (var t = ball.trail.length - 1; t >= 0; t--) {
    ball.trail[t].life -= dt;
    if (ball.trail[t].life <= 0) ball.trail.splice(t, 1);
  }
}

function inMouth(y) { return Math.abs(y - centreY) < mouthHalf - 3; }

function goalScored(ball) {
  if (ball.z >= FIELD.crossbarZ) return null;
  if (!inMouth(ball.y)) return null;
  if (ball.x < -BALL.r * 0.4) return 'away';
  if (ball.x > FIELD.w + BALL.r * 0.4) return 'home';
  return null;
}

function ballOutOfPlay(ball) {
  if (ball.x > -BALL.r && ball.x < FIELD.w + BALL.r) return null;
  var left = ball.x < 0;
  var defendingTeam = left ? 0 : 1;
  var over = ball.z >= FIELD.crossbarZ && inMouth(ball.y);
  var lastTeam = ball.lastTouchTeam;
  var kind = (lastTeam === defendingTeam && !over) ? 'corner' : 'goalKick';
  return { kind: kind, defendingTeam: defendingTeam, side: left ? 'left' : 'right', over: over };
}

function kick(ball, p, nx, ny, speed, lift, kind, target, aim) {
  ball.owner = null;
  ball.x = p.x + nx * (PLAYER.r + BALL.r * 0.6);
  ball.y = p.y + ny * (PLAYER.r + BALL.r * 0.6);
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.z = kind === 'shot' ? 2 : 0;
  ball.vz = lift;
  ball.lastTouch = p;
  ball.lastTouchTeam = p.team;
  ball.looseTimer = 0;
  ball.flight = {
    kind: kind, from: p, target: target || null, time: 0,
    to: aim ? { x: aim.x, y: aim.y } : null, nx: nx, ny: ny
  };
  p.kickCooldown = kind === 'shot' ? 0.6 : 0.3;
  p.facing = Math.atan2(ny, nx);
}

function dribble(p, ball, dt) {
  var sprinting = len(p.vx, p.vy) > PLAYER.walk * 1.08;
  var offset = sprinting ? 20 : 14;
  var tx = p.x + Math.cos(p.facing) * offset;
  var ty = p.y + Math.sin(p.facing) * offset;
  var rate = sprinting ? 15 : 24;
  ball.x = damp(ball.x, tx, rate, dt);
  ball.y = damp(ball.y, ty, rate, dt);
  ball.vx = p.vx;
  ball.vy = p.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = p;
  ball.lastTouchTeam = p.team;
  ball.spin += len(p.vx, p.vy) * dt * 0.02;
}

function claimLooseBall(players, ball, dt, rng, events) {
  if (ball.owner) return;
  ball.looseTimer += dt;
  var best = null, bestD = Infinity;
  for (var i = 0; i < players.length; i++) {
    var p = players[i];
    if (p.kickCooldown > 0 || p.stun > 0) continue;
    var reach = PLAYER.controlR + (p.controlBonus > 0 ? 9 : 0) + (p.isGK ? 9 : 0);
    var maxZ = p.isGK ? 62 : PLAYER.controlZ;
    if (ball.z > maxZ) continue;
    var d = dist(p.x, p.y, ball.x, ball.y);
    if (d < reach && d < bestD) { bestD = d; best = p; }
  }
  if (!best) return;
  var speed = len(ball.vx, ball.vy);
  var intended = ball.flight && ball.flight.target === best;
  var cleanLimit = intended ? 900 : 640;
  if (best.isGK) cleanLimit = 1500;
  if (speed > cleanLimit) {
    var nx = (ball.x - best.x) / (bestD || 1), ny = (ball.y - best.y) / (bestD || 1);
    ball.vx = ball.vx * 0.34 + nx * 90 + rng.range(-50, 50);
    ball.vy = ball.vy * 0.34 + ny * 90 + rng.range(-50, 50);
    ball.vz *= 0.4;
    best.kickCooldown = 0.16;
    ball.lastTouch = best;
    ball.lastTouchTeam = best.team;
    events.push({ type: 'deflection', player: best, x: ball.x, y: ball.y });
    return;
  }
  ball.owner = best;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.lastTouch = best;
  ball.lastTouchTeam = best.team;
  best.shield = best.isGK ? 0.9 : 0.42;
  var wasShot = ball.flight && ball.flight.kind === 'shot';
  var wasPass = ball.flight && (ball.flight.kind === 'pass' || ball.flight.kind === 'lead');
  if (best.isGK && wasShot) events.push({ type: 'save', player: best, x: ball.x, y: ball.y });
  else if (wasPass) events.push({ type: 'received', player: best, flight: ball.flight, x: ball.x, y: ball.y });
  else events.push({ type: 'touch', player: best });
  if (wasShot || wasPass) ball.flight = null;
  best.flash = 0.18;
}

function contestPossession(players, ball, dt, rng, events, level) {
  var carrier = ball.owner;
  if (!carrier || carrier.shield > 0) return;
  for (var i = 0; i < players.length; i++) {
    var d = players[i];
    if (d.team === carrier.team || d.tackleCooldown > 0 || d.stun > 0) continue;
    var dd = dist(d.x, d.y, carrier.x, carrier.y);
    if (dd > PLAYER.tackleR) continue;
    var pressing = d.pressTimer > 0;
    if (!pressing && dd > PLAYER.tackleR * 0.58) continue;
    d.tackleCooldown = 0.8;
    var facingDot = Math.cos(d.facing) * (carrier.x - d.x) / (dd || 1) + Math.sin(d.facing) * (carrier.y - d.y) / (dd || 1);
    var closeness = 1 - dd / PLAYER.tackleR;
    var chance = (0.05 + closeness * 0.3 + (pressing ? 0.18 : 0) + facingDot * 0.1) * level.press;
    chance *= 0.65 + (d.stamina / PLAYER.staminaMax) * 0.5;
    chance *= carrier.stun > 0 ? 1.5 : 1;
    chance *= carrier.desired && carrier.desired.sprint ? 0.72 : 1;
    if (rng.chance(clamp(chance, 0.02, 0.86))) {
      var nx = Math.cos(d.facing), ny = Math.sin(d.facing);
      ball.owner = null;
      ball.vx = nx * 150 + rng.range(-45, 45);
      ball.vy = ny * 150 + rng.range(-45, 45);
      ball.x = carrier.x + nx * 10;
      ball.y = carrier.y + ny * 10;
      ball.lastTouch = d;
      ball.lastTouchTeam = d.team;
      ball.flight = null;
      carrier.stun = PLAYER.stunTime;
      carrier.vx *= 0.3; carrier.vy *= 0.3;
      d.flash = 0.2;
      events.push({ type: 'tackle', player: d, victim: carrier, x: ball.x, y: ball.y });
      return;
    }
    carrier.vx *= 1.04;
    carrier.vy *= 1.04;
    carrier.shield = 0.36;
    events.push({ type: 'beaten', player: d, victim: carrier });
    return;
  }
}

FF.Physics = {
  POSTS: POSTS,
  mouthHalf: mouthHalf,
  movePlayer: movePlayer,
  separatePlayers: separatePlayers,
  integrateBall: integrateBall,
  goalScored: goalScored,
  ballOutOfPlay: ballOutOfPlay,
  kick: kick,
  dribble: dribble,
  claimLooseBall: claimLooseBall,
  contestPossession: contestPossession,
  inMouth: inMouth
};
})(window.FF = window.FF || {});