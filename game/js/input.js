/* Floodlight Five — keyboard and pointer state; discrete acts are queued for the fixed step. */
(function (FF) {
'use strict';

var MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right'
};

var BLOCK_DEFAULT = {
  Space: true, ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true,
  KeyW: true, KeyA: true, KeyS: true, KeyD: true, KeyK: true, KeyQ: true, KeyE: true,
  KeyP: true, KeyR: true, KeyM: true, Tab: true
};

function Input(canvas) {
  this.canvas = canvas;
  this.held = Object.create(null);
  this.queue = [];
  this.pointer = { x: 0, y: 0, inside: false, left: false, right: false };
  this.enabled = true;
  this.onFirstGesture = null;
  this._gestureSeen = false;
  this._bind();
}

Input.prototype._gesture = function () {
  if (this._gestureSeen) return;
  this._gestureSeen = true;
  if (this.onFirstGesture) this.onFirstGesture();
};

Input.prototype.emit = function (type, data) {
  this.queue.push({ type: type, data: data || null });
};

Input.prototype.drain = function () {
  var q = this.queue;
  this.queue = [];
  return q;
};

Input.prototype.axis = function () {
  var x = 0, y = 0;
  if (this.held.left) x -= 1;
  if (this.held.right) x += 1;
  if (this.held.up) y -= 1;
  if (this.held.down) y += 1;
  if (x !== 0 && y !== 0) { var inv = Math.SQRT1_2; x *= inv; y *= inv; }
  return { x: x, y: y };
};

Input.prototype.sprinting = function () { return !!(this.held.ShiftLeft || this.held.ShiftRight); };
Input.prototype.pressing = function () { return !!this.held.KeyE; };
Input.prototype.charging = function () { return !!this.held.KeyK || this.pointer.right; };

Input.prototype.clear = function () {
  this.held = Object.create(null);
  this.pointer.left = false;
  this.pointer.right = false;
  this.queue.length = 0;
};

Input.prototype._bind = function () {
  var self = this;
  window.addEventListener('keydown', function (e) {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
      if (e.code !== 'Escape') return;
    }
    if (BLOCK_DEFAULT[e.code]) e.preventDefault();
    self._gesture();
    if (e.repeat) { self.held[e.code] = true; return; }
    self.held[e.code] = true;
    var dir = MOVE_KEYS[e.code];
    if (dir) { self.held[dir] = true; return; }
    switch (e.code) {
      case 'Space': self.emit('pass'); break;
      case 'KeyK': self.emit('chargeStart'); break;
      case 'KeyQ': self.emit('switch'); break;
      case 'KeyP': case 'Escape': self.emit('pause'); break;
      case 'KeyR': self.emit('restart'); break;
      case 'KeyM': self.emit('mute'); break;
      default: break;
    }
  });
  window.addEventListener('keyup', function (e) {
    self.held[e.code] = false;
    var dir = MOVE_KEYS[e.code];
    if (dir) self.held[dir] = false;
    if (e.code === 'KeyK') self.emit('chargeRelease');
  });
  window.addEventListener('blur', function () { self.clear(); });
  var toLocal = function (e) {
    var r = self.canvas.getBoundingClientRect();
    self.pointer.x = e.clientX - r.left;
    self.pointer.y = e.clientY - r.top;
    self.pointer.inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  this.canvas.addEventListener('pointermove', function (e) {
    toLocal(e);
    if (self.pointer.left) self.emit('callRun', { x: self.pointer.x, y: self.pointer.y, drag: true });
  });
  this.canvas.addEventListener('pointerdown', function (e) {
    self._gesture();
    self.canvas.focus && self.canvas.focus();
    toLocal(e);
    if (e.button === 0) {
      self.pointer.left = true;
      self.emit('callRun', { x: self.pointer.x, y: self.pointer.y, drag: false });
    } else if (e.button === 2) {
      self.pointer.right = true;
      self.emit('chargeStart');
    }
    e.preventDefault();
  });
  window.addEventListener('pointerup', function (e) {
    if (e.button === 0) self.pointer.left = false;
    if (e.button === 2) { self.pointer.right = false; self.emit('chargeRelease'); }
  });
  this.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  this.canvas.addEventListener('pointerleave', function () { self.pointer.inside = false; });
};

FF.Input = Input;
})(window.FF = window.FF || {});