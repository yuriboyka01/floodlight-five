/* Floodlight Five — particles, shockwave rings, floating words, crowd flashes and camera kick. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, VIEW = FF.VIEW, P = FF.PALETTE, clamp = FF.clamp;

function create() {
 return {
  particles: [], rings: [], popups: [], flashes: [],
  shake: 0, shakeX: 0, shakeY: 0, goalFlash: 0, goalSide: '', saveFlash: 0, saveX: 0, saveY: 0, time: 0
 };
}

function spark(fx, x, y, colour, count, speed, rng, spread) {
 for (var i = 0; i < count; i++) {
  var a = spread !== undefined ? spread + rng.range(-0.7, 0.7) : rng.range(0, Math.PI * 2);
  var s = rng.range(speed * 0.35, speed);
  fx.particles.push({ kind: 'spark', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rng.range(0.22, 0.5), max: 0.5, size: rng.range(1.4, 3.2), colour: colour, drag: 4.2, gravity: 0 });
 }
}

function grass(fx, x, y, rng, count) {
 for (var i = 0; i < count; i++) {
  var a = rng.range(-Math.PI, 0);
  fx.particles.push({ kind: 'grass', x: x, y: y, vx: Math.cos(a) * rng.range(30, 130), vy: Math.sin(a) * rng.range(40, 150), life: rng.range(0.3, 0.65), max: 0.65, size: rng.range(1.2, 2.6), colour: i % 2 ? '#2f9c5c' : '#1a6b3d', drag: 1.6, gravity: 420 });
 }
}

function confetti(fx, x, y, colours, rng, count) {
 for (var i = 0; i < count; i++) {
  fx.particles.push({ kind: 'confetti', x: x + rng.range(-260, 260), y: y + rng.range(-120, 40), vx: rng.range(-70, 70), vy: rng.range(-230, -70), life: rng.range(1.4, 2.6), max: 2.6, size: rng.range(2.6, 5.4), colour: rng.pick(colours), drag: 0.5, gravity: 210, rot: rng.range(0, 6.28), vr: rng.range(-9, 9) });
 }
}

function ring(fx, x, y, colour, r0, r1, life, width) {
 fx.rings.push({ x: x, y: y, r0: r0, r1: r1, life: life, max: life, colour: colour, width: width || 3 });
}

function popup(fx, x, y, text, colour, size, life) {
 fx.popups.push({ x: x, y: y, text: text, colour: colour, size: size || 20, life: life || 1.1, max: life || 1.1 });
}

function crowdFlash(fx, rng, count, view, spread) {
 var mx = (VIEW.w - FIELD.w) * 0.5, my = (VIEW.h - FIELD.h) * 0.5, maxD = spread === undefined ? 0.9 : spread;
 for (var i = 0; i < count; i++) {
  var e = rng.int(0, 3), x, y;
  if (e < 2) { x = rng.range(-mx + 12, FIELD.w + mx - 12); y = e ? FIELD.h + rng.range(20, my - 8) : rng.range(-my + 8, -20); }
  else { x = e === 2 ? rng.range(-mx + 8, -36) : FIELD.w + rng.range(36, mx - 8); y = rng.range(-my + 16, FIELD.h + my - 16); }
  fx.flashes.push({ x: x, y: y, life: rng.range(0.12, 0.28), max: 0.28, delay: rng.range(0, maxD) });
 }
}

function kick(fx, amount, reduced) { if (!reduced) fx.shake = Math.min(18, fx.shake + amount); }

function onGoal(fx, gx, gy, team, rng, reduced) {
 var col = FF.TEAMS[team].colour;
 confetti(fx, clamp(gx, 60, FIELD.w - 60), clamp(gy, 60, FIELD.h - 60) - 60, [col, P.chalk, P.cue, FF.TEAMS[team].deep], rng, reduced ? 24 : 90);
 crowdFlash(fx, rng, reduced ? 12 : 48, FIELD, 0.95);
 ring(fx, gx, gy, col, 8, 165, 1.0, 4.2);
 spark(fx, gx, gy, col, 26, 300, rng);
 popup(fx, FIELD.w * 0.5, FIELD.h * 0.5 - 96, 'GOAL', col, 52, 1.15);
 kick(fx, 12, reduced);
 fx.goalFlash = 1;
 fx.goalSide = gx < FIELD.w * 0.5 ? 'home' : 'away';
}

function onSave(fx, x, y, player, rng, reduced) {
 var dir = x < FIELD.w * 0.5 ? 0 : Math.PI;
 ring(fx, x, y, P.lane, 6, 56, 0.48, 3.2);
 spark(fx, x, y, '#ffffff', 12, 220, rng, dir);
 spark(fx, x, y, P.lane, 8, 175, rng, dir);
 crowdFlash(fx, rng, reduced ? 4 : 14, FIELD, 0.22);
 if (player) popup(fx, player.x, player.y - 32, 'SAVED', P.lane, 20, 1.0);
 kick(fx, 4.5, reduced);
 fx.saveFlash = 0.55; fx.saveX = x; fx.saveY = y;
}

function tick(list, dt, dy) {
 for (var i = list.length - 1; i >= 0; i--) {
  var o = list[i];
  if (o.delay > 0) { o.delay -= dt; continue; }
  if (dy) o.y += dy * dt;
  if ((o.life -= dt) <= 0) list.splice(i, 1);
 }
}

function update(fx, dt, rng, reduced) {
 fx.time += dt;
 for (var i = fx.particles.length - 1; i >= 0; i--) {
  var p = fx.particles[i];
  if ((p.life -= dt) <= 0) { fx.particles.splice(i, 1); continue; }
  var f = Math.exp(-p.drag * dt);
  p.vx *= f; p.vy = p.vy * f + p.gravity * dt;
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (p.rot !== undefined) p.rot += p.vr * dt;
 }
 tick(fx.rings, dt);
 tick(fx.popups, dt, -26);
 tick(fx.flashes, dt);
 if (fx.shake > 0) {
  fx.shake = Math.max(0, fx.shake - dt * 34);
  fx.shakeX = rng.range(-fx.shake, fx.shake);
  fx.shakeY = rng.range(-fx.shake, fx.shake);
 } else { fx.shakeX = 0; fx.shakeY = 0; }
 if (fx.goalFlash > 0) fx.goalFlash = Math.max(0, fx.goalFlash - dt / 1.05);
 if (fx.saveFlash > 0) fx.saveFlash = Math.max(0, fx.saveFlash - dt);
 if (fx.particles.length > 620) fx.particles.splice(0, fx.particles.length - 620);
}

function clear(fx) {
 fx.particles.length = 0; fx.rings.length = 0; fx.popups.length = 0; fx.flashes.length = 0;
 fx.shake = fx.shakeX = fx.shakeY = fx.goalFlash = fx.saveFlash = fx.saveX = fx.saveY = 0;
 fx.goalSide = '';
}

FF.Effects = {
 create: create, spark: spark, grass: grass, confetti: confetti,
 ring: ring, popup: popup, crowdFlash: crowdFlash, kick: kick,
 onGoal: onGoal, onSave: onSave, update: update, clear: clear, clamp: clamp
};
})(window.FF = window.FF || {});