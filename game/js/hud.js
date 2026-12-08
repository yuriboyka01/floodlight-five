/* Floodlight Five — broadcast HUD: scoreboard, clock, cue card, player plate and banners. */
(function (FF) {
'use strict';

var TEAMS = FF.TEAMS, MATCH = FF.MATCH, P = FF.PALETTE;
var clamp = FF.clamp, formatClock = FF.formatClock;
function id(s) { return document.getElementById(s); }
function tg(el, c, v) { el.classList.toggle(c, v); }
function tx(el, v) { el.textContent = v; }

function create() {
 return {
  scoreHome: id('score-home'), scoreAway: id('score-away'),
  clock: id('clock'), period: id('period'), clockFill: id('clockfill'),
  possHome: id('poss-home'), possAway: id('poss-away'), possNum: id('poss-num'),
  homeShots: id('home-shots'), homeThrough: id('home-through'),
  awayShots: id('away-shots'), awaySaves: id('away-saves'),
  cueCard: id('cuecard'), cueName: id('cue-name'), cueFill: id('cue-lane-fill'), cueState: id('cue-state'), cuePass: id('cue-pass'),
  plateNum: id('plate-num'), plateName: id('plate-name'), plateRole: id('plate-role'),
  staminaFill: id('stamina-fill'), stamina: document.querySelector('.stamina'),
  charge: id('charge'), chargeFill: id('charge-fill'),
  legend: id('legend'), dockHint: id('dock-hint'),
  banner: id('banner'), bannerCard: id('banner-card'), status: id('status'),
  soundBtn: id('btn-sound'), soundLabel: id('sound-label'),
  pauseBtn: id('btn-pause'), pauseLabel: id('pause-label'),
  restartBtn: id('btn-restart'), difficulty: id('sel-difficulty'), tempo: id('sel-tempo'),
  lastScore: [0, 0], bannerKey: '', dockHintKey: '', countdownEl: null, statusText: ''
 };
}

function popScore(el) {
 el.classList.remove('is-pop');
 void el.offsetWidth;
 el.classList.add('is-pop');
 window.setTimeout(function () { el.classList.remove('is-pop'); }, 220);
}

function setStatus(hud, text) {
 if (hud.statusText === text) return;
 hud.statusText = text;
 tx(hud.status, text);
}

function row(label, h, a) {
 return '<div class="row"><span class="sv sv--h">' + h + '</span><dt>' + label + '</dt><span class="sv sv--a">' + a + '</span></div>';
}

function card(kicker, title, cls, body, extra) {
 return '<p class="banner-kicker">' + kicker + '</p><h2 class="banner-title banner-title--' + cls + '"' + (extra || '') + '>' + title + '</h2>' + body;
}

function fullTimeCard(match) {
 var h = match.score[0], a = match.score[1], sh = match.stats[0], sa = match.stats[1];
 var poss = FF.Match.possessionPercent(match);
 var mvp = match.lastScorer ? '#' + match.lastScorer.number + ' ' + match.lastScorer.name : '';
 return card('FULL TIME · NIGHT LEAGUE', h === a ? 'DRAW' : h > a ? 'LUMEN WIN' : 'NOCTIS WIN', h === a ? 'neutral' : h > a ? 'home' : 'away',
  '<div class="result-score"><span class="rs-home">' + h + '</span><span class="rs-dash">–</span><span class="rs-away">' + a + '</span></div>' +
  '<dl class="statgrid">' + row('SHOTS', sh.shots, sa.shots) + row('ON TARGET', sh.onTarget, sa.onTarget) +
  row('LINE-BREAK PASSES', sh.throughBalls, sa.throughBalls) + row('TACKLES WON', sh.tackles, sa.tackles) +
  row('SAVES', sh.saves, sa.saves) + row('CORNERS', sh.corners, sa.corners) + row('POSSESSION %', poss[0], poss[1]) + '</dl>' +
  '<p class="banner-sub">' + (mvp ? 'Last word: <b>' + mvp + '</b>' : 'No one found the net. The lights stay on.') + '</p>' +
  '<div class="banner-actions"><button type="button" class="solid-btn" data-act="restart">PLAY AGAIN</button>' +
  '<button type="button" class="solid-btn solid-btn--ghost" data-act="resume">VIEW PITCH</button></div>' +
  '<p class="hintline">or press <kbd>R</kbd> to run it back</p>');
}

function goalCard(match) {
 var t = match.lastScorerTeam, s = match.lastScorer;
 return card(TEAMS[t].full.toUpperCase(), 'GOAL', t ? 'away' : 'home',
  (s ? '<p class="banner-sub"><b>#' + s.number + ' ' + s.name + '</b> · ' + match.score[0] + ' – ' + match.score[1] + '</p>' : '') +
  '<p class="hintline">' + TEAMS[1 - t].full + ' restart</p>');
}

function kickoffCard(match) {
 return '<p class="banner-kicker">FLOODLIGHT FIVE · NIGHT LEAGUE</p><div class="countdown" id="countdown">3</div>' +
  '<h2 class="banner-title banner-title--neutral">KICK OFF</h2>' +
  '<p class="banner-sub">' + TEAMS[match.kickingTeam].full + ' to start · ' + formatClock(MATCH.seconds) + ' on the clock</p>' +
  '<p class="hintline"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span><span><kbd>Space</kbd> pass</span><span><kbd>K</kbd> shoot</span><span><kbd>Click</kbd> call a teammate into space</span></p>';
}

function restartCard(match) {
 var r = match.restart, t = r ? (r.kind === 'corner' ? 1 - r.defendingTeam : r.defendingTeam) : 0;
 return card(TEAMS[t].full.toUpperCase(), match.headline, 'neutral', '<p class="banner-sub">Ball out — play resets in a beat</p>', ' style="font-size:40px"');
}

function pauseCard() {
 return card('MATCH HELD', 'PAUSED', 'neutral',
  '<p class="banner-sub">The floodlights wait.</p>' +
  '<div class="banner-actions"><button type="button" class="solid-btn" data-act="resume">RESUME</button>' +
  '<button type="button" class="solid-btn solid-btn--ghost" data-act="restart">RESTART</button></div>' +
  '<p class="hintline"><kbd>P</kbd> resume · <kbd>R</kbd> restart · <kbd>M</kbd> sound</p>');
}

function syncBanner(hud, match, ui) {
 var kind = ui.paused ? 'pause' : match.state;
 // Align goal chyron entry (~0.55s) with active ?shot=goal burst (~0.90s).
 if (kind === 'goal' && match.timer > MATCH.goalWait - 0.55) kind = 'live';
 var soft = kind === 'kickoff' || kind === 'restart' || kind === 'goal';
 var key = kind + '|' + match.score[0] + '|' + match.score[1] + '|' + (match.restart ? match.restart.kind : '') + '|' + match.lastScorerTeam;
 if (key !== hud.bannerKey) {
  hud.bannerKey = key;
  if (kind === 'live') {
   hud.banner.hidden = true;
   hud.bannerCard.innerHTML = '';
   hud.countdownEl = null;
  } else {
   hud.banner.hidden = false;
   tg(hud.banner, 'banner--soft', soft);
   tg(hud.banner, 'banner--goal', kind === 'goal');
   tg(hud.banner, 'banner--away', kind === 'goal' && match.lastScorerTeam === 1);
   tg(hud.banner, 'banner--fulltime', kind === 'fulltime');
   hud.bannerCard.innerHTML =
    kind === 'pause' ? pauseCard() : kind === 'fulltime' ? fullTimeCard(match) :
    kind === 'goal' ? goalCard(match) : kind === 'restart' ? restartCard(match) : kickoffCard(match);
   hud.countdownEl = id('countdown');
  }
 }
 if (hud.countdownEl && kind === 'kickoff') tx(hud.countdownEl, String(Math.max(1, Math.ceil(match.timer))));
}

function syncCueCard(hud, world) {
 var run = world.calledRun;
 if (!run || !run.runner.runTarget) {
  if (!hud.cueCard.hidden) hud.cueCard.hidden = true;
  return;
 }
 if (hud.cueCard.hidden) hud.cueCard.hidden = false;
 var open = run.openness;
 tx(hud.cueName, '#' + run.runner.number + ' ' + run.runner.name);
 hud.cueFill.style.width = (open * 100).toFixed(1) + '%';
 hud.cueFill.style.background = open > 0.62 ? P.cue : open > 0.3 ? P.warn : P.danger;
 tg(hud.cueCard, 'is-closing', open <= 0.62 && open > 0.3);
 tg(hud.cueCard, 'is-shut', open <= 0.3);
 tx(hud.cueState, open > 0.62 ? 'LANE OPEN' : open > 0.3 ? 'CLOSING' : 'SHUT');
 var hasPoss = !!(world.ball.owner && world.ball.owner.team === 0 && world.ball.owner !== run.runner);
 hud.cuePass.hidden = !(open > 0.62 && hasPoss);
}

function sync(hud, world, match, ui) {
 if (match.score[0] !== hud.lastScore[0]) { tx(hud.scoreHome, match.score[0]); popScore(hud.scoreHome); }
 if (match.score[1] !== hud.lastScore[1]) { tx(hud.scoreAway, match.score[1]); popScore(hud.scoreAway); }
 hud.lastScore[0] = match.score[0];
 hud.lastScore[1] = match.score[1];
 tx(hud.clock, formatClock(match.clock));
 tg(hud.clock, 'is-urgent', MATCH.seconds - match.clock <= 15 && match.state === 'live');
 hud.clockFill.style.width = (clamp(match.clock / MATCH.seconds, 0, 1) * 100).toFixed(2) + '%';
 tx(hud.period, ui.paused ? 'PAUSED' : match.state === 'live' ? 'LIVE' : match.headline);
 tg(hud.period, 'is-live', match.state === 'live' && !ui.paused);
 var poss = FF.Match.possessionPercent(match);
 hud.possHome.style.width = poss[0] + '%';
 hud.possAway.style.width = poss[1] + '%';
 tx(hud.possNum, poss[0] + ' / ' + poss[1]);
 tx(hud.homeShots, match.stats[0].shots);
 tx(hud.homeThrough, match.stats[0].throughBalls);
 tx(hud.awayShots, match.stats[1].shots);
 tx(hud.awaySaves, match.stats[1].saves);
 var p = world.controlled;
 if (p) {
  tx(hud.plateNum, p.number);
  tx(hud.plateName, p.name);
  tx(hud.plateRole, p.role + ' · ' + TEAMS[p.team].name);
  var st = p.stamina / FF.PLAYER.staminaMax;
  hud.staminaFill.style.width = (st * 100).toFixed(1) + '%';
  tg(hud.stamina, 'is-low', st < 0.28);
 }
 hud.charge.hidden = !ui.charging;
 if (ui.charging) hud.chargeFill.style.width = (ui.charge * 100).toFixed(1) + '%';
 var quiet = match.state === 'live' && !ui.paused;
 tg(hud.legend, 'is-quiet', quiet);
 hud.dockHint.hidden = !quiet;
 if (quiet) {
  var run = world.calledRun, hasBall = !!(world.ball.owner && world.ball.owner.team === 0);
  var hk = (run && run.runner.runTarget && run.openness > 0.62 && hasBall) ? 'pass' : 'run';
  if (hk !== hud.dockHintKey) {
   hud.dockHintKey = hk;
   hud.dockHint.innerHTML = hk === 'pass'
    ? '<span class="dh-hot"><kbd>Space</kbd> to slide pass</span> · <kbd>K</kbd> shoot'
    : '<kbd>Click</kbd> pitch to call a run · <kbd>Space</kbd> to slide pass';
  }
 }
 tg(hud.pauseBtn, 'is-paused', ui.paused);
 tx(hud.pauseLabel, ui.paused ? 'RESUME' : 'PAUSE');
 tg(hud.soundBtn, 'is-on', !ui.muted);
 hud.soundBtn.setAttribute('aria-pressed', String(!ui.muted));
 tx(hud.soundLabel, ui.muted ? 'MUTED' : 'SOUND ON');
 syncCueCard(hud, world);
 syncBanner(hud, match, ui);
 setStatus(hud, match.state === 'live'
  ? TEAMS[0].name + ' ' + match.score[0] + ', ' + TEAMS[1].name + ' ' + match.score[1] + ', ' + formatClock(match.clock)
  : match.headline + (match.detail ? ' — ' + match.detail : ''));
}

FF.Hud = { create: create, sync: sync, setStatus: setStatus };
})(window.FF = window.FF || {});
