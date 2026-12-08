/* Floodlight Five — stadium backdrop, players, tactical cues and effects. */
(function (FF) {
'use strict';

var FIELD = FF.FIELD, VIEW = FF.VIEW, P = FF.PALETTE, FONT = FF.FONT, RUN = FF.RUN;
var clamp = FF.clamp, lerp = FF.lerp, rgba = FF.rgba, mixHex = FF.mixHex;
var M = Math, PI = M.PI, TAU = PI * 2, HALF = PI / 2, cos = M.cos, sin = M.sin, max = M.max, min = M.min, abs = M.abs, sqrt = M.sqrt;
var MARGIN_X = (VIEW.w - FIELD.w) / 2, MARGIN_Y = (VIEW.h - FIELD.h) / 2, PAD = 18;
var SKINS = ['#e8b98d', '#c98d5e', '#8d5a34', '#f0cba6'];

function wht(a) { return rgba('#ffffff', a); }
function blk(a) { return rgba('#05080f', a); }
function fld(a) { return rgba(P.flood, a); }
function add(g) { g.save(); g.globalCompositeOperation = 'lighter'; }
function clipRect(g, x, y, w, h) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); }

function circ(g, x, y, r, fill, stroke, lw) {
 g.beginPath(); g.arc(x, y, r, 0, TAU);
 if (fill) { g.fillStyle = fill; g.fill(); }
 if (stroke) { if (lw) g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function arc(g, x, y, r, a0, a1, stroke, lw) {
 g.beginPath(); g.arc(x, y, r, a0, a1);
 if (lw) g.lineWidth = lw;
 if (stroke) g.strokeStyle = stroke;
 g.stroke();
}
function elip(g, x, y, rx, ry, rot, fill, stroke, lw) {
 g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
 if (fill) { g.fillStyle = fill; g.fill(); }
 if (stroke) { if (lw) g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function rect(g, x, y, w, h, fill, stroke, lw) {
 if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
 if (stroke) { if (lw) g.lineWidth = lw; g.strokeStyle = stroke; g.strokeRect(x, y, w, h); }
}
function line(g, x0, y0, x1, y1, stroke, lw) {
 g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
 if (lw) g.lineWidth = lw;
 if (stroke) g.strokeStyle = stroke;
 g.stroke();
}
function qbez(g, x0, y0, cx, cy, x1, y1, stroke, lw) {
 g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
 if (lw) g.lineWidth = lw;
 if (stroke) g.strokeStyle = stroke;
 g.stroke();
}
function poly(g, pts, fill, stroke, lw) {
 g.beginPath(); g.moveTo(pts[0], pts[1]);
 for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
 g.closePath();
 if (fill) { g.fillStyle = fill; g.fill(); }
 if (stroke) { if (lw) g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); }
}
function lgrad(g, x0, y0, x1, y1, s) {
 var gr = g.createLinearGradient(x0, y0, x1, y1);
 for (var i = 0; i < s.length; i += 2) gr.addColorStop(s[i], s[i + 1]);
 return gr;
}
function rgrad(g, x, y, r0, r1, s) {
 var gr = g.createRadialGradient(x, y, r0, x, y, r1);
 for (var i = 0; i < s.length; i += 2) gr.addColorStop(s[i], s[i + 1]);
 return gr;
}
function dash(g, pat, off) { g.setLineDash(pat); if (off !== undefined) g.lineDashOffset = off; }
function txt(g, str, x, y, font, fill, stroke, lw) {
 g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
 if (stroke) { g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(str, x, y); }
 if (fill) { g.fillStyle = fill; g.fillText(str, x, y); }
}
function rrect(g, x, y, w, h, rad) {
 var rr = min(rad, w * 0.5, h * 0.5);
 g.beginPath(); g.moveTo(x + rr, y);
 g.arcTo(x + w, y, x + w, y + h, rr); g.arcTo(x + w, y + h, x, y + h, rr);
 g.arcTo(x, y + h, x, y, rr); g.arcTo(x, y, x + w, y, rr); g.closePath();
}

function create(canvas) {
 return { canvas: canvas, ctx: canvas.getContext('2d'), backdrop: null, scale: 1, fx: 0, fy: 0, vx: 0, vy: 0, cssW: 0, cssH: 0, dpr: 1, pxW: 0, pxH: 0 };
}
function resize(r, cssW, cssH) {
 r.dpr = min(window.devicePixelRatio || 1, 2);
 r.cssW = max(320, cssW); r.cssH = max(240, cssH);
 r.pxW = M.round(r.cssW * r.dpr); r.pxH = M.round(r.cssH * r.dpr);
 r.canvas.width = r.pxW; r.canvas.height = r.pxH;
 r.scale = min(r.cssW / VIEW.w, r.cssH / VIEW.h);
 r.vx = (r.cssW - VIEW.w * r.scale) / 2; r.vy = (r.cssH - VIEW.h * r.scale) / 2;
 r.fx = r.vx + MARGIN_X * r.scale; r.fy = r.vy + MARGIN_Y * r.scale;
 buildBackdrop(r);
}
function X(r, wx) { return r.fx + wx * r.scale; }
function Y(r, wy) { return r.fy + wy * r.scale; }
function screenToWorld(r, sx, sy) { return { x: (sx - r.fx) / r.scale, y: (sy - r.fy) / r.scale }; }

function buildBackdrop(r) {
 var c = document.createElement('canvas');
 c.width = M.round((r.cssW + PAD * 2) * r.dpr); c.height = M.round((r.cssH + PAD * 2) * r.dpr);
 var g = c.getContext('2d');
 g.scale(r.dpr, r.dpr); g.translate(PAD, PAD);
 var s = r.scale, rng = new FF.Rng(20261207), fw = FIELD.w * s, fh = FIELD.h * s, vw = VIEW.w * s, vh = VIEW.h * s;
 rect(g, -PAD, -PAD, r.cssW + PAD * 2, r.cssH + PAD * 2, lgrad(g, 0, 0, 0, r.cssH, [0, '#070c18', 0.5, '#0a1120', 1, '#04060d']));
 for (var i = 0; i < 65; i++) rect(g, rng.range(0, r.cssW), rng.range(0, r.cssH * 0.5), 1.2, 1.2, rgba('#cfe4ff', rng.range(0.05, 0.28)));
 drawStands(g, r, rng, vw, vh, fw, fh);
 drawTurf(g, r, fw, fh, rng);
 drawMarkings(g, r, fw, fh);
 drawBoards(g, r, fw, fh);
 drawGoals(g, r, fw, fh);
 drawFloodlights(g, r, vw, vh, fw, fh);
 drawVignette(g, r);
 r.backdrop = c;
}

function drawStands(g, r, rng, vw, vh, fw, fh) {
 var s = r.scale, x0 = r.vx - 40, y0 = r.vy - 40, x1 = r.vx + vw + 40, y1 = r.vy + vh + 40;
 rect(g, x0, y0, vw + 80, vh + 80, '#070c17');
 var ap = max(15, 22 * s), ax = r.fx - ap, ay = r.fy - ap, aw = fw + ap * 2, ah = fh + ap * 2;
 var tiers = [[ax, y0, aw, ay - y0, 1, 0, 0], [ax, ay + ah, aw, y1 - (ay + ah), 1, 0, 1], [x0, ay, ax - x0, ah, 0, 1, 0], [ax + aw, ay, x1 - (ax + aw), ah, 0, 2, 1]];
 for (var b = 0; b < 4; b++) {
  var bd = tiers[b], isH = bd[4], end = bd[5], flip = bd[6];
  rect(g, bd[0], bd[1], bd[2], bd[3], lgrad(g, bd[0], bd[1], bd[0] + (isH ? 0 : bd[2]), bd[1] + (isH ? bd[3] : 0), [flip ? 1 : 0, '#050811', 0.55, '#0c1527', flip ? 0 : 1, '#142038']));
  var rows = isH ? 5 : 4;
  for (var row = 0; row < rows; row++) {
   var depth = flip ? rows - 1 - row : row, t0 = row / rows;
   var rx = isH ? bd[0] : bd[0] + bd[2] * t0, ry = isH ? bd[1] + bd[3] * t0 : bd[1];
   var rw = isH ? bd[2] : bd[2] / rows, rh = isH ? bd[3] / rows : bd[3];
   rect(g, rx, ry, rw, rh, rgba('#182742', depth % 2 ? 0.36 : 0.16));
   rect(g, isH ? rx : (flip ? rx : rx + rw - 1), isH ? (flip ? ry : ry + rh - 1) : ry, isH ? rw : 1, isH ? 1 : rh, rgba('#82a6d8', 0.14));
   var seats = M.floor((isH ? rw : rh) / max(3.6, 5 * s));
   for (var k = 0; k < seats; k++) {
    if (rng.chance(0.14)) continue;
    var along = (k + rng.range(0.25, 0.75)) / seats;
    var cx = isH ? rx + rw * along : rx + rw * rng.range(0.28, 0.72), cy = isH ? ry + rh * rng.range(0.28, 0.72) : ry + rh * along;
    var pk = rng.next();
    var col = end === 1 && pk < 0.45 ? (pk < 0.22 ? P.home : P.homeDeep)
     : end === 2 && pk < 0.45 ? (pk < 0.22 ? P.away : P.awayDeep)
     : !end && pk < 0.14 ? (along < 0.48 ? P.homeDeep : P.awayDeep)
     : pk < 0.55 ? '#1b2847' : pk < 0.8 ? '#28385c' : pk < 0.92 ? '#3a4f7c' : '#cbd9f0';
    var a = rng.range(0.6, 0.95) * (0.55 + 0.45 * (depth / rows)), sz = rng.range(1.6, 2.3) * max(0.75, s);
    rect(g, cx - sz * 0.7, cy - sz * 0.35, sz * 1.4, sz * 0.8, rgba(col, a));
    circ(g, cx, cy - sz * 0.55, sz * 0.46, rgba('#c9b59d', a * 0.85));
   }
  }
 }
 rect(g, ax, ay, aw, ah, null, '#253754', max(1.5, 2.2 * s));
 var tw = max(1, 1.4 * s);
 rect(g, ax + tw, ay + tw, aw - tw * 2, ah - tw * 2, null, rgba('#6fa8e8', 0.28), tw);
 line(g, ax + tw, ay, ax + tw, ay + ah, rgba(P.home, 0.45), tw);
 line(g, ax + aw - tw, ay, ax + aw - tw, ay + ah, rgba(P.away, 0.45), tw);
}

function drawTurf(g, r, fw, fh, rng) {
 var s = r.scale;
 clipRect(g, r.fx, r.fy, fw, fh);
 rect(g, r.fx, r.fy, fw, fh, P.turf1);
 for (var i = 1; i < 14; i += 2) rect(g, r.fx + (fw / 14) * i, r.fy, fw / 14 + 0.6, fh, P.turf0);
 var wears = [[0.04, 0.5, 0.04, 0.14], [0.96, 0.5, 0.04, 0.14], [0.5, 0.5, 0.024, 0.042]];
 for (var w = 0; w < 3; w++) elip(g, r.fx + fw * wears[w][0], r.fy + fh * wears[w][1], fw * wears[w][2], fh * wears[w][3], 0, rgba('#192c1b', 0.22));
 add(g);
 var pools = [[0.14, 0.5, 0.26, 0.34], [0.86, 0.5, 0.26, 0.34], [0.5, 0.5, 0.28, 0.26], [0.5, 0.22, 0.26, 0.13], [0.5, 0.78, 0.26, 0.13]];
 for (var p = 0; p < 5; p++) {
  var rad = fw * pools[p][2], pk = pools[p][3];
  g.save(); g.translate(r.fx + fw * pools[p][0], r.fy + fh * pools[p][1]); g.scale(1, (fh / fw) * 1.25);
  circ(g, 0, 0, rad, rgrad(g, 0, 0, rad * 0.05, rad, [0, rgba(P.turfLit, pk), 0.45, rgba(P.turfLit, pk * 0.4), 0.8, rgba('#1d6b3f', pk * 0.1), 1, rgba('#000000', 0)]));
  g.restore();
 }
 g.restore();
 rect(g, r.fx, r.fy, fw, fh, rgrad(g, r.fx + fw * 0.5, r.fy + fh * 0.5, fh * 0.24, fw * 0.65, [0, 'rgba(3,12,8,0)', 0.65, 'rgba(4,14,20,0.18)', 1, 'rgba(2,8,14,0.48)']));
 for (var n = 0; n < 900; n++) rect(g, r.fx + rng.range(0, fw), r.fy + rng.range(0, fh), 1.6 * s, 1.1 * s, rgba(rng.chance(0.5) ? '#062015' : '#5fd694', rng.range(0.03, 0.1)));
 rect(g, r.fx + 3 * s, r.fy + 3 * s, fw - 6 * s, fh - 6 * s, null, rgba('#020a06', 0.45), 6 * s);
 g.restore();
}

function strokePitchLines(g, r, fw, fh, col, lw) {
 var s = r.scale, cx = r.fx + fw / 2, cy = r.fy + fh / 2;
 var boxW = FIELD.boxW * s, boxH = FIELD.boxH * s, sixW = FIELD.sixW * s, sixH = FIELD.sixH * s;
 g.lineCap = 'round';
 rect(g, r.fx, r.fy, fw, fh, null, col, lw);
 line(g, cx, r.fy, cx, r.fy + fh);
 circ(g, cx, cy, FIELD.centreR * s, null, col);
 for (var side = 0; side < 2; side++) {
  var gx = side === 0 ? r.fx : r.fx + fw, spotX = gx + (side === 0 ? 1 : -1) * FIELD.spotDist * s;
  g.strokeRect(side === 0 ? gx : gx - boxW, cy - boxH / 2, boxW, boxH);
  g.strokeRect(side === 0 ? gx : gx - sixW, cy - sixH / 2, sixW, sixH);
  var a = M.acos(clamp((boxW - FIELD.spotDist * s) / (FIELD.centreR * s), -1, 1));
  arc(g, spotX, cy, FIELD.centreR * s, side === 0 ? -a : PI - a, side === 0 ? a : PI + a);
  for (var c = 0; c < 2; c++) {
   var st = side === 0 ? (c === 0 ? 0 : -HALF) : (c === 0 ? HALF : PI);
   arc(g, gx, c === 0 ? r.fy : r.fy + fh, FIELD.cornerR * s, st, st + HALF);
  }
 }
}

function drawMarkings(g, r, fw, fh) {
 var s = r.scale, lw = max(1.6, 2.5 * s), cy = r.fy + fh / 2, ch = rgba(P.chalk, 0.92);
 clipRect(g, r.fx, r.fy, fw, fh);
 strokePitchLines(g, r, fw, fh, rgba(P.chalk, 0.16), lw * 2.8);
 strokePitchLines(g, r, fw, fh, ch, lw);
 circ(g, r.fx + fw / 2, cy, 3.2 * s, ch);
 circ(g, r.fx + FIELD.spotDist * s, cy, 2.8 * s, ch);
 circ(g, r.fx + fw - FIELD.spotDist * s, cy, 2.8 * s, ch);
 g.restore();
}

function drawBoardPanel(g, x, y, w, h, label, col, fs, rot) {
 rect(g, x, y, w, h, lgrad(g, x, y, x, y + h, [0, '#122038', 1, '#060c18']));
 rect(g, x + 0.5, y + 0.5, w - 1, h - 1, null, rgba('#374f78', 0.9), 1);
 clipRect(g, x, y, w, h);
 var fnt = '700 ' + fs + 'px ' + FONT.display, fg = rgba(col, 0.9);
 if (rot) { g.translate(x + w / 2, y + h / 2); g.rotate(rot); txt(g, label, 0, 0.5, fnt, fg); }
 else txt(g, label, x + w / 2, y + h * 0.54, fnt, fg);
 g.restore();
}

function drawBoards(g, r, fw, fh) {
 var s = r.scale, bh = max(10, 15 * s), fs = max(7.5, bh * 0.56);
 var ads = ['FLOODLIGHT FIVE', 'LUMEN FC', 'NIGHT LEAGUE', 'NOCTIS SC'], cols = [P.home, P.lane, P.cue, P.away];
 for (var b = 0; b < 2; b++) {
  var by = b === 0 ? r.fy - bh - 1.5 * s : r.fy + fh + 1.5 * s, pw = fw / 4;
  for (var i = 0; i < 4; i++) {
   var idx = (i + b * 2) % 4;
   drawBoardPanel(g, r.fx + pw * i, by, pw - 1, bh, ads[idx], cols[idx], fs, 0);
   rect(g, r.fx + pw * i, b === 0 ? r.fy : r.fy + fh - 4.5 * s, pw, 4.5 * s, rgba(cols[idx], 0.14));
  }
 }
 var ew = max(9, 13 * s), mh = FIELD.goalMouth * s, gT = r.fy + fh / 2 - mh / 2 - 8 * s, gB = r.fy + fh / 2 + mh / 2 + 8 * s;
 var endAds = ['ARENA 5', 'LUMEN', 'FIVE', 'NOCTIS'];
 for (var side = 0; side < 2; side++) {
  var ex = side === 0 ? r.fx - ew - 1.5 * s : r.fx + fw + 1.5 * s, gx = side === 0 ? r.fx : r.fx + fw - 4 * s;
  for (var k = 0; k < 2; k++) {
   var sy = k ? gB : r.fy + 4 * s, sh = k ? r.fy + fh - 4 * s - gB : gT - r.fy - 4 * s;
   var sc = k ? (side === 0 ? P.cue : P.lane) : (side === 0 ? P.home : P.away);
   if (sh < 20 * s) continue;
   drawBoardPanel(g, ex, sy, ew, sh, endAds[side + k * 2], sc, max(6.5, ew * 0.54), side === 0 ? HALF : -HALF);
   rect(g, gx, sy, 4 * s, sh, rgba(sc, 0.12));
  }
 }
}

function drawGoals(g, r, fw, fh) {
 var s = r.scale, depth = FIELD.goalDepth * s, mh = FIELD.goalMouth * s, inset = 5.5 * s;
 for (var side = 0; side < 2; side++) {
  var gx = side === 0 ? r.fx : r.fx + fw, bx = gx + (side === 0 ? -depth : depth);
  var y0 = r.fy + fh / 2 - mh / 2, y1 = y0 + mh, col = side === 0 ? P.home : P.away;
  poly(g, [gx, y0, bx, y0 + inset, bx, y1 - inset, gx, y1], rgba('#04100a', 0.72));
  g.save(); g.clip();
  g.strokeStyle = rgba('#dff6ff', 0.25); g.lineWidth = max(0.5, 0.75 * s);
  var step = max(4, 7 * s), xMin = min(gx, bx), xMax = max(gx, bx);
  for (var x = xMin; x <= xMax; x += step) line(g, x, y0, x, y1);
  for (var y = y0; y <= y1; y += step) line(g, xMin, y, xMax, y);
  g.restore();
  g.strokeStyle = wht(0.9); g.lineWidth = max(2, 3.2 * s);
  g.beginPath(); g.moveTo(gx, y0); g.lineTo(bx, y0 + inset); g.lineTo(bx, y1 - inset); g.lineTo(gx, y1); g.stroke();
  line(g, bx, y0 + inset, bx, y1 - inset, rgba('#cfe6ff', 0.45), max(1.2, 1.8 * s));
  for (var p = 0; p < 2; p++) {
   var py = p === 0 ? y0 : y1;
   circ(g, gx, py, FIELD.postR * s * 2.1, rgba(col, 0.24));
   circ(g, gx, py, FIELD.postR * s, '#e8eef5', rgba('#08101c', 0.7), max(0.8, s));
   circ(g, gx - 1.1 * s, py - 1.1 * s, FIELD.postR * s * 0.45, '#fff9e6');
  }
 }
}

function drawFloodlights(g, r, vw, vh, fw, fh) {
 var s = r.scale;
 for (var k = 0; k < 4; k++) {
  var left = k % 2 === 0, up = k < 2;
  var tx = r.vx + (left ? 32 * s : vw - 32 * s), ty = r.vy + (up ? 8 * s : vh - 8 * s), rigY = ty + (up ? 26 * s : -26 * s);
  var aimX = r.fx + fw * (left ? 0.2 : 0.8), aimY = r.fy + fh * (up ? 0.46 : 0.54);
  var ax = aimX - tx, ay = rigY - aimY, alen = sqrt(ax * ax + ay * ay) || 1, nx = -ay / alen, ny = ax / alen, sp = fw * 0.24;
  add(g); g.filter = 'blur(' + (10 * s).toFixed(1) + 'px)';
  poly(g, [tx - nx * 6 * s, rigY - ny * 6 * s, tx + nx * 6 * s, rigY + ny * 6 * s, aimX + nx * sp, aimY + ny * sp, aimX - nx * sp, aimY - ny * sp], lgrad(g, tx, rigY, aimX, aimY, [0, fld(0.28), 0.5, fld(0.11), 1, fld(0)]));
  g.restore();
  line(g, tx, ty, tx, rigY, '#141d31', max(2, 3 * s));
  var rigW = 44 * s, rigH = 12 * s;
  rect(g, tx - rigW / 2, rigY - rigH / 2, rigW, rigH, '#080e1c', '#3e5780', 1.2);
  for (var l = 0; l < 6; l++) rect(g, tx - rigW / 2 + (rigW / 6) * (l + 0.5) - 2 * s, rigY - 3.2 * s, 4 * s, 6.4 * s, fld(0.98));
  add(g);
  circ(g, tx, rigY, 76 * s, rgrad(g, tx, rigY, 1, 76 * s, [0, fld(0.68), 0.35, fld(0.18), 1, fld(0)]));
  rect(g, tx - 86 * s, rigY - s, 172 * s, 2 * s, lgrad(g, tx - 86 * s, rigY, tx + 86 * s, rigY, [0, fld(0), 0.5, fld(0.34), 1, fld(0)]));
  g.restore();
 }
}

function drawVignette(g, r) {
 rect(g, -PAD, -PAD, r.cssW + PAD * 2, r.cssH + PAD * 2, rgrad(g, r.cssW / 2, r.cssH / 2, min(r.cssW, r.cssH) * 0.32, max(r.cssW, r.cssH) * 0.74, [0, 'rgba(0,0,0,0)', 0.68, 'rgba(2,4,10,0.2)', 1, 'rgba(2,4,10,0.52)']));
}

function drawMotes(g, r, ui) {
 var s = r.scale, t = ui.reduced ? 0 : ui.time;
 add(g);
 for (var i = 0; i < 40; i++) {
  var seed = i * 0.6180339887, drift = sin(t * 0.22 + i) * 26 + t * 3.4;
  circ(g, X(r, ((seed % 1) * FIELD.w + drift) % FIELD.w), Y(r, ((seed * 7.13) % 1) * FIELD.h + sin(t * 0.31 + i * 1.7) * 12), (0.9 + (i % 3) * 0.45) * s, fld(0.05 + 0.08 * (0.5 + 0.5 * sin(t * 0.8 + i * 2.3))));
 }
 g.restore();
}

function drawNetRipple(g, r, world, fx, ui) {
 if (fx.goalFlash <= 0) return;
 var s = r.scale, depth = FIELD.goalDepth * s, mh = FIELD.goalMouth * s, inset = 5.5 * s;
 var rightGoal = fx.goalSide === 'away' ? true : fx.goalSide === 'home' ? false : world.ball.x > FIELD.w / 2;
 var gx = rightGoal ? r.fx + FIELD.w * s : r.fx, dir = rightGoal ? 1 : -1;
 var bx = gx + dir * depth, y0 = r.fy + (FIELD.h * s) / 2 - mh / 2, y1 = y0 + mh;
 var gf = sqrt(clamp(fx.goalFlash, 0, 1)), bow = (0.35 + 0.65 * abs(sin(ui.time * 26))) * gf * 10 * s * dir;
 g.save();
 g.beginPath(); g.moveTo(gx, y0); g.lineTo(bx, y0 + inset); g.quadraticCurveTo(bx + bow, (y0 + y1) / 2, bx, y1 - inset); g.lineTo(gx, y1); g.closePath();
 g.fillStyle = rgba(rightGoal ? P.home : P.away, gf * 0.34); g.fill(); g.clip();
 g.strokeStyle = wht(gf * 0.65); g.lineWidth = max(0.8, 1.1 * s);
 for (var i = 1; i <= 5; i++) line(g, gx, lerp(y0, y1, i / 6), bx + bow * sin((i / 6) * PI), lerp(y0, y1, i / 6));
 qbez(g, bx, y0 + inset, bx + bow, (y0 + y1) / 2, bx, y1 - inset);
 g.restore();
}

function drawPlayer(g, r, p, world, ui) {
 var s = r.scale, x = X(r, p.x), y = Y(r, p.y), team = FF.TEAMS[p.team], rad = 12.6 * s;
 elip(g, x + 2.4 * s, y + 4.4 * s, rad, rad * 0.58, 0, 'rgba(2,10,6,0.46)');
 if (p === world.ball.owner) {
  circ(g, x, y, rad + 9 * s, rgrad(g, x, y, rad * 0.5, rad + 9 * s, [0, rgba('#fff3c4', 0.44), 1, rgba('#fff3c4', 0)]));
  circ(g, x, y, rad + 2.6 * s, null, rgba('#fff7d6', 0.94), 2.1 * s);
 }
 if (p.runCalled && p.runTarget) circ(g, x, y, rad + 7.2 * s + sin(ui.time * 9) * 1.1 * s, null, rgba(P.cue, 0.88), 2.1 * s);
 if (p === world.controlled) {
  circ(g, x, y, rad + 5.2 * s, null, rgba(team.colour, 0.96), 2.4 * s);
  var ay = y - rad - 11.5 * s + sin(ui.time * 5) * 1.4 * s;
  poly(g, [x, ay + 6 * s, x - 5 * s, ay, x + 5 * s, ay], team.colour);
 }
 g.save(); g.translate(x, y + sin(p.stride * 2) * 0.9 * s * p.lean);
 var diving = p.isGK && p.diveTimer > 0, cf = cos(p.facing), sf = sin(p.facing), px = -sf, py = cf;
 if (diving) {
  var st = FF.easeOutCubic(clamp((0.42 - p.diveTimer) / 0.06, 0, 1)), dy = -p.diveDir || 1, da = -dy * HALF;
  add(g);
  for (var dk = -1; dk <= 1; dk++) line(g, dk * 6.5 * s, dy * rad * 0.65, dk * 6.5 * s, dy * rad * (2.25 - abs(dk) * 0.45) * st, rgba(dk ? P.lane : '#ffffff', (dk ? 0.62 : 0.78) * st), (dk ? 2 : 2.6) * s);
  arc(g, 0, -dy * 2.5 * s, rad * 1.55, da - 0.78, da + 0.78, rgba(P.lane, 0.78 * st), 2.3 * s);
  g.restore();
  g.rotate(p.diveDir * 0.62 * st); g.scale(1 + 0.36 * st, 1 - 0.16 * st);
  elip(g, -rad * 0.45 * st, 0, rad * 2.2, rad * 1.25, 0, rgba(P.lane, 0.24 * st));
 } else if (p.lean > 0.15) {
  var sd = sin(p.stride) * 6.2 * s * p.lean;
  for (var side = -1; side <= 1; side += 2) elip(g, cf * sd * side + px * 4.4 * s * side, sf * sd * side + py * 4.4 * s * side, 3.7 * s, 2 * s, p.facing, '#0b101b', rgba('#dce7f5', 0.55), 0.7 * s);
 }
 g.save(); g.rotate(p.facing);
 var rx = rad * 0.85, ry = rad * 1.14;
 elip(g, 0, 0, rx, ry, 0, p.isGK ? (p.team ? P.gkAway || '#372644' : P.gkHome || '#28374c') : team.colour);
 g.save(); g.clip();
 if (p.isGK) {
  rect(g, -rx * 0.45, -ry, rx * 0.9, ry * 2, team.colour);
  rect(g, -rx, -ry * 0.28, rx * 2, ry * 0.56, rgba(team.deep, 0.85));
 } else if (team.kit === 'sash') {
  g.save(); g.rotate(-0.62); rect(g, -rad * 1.5, -rad * 0.34, rad * 3, rad * 0.68, team.deep); g.restore();
 } else {
  rect(g, -rx, -ry * 0.62, rx * 2, ry * 0.26, wht(0.9));
  rect(g, -rx, ry * 0.26, rx * 2, ry * 0.26, wht(0.9));
  rect(g, -rx, -ry * 0.1, rx * 2, ry * 0.2, team.deep);
 }
 rect(g, -rx, -ry, rx * 2, ry * 2, lgrad(g, -rx, -ry, rx * 0.7, ry, [0, wht(0.32), 0.5, wht(0), 1, rgba('#000000', 0.36)]));
 g.restore();
 elip(g, 0, 0, rx, ry, 0, null, blk(0.88), max(1, 1.7 * s));
 elip(g, rx * 0.14, 0, rx * 0.76, ry * 0.84, 0, null, wht(p.isGK ? 0.22 : 0.16), max(0.6, 0.9 * s));
 g.restore();
 if (p.isGK) {
  for (var gv = -1; gv <= 1; gv += 2) circ(g, diving ? gv * rad * 1.24 : cf * rad * 0.68 + px * gv * rad * 0.88, diving ? -rad * 0.56 * p.diveDir : sf * rad * 0.68 + py * gv * rad * 0.88, (diving ? 4.3 : 3.3) * s, '#f4f8fc', team.colour, max(0.9, 1.2 * s));
 }
 circ(g, cf * 3.8 * s, sf * 3.8 * s - 0.8 * s, 4.4 * s, p.isGK ? '#e8d9c0' : SKINS[p.id % 4], blk(0.72), max(0.7, s));
 txt(g, String(p.number), -cf * 4.2 * s, -sf * 4.2 * s + 0.5 * s, '700 ' + max(7.5, 9.6 * s) + 'px ' + FONT.display, '#ffffff', blk(0.94), max(2, 2.8 * s));
 circ(g, cf * (rad + 1.1 * s), sf * (rad + 1.1 * s), 2 * s, wht(0.9));
 if (p.flash > 0) circ(g, 0, 0, rad + 2.6 * s, null, wht(p.flash * 3.4), 2.4 * s);
 if (p.stun > 0) arc(g, 0, 0, rad + 7 * s, 0, TAU * (p.stun / FF.PLAYER.stunTime), rgba(P.danger, 0.7), 1.8 * s);
 g.restore();
 if (p.isGK) txt(g, 'GK', x, y + rad + 9.5 * s, '700 ' + max(6.5, 7.8 * s) + 'px ' + FONT.mono, rgba(team.colour, 0.92));
}

function drawBall(g, r, ball) {
 var s = r.scale, lift = ball.z * 0.55 * s, gx = X(r, ball.x), gy = Y(r, ball.y), bx = gx, by = gy - lift;
 var rad = FF.BALL.r * s * (1 + ball.z * 0.004), fk = ball.flight && ball.flight.kind;
 var trailCol = fk === 'shot' ? P.warn : fk === 'lead' ? mixHex(P.cue, P.lane, 0.45) : '#ffffff', pts = ball.trail;
 if (pts.length > 0) {
  g.save(); g.lineCap = 'round';
  if (fk === 'shot' || fk === 'lead') g.globalCompositeOperation = 'lighter';
  for (var t = 0; t < pts.length; t++) {
   var p0 = pts[t], p1 = t + 1 < pts.length ? pts[t + 1] : { x: ball.x, y: ball.y, z: ball.z };
   var frac = (t + 1) / (pts.length + 1), a = (p0.life / 0.3) * frac * (fk === 'shot' ? 0.78 : fk === 'lead' ? 0.62 : 0.44);
   var x0 = X(r, p0.x), y0 = Y(r, p0.y) - p0.z * 0.55 * s, x1 = X(r, p1.x), y1 = Y(r, p1.y) - p1.z * 0.55 * s;
   line(g, x0, y0, x1, y1, rgba(trailCol, a), rad * (0.3 + 1.25 * frac));
   if (fk === 'shot') line(g, x0, y0, x1, y1, wht(a * 0.75), rad * (0.14 + 0.52 * frac));
  }
  g.restore();
 }
 if (fk === 'shot' && ball.z > 4) {
  add(g);
  circ(g, bx, by, rad * 2.7, rgrad(g, bx, by, rad * 0.3, rad * 2.7, [0, rgba(P.warn, 0.52), 0.5, rgba(P.warn, 0.18), 1, rgba(P.warn, 0)]));
  g.restore();
 }
 var sh = clamp(1 - ball.z / 260, 0.38, 1);
 elip(g, gx + (2.6 + ball.z * 0.09) * s, gy + (4 + ball.z * 0.07) * s, rad * 1.15 * sh, rad * 0.66 * sh, 0, 'rgba(2,10,6,' + (0.45 * sh) + ')');
 g.save(); g.translate(bx, by); g.rotate(ball.spin);
 circ(g, 0, 0, rad, rgrad(g, -rad * 0.34, -rad * 0.4, rad * 0.14, rad * 1.06, [0, '#ffffff', 0.62, '#f2f5f8', 1, '#b9c4cf']));
 var pent = [];
 for (var i = 0; i < 5; i++) { var a2 = (i / 5) * TAU - HALF; pent.push(cos(a2) * rad * 0.36, sin(a2) * rad * 0.36); }
 poly(g, pent, P.ballInk);
 for (var k = 0; k < 5; k++) circ(g, cos((k / 5) * TAU + 0.32) * rad * 0.78, sin((k / 5) * TAU + 0.32) * rad * 0.78, rad * 0.19, P.ballInk);
 circ(g, 0, 0, rad, null, rgba('#0a0f16', 0.72), max(0.6, 0.9 * s));
 g.restore();
 if (ball.z > 12) line(g, gx, gy, bx, by, wht(0.2), 1);
}

function placePill(g, r, ax, ay, str, font, bg, fg, bd, h, avoid, avoidBox) {
 var s = r.scale, fw = FIELD.w * s, fh = FIELD.h * s;
 g.font = font;
 var w = g.measureText(str).width + 14 * s, hw = w * 0.52 + 16 * s, d = 23 * s;
 var offs = [0, 1, 0, -1, 1, 0, -1, 0, 0.8, 1, -0.8, 1, 0.8, -1, -0.8, -1];
 var bx = ax, by = ay + d, best = Infinity;
 for (var i = 0; i < 8; i++) {
  var cx = clamp(ax + offs[i * 2] * hw, r.fx + w / 2 + 4 * s, r.fx + fw - w / 2 - 4 * s);
  var cy = clamp(ay + offs[i * 2 + 1] * d, r.fy + h / 2 + 4 * s, r.fy + fh - h / 2 - 4 * s);
  var sc = i * 2, x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
  for (var j = 0; j < avoid.length; j++) {
   var pt = avoid[j], dx = pt.x - clamp(pt.x, x0, x1), dy = pt.y - clamp(pt.y, y0, y1), dst = sqrt(dx * dx + dy * dy);
   if (dst < pt.r) sc += (pt.r - dst) * 35;
  }
  if (avoidBox && x0 < avoidBox.x + avoidBox.w && x1 > avoidBox.x && y0 < avoidBox.y + avoidBox.h && y1 > avoidBox.y) sc += 1200;
  if (sc < best) { best = sc; bx = cx; by = cy; }
 }
 rrect(g, bx - w / 2, by - h / 2, w, h, 6 * s);
 g.fillStyle = bg; g.fill();
 if (bd) { g.strokeStyle = bd; g.lineWidth = 1; g.stroke(); }
 txt(g, str, bx, by + 0.5, font, fg);
 return { x: bx - w / 2, y: by - h / 2, w: w, h: h };
}

function drawRunCue(g, r, world, ui) {
 var run = world.calledRun;
 if (!run || !run.runner.runTarget) return;
 var s = r.scale, runner = run.runner, target = runner.runTarget, ball = world.ball, open = run.openness;
 var laneCol = open > 0.62 ? P.cue : open > 0.3 ? P.warn : P.danger;
 var rx = X(r, runner.x), ry = Y(r, runner.y), tx = X(r, target.x), ty = Y(r, target.y);
 var lx = X(r, run.lead.x), ly = Y(r, run.lead.y), bx = X(r, ball.x), by = Y(r, ball.y);
 g.save(); g.globalAlpha = clamp(run.life / 0.5, 0, 1); g.lineCap = 'round';
 line(g, bx, by, lx, ly, rgba(laneCol, 0.11), RUN.laneRadius * 2 * s);
 var pDx = lx - bx, pDy = ly - by, pLen = sqrt(pDx * pDx + pDy * pDy) || 1;
 var nx = -pDy / pLen * RUN.laneRadius * s, ny = pDx / pLen * RUN.laneRadius * s;
 dash(g, [4 * s, 7 * s]);
 line(g, bx + nx, by + ny, lx + nx, ly + ny, rgba(laneCol, 0.25), 1.1 * s);
 line(g, bx - nx, by - ny, lx - nx, ly - ny, rgba(laneCol, 0.25), 1.1 * s);
 dash(g, [7 * s, 6 * s], -ui.time * 34 * s); line(g, bx, by, lx, ly, rgba(laneCol, 0.68), 2.3 * s); dash(g, []);
 var dx = tx - rx, dy = ty - ry, dl = sqrt(dx * dx + dy * dy) || 1;
 var cx = (rx + tx) / 2 + (-dy / dl) * 20 * s, cy = (ry + ty) / 2 + (dx / dl) * 20 * s;
 qbez(g, rx, ry, cx, cy, tx, ty, rgba(P.cue, 0.22), 9 * s);
 dash(g, [12 * s, 7 * s], -ui.time * 78 * s); qbez(g, rx, ry, cx, cy, tx, ty, P.cue, 3.4 * s); dash(g, []);
 var ang = M.atan2(ty - cy, tx - cx), ah = 11.5 * s;
 poly(g, [tx + cos(ang) * ah * 0.5, ty + sin(ang) * ah * 0.5, tx + cos(ang + 2.5) * ah, ty + sin(ang + 2.5) * ah, tx + cos(ang - 2.5) * ah, ty + sin(ang - 2.5) * ah], P.cue);
 var pulse = 1 + sin(ui.time * 7) * 0.12;
 circ(g, tx, ty, 13 * s * pulse, null, rgba(P.cue, 0.92), 2.2 * s);
 circ(g, tx, ty, 20 * s * pulse, null, rgba(P.cue, 0.42), 1.4 * s);
 for (var q = 0; q < 4; q++) { var a2 = q * HALF + PI / 4; line(g, tx + cos(a2) * 15 * s, ty + sin(a2) * 15 * s, tx + cos(a2) * 22 * s, ty + sin(a2) * 22 * s); }
 circ(g, lx, ly, 5.4 * s, rgba(P.lane, 0.94), rgba('#04121a', 0.85), 1.4 * s);
 circ(g, lx, ly, 10 * s + sin(ui.time * 6) * 1.6 * s, null, rgba(P.lane, 0.6), 1.6 * s);
 var avoid = [{ x: tx, y: ty, r: 16 * s }, { x: bx, y: by, r: 14 * s }, { x: lx, y: ly, r: 12 * s }];
 for (var i = 0; i < world.players.length; i++) avoid.push({ x: X(r, world.players[i].x), y: Y(r, world.players[i].y), r: 22 * s });
 var pBox = placePill(g, r, lx, ly, 'PASS HERE', '700 ' + max(8, 10.2 * s) + 'px ' + FONT.mono, rgba('#04121a', 0.88), P.lane, rgba(P.lane, 0.55), max(14, 15.5 * s), avoid, null);
 placePill(g, r, rx, ry - 6 * s, '#' + runner.number + ' ' + runner.name, '700 ' + max(8, 10.6 * s) + 'px ' + FONT.display, rgba('#0a1408', 0.9), P.cue, rgba(P.cue, 0.65), max(14, 16 * s), avoid, pBox);
 g.restore();
}

function drawCharge(g, r, world, ui) {
 var p = world.controlled;
 if (!p || !ui.charging || world.ball.owner !== p) return;
 var s = r.scale, x = X(r, p.x), y = Y(r, p.y), power = ui.charge, col = mixHex(P.warn, P.danger, power);
 arc(g, x, y, 20 * s, -HALF, -HALF + TAU * power, rgba(col, 0.9), 3.4 * s);
 if (ui.aim) {
  var ax = X(r, ui.aim.x), ay = Y(r, ui.aim.y);
  dash(g, [5 * s, 6 * s]); line(g, x, y, ax, ay, rgba(col, 0.5), 1.8 * s); dash(g, []);
  circ(g, ax, ay, 8 * s, null, rgba(col, 0.85), 2 * s);
 }
}

function drawEffects(g, r, fx, world) {
 var s = r.scale, i;
 add(g);
 for (i = 0; i < fx.flashes.length; i++) {
  var fl = fx.flashes[i];
  if (fl.delay > 0) continue;
  var fa = fl.life / fl.max, x0 = X(r, fl.x), y0 = Y(r, fl.y), arm = (5.5 + fa * 6.5) * s, th = (1 + fa * 0.9) * s;
  poly(g, [x0 - arm, y0, x0 - th, y0 - th, x0, y0 - arm, x0 + th, y0 - th, x0 + arm, y0, x0 + th, y0 + th, x0, y0 + arm, x0 - th, y0 + th], rgba('#fff7dc', fa * 0.9));
  circ(g, x0, y0, 2.1 * s * fa, wht(fa));
 }
 if (fx.saveFlash > 0) {
  var sa = clamp(fx.saveFlash / 0.55, 0, 1);
  var sx = X(r, fx.saveX !== undefined ? fx.saveX : world.ball.x), sy = Y(r, fx.saveY !== undefined ? fx.saveY : world.ball.y);
  circ(g, sx, sy, 48 * s, rgrad(g, sx, sy, 2 * s, 48 * s, [0, wht(sa * 0.55), 0.45, rgba(P.lane, sa * 0.35), 1, rgba(P.lane, 0)]));
  arc(g, sx, sy, (18 + (1 - sa) * 28) * s, -PI * 0.72, PI * 0.72, wht(sa * 0.85), 2.6 * s);
 }
 for (i = 0; i < fx.particles.length; i++) {
  var p = fx.particles[i], pa = clamp(p.life / p.max, 0, 1);
  if (p.kind === 'spark') circ(g, X(r, p.x), Y(r, p.y), p.size * s * pa, rgba(p.colour, pa));
 }
 for (i = 0; i < fx.rings.length; i++) {
  var ring = fx.rings[i], t = 1 - ring.life / ring.max;
  circ(g, X(r, ring.x), Y(r, ring.y), lerp(ring.r0, ring.r1, FF.easeOutCubic(t)) * s, null, rgba(ring.colour, (1 - t) * 0.82), ring.width * s * (1 - t * 0.6));
 }
 g.restore();
 for (i = 0; i < fx.particles.length; i++) {
  var q = fx.particles[i];
  if (q.kind === 'spark') continue;
  var qa = clamp(q.life / q.max, 0, 1), qx = X(r, q.x), qy = Y(r, q.y);
  if (q.kind === 'confetti') { g.save(); g.translate(qx, qy); g.rotate(q.rot); rect(g, -q.size * s * 0.5, -q.size * s * 0.28, q.size * s, q.size * s * 0.56, rgba(q.colour, qa)); g.restore(); }
  else rect(g, qx, qy, q.size * s, q.size * s * 0.7, rgba(q.colour, qa));
 }
 for (i = 0; i < fx.popups.length; i++) {
  var pop = fx.popups[i], t2 = 1 - pop.life / pop.max, alpha = t2 < 0.15 ? t2 / 0.15 : clamp((1 - t2) / 0.4, 0, 1);
  var size = pop.size * s * (t2 < 0.2 ? FF.easeOutBack(t2 / 0.2) : 1), fnt = '700 ' + max(9, size) + 'px ' + FONT.display;
  g.font = fnt;
  var half = g.measureText(pop.text).width / 2 + 6 * s;
  txt(g, pop.text, clamp(X(r, pop.x), half, r.cssW - half), clamp(Y(r, pop.y), r.vy + size, r.cssH - size), fnt, rgba(pop.colour, alpha), rgba('#04070e', alpha * 0.9), max(2, 3.4 * s));
 }
}

function drawPressure(g, r, world) {
 var carrier = world.ball.owner;
 if (!carrier) return;
 var foes = FF.Tactics.opponentsOf(world.players, carrier.team), nearest = Infinity;
 for (var i = 0; i < foes.length; i++) nearest = min(nearest, FF.dist(foes[i].x, foes[i].y, carrier.x, carrier.y));
 if (nearest > 78) return;
 var urgency = clamp(1 - nearest / 78, 0, 1);
 circ(g, X(r, carrier.x), Y(r, carrier.y), (26 + urgency * 5) * r.scale, null, rgba(P.danger, urgency * 0.55), 2 * r.scale);
}

function draw(r, world, match, fx, ui) {
 var g = r.ctx;
 g.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
 rect(g, 0, 0, r.cssW, r.cssH, '#04060d');
 g.save();
 g.translate(fx.shakeX * r.scale * 0.5, fx.shakeY * r.scale * 0.5);
 if (r.backdrop) g.drawImage(r.backdrop, -PAD, -PAD, r.cssW + PAD * 2, r.cssH + PAD * 2);
 drawNetRipple(g, r, world, fx, ui);
 drawRunCue(g, r, world, ui);
 drawPressure(g, r, world);
 drawMotes(g, r, ui);
 var order = world.players.slice().sort(function (a, b) { return a.y - b.y; });
 for (var i = 0; i < order.length; i++) drawPlayer(g, r, order[i], world, ui);
 drawCharge(g, r, world, ui);
 drawBall(g, r, world.ball);
 drawEffects(g, r, fx, world);
 g.restore();
 if (fx.goalFlash > 0) {
  var col = match.lastScorerTeam === 0 ? P.home : P.away, gf = sqrt(clamp(fx.goalFlash, 0, 1));
  rect(g, 0, 0, r.cssW, r.cssH, rgrad(g, r.cssW / 2, r.cssH / 2, min(r.cssW, r.cssH) * 0.25, max(r.cssW, r.cssH) * 0.72, [0, rgba(col, 0), 0.58, rgba(col, gf * 0.1), 1, rgba(col, gf * 0.36)]));
 }
 if (match.state === 'kickoff' || match.state === 'restart') {
  circ(g, X(r, world.ball.x), Y(r, world.ball.y), 22 * r.scale, null, rgba(P.cue, 0.35 + sin(ui.time * 6) * 0.15), 2);
 }
}

FF.Render = { create: create, resize: resize, draw: draw, screenToWorld: screenToWorld, X: X, Y: Y };
})(window.FF = window.FF || {});
