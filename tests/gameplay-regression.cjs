'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const window = { FF: {}, requestAnimationFrame() {} };
const FF = window.FF;
const noop = () => {};
FF.Effects = new Proxy({}, { get: () => noop });
const context = vm.createContext({ window, URLSearchParams, console });

for (const file of [
  'config.js',
  'util.js',
  'entities.js',
  'physics.js',
  'tactics.js',
  'match.js',
  'game.js',
]) {
  vm.runInContext(fs.readFileSync(path.join(root, 'game', 'js', file), 'utf8'), context, { filename: file });
}

const seeds = [7, 29, 101];
const levels = ['casual', 'club', 'pro'];
const baseline = {
  casual: { goals: 16, shots: 105, saves: 70, throughBalls: 9, shotsWithin80: 71, shotsWithinTwoSecondsOfSave: 55 },
  club: { goals: 30, shots: 114, saves: 69, throughBalls: 4, shotsWithin80: 76, shotsWithinTwoSecondsOfSave: 59 },
  pro: { goals: 29, shots: 111, saves: 70, throughBalls: 8, shotsWithin80: 69, shotsWithinTwoSecondsOfSave: 61 },
};

function runMatch(seed, level) {
  const rng = new FF.Rng(seed);
  const world = {
    players: FF.createSquads(),
    ball: FF.createBall(),
    rng,
    events: [],
    controlled: null,
    calledRun: null,
    level: FF.LEVELS[level],
    possessingTeam: -1,
    interceptor: null,
    interceptPoint: null,
    autoHome: true,
    celebrate: null,
  };
  world.controlled = FF.Match.strikerOf(world, 0);

  const game = Object.create(FF.Game.prototype);
  game.cfg = { seed, level, autoplay: true };
  game.rng = rng;
  game.world = world;
  game.match = FF.Match.create();
  game.ui = {
    time: 0, paused: false, muted: true, charging: false, charge: 0, aim: null,
    tempo: 1, reduced: true, switchTimer: 0, exciteTimer: 0, excitement: 0.1, manualLock: 0,
  };
  game.fx = { popups: [] };
  game.audio = new Proxy({}, { get: () => noop });
  game.simTime = 0;
  game.telemetry = [];
  FF.Match.reset(game.match, world, 0);

  const processEvents = game.processEvents;
  game.processEvents = function () {
    for (const event of world.events) {
      if (event.type === 'save') {
        this.telemetry.push({ type: 'save', clock: this.match.clock, team: event.player.team });
      } else if (event.type === 'aiKick' && event.kind === 'shot') {
        const goalX = FF.targetGoalX(event.player.team);
        this.telemetry.push({
          type: 'shot',
          clock: this.match.clock,
          team: event.player.team,
          distance: FF.dist(event.player.x, event.player.y, goalX, FF.FIELD.h / 2),
        });
      }
    }
    processEvents.call(this);
  };

  const maxSteps = Math.ceil((FF.MATCH.seconds * 2 + 30) / FF.MATCH.step);
  for (let i = 0; i < maxSteps && !game.match.ended; i++) game.step(FF.MATCH.step);
  if (!game.match.ended) {
    throw new Error(`Seed ${seed} (${level}) did not reach full time: ${game.match.state}, clock ${game.match.clock}, sim ${game.simTime}`);
  }

  const totals = game.match.stats.reduce((total, stats) => {
    for (const key of ['goals', 'shots', 'onTarget', 'saves', 'passes', 'throughBalls', 'tackles', 'corners', 'possession']) {
      total[key] += stats[key];
    }
    return total;
  }, { goals: 0, shots: 0, onTarget: 0, saves: 0, passes: 0, throughBalls: 0, tackles: 0, corners: 0, possession: 0 });

  const saves = game.telemetry.filter(event => event.type === 'save');
  const shots = game.telemetry.filter(event => event.type === 'shot');
  for (const distance of [80, 110, 150]) {
    totals[`shotsWithin${distance}`] = shots.filter(event => event.distance <= distance).length;
  }
  totals.shotsWithinTwoSecondsOfSave = shots.filter(shot =>
    saves.some(save => shot.team !== save.team && shot.clock >= save.clock && shot.clock - save.clock < 2)
  ).length;
  totals.score = game.match.score.slice();
  return totals;
}

function collectStats() {
  return Object.fromEntries(levels.map(level => [
    level,
    seeds.map(seed => ({ seed, ...runMatch(seed, level) })),
  ]));
}

function carrierDecision({ x, y, runnerX, runnerY, keeperY, rngChance }) {
  const players = FF.createSquads();
  const carrier = players[4];
  carrier.x = x;
  carrier.y = y;
  carrier.aiTimer = 0;
  carrier.shield = 0;
  const runner = players[2];
  runner.x = runnerX;
  runner.y = runnerY;
  players[5].x = FF.FIELD.w - 26;
  players[5].y = keeperY ?? FF.FIELD.h / 2;
  for (let i = 6; i < players.length; i++) {
    players[i].x = 820;
    players[i].y = i % 2 ? 40 : FF.FIELD.h - 40;
  }
  const ball = FF.createBall();
  ball.x = carrier.x;
  ball.y = carrier.y;
  ball.owner = carrier;
  ball.lastTouchTeam = 0;
  const world = {
    players,
    ball,
    rng: { chance: rngChance, range: () => 0 },
    events: [],
    controlled: null,
    calledRun: null,
    level: FF.LEVELS.club,
    possessingTeam: 0,
    interceptor: null,
    interceptPoint: null,
    autoHome: true,
  };
  const candidate = FF.Tactics.throughBall(carrier, world);
  FF.Tactics.update(world, 1 / 120);
  return {
    kinds: world.events.filter(event => event.type === 'aiKick').map(event => event.kind),
    candidate: candidate && candidate.score,
  };
}

if (process.argv.includes('--stats')) {
  console.log(JSON.stringify(collectStats(), null, 2));
}

if (!process.argv.includes('--stats')) {
  test('high-quality lead-ball opportunities are not discarded by a random gate', () => {
    const decision = carrierDecision({
      x: 520, y: 280, runnerX: 690, runnerY: 200, rngChance: () => false,
    });
    assert.ok(decision.kinds.includes('lead'), `expected a lead pass, got ${JSON.stringify(decision)}`);
  });

  test('a point-blank carrier chooses the clear lead lane instead of shooting into the keeper', () => {
    const decision = carrierDecision({
      x: 1030, y: 280, runnerX: 1090, runnerY: 200, keeperY: 350, rngChance: () => true,
    });
    assert.ok(decision.kinds.includes('lead'), `expected a lead pass, got ${JSON.stringify(decision)}`);
    assert.ok(!decision.kinds.includes('shot'), `unexpected point-blank shot: ${decision.kinds}`);
  });

  test('seeded match statistics reduce point-blank and post-save shots while increasing through-balls', () => {
    const results = collectStats();
    for (const level of levels) {
      const total = results[level].reduce((sum, match) => {
        for (const key of ['goals', 'shots', 'throughBalls', 'shotsWithin80', 'shotsWithinTwoSecondsOfSave']) sum[key] += match[key];
        return sum;
      }, { goals: 0, shots: 0, throughBalls: 0, shotsWithin80: 0, shotsWithinTwoSecondsOfSave: 0 });
      const before = baseline[level];
      assert.ok(total.goals >= before.goals * 0.4,
        `${level}: expected goals not to fall below 40% of baseline (${before.goals}), got ${total.goals}`);
      assert.ok(total.shots < before.shots, `${level}: expected fewer shots than ${before.shots}, got ${total.shots}`);
      assert.ok(total.shots >= before.shots * 0.3,
        `${level}: shot volume fell below 30% of baseline (${before.shots}), got ${total.shots}`);
      assert.ok(total.shotsWithin80 < before.shotsWithin80 * 0.75,
        `${level}: expected fewer point-blank shots than ${before.shots}, got ${total.shotsWithin80}`);
      assert.ok(total.shotsWithinTwoSecondsOfSave < before.shotsWithinTwoSecondsOfSave * 0.5,
        `${level}: expected fewer post-save shots than ${before.shotsWithinTwoSecondsOfSave}, got ${total.shotsWithinTwoSecondsOfSave}`);
      assert.ok(total.throughBalls > before.throughBalls,
        `${level}: expected more through-balls than ${before.throughBalls}, got ${total.throughBalls}`);
    }
  });

  test('same seed and difficulty reproduce identical match statistics', () => {
    assert.deepEqual(runMatch(7, 'club'), runMatch(7, 'club'));
  });
}

module.exports = { collectStats, runMatch, seeds, levels };
