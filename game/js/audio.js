/* Floodlight Five — synthesised sound: no files, no network, context opens on a player action. */
(function (FF) {
'use strict';

var clamp = FF.clamp;

function AudioEngine() {
  this.ctx = null;
  this.muted = false;
  this.ready = false;
  this.excitement = 0;
  this.master = null;
  this.sfx = null;
  this.crowdGain = null;
  this.crowdFilter = null;
  this.noise = null;
  this.crowdSource = null;
}

// Called from the first key press or pointer action, never on load.
AudioEngine.prototype.unlock = function () {
  if (this.ready) {
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return;
  }
  var Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  try {
    this.ctx = new Ctor();
  } catch (err) {
    return;
  }
  var ctx = this.ctx;
  this.master = ctx.createGain();
  this.master.gain.value = this.muted ? 0 : 0.85;
  this.master.connect(ctx.destination);
  this.sfx = ctx.createGain();
  this.sfx.gain.value = 0.9;
  this.sfx.connect(this.master);
  var frames = Math.floor(ctx.sampleRate * 2);
  this.noise = ctx.createBuffer(1, frames, ctx.sampleRate);
  var data = this.noise.getChannelData(0);
  var last = 0;
  for (var i = 0; i < frames; i++) {
    var white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2 + white * 0.35;
  }
  this.crowdFilter = ctx.createBiquadFilter();
  this.crowdFilter.type = 'bandpass';
  this.crowdFilter.frequency.value = 620;
  this.crowdFilter.Q.value = 0.55;
  this.crowdGain = ctx.createGain();
  this.crowdGain.gain.value = 0.0;
  this.crowdSource = ctx.createBufferSource();
  this.crowdSource.buffer = this.noise;
  this.crowdSource.loop = true;
  this.crowdSource.connect(this.crowdFilter);
  this.crowdFilter.connect(this.crowdGain);
  this.crowdGain.connect(this.master);
  this.crowdSource.start();
  this.ready = true;
  if (ctx.state === 'suspended') ctx.resume();
};

AudioEngine.prototype.setMuted = function (muted) {
  this.muted = muted;
  if (!this.ready) return;
  var t = this.ctx.currentTime;
  this.master.gain.cancelScheduledValues(t);
  this.master.gain.setTargetAtTime(muted ? 0 : 0.85, t, 0.05);
};

AudioEngine.prototype.setExcitement = function (v) {
  this.excitement = clamp(v, 0, 1);
  if (!this.ready) return;
  var t = this.ctx.currentTime;
  this.crowdGain.gain.setTargetAtTime(0.016 + this.excitement * 0.1, t, 0.35);
  this.crowdFilter.frequency.setTargetAtTime(560 + this.excitement * 900, t, 0.4);
};

AudioEngine.prototype.env = function (node, t, peak, attack, decay) {
  node.gain.setValueAtTime(0.0001, t);
  node.gain.linearRampToValueAtTime(peak, t + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

AudioEngine.prototype.tone = function (type, f0, f1, peak, attack, decay, delay) {
  if (!this.ready || this.muted) return;
  var ctx = this.ctx;
  var t = ctx.currentTime + (delay || 0);
  var osc = ctx.createOscillator();
  var g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + decay);
  this.env(g, t, peak, attack, decay);
  osc.connect(g);
  g.connect(this.sfx);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
  osc.onended = function () { osc.disconnect(); g.disconnect(); };
};

AudioEngine.prototype.burst = function (peak, attack, decay, type, freq, q, delay) {
  if (!this.ready || this.muted) return;
  var ctx = this.ctx;
  var t = ctx.currentTime + (delay || 0);
  var src = ctx.createBufferSource();
  src.buffer = this.noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.5;
  var filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.setValueAtTime(freq, t);
  filt.Q.value = q;
  var g = ctx.createGain();
  this.env(g, t, peak, attack, decay);
  src.connect(filt);
  filt.connect(g);
  g.connect(this.sfx);
  src.start(t, Math.random() * 1.2);
  src.stop(t + attack + decay + 0.05);
  src.onended = function () { src.disconnect(); filt.disconnect(); g.disconnect(); };
};

AudioEngine.prototype.kick = function (power) {
  var p = clamp(power, 0, 1);
  this.tone('sine', 190 + p * 90, 52, 0.34 + p * 0.3, 0.004, 0.11 + p * 0.07);
  this.burst(0.16 + p * 0.2, 0.002, 0.05, 'highpass', 1500, 0.7);
};

AudioEngine.prototype.pass = function () {
  this.tone('sine', 240, 96, 0.2, 0.003, 0.07);
  this.burst(0.1, 0.002, 0.035, 'bandpass', 2100, 1.1);
};

AudioEngine.prototype.shot = function (power) {
  var p = clamp(power, 0, 1);
  this.tone('sine', 150 + p * 60, 44, 0.42 + p * 0.28, 0.004, 0.16);
  this.burst(0.24 + p * 0.22, 0.003, 0.16, 'bandpass', 900 + p * 900, 0.6);
  this.burst(0.1, 0.02, 0.3, 'highpass', 3200, 0.4, 0.02);
};

AudioEngine.prototype.bounce = function (strength) {
  var s = clamp(strength, 0, 1);
  this.tone('sine', 300, 130, 0.05 + s * 0.11, 0.002, 0.05);
};

AudioEngine.prototype.post = function () {
  this.tone('triangle', 1480, 1180, 0.3, 0.002, 0.55);
  this.tone('triangle', 2260, 2050, 0.16, 0.002, 0.34);
  this.burst(0.14, 0.001, 0.06, 'highpass', 2600, 0.8);
};

AudioEngine.prototype.save = function () {
  this.tone('sine', 120, 60, 0.3, 0.004, 0.14);
  this.burst(0.26, 0.004, 0.2, 'lowpass', 1100, 0.8);
  this.burst(0.1, 0.05, 0.7, 'bandpass', 700, 0.5, 0.05);
};

AudioEngine.prototype.tackle = function () {
  this.burst(0.22, 0.003, 0.13, 'lowpass', 780, 0.9);
  this.tone('sine', 110, 62, 0.16, 0.004, 0.09);
};

AudioEngine.prototype.cue = function () {
  this.tone('triangle', 760, 1180, 0.11, 0.006, 0.09);
};

AudioEngine.prototype.through = function () {
  this.tone('triangle', 660, 660, 0.13, 0.006, 0.1, 0);
  this.tone('triangle', 880, 880, 0.13, 0.006, 0.1, 0.06);
  this.tone('triangle', 1320, 1320, 0.12, 0.006, 0.18, 0.12);
};

AudioEngine.prototype.goal = function () {
  if (!this.ready || this.muted) return;
  this.burst(0.4, 0.09, 2.3, 'bandpass', 900, 0.4);
  this.burst(0.24, 0.14, 2.0, 'highpass', 2400, 0.3, 0.05);
  var chord = [196, 262, 330, 392];
  for (var i = 0; i < chord.length; i++) {
    this.tone('triangle', chord[i], chord[i], 0.11, 0.03, 1.1, i * 0.035);
  }
  this.tone('sine', 98, 98, 0.16, 0.02, 1.4, 0);
};

AudioEngine.prototype.whistle = function (long) {
  if (!this.ready || this.muted) return;
  var ctx = this.ctx;
  var t = ctx.currentTime;
  var dur = long ? 0.85 : 0.34;
  var osc = ctx.createOscillator();
  var osc2 = ctx.createOscillator();
  var vib = ctx.createOscillator();
  var vibGain = ctx.createGain();
  var g = ctx.createGain();
  osc.type = 'triangle';
  osc2.type = 'square';
  osc.frequency.value = 2080;
  osc2.frequency.value = 2640;
  vib.frequency.value = 34;
  vibGain.gain.value = 90;
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);
  var mix = ctx.createGain();
  mix.gain.value = 0.5;
  osc2.connect(mix);
  mix.connect(g);
  osc.connect(g);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.17, t + 0.02);
  g.gain.setValueAtTime(0.17, t + dur - 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(this.sfx);
  osc.start(t); osc2.start(t); vib.start(t);
  osc.stop(t + dur + 0.02); osc2.stop(t + dur + 0.02); vib.stop(t + dur + 0.02);
  osc.onended = function () {
    osc.disconnect(); osc2.disconnect(); vib.disconnect(); vibGain.disconnect(); mix.disconnect(); g.disconnect();
  };
};

AudioEngine.prototype.ui = function () {
  this.tone('square', 520, 700, 0.05, 0.003, 0.045);
};

FF.AudioEngine = AudioEngine;
})(window.FF = window.FF || {});