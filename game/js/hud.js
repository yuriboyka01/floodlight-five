/* Floodlight Five — the broadcast furniture: scoreboard, clock, cue card, player plate and match cards. */
(function (FF) {
'use strict';

var TEAMS = FF.TEAMS, MATCH = FF.MATCH, P = FF.PALETTE;
var clamp = FF.clamp, formatClock = FF.formatClock;

function id(name) { return document.getElementById(name); }

function create() {
  return {
    scoreHome: id('score-home'), scoreAway: id('score-away'),
    clock: id('clock'), period: id('period'), clockFill: id('clockfill'),
    possHome: id('poss-home'), possAway: id('poss-away'), possNum: id('poss-num'),
    homeShots: id('home-shots'), homeThrough: id('home-through'),
    awayShots: id('away-shots'), awaySaves: id('away-saves'),
    cueCard: id('cuecard'), cueName: id('cue-name'), cueFill: id('cue-lane-fill'), cueState: id('cue-state'),
    plateNum: id('plate-num'), plateName: id('plate-name'), plateRole: id('plate-role'),
    staminaFill: id('stamina-fill'), stamina: document.querySelector('.stamina'),
    charge: id('charge'), chargeFill: id('charge-fill'),
    legend: id('legend'),
    banner: id('banner'), bannerCard: id('banner-card'),
    status: id('status'),
    soundBtn: id('btn-sound'), soundLabel: id('sound-label'),
    pauseBtn: id('btn-pause'), pauseLabel: id('pause-label'),
    restartBtn: id('btn-restart'),
    difficulty: id('sel-difficulty'), tempo: id('sel-tempo'),
    lastScore: [0, 0],
    bannerKey: '',
    countdownEl: null,
    statusText: ''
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
  hud.status.textContent = text;
}

function statRow(label, home, away) {
  return '<div class="row"><span class="sv sv--h">' + home + '</span><dt>' + label + '</dt><span class="sv sv--a">' + away + '</span></div>';
}

function fullTimeCard(hud, match) {
  var h = match.score[0], a = match.score[1];
  var sh = match.stats[0], sa = match.stats[1];
  var poss = FF.Match.possessionPercent(match);
  var verdict = h === a ? 'DRAW' : h > a ? 'LUMEN WIN' : 'NOCTIS WIN';
  var cls = h === a ? 'banner-title--neutral' : h > a ? 'banner-title--home' : 'banner-title--away';
  var mvp = match.lastScorer ? '#' + match.lastScorer.number + ' ' + match.lastScorer.name : null;
  return '' +
    '<p class="banner-kicker">FULL TIME · NIGHT LEAGUE</p>' +
    '<h2 class="banner-title ' + cls + '">' + verdict + '</h2>' +
    '<div class="result-score"><span class="rs-home">' + h + '</span><span class="rs-dash">–</span><span class="rs-away">' + a + '</span></div>' +
    '<dl class="statgrid">' +
    statRow('SHOTS', sh.shots, sa.shots) +
    statRow('ON TARGET', sh.onTarget, sa.onTarget) +
    statRow('LINE-BREAK PASSES', sh.throughBalls, sa.throughBalls) +
    statRow('TACKLES WON', sh.tackles, sa.tackles) +
    statRow('SAVES', sh.saves, sa.saves) +
    statRow('CORNERS', sh.corners, sa.corners) +
    statRow('POSSESSION %', poss[0], poss[1]) +
    '</dl>' +
    (mvp ? '<p class="banner-sub">Last word: <b>' + mvp + '</b></p>' : '<p class="banner-sub">No one found the net. The lights stay on.</p>') +
    '<div class="banner-actions"><button type="button" class="solid-btn" data-act="restart">PLAY AGAIN</button>' +
    '<button type="button" class="solid-btn solid-btn--ghost" data-act="resume">VIEW PITCH</button></div>' +
    '<p class="hintline">or press <kbd>R</kbd> to run it back</p>';
}

function goalCard(match) {
  var team = match.lastScorerTeam;
  var cls = team === 0 ? 'banner-title--home' : 'banner-title--away';
  var scorer = match.lastScorer;
  return '' +
    '<p class="banner-kicker">' + TEAMS[team].full.toUpperCase() + '</p>' +
    '<h2 class="banner-title ' + cls + '">GOAL</h2>' +
    (scorer ? '<p class="banner-sub"><b>#' + scorer.number + ' ' + scorer.name + '</b> · ' + match.score[0] + ' – ' + match.score[1] + '</p>' : '') +
    '<p class="hintline">' + TEAMS[1 - team].full + ' restart</p>';
}

function kickoffCard(match) {
  return '' +
    '<p class="banner-kicker">FLOODLIGHT FIVE · NIGHT LEAGUE</p>' +
    '<div class="countdown" id="countdown">3</div>' +
    '<h2 class="banner-title banner-title--neutral">KICK OFF</h2>' +
    '<p class="banner-sub">' + TEAMS[match.kickingTeam].full + ' to start · ' + formatClock(MATCH.seconds) + ' on the clock</p>' +
    '<p class="hintline"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move &nbsp;·&nbsp; <kbd>Space</kbd> pass &nbsp;·&nbsp; <kbd>K</kbd> shoot &nbsp;·&nbsp; <kbd>Click</kbd> call a teammate into space</p>';
}

function restartCard(match) {
  var team = match.restart ? (match.restart.kind === 'corner' ? 1 - match.restart.defendingTeam : match.restart.defendingTeam) : 0;
  return '' +
    '<p class="banner-kicker">' + TEAMS[team].full.toUpperCase() + '</p>' +
    '<h2 class="banner-title banner-title--neutral" style="font-size:40px">' + match.headline + '</h2>' +
    '<p class="banner-sub">Ball out — play resets in a beat</p>';
}

function pauseCard() {
  return '' +
    '<p class="banner-kicker">MATCH HELD</p>' +
    '<h2 class="banner-title banner-title--neutral">PAUSED</h2>' +
    '<p class="banner-sub">The floodlights wait.</p>' +
    '<div class="banner-actions"><button type="button" class="solid-btn" data-act="resume">RESUME</button>' +
    '<button type="button" class="solid-btn solid-btn--ghost" data-act="restart">RESTART</button></div>' +
    '<p class="hintline"><kbd>P</kbd> resume · <kbd>R</kbd> restart · <kbd>M</kbd> sound</p>';
}

function syncBanner(hud, world, match, ui) {
  var kind = ui.paused ? 'pause' : match.state;
  // Let the burst and the confetti land before the card covers the pitch.
  if (kind === 'goal' && match.timer > MATCH.goalWait - 0.85) kind = 'live';
  var soft = kind === 'kickoff' || kind === 'restart' || kind === 'goal';
  var key = kind + '|' + match.score[0] + '|' + match.score[1] + '|' + (match.restart ? match.restart.kind : '');
  if (key !== hud.bannerKey) {
    hud.bannerKey = key;
    if (kind === 'live') {
      hud.banner.hidden = true;
      hud.bannerCard.innerHTML = '';
      hud.countdownEl = null;
    } else {
      hud.banner.hidden = false;
      hud.banner.classList.toggle('banner--soft', soft);
      hud.banner.classList.toggle('banner--goal', kind === 'goal');
      hud.bannerCard.innerHTML =
        kind === 'pause' ? pauseCard() :
        kind === 'fulltime' ? fullTimeCard(hud, match) :
        kind === 'goal' ? goalCard(match) :
        kind === 'restart' ? restartCard(match) :
        kickoffCard(match);
      hud.countdownEl = document.getElementById('countdown');
    }
  }
  if (hud.countdownEl && kind === 'kickoff') {
    hud.countdownEl.textContent = String(Math.max(1, Math.ceil(match.timer)));
  }
}

function syncCueCard(hud, world) {
  var run = world.calledRun;
  if (!run || !run.runner.runTarget) {
    if (!hud.cueCard.hidden) hud.cueCard.hidden = true;
    return;
  }
  if (hud.cueCard.hidden) hud.cueCard.hidden = false;
  var open = run.openness;
  hud.cueName.textContent = '#' + run.runner.number + ' ' + run.runner.name;
  hud.cueFill.style.width = (open * 100).toFixed(1) + '%';
  hud.cueFill.style.background = open > 0.62 ? P.cue : open > 0.3 ? P.warn : P.danger;
  hud.cueCard.classList.toggle('is-closing', open <= 0.62 && open > 0.3);
  hud.cueCard.classList.toggle('is-shut', open <= 0.3);
  hud.cueState.textContent = open > 0.62 ? 'LANE OPEN' : open > 0.3 ? 'CLOSING' : 'SHUT';
}

function sync(hud, world, match, ui) {
  if (match.score[0] !== hud.lastScore[0]) { hud.scoreHome.textContent = match.score[0]; popScore(hud.scoreHome); }
  if (match.score[1] !== hud.lastScore[1]) { hud.scoreAway.textContent = match.score[1]; popScore(hud.scoreAway); }
  hud.lastScore[0] = match.score[0];
  hud.lastScore[1] = match.score[1];
  hud.clock.textContent = formatClock(match.clock);
  var remaining = MATCH.seconds - match.clock;
  hud.clock.classList.toggle('is-urgent', remaining <= 15 && match.state === 'live');
  hud.clockFill.style.width = (clamp(match.clock / MATCH.seconds, 0, 1) * 100).toFixed(2) + '%';
  var label = ui.paused ? 'PAUSED' : match.state === 'live' ? 'LIVE' : match.headline;
  hud.period.textContent = label;
  hud.period.classList.toggle('is-live', match.state === 'live' && !ui.paused);
  var poss = FF.Match.possessionPercent(match);
  hud.possHome.style.width = poss[0] + '%';
  hud.possAway.style.width = poss[1] + '%';
  hud.possNum.textContent = poss[0] + ' / ' + poss[1];
  hud.homeShots.textContent = match.stats[0].shots;
  hud.homeThrough.textContent = match.stats[0].throughBalls;
  hud.awayShots.textContent = match.stats[1].shots;
  hud.awaySaves.textContent = match.stats[1].saves;
  var p = world.controlled;
  if (p) {
    hud.plateNum.textContent = p.number;
    hud.plateName.textContent = p.name;
    hud.plateRole.textContent = p.role + ' · ' + TEAMS[p.team].name;
    var st = p.stamina / FF.PLAYER.staminaMax;
    hud.staminaFill.style.width = (st * 100).toFixed(1) + '%';
    hud.stamina.classList.toggle('is-low', st < 0.28);
  }
  hud.charge.hidden = !ui.charging;
  if (ui.charging) hud.chargeFill.style.width = (ui.charge * 100).toFixed(1) + '%';
  hud.legend.classList.toggle('is-quiet', match.state === 'live' && !ui.paused);
  hud.pauseBtn.classList.toggle('is-paused', ui.paused);
  hud.pauseLabel.textContent = ui.paused ? 'RESUME' : 'PAUSE';
  hud.soundBtn.classList.toggle('is-on', !ui.muted);
  hud.soundBtn.setAttribute('aria-pressed', String(!ui.muted));
  hud.soundLabel.textContent = ui.muted ? 'MUTED' : 'SOUND ON';
  syncCueCard(hud, world);
  syncBanner(hud, world, match, ui);
  var spoken = match.state === 'live'
    ? TEAMS[0].name + ' ' + match.score[0] + ', ' + TEAMS[1].name + ' ' + match.score[1] + ', ' + formatClock(match.clock)
    : match.headline + (match.detail ? ' — ' + match.detail : '');
  setStatus(hud, spoken);
}

FF.Hud = { create: create, sync: sync, setStatus: setStatus };
})(window.FF = window.FF || {});