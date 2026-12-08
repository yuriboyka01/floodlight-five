/* Floodlight Five — drawing: the stadium baked per resize, players and effects per frame. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, VIEW = FF.VIEW, P = FF.PALETTE, FONT = FF.FONT, RUN = FF.RUN;
var clamp = FF.clamp, lerp = FF.lerp, rgba = FF.rgba, mixHex = FF.mixHex;
var centreY = FIELD.h / 2, mouthHalf = FIELD.goalMouth / 2;
var MARGIN_X = (VIEW.w - FIELD.w) / 2;
var MARGIN_Y = (VIEW.h - FIELD.h) / 2;

function create(canvas) {
  return {
    canvas: canvas,
    ctx: canvas.getContext('2d'),
    backdrop: null,
    scale: 1, fx: 0, fy: 0, vx: 0, vy: 0,
    cssW: 0, cssH: 0, dpr: 1, pxW: 0, pxH: 0
  };
}

function resize(r, cssW, cssH) {
  r.dpr = Math.min(window.devicePixelRatio || 1, 2);
  r.cssW = Math.max(320, cssW);
  r.cssH = Math.max(240, cssH);
  r.pxW = Math.round(r.cssW * r.dpr);
  r.pxH = Math.round(r.cssH * r.dpr);
  r.canvas.width = r.pxW;
  r.canvas.height = r.pxH;
  r.scale = Math.min(r.cssW / VIEW.w, r.cssH / VIEW.h);
  r.vx = (r.cssW - VIEW.w * r.scale) / 2;
  r.vy = (r.cssH - VIEW.h * r.scale) / 2;
  r.fx = r.vx + MARGIN_X * r.scale;
  r.fy = r.vy + MARGIN_Y * r.scale;
  buildBackdrop(r);
}

function X(r, wx) { return r.fx + wx * r.scale; }
function Y(r, wy) { return r.fy + wy * r.scale; }

function screenToWorld(r, sx, sy) {
  return { x: (sx - r.fx) / r.scale, y: (sy - r.fy) / r.scale };
}

// baked stadium

function buildBackdrop(r) {
  var c = document.createElement('canvas');
  c.width = r.pxW; c.height = r.pxH;
  var g = c.getContext('2d');
  g.scale(r.dpr, r.dpr);
  var s = r.scale;
  var rng = new FF.Rng(20261207);
  var fw = FIELD.w * s, fh = FIELD.h * s;
  var vw = VIEW.w * s, vh = VIEW.h * s;
  var sky = g.createLinearGradient(0, 0, 0, r.cssH);
  sky.addColorStop(0, '#070c18');
  sky.addColorStop(0.45, '#0a1120');
  sky.addColorStop(1, '#04060d');
  g.fillStyle = sky;
  g.fillRect(0, 0, r.cssW, r.cssH);
  for (var i = 0; i < 90; i++) {
    var sx = rng.range(0, r.cssW), sy = rng.range(0, r.cssH * 0.5);
    g.fillStyle = rgba('#cfe4ff', rng.range(0.05, 0.3));
    g.fillRect(sx, sy, 1.2, 1.2);
  }
  drawStands(g, r, rng, vw, vh);
  drawTurf(g, r, fw, fh, rng);
  drawMarkings(g, r, fw, fh);
  drawBoards(g, r, fw, fh);
  drawGoals(g, r, fw, fh);
  drawFloodlights(g, r, vw, vh, fw, fh);
  drawVignette(g, r);
  r.backdrop = c;
}

function drawStands(g, r, rng, vw, vh) {
  var s = r.scale;
  var x0 = r.vx, y0 = r.vy;
  g.fillStyle = '#04060e';
  g.fillRect(x0 - 40, y0 - 40, vw + 80, vh + 80);
  var bands = [
    { x: x0, y: y0 - 34, w: vw, h: MARGIN_Y * s + 34, dir: 'h', end: 0 },
    { x: x0, y: r.fy + FIELD.h * s, w: vw, h: MARGIN_Y * s + 34, dir: 'h', end: 0 },
    { x: x0 - 34, y: y0, w: MARGIN_X * s + 34, h: vh, dir: 'v', end: 1 },
    { x: r.fx + FIELD.w * s, y: y0, w: MARGIN_X * s + 34, h: vh, dir: 'v', end: 2 }
  ];
  for (var b = 0; b < bands.length; b++) {
    var band = bands[b];
    var grad = g.createLinearGradient(band.x, band.y, band.x + (band.dir === 'v' ? band.w : 0), band.y + (band.dir === 'h' ? band.h : 0));
    grad.addColorStop(0, '#05080f');
    grad.addColorStop(0.62, '#0d1526');
    grad.addColorStop(1, '#131e33');
    g.fillStyle = grad;
    g.fillRect(band.x, band.y, band.w, band.h);
    var rows = band.dir === 'h' ? 6 : 5;
    for (var row = 0; row < rows; row++) {
      var t0 = row / rows, t1 = (row + 1) / rows;
      var rx = band.dir === 'h' ? band.x : band.x + band.w * t0;
      var ry = band.dir === 'h' ? band.y + band.h * t0 : band.y;
      var rw = band.dir === 'h' ? band.w : band.w / rows;
      var rh = band.dir === 'h' ? band.h / rows : band.h;
      g.fillStyle = rgba('#000000', 0.34);
      if (band.dir === 'h') g.fillRect(rx, ry, rw, 1.2);
      else g.fillRect(rx, ry, 1.2, rh);
      var seats = Math.floor((band.dir === 'h' ? rw : rh) / (3.1 * Math.max(0.72, s)));
      for (var k = 0; k < seats; k++) {
        if (rng.chance(0.16)) continue;
        var along = (k + rng.range(0.15, 0.85)) / seats;
        var cx = band.dir === 'h' ? rx + rw * along : rx + rw * rng.range(0.2, 0.8);
        var cy = band.dir === 'h' ? ry + rh * rng.range(0.25, 0.8) : ry + rh * along;
        var pick = rng.next();
        var endCol = band.end === 1 ? P.homeDeep : band.end === 2 ? P.awayDeep : null;
        var col = endCol && pick < 0.34 ? endCol
          : pick < 0.6 ? '#1a2440' : pick < 0.8 ? '#253251' : pick < 0.9 ? '#33436b' : pick < 0.96 ? P.homeDeep : P.awayDeep;
        g.fillStyle = rgba(col, rng.range(0.55, 1) * (0.6 + 0.4 * (row / rows)));
        var sz = rng.range(1.4, 2.5) * Math.max(0.72, s);
        g.fillRect(cx, cy, sz, sz * 1.2);
      }
    }
    var roof = g.createLinearGradient(band.x, band.y, band.x + (band.dir === 'v' ? band.w : 0), band.y + (band.dir === 'h' ? band.h : 0));
    roof.addColorStop(0, 'rgba(2,4,10,0.78)');
    roof.addColorStop(0.5, 'rgba(2,4,10,0.16)');
    roof.addColorStop(1, 'rgba(2,4,10,0)');
    g.fillStyle = roof;
    g.fillRect(band.x, band.y, band.w, band.h);
  }
}

function drawTurf(g, r, fw, fh, rng) {
  var s = r.scale;
  g.save();
  g.beginPath();
  g.rect(r.fx, r.fy, fw, fh);
  g.clip();
  g.fillStyle = P.turf1;
  g.fillRect(r.fx, r.fy, fw, fh);
  var stripes = 14;
  for (var i = 0; i < stripes; i++) {
    if (i % 2 === 0) continue;
    g.fillStyle = P.turf0;
    g.fillRect(r.fx + (fw / stripes) * i, r.fy, fw / stripes + 0.6, fh);
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  var pools = [[0.22, 0.26, 0.26, 0.4], [0.78, 0.26, 0.26, 0.4], [0.22, 0.74, 0.26, 0.4], [0.78, 0.74, 0.26, 0.4], [0.5, 0.5, 0.3, 0.19]];
  for (var p = 0; p < pools.length; p++) {
    var px = r.fx + fw * pools[p][0], py = r.fy + fh * pools[p][1];
    var rad = fw * pools[p][2], peak = pools[p][3];
    g.save();
    g.translate(px, py);
    g.scale(1, fh / fw * 1.25);
    var pool = g.createRadialGradient(0, 0, rad * 0.04, 0, 0, rad);
    pool.addColorStop(0, rgba(P.turfLit, peak));
    pool.addColorStop(0.42, rgba(P.turfLit, peak * 0.42));
    pool.addColorStop(0.78, rgba('#1d6b3f', peak * 0.12));
    pool.addColorStop(1, rgba('#000000', 0));
    g.fillStyle = pool;
    g.beginPath();
    g.arc(0, 0, rad, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();
  var edge = g.createRadialGradient(r.fx + fw * 0.5, r.fy + fh * 0.5, fh * 0.2, r.fx + fw * 0.5, r.fy + fh * 0.5, fw * 0.62);
  edge.addColorStop(0, 'rgba(3,12,8,0)');
  edge.addColorStop(0.62, 'rgba(4,14,20,0.3)');
  edge.addColorStop(1, 'rgba(2,8,14,0.76)');
  g.fillStyle = edge;
  g.fillRect(r.fx, r.fy, fw, fh);
  for (var n = 0; n < 1800; n++) {
    var nx = r.fx + rng.range(0, fw), ny = r.fy + rng.range(0, fh);
    g.fillStyle = rgba(rng.chance(0.5) ? '#062015' : '#5fd694', rng.range(0.03, 0.11));
    g.fillRect(nx, ny, 1.6 * s, 1.1 * s);
  }
  g.strokeStyle = rgba('#020a06', 0.62);
  g.lineWidth = 7 * s;
  g.strokeRect(r.fx + 3.5 * s, r.fy + 3.5 * s, fw - 7 * s, fh - 7 * s);
  g.restore();
}

function drawMarkings(g, r, fw, fh) {
  var s = r.scale;
  var lw = Math.max(1.6, 2.6 * s);
  g.save();
  g.beginPath();
  g.rect(r.fx, r.fy, fw, fh);
  g.clip();
  g.strokeStyle = rgba(P.chalk, 0.86);
  g.lineWidth = lw;
  g.lineCap = 'round';
  g.strokeRect(r.fx, r.fy, fw, fh);
  g.beginPath();
  g.moveTo(r.fx + fw / 2, r.fy);
  g.lineTo(r.fx + fw / 2, r.fy + fh);
  g.stroke();
  g.beginPath();
  g.arc(r.fx + fw / 2, r.fy + fh / 2, FIELD.centreR * s, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = rgba(P.chalk, 0.9);
  g.beginPath();
  g.arc(r.fx + fw / 2, r.fy + fh / 2, 3.1 * s, 0, Math.PI * 2);
  g.fill();
  for (var side = 0; side < 2; side++) {
    var dir = side === 0 ? 1 : -1;
    var gx = side === 0 ? r.fx : r.fx + fw;
    var boxW = FIELD.boxW * s, boxH = FIELD.boxH * s;
    var sixW = FIELD.sixW * s, sixH = FIELD.sixH * s;
    g.strokeRect(side === 0 ? gx : gx - boxW, r.fy + fh / 2 - boxH / 2, boxW, boxH);
    g.strokeRect(side === 0 ? gx : gx - sixW, r.fy + fh / 2 - sixH / 2, sixW, sixH);
    var spotX = gx + dir * FIELD.spotDist * s;
    g.beginPath();
    g.arc(spotX, r.fy + fh / 2, 2.8 * s, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    var a = Math.acos(clamp((boxW - FIELD.spotDist * s) / (FIELD.centreR * s), -1, 1));
    if (side === 0) g.arc(spotX, r.fy + fh / 2, FIELD.centreR * s, -a, a);
    else g.arc(spotX, r.fy + fh / 2, FIELD.centreR * s, Math.PI - a, Math.PI + a);
    g.stroke();
    for (var c = 0; c < 2; c++) {
      var cy = c === 0 ? r.fy : r.fy + fh;
      g.beginPath();
      var start = side === 0 ? (c === 0 ? 0 : -Math.PI / 2) : (c === 0 ? Math.PI / 2 : Math.PI);
      g.arc(gx, cy, FIELD.cornerR * s, start, start + Math.PI / 2);
      g.stroke();
    }
  }
  g.restore();
}

function drawBoards(g, r, fw, fh) {
  var s = r.scale;
  var bh = Math.max(9, 15 * s);
  var ads = ['FLOODLIGHT FIVE', 'NIGHT LEAGUE', 'ARENA 5', 'LUMEN FC', 'NOCTIS SC', 'UNDER THE LIGHTS'];
  var cols = [P.home, P.lane, P.cue, P.away, P.info, P.chalk];
  var boards = [
    { x: r.fx, y: r.fy - bh - 1.5 * s, w: fw, h: bh },
    { x: r.fx, y: r.fy + fh + 1.5 * s, w: fw, h: bh }
  ];
  for (var b = 0; b < boards.length; b++) {
    var bd = boards[b];
    var grad = g.createLinearGradient(bd.x, bd.y, bd.x, bd.y + bd.h);
    grad.addColorStop(0, '#101c31');
    grad.addColorStop(1, '#060b16');
    g.fillStyle = grad;
    g.fillRect(bd.x, bd.y, bd.w, bd.h);
    g.strokeStyle = rgba('#31456b', 0.9);
    g.lineWidth = 1;
    g.strokeRect(bd.x + 0.5, bd.y + 0.5, bd.w - 1, bd.h - 1);
    var panels = 6;
    var pw = bd.w / panels;
    g.save();
    g.beginPath();
    g.rect(bd.x, bd.y, bd.w, bd.h);
    g.clip();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var i = 0; i < panels; i++) {
      var idx = (i + b * 3) % ads.length;
      g.fillStyle = rgba(cols[idx], 0.82);
      g.font = '700 ' + Math.max(6.5, bh * 0.5) + 'px ' + FONT.display;
      g.fillText(ads[idx], bd.x + pw * (i + 0.5), bd.y + bd.h * 0.54);
      g.fillStyle = rgba('#000000', 0.5);
      g.fillRect(bd.x + pw * i, bd.y, 1.4, bd.h);
    }
    g.restore();
    g.fillStyle = rgba(cols[b], 0.16);
    g.fillRect(bd.x, bd.y + bd.h, bd.w, 3 * s);
  }
}

function drawGoals(g, r, fw, fh) {
  var s = r.scale;
  var depth = FIELD.goalDepth * s;
  var mh = FIELD.goalMouth * s;
  for (var side = 0; side < 2; side++) {
    var gx = side === 0 ? r.fx : r.fx + fw;
    var dir = side === 0 ? -1 : 1;
    var x0 = side === 0 ? gx - depth : gx;
    var y0 = r.fy + fh / 2 - mh / 2;
    g.fillStyle = rgba('#04100a', 0.72);
    g.fillRect(x0, y0, depth, mh);
    g.save();
    g.beginPath();
    g.rect(x0, y0, depth, mh);
    g.clip();
    g.strokeStyle = rgba('#dff6ff', 0.24);
    g.lineWidth = Math.max(0.5, 0.7 * s);
    var step = Math.max(4, 7 * s);
    for (var x = x0; x <= x0 + depth; x += step) {
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + mh); g.stroke();
    }
    for (var y = y0; y <= y0 + mh; y += step) {
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + depth, y); g.stroke();
    }
    g.restore();
    g.strokeStyle = rgba('#ffffff', 0.92);
    g.lineWidth = Math.max(2, 3.4 * s);
    g.beginPath();
    g.moveTo(gx, y0);
    g.lineTo(gx + dir * depth, y0);
    g.lineTo(gx + dir * depth, y0 + mh);
    g.lineTo(gx, y0 + mh);
    g.stroke();
    g.fillStyle = '#ffffff';
    for (var p = 0; p < 2; p++) {
      var py = p === 0 ? y0 : y0 + mh;
      g.beginPath();
      g.arc(gx, py, FIELD.postR * s, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rgba(P.lane, 0.35);
      g.beginPath();
      g.arc(gx, py, FIELD.postR * s * 2.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
    }
  }
}

function drawFloodlights(g, r, vw, vh, fw, fh) {
  var s = r.scale;
  var corners = [
    { x: r.vx + 34 * s, y: r.vy + 8 * s },
    { x: r.vx + vw - 34 * s, y: r.vy + 8 * s },
    { x: r.vx + 34 * s, y: r.vy + vh - 8 * s },
    { x: r.vx + vw - 34 * s, y: r.vy + vh - 8 * s }
  ];
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (var i = 0; i < corners.length; i++) {
    var c = corners[i];
    var cone = g.createRadialGradient(c.x, c.y, 4, c.x, c.y, Math.max(fw, fh) * 0.78);
    cone.addColorStop(0, rgba(P.flood, 0.16));
    cone.addColorStop(0.28, rgba(P.flood, 0.05));
    cone.addColorStop(1, rgba(P.flood, 0));
    g.fillStyle = cone;
    g.fillRect(r.fx - 20, r.fy - 20, fw + 40, fh + 40);
  }
  g.restore();
  for (var k = 0; k < corners.length; k++) {
    var t = corners[k];
    var mastH = 30 * s;
    var up = t.y < r.fy + fh / 2;
    var left = t.x < r.fx + fw / 2;
    var rigY = t.y + (up ? mastH : -mastH);
    var aimX = r.fx + fw * (left ? 0.26 : 0.74);
    var aimY = r.fy + fh * (up ? 0.3 : 0.7);
    var ax = aimX - t.x, ay = rigY - aimY;
    var alen = Math.sqrt(ax * ax + ay * ay) || 1;
    var nx = -ay / alen, ny = ax / alen;
    var spread = fw * 0.2;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(' + (11 * s).toFixed(1) + 'px)';
    var beam = g.createLinearGradient(t.x, rigY, aimX, aimY);
    beam.addColorStop(0, rgba(P.flood, 0.3));
    beam.addColorStop(0.45, rgba(P.flood, 0.11));
    beam.addColorStop(1, rgba(P.flood, 0));
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(t.x - nx * 7 * s, rigY - ny * 7 * s);
    g.lineTo(t.x + nx * 7 * s, rigY + ny * 7 * s);
    g.lineTo(aimX + nx * spread, aimY + ny * spread);
    g.lineTo(aimX - nx * spread, aimY - ny * spread);
    g.closePath();
    g.fill();
    g.restore();
    g.strokeStyle = '#141d31';
    g.lineWidth = Math.max(2, 3 * s);
    g.beginPath();
    g.moveTo(t.x, t.y);
    g.lineTo(t.x, rigY);
    g.stroke();
    var rigW = 46 * s, rigH = 13 * s;
    g.fillStyle = '#080e1c';
    g.fillRect(t.x - rigW / 2, rigY - rigH / 2, rigW, rigH);
    g.strokeStyle = '#3a5177';
    g.lineWidth = 1.2;
    g.strokeRect(t.x - rigW / 2, rigY - rigH / 2, rigW, rigH);
    for (var l = 0; l < 6; l++) {
      var lx = t.x - rigW / 2 + (rigW / 6) * (l + 0.5);
      g.fillStyle = rgba(P.flood, 0.98);
      g.fillRect(lx - 2.1 * s, rigY - 3.4 * s, 4.2 * s, 6.8 * s);
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    var halo = g.createRadialGradient(t.x, rigY, 1, t.x, rigY, 84 * s);
    halo.addColorStop(0, rgba(P.flood, 0.72));
    halo.addColorStop(0.35, rgba(P.flood, 0.2));
    halo.addColorStop(1, rgba(P.flood, 0));
    g.fillStyle = halo;
    g.beginPath();
    g.arc(t.x, rigY, 84 * s, 0, Math.PI * 2);
    g.fill();
    var flare = g.createLinearGradient(t.x - 96 * s, rigY, t.x + 96 * s, rigY);
    flare.addColorStop(0, rgba(P.flood, 0));
    flare.addColorStop(0.5, rgba(P.flood, 0.38));
    flare.addColorStop(1, rgba(P.flood, 0));
    g.fillStyle = flare;
    g.fillRect(t.x - 96 * s, rigY - 1.1 * s, 192 * s, 2.2 * s);
    g.restore();
  }
}

function drawVignette(g, r) {
  var v = g.createRadialGradient(r.cssW / 2, r.cssH / 2, Math.min(r.cssW, r.cssH) * 0.28, r.cssW / 2, r.cssH / 2, Math.max(r.cssW, r.cssH) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.7, 'rgba(2,4,10,0.34)');
  v.addColorStop(1, 'rgba(2,4,10,0.82)');
  g.fillStyle = v;
  g.fillRect(0, 0, r.cssW, r.cssH);
}

// Dust hanging in the beams. Cheap, deterministic, and still when reduced motion is asked for.
function drawMotes(g, r, ui) {
  var s = r.scale, t = ui.reduced ? 0 : ui.time;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (var i = 0; i < 46; i++) {
    var seed = i * 0.6180339887;
    var bx = (seed % 1) * FIELD.w;
    var by = ((seed * 7.13) % 1) * FIELD.h;
    var drift = Math.sin(t * 0.22 + i) * 26 + t * 3.4;
    var x = X(r, (bx + drift) % FIELD.w);
    var y = Y(r, by + Math.sin(t * 0.31 + i * 1.7) * 12);
    var a = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 2.3));
    g.fillStyle = rgba(P.flood, a);
    g.beginPath();
    g.arc(x, y, (0.9 + (i % 3) * 0.5) * s, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// per-frame

function drawPlayer(g, r, p, world, ui) {
  var s = r.scale;
  var x = X(r, p.x), y = Y(r, p.y);
  var team = FF.TEAMS[p.team];
  var rad = 12.6 * s;
  var isActive = p === world.controlled;
  var isRunner = p.runCalled && p.runTarget;
  g.fillStyle = 'rgba(2,10,6,0.42)';
  g.beginPath();
  g.ellipse(x + 3.4 * s, y + 5.2 * s, rad * 1.02, rad * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  if (isRunner) {
    g.strokeStyle = rgba(P.cue, 0.85);
    g.lineWidth = 2.2 * s;
    g.beginPath();
    g.arc(x, y, rad + 5.5 * s + Math.sin(ui.time * 9) * 1.1 * s, 0, Math.PI * 2);
    g.stroke();
  }
  if (isActive) {
    g.strokeStyle = rgba(team.colour, 0.95);
    g.lineWidth = 2.4 * s;
    g.beginPath();
    g.arc(x, y, rad + 4.4 * s, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = team.colour;
    var ay = y - rad - 11 * s + Math.sin(ui.time * 5) * 1.4 * s;
    g.beginPath();
    g.moveTo(x, ay + 6 * s);
    g.lineTo(x - 5 * s, ay);
    g.lineTo(x + 5 * s, ay);
    g.closePath();
    g.fill();
  }
  var bob = Math.sin(p.stride * 2) * 0.9 * s * p.lean;
  g.save();
  g.translate(x, y + bob);
  var diving = p.isGK && p.diveTimer > 0;
  if (diving) {
    var stretch = FF.easeOutCubic(clamp((0.42 - p.diveTimer) / 0.06, 0, 1));
    g.rotate(p.diveDir * 0.62 * stretch);
    g.scale(1 + 0.34 * stretch, 1 - 0.16 * stretch);
    g.fillStyle = rgba(P.lane, 0.2 * stretch);
    g.beginPath();
    g.ellipse(0, 0, rad * 2.1, rad * 1.2, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = team.colour;
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.clip();
  if (team.kit === 'sash') {
    g.fillStyle = team.deep;
    g.save();
    g.rotate(-0.62);
    g.fillRect(-rad * 1.5, -rad * 0.34, rad * 3, rad * 0.68);
    g.restore();
  } else {
    g.fillStyle = rgba('#ffffff', 0.88);
    g.fillRect(-rad, -rad * 0.62, rad * 2, rad * 0.3);
    g.fillRect(-rad, rad * 0.24, rad * 2, rad * 0.3);
    g.fillStyle = team.deep;
    g.fillRect(-rad, -rad * 0.1, rad * 2, rad * 0.2);
  }
  var rim = g.createLinearGradient(-rad, -rad, rad * 0.6, rad);
  rim.addColorStop(0, rgba('#ffffff', 0.3));
  rim.addColorStop(0.5, rgba('#ffffff', 0));
  rim.addColorStop(1, rgba('#000000', 0.34));
  g.fillStyle = rim;
  g.fillRect(-rad, -rad, rad * 2, rad * 2);
  g.restore();
  g.strokeStyle = rgba('#05080f', 0.85);
  g.lineWidth = Math.max(1, 1.7 * s);
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.stroke();
  var hx = Math.cos(p.facing) * 3.4 * s, hy = Math.sin(p.facing) * 3.4 * s;
  g.fillStyle = p.isGK ? '#e8d9c0' : ['#e8b98d', '#c98d5e', '#8d5a34', '#f0cba6'][p.id % 4];
  g.beginPath();
  g.arc(hx, hy - 1.2 * s, 5.1 * s, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = rgba('#05080f', 0.6);
  g.lineWidth = Math.max(0.7, 1 * s);
  g.stroke();
  if (diving) {
    for (var gv = -1; gv <= 1; gv += 2) {
      g.fillStyle = '#f4f8fc';
      g.beginPath();
      g.arc(gv * rad * 1.2, -rad * 0.55 * p.diveDir, 4.3 * s, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgba('#0a0f16', 0.65);
      g.lineWidth = Math.max(0.7, 1 * s);
      g.stroke();
    }
  }
  g.fillStyle = team.kit === 'sash' ? P.homeInk : '#ffffff';
  g.font = '700 ' + Math.max(7, 9.6 * s) + 'px ' + FONT.display;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(p.number), -hx * 0.5, -hy * 0.5 + 1.4 * s);
  var nx = Math.cos(p.facing) * (rad + 1.4 * s), ny = Math.sin(p.facing) * (rad + 1.4 * s);
  g.fillStyle = rgba('#ffffff', 0.9);
  g.beginPath();
  g.arc(nx, ny, 2.1 * s, 0, Math.PI * 2);
  g.fill();
  if (p.flash > 0) {
    g.strokeStyle = rgba('#ffffff', p.flash * 3.4);
    g.lineWidth = 2.4 * s;
    g.beginPath();
    g.arc(0, 0, rad + 2.6 * s, 0, Math.PI * 2);
    g.stroke();
  }
  if (p.stun > 0) {
    g.strokeStyle = rgba(P.danger, 0.7);
    g.lineWidth = 1.8 * s;
    g.beginPath();
    g.arc(0, 0, rad + 7 * s, 0, Math.PI * 2 * (p.stun / FF.PLAYER.stunTime));
    g.stroke();
  }
  g.restore();
  if (p.isGK) {
    g.fillStyle = rgba(P.lane, 0.75);
    g.font = '700 ' + Math.max(6, 7.6 * s) + 'px ' + FONT.mono;
    g.textAlign = 'center';
    g.fillText('GK', x, y + rad + 9 * s);
  }
}

function drawBall(g, r, ball, ui) {
  var s = r.scale;
  var lift = ball.z * 0.55 * s;
  var gx = X(r, ball.x), gy = Y(r, ball.y);
  var bx = gx, by = gy - lift;
  var rad = FF.BALL.r * s * (1 + ball.z * 0.0035);
  for (var t = 0; t < ball.trail.length; t++) {
    var tr = ball.trail[t];
    var a = (tr.life / 0.3) * 0.3;
    g.fillStyle = rgba('#ffffff', a);
    g.beginPath();
    g.arc(X(r, tr.x), Y(r, tr.y) - tr.z * 0.55 * s, rad * (0.35 + a), 0, Math.PI * 2);
    g.fill();
  }
  var shadowScale = clamp(1 - ball.z / 260, 0.42, 1);
  g.fillStyle = 'rgba(2,10,6,' + (0.44 * shadowScale) + ')';
  g.beginPath();
  g.ellipse(gx + 2.6 * s, gy + 4 * s, rad * 1.15 * shadowScale, rad * 0.66 * shadowScale, 0, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(bx, by);
  g.rotate(ball.spin);
  var grad = g.createRadialGradient(-rad * 0.34, -rad * 0.4, rad * 0.14, 0, 0, rad * 1.06);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.62, '#f2f5f8');
  grad.addColorStop(1, '#b9c4cf');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = P.ballInk;
  g.beginPath();
  for (var i = 0; i < 5; i++) {
    var a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    var px = Math.cos(a) * rad * 0.36, py = Math.sin(a) * rad * 0.36;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  for (var k = 0; k < 5; k++) {
    var ang = (k / 5) * Math.PI * 2 + 0.32;
    g.beginPath();
    g.arc(Math.cos(ang) * rad * 0.78, Math.sin(ang) * rad * 0.78, rad * 0.19, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = rgba('#0a0f16', 0.7);
  g.lineWidth = Math.max(0.6, 0.9 * s);
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  if (ball.z > 12) {
    g.strokeStyle = rgba('#ffffff', 0.2);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(gx, gy);
    g.lineTo(bx, by);
    g.stroke();
  }
}

function drawRunCue(g, r, world, ui) {
  var run = world.calledRun;
  if (!run || !run.runner.runTarget) return;
  var s = r.scale;
  var runner = run.runner;
  var target = run.runner.runTarget;
  var ball = world.ball;
  var open = run.openness;
  var laneCol = open > 0.62 ? P.cue : open > 0.3 ? P.warn : P.danger;
  var fade = clamp(run.life / 0.5, 0, 1);
  var rx = X(r, runner.x), ry = Y(r, runner.y);
  var tx = X(r, target.x), ty = Y(r, target.y);
  var lx = X(r, run.lead.x), ly = Y(r, run.lead.y);
  var bx = X(r, ball.x), by = Y(r, ball.y);
  g.save();
  g.globalAlpha = fade;
  g.strokeStyle = rgba(laneCol, 0.5);
  g.lineWidth = 2.2 * s;
  g.setLineDash([7 * s, 6 * s]);
  g.lineDashOffset = -ui.time * 34 * s;
  g.beginPath();
  g.moveTo(bx, by);
  g.lineTo(lx, ly);
  g.stroke();
  g.setLineDash([]);
  var mx = (rx + tx) / 2, my = (ry + ty) / 2;
  var dx = tx - rx, dy = ty - ry;
  var dl = Math.sqrt(dx * dx + dy * dy) || 1;
  var cx = mx + (-dy / dl) * 20 * s, cy = my + (dx / dl) * 20 * s;
  g.strokeStyle = rgba(P.cue, 0.22);
  g.lineWidth = 9 * s;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(rx, ry);
  g.quadraticCurveTo(cx, cy, tx, ty);
  g.stroke();
  g.strokeStyle = P.cue;
  g.lineWidth = 3.4 * s;
  g.setLineDash([12 * s, 7 * s]);
  g.lineDashOffset = -ui.time * 78 * s;
  g.beginPath();
  g.moveTo(rx, ry);
  g.quadraticCurveTo(cx, cy, tx, ty);
  g.stroke();
  g.setLineDash([]);
  var ang = Math.atan2(ty - cy, tx - cx);
  var ah = 11 * s;
  g.fillStyle = P.cue;
  g.beginPath();
  g.moveTo(tx + Math.cos(ang) * ah * 0.5, ty + Math.sin(ang) * ah * 0.5);
  g.lineTo(tx + Math.cos(ang + 2.5) * ah, ty + Math.sin(ang + 2.5) * ah);
  g.lineTo(tx + Math.cos(ang - 2.5) * ah, ty + Math.sin(ang - 2.5) * ah);
  g.closePath();
  g.fill();
  var pulse = 1 + Math.sin(ui.time * 7) * 0.12;
  g.strokeStyle = rgba(P.cue, 0.9);
  g.lineWidth = 2.2 * s;
  g.beginPath();
  g.arc(tx, ty, 13 * s * pulse, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = rgba(P.cue, 0.4);
  g.lineWidth = 1.4 * s;
  g.beginPath();
  g.arc(tx, ty, 20 * s * pulse, 0, Math.PI * 2);
  g.stroke();
  for (var q = 0; q < 4; q++) {
    var a2 = q * Math.PI / 2 + Math.PI / 4;
    g.beginPath();
    g.moveTo(tx + Math.cos(a2) * 15 * s, ty + Math.sin(a2) * 15 * s);
    g.lineTo(tx + Math.cos(a2) * 22 * s, ty + Math.sin(a2) * 22 * s);
    g.stroke();
  }
  g.fillStyle = rgba(P.lane, 0.9);
  g.beginPath();
  g.arc(lx, ly, 5.4 * s, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = rgba('#04121a', 0.8);
  g.lineWidth = 1.4 * s;
  g.stroke();
  g.strokeStyle = rgba(P.lane, 0.55);
  g.lineWidth = 1.6 * s;
  g.beginPath();
  g.arc(lx, ly, 10 * s + Math.sin(ui.time * 6) * 1.6 * s, 0, Math.PI * 2);
  g.stroke();
  g.font = '700 ' + Math.max(8, 10.5 * s) + 'px ' + FONT.mono;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  var label = 'PASS HERE';
  var lw = g.measureText(label).width + 10 * s;
  g.fillStyle = rgba('#04121a', 0.82);
  g.fillRect(lx - lw / 2, ly + 14 * s, lw, 14 * s);
  g.fillStyle = P.lane;
  g.fillText(label, lx, ly + 21.4 * s);
  var name = '#' + runner.number + ' ' + runner.name;
  g.font = '700 ' + Math.max(8, 11 * s) + 'px ' + FONT.display;
  var nw = g.measureText(name).width + 12 * s;
  g.fillStyle = rgba('#0a1408', 0.86);
  g.fillRect(rx - nw / 2, ry - 34 * s, nw, 15 * s);
  g.strokeStyle = rgba(P.cue, 0.6);
  g.lineWidth = 1;
  g.strokeRect(rx - nw / 2, ry - 34 * s, nw, 15 * s);
  g.fillStyle = P.cue;
  g.fillText(name, rx, ry - 26.2 * s);
  g.restore();
}

function drawCharge(g, r, world, ui) {
  var p = world.controlled;
  if (!p || !ui.charging || world.ball.owner !== p) return;
  var s = r.scale;
  var x = X(r, p.x), y = Y(r, p.y);
  var power = ui.charge;
  var col = mixHex(P.warn, P.danger, power);
  g.strokeStyle = rgba(col, 0.9);
  g.lineWidth = 3.4 * s;
  g.beginPath();
  g.arc(x, y, 20 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
  g.stroke();
  var aim = ui.aim;
  if (aim) {
    var ax = X(r, aim.x), ay = Y(r, aim.y);
    g.strokeStyle = rgba(col, 0.5);
    g.lineWidth = 1.8 * s;
    g.setLineDash([5 * s, 6 * s]);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(ax, ay);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = rgba(col, 0.85);
    g.lineWidth = 2 * s;
    g.beginPath();
    g.arc(ax, ay, 8 * s, 0, Math.PI * 2);
    g.stroke();
  }
}

function drawEffects(g, r, fx) {
  var s = r.scale;
  var i;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (i = 0; i < fx.flashes.length; i++) {
    var fl = fx.flashes[i];
    if (fl.delay > 0) continue;
    var fa = fl.life / fl.max;
    g.fillStyle = rgba('#ffffff', fa * 0.85);
    g.beginPath();
    g.arc(X(r, fl.x), Y(r, fl.y), 2.6 * s * (0.5 + fa), 0, Math.PI * 2);
    g.fill();
  }
  for (i = 0; i < fx.particles.length; i++) {
    var p = fx.particles[i];
    if (p.kind !== 'spark') continue;
    var a = clamp(p.life / p.max, 0, 1);
    g.fillStyle = rgba(p.colour, a);
    g.beginPath();
    g.arc(X(r, p.x), Y(r, p.y), p.size * s * a, 0, Math.PI * 2);
    g.fill();
  }
  for (i = 0; i < fx.rings.length; i++) {
    var ring = fx.rings[i];
    var t = 1 - ring.life / ring.max;
    var rr = lerp(ring.r0, ring.r1, FF.easeOutCubic(t)) * s;
    g.strokeStyle = rgba(ring.colour, (1 - t) * 0.8);
    g.lineWidth = ring.width * s * (1 - t * 0.6);
    g.beginPath();
    g.arc(X(r, ring.x), Y(r, ring.y), rr, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
  for (i = 0; i < fx.particles.length; i++) {
    var q = fx.particles[i];
    if (q.kind === 'spark') continue;
    var qa = clamp(q.life / q.max, 0, 1);
    var qx = X(r, q.x), qy = Y(r, q.y);
    if (q.kind === 'confetti') {
      g.save();
      g.translate(qx, qy);
      g.rotate(q.rot);
      g.fillStyle = rgba(q.colour, qa);
      g.fillRect(-q.size * s * 0.5, -q.size * s * 0.28, q.size * s, q.size * s * 0.56);
      g.restore();
    } else {
      g.fillStyle = rgba(q.colour, qa);
      g.fillRect(qx, qy, q.size * s, q.size * s * 0.7);
    }
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (i = 0; i < fx.popups.length; i++) {
    var pop = fx.popups[i];
    var t2 = 1 - pop.life / pop.max;
    var alpha = t2 < 0.15 ? t2 / 0.15 : clamp((1 - t2) / 0.4, 0, 1);
    var size = pop.size * s * (t2 < 0.2 ? FF.easeOutBack(t2 / 0.2) : 1);
    g.font = '700 ' + Math.max(9, size) + 'px ' + FONT.display;
    g.lineWidth = Math.max(2, 3.4 * s);
    g.strokeStyle = rgba('#04070e', alpha * 0.9);
    var half = g.measureText(pop.text).width / 2 + 6 * s;
    var popX = clamp(X(r, pop.x), half, r.cssW - half);
    var popY = clamp(Y(r, pop.y), r.vy + size, r.cssH - size);
    g.strokeText(pop.text, popX, popY);
    g.fillStyle = rgba(pop.colour, alpha);
    g.fillText(pop.text, popX, popY);
  }
}

function drawPressure(g, r, world) {
  var carrier = world.ball.owner;
  if (!carrier) return;
  var s = r.scale;
  var foes = FF.Tactics.opponentsOf(world.players, carrier.team);
  var nearest = Infinity;
  for (var i = 0; i < foes.length; i++) nearest = Math.min(nearest, FF.dist(foes[i].x, foes[i].y, carrier.x, carrier.y));
  if (nearest > 78) return;
  var urgency = clamp(1 - nearest / 78, 0, 1);
  g.strokeStyle = rgba(P.danger, urgency * 0.55);
  g.lineWidth = 2 * s;
  g.beginPath();
  g.arc(X(r, carrier.x), Y(r, carrier.y), (26 + urgency * 5) * s, 0, Math.PI * 2);
  g.stroke();
}

function draw(r, world, match, fx, ui) {
  var g = r.ctx;
  g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  g.clearRect(0, 0, r.cssW, r.cssH);
  if (r.backdrop) g.drawImage(r.backdrop, 0, 0, r.cssW, r.cssH);
  g.save();
  g.translate(fx.shakeX * r.scale * 0.5, fx.shakeY * r.scale * 0.5);
  drawRunCue(g, r, world, ui);
  drawPressure(g, r, world);
  drawMotes(g, r, ui);
  var order = world.players.slice().sort(function (a, b) { return a.y - b.y; });
  for (var i = 0; i < order.length; i++) drawPlayer(g, r, order[i], world, ui);
  drawCharge(g, r, world, ui);
  drawBall(g, r, world.ball, ui);
  drawEffects(g, r, fx);
  g.restore();
  if (fx.goalFlash > 0) {
    var col = match.lastScorerTeam === 0 ? P.home : P.away;
    g.fillStyle = rgba(col, fx.goalFlash * 0.2);
    g.fillRect(0, 0, r.cssW, r.cssH);
  }
  if (match.state === 'kickoff' || match.state === 'restart') {
    var pulse = 0.35 + Math.sin(ui.time * 6) * 0.15;
    g.strokeStyle = rgba(P.cue, pulse);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(X(r, world.ball.x), Y(r, world.ball.y), 22 * r.scale, 0, Math.PI * 2);
    g.stroke();
  }
}

FF.Render = {
  create: create,
  resize: resize,
  draw: draw,
  screenToWorld: screenToWorld,
  X: X,
  Y: Y
};
})(window.FF = window.FF || {});