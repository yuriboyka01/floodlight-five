/* Floodlight Five — particles, shockwave rings, floating words, crowd flashes and camera kick. */
(function (FF) {
'use strict';

var clamp = FF.clamp;

function create() {
  return {
    particles: [],
    rings: [],
    popups: [],
    flashes: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    goalFlash: 0,
    time: 0
  };
}

function spark(fx, x, y, colour, count, speed, rng, spread) {
  for (var i = 0; i < count; i++) {
    var a = rng.range(0, Math.PI * 2);
    var s = rng.range(speed * 0.35, speed);
    if (spread !== undefined) a = spread + rng.range(-0.7, 0.7);
    fx.particles.push({
      kind: 'spark', x: x, y: y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: rng.range(0.22, 0.5), max: 0.5,
      size: rng.range(1.4, 3.2), colour: colour, drag: 4.2, gravity: 0
    });
  }
}

function grass(fx, x, y, rng, count) {
  for (var i = 0; i < count; i++) {
    var a = rng.range(-Math.PI, 0);
    fx.particles.push({
      kind: 'grass', x: x, y: y,
      vx: Math.cos(a) * rng.range(30, 130), vy: Math.sin(a) * rng.range(40, 150),
      life: rng.range(0.3, 0.65), max: 0.65,
      size: rng.range(1.2, 2.6), colour: i % 2 ? '#2f9c5c' : '#1a6b3d', drag: 1.6, gravity: 420
    });
  }
}

function confetti(fx, x, y, colours, rng, count) {
  for (var i = 0; i < count; i++) {
    fx.particles.push({
      kind: 'confetti',
      x: x + rng.range(-260, 260), y: y + rng.range(-120, 40),
      vx: rng.range(-70, 70), vy: rng.range(-230, -70),
      life: rng.range(1.4, 2.6), max: 2.6,
      size: rng.range(2.6, 5.4), colour: rng.pick(colours),
      drag: 0.5, gravity: 210, rot: rng.range(0, 6.28), vr: rng.range(-9, 9)
    });
  }
}

function ring(fx, x, y, colour, r0, r1, life, width) {
  fx.rings.push({ x: x, y: y, r0: r0, r1: r1, life: life, max: life, colour: colour, width: width || 3 });
}

function popup(fx, x, y, text, colour, size, life) {
  fx.popups.push({ x: x, y: y, text: text, colour: colour, size: size || 20, life: life || 1.1, max: life || 1.1 });
}

function crowdFlash(fx, rng, count, view) {
  for (var i = 0; i < count; i++) {
    var edge = rng.int(0, 3);
    var x, y;
    if (edge === 0) { x = rng.range(0, view.w); y = rng.range(-58, -14); }
    else if (edge === 1) { x = rng.range(0, view.w); y = view.h + rng.range(14, 58); }
    else if (edge === 2) { x = rng.range(-84, -16); y = rng.range(0, view.h); }
    else { x = view.w + rng.range(16, 84); y = rng.range(0, view.h); }
    fx.flashes.push({ x: x, y: y, life: rng.range(0.06, 0.2), max: 0.2, delay: rng.range(0, 1.5) });
  }
}

function kick(fx, amount, reduced) {
  if (reduced) return;
  fx.shake = Math.min(18, fx.shake + amount);
}

function update(fx, dt, rng, reduced) {
  fx.time += dt;
  var i;
  for (i = fx.particles.length - 1; i >= 0; i--) {
    var p = fx.particles[i];
    p.life -= dt;
    if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
    var f = Math.exp(-p.drag * dt);
    p.vx *= f; p.vy *= f;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rot !== undefined) p.rot += p.vr * dt;
  }
  for (i = fx.rings.length - 1; i >= 0; i--) {
    fx.rings[i].life -= dt;
    if (fx.rings[i].life <= 0) fx.rings.splice(i, 1);
  }
  for (i = fx.popups.length - 1; i >= 0; i--) {
    var q = fx.popups[i];
    q.life -= dt;
    q.y -= 26 * dt;
    if (q.life <= 0) fx.popups.splice(i, 1);
  }
  for (i = fx.flashes.length - 1; i >= 0; i--) {
    var fl = fx.flashes[i];
    if (fl.delay > 0) { fl.delay -= dt; continue; }
    fl.life -= dt;
    if (fl.life <= 0) fx.flashes.splice(i, 1);
  }
  if (fx.shake > 0) {
    fx.shake = Math.max(0, fx.shake - dt * 34);
    fx.shakeX = rng.range(-fx.shake, fx.shake);
    fx.shakeY = rng.range(-fx.shake, fx.shake);
  } else { fx.shakeX = 0; fx.shakeY = 0; }
  if (fx.goalFlash > 0) fx.goalFlash = Math.max(0, fx.goalFlash - dt * 1.6);
  if (fx.particles.length > 620) fx.particles.splice(0, fx.particles.length - 620);
}

function clear(fx) {
  fx.particles.length = 0;
  fx.rings.length = 0;
  fx.popups.length = 0;
  fx.flashes.length = 0;
  fx.shake = 0; fx.shakeX = 0; fx.shakeY = 0; fx.goalFlash = 0;
}

FF.Effects = {
  create: create, spark: spark, grass: grass, confetti: confetti,
  ring: ring, popup: popup, crowdFlash: crowdFlash, kick: kick,
  update: update, clear: clear, clamp: clamp
};
})(window.FF = window.FF || {});