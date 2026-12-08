/* Floodlight Five — vector maths, easing and the seeded generator every random choice draws from. */
(function (FF) {
'use strict';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function invLerp(a, b, v) { return b === a ? 0 : clamp((v - a) / (b - a), 0, 1); }
function dist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function dist2(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }
function len(x, y) { return Math.sqrt(x * x + y * y); }

function norm(x, y) {
  var l = Math.sqrt(x * x + y * y);
  return l < 1e-6 ? { x: 0, y: 0 } : { x: x / l, y: y / l };
}

function damp(a, b, rate, dt) { return lerp(a, b, 1 - Math.exp(-rate * dt)); }

function approach(v, target, maxDelta) {
  if (v < target) return Math.min(v + maxDelta, target);
  return Math.max(v - maxDelta, target);
}

function shortestAngle(from, to) {
  var d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function turnToward(from, to, rate, dt) {
  return from + shortestAngle(from, to) * clamp(rate * dt, 0, 1);
}

function closestOnSegment(px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay;
  var l2 = dx * dx + dy * dy;
  var t = l2 < 1e-6 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  var cx = ax + dx * t, cy = ay + dy * t;
  return { x: cx, y: cy, t: t, d: dist(px, py, cx, cy) };
}

function easeOutCubic(t) { var u = 1 - t; return 1 - u * u * u; }
function easeOutQuint(t) { var u = 1 - t; return 1 - u * u * u * u * u; }
function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOutBack(t) { var c = 1.7; var u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }

// mulberry32: small, fast, and identical across runs for a given seed.
function Rng(seed) {
  this.state = (seed >>> 0) || 1;
}
Rng.prototype.next = function () {
  this.state = (this.state + 0x6d2b79f5) >>> 0;
  var t = this.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Rng.prototype.range = function (lo, hi) { return lo + this.next() * (hi - lo); };
Rng.prototype.int = function (lo, hi) { return Math.floor(this.range(lo, hi + 1)); };
Rng.prototype.pick = function (list) { return list[Math.floor(this.next() * list.length) % list.length]; };
Rng.prototype.chance = function (p) { return this.next() < p; };
Rng.prototype.sign = function () { return this.next() < 0.5 ? -1 : 1; };

function hexToRgb(hex) {
  var h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function mixHex(a, b, t) {
  var A = hexToRgb(a), B = hexToRgb(b);
  var r = Math.round(lerp(A.r, B.r, t));
  var g = Math.round(lerp(A.g, B.g, t));
  var bl = Math.round(lerp(A.b, B.b, t));
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

function rgba(hex, alpha) {
  var c = hexToRgb(hex);
  return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + alpha + ')';
}

function formatClock(seconds) {
  var s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

FF.clamp = clamp;
FF.lerp = lerp;
FF.invLerp = invLerp;
FF.dist = dist;
FF.dist2 = dist2;
FF.len = len;
FF.norm = norm;
FF.damp = damp;
FF.approach = approach;
FF.shortestAngle = shortestAngle;
FF.turnToward = turnToward;
FF.closestOnSegment = closestOnSegment;
FF.easeOutCubic = easeOutCubic;
FF.easeOutQuint = easeOutQuint;
FF.easeInOutQuad = easeInOutQuad;
FF.easeOutBack = easeOutBack;
FF.Rng = Rng;
FF.mixHex = mixHex;
FF.rgba = rgba;
FF.formatClock = formatClock;
})(window.FF = window.FF || {});