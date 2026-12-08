/* Floodlight Five — pitch geometry, kits and tuning. Every gameplay number lives here. */
(function (FF) {
'use strict';

// World units are pitch pixels at scale 1. The view is the world rect the camera frames.
var FIELD = {
  w: 1120,
  h: 560,
  goalMouth: 132,
  goalDepth: 30,
  postR: 5,
  crossbarZ: 46,
  boxW: 132,
  boxH: 268,
  sixW: 52,
  sixH: 168,
  centreR: 74,
  spotDist: 96,
  cornerR: 16
};

var VIEW = { w: 1300, h: 680 };

var PALETTE = {
  night0: '#05070e',
  night1: '#0a1020',
  night2: '#121c31',
  stand0: '#0b1424',
  stand1: '#16223a',
  stand2: '#1e2d49',
  turf0: '#0f3626',
  turf1: '#0a2419',
  turfEdge: '#06180e',
  turfLit: '#5ac98c',
  chalk: '#e8fff2',
  board: '#0a1120',
  boardEdge: '#22344f',
  home: '#ffb020',
  homeDeep: '#b45f06',
  homeInk: '#2a1602',
  away: '#ff3d8b',
  awayDeep: '#a81153',
  awayInk: '#2a0413',
  ball: '#ffffff',
  ballInk: '#151b24',
  cue: '#b6ff3d',
  lane: '#4de1ff',
  good: '#3ddc84',
  warn: '#ffc53d',
  danger: '#ff3b30',
  info: '#4da6ff',
  text: '#f3ede3',
  muted: '#8496b1',
  flood: '#ffe9b8'
};

var TEAMS = [
  {
    id: 'home',
    name: 'LUMEN',
    full: 'Lumen FC',
    colour: PALETTE.home,
    deep: PALETTE.homeDeep,
    ink: PALETTE.homeInk,
    kit: 'sash',
    attacksRight: true,
    squad: [
      { n: 1, name: 'OKAFOR', role: 'GK' },
      { n: 2, name: 'VANCE', role: 'PIVOT' },
      { n: 3, name: 'RUIZ', role: 'LEFT WING' },
      { n: 4, name: 'HALDEN', role: 'RIGHT WING' },
      { n: 5, name: 'MBEKI', role: 'STRIKER' }
    ]
  },
  {
    id: 'away',
    name: 'NOCTIS',
    full: 'Noctis SC',
    colour: PALETTE.away,
    deep: PALETTE.awayDeep,
    ink: PALETTE.awayInk,
    kit: 'hoops',
    attacksRight: false,
    squad: [
      { n: 1, name: 'DRAGO', role: 'GK' },
      { n: 2, name: 'KESTREL', role: 'PIVOT' },
      { n: 3, name: 'IVARS', role: 'LEFT WING' },
      { n: 4, name: 'SOLANO', role: 'RIGHT WING' },
      { n: 5, name: 'BRENN', role: 'STRIKER' }
    ]
  }
];

// Diamond shape: keeper, pivot, two wings, striker. Slots are fractions of the pitch,
// written for a side attacking to the right and mirrored for the other.
var FORMATION = [
  { role: 'GK', x: 0.045, y: 0.50 },
  { role: 'PIVOT', x: 0.255, y: 0.50 },
  { role: 'LEFT WING', x: 0.435, y: 0.235 },
  { role: 'RIGHT WING', x: 0.435, y: 0.765 },
  { role: 'STRIKER', x: 0.615, y: 0.50 }
];

var PLAYER = {
  r: 12,
  walk: 176,
  sprint: 256,
  accel: 1500,
  decel: 1750,
  turnRate: 13,
  controlR: 21,
  controlZ: 26,
  tackleR: 27,
  staminaMax: 100,
  sprintDrain: 17,
  runDrain: 4.2,
  idleRegen: 8.5,
  walkRegen: 2.4,
  tiredAt: 26,
  tiredFactor: 0.76,
  stunTime: 0.34
};

var BALL = {
  r: 7,
  groundDrag: 1.02,
  rollResist: 30,
  airDrag: 0.16,
  gravity: 640,
  bounce: 0.46,
  boardBounce: 0.62,
  postBounce: 0.72,
  passSpeed: 565,
  leadSpeed: 625,
  shotMin: 790,
  shotMax: 1180,
  shotLift: 132,
  shotLiftMax: 250,
  spinDamp: 3.4,
  maxSpeed: 1400
};

var RUN = {
  life: 3.4,
  leadMin: 70,
  leadMax: 250,
  laneRadius: 46,
  reactDelay: 0.34,
  speedBoost: 1.24,
  minCallDist: 70,
  maxCallDist: 620
};

var MATCH = {
  seconds: 120,
  kickoffWait: 1.5,
  goalWait: 2.9,
  restartWait: 1.0,
  step: 1 / 120,
  maxStepsPerFrame: 8
};

var LEVELS = {
  casual: { react: 0.52, press: 0.62, mark: 0.72, shot: 0.66, speed: 0.92, label: 'CASUAL' },
  club: { react: 0.34, press: 0.82, mark: 0.88, shot: 0.82, speed: 1.0, label: 'CLUB' },
  pro: { react: 0.2, press: 1.0, mark: 1.0, shot: 0.95, speed: 1.06, label: 'PRO' }
};

var FONT = {
  display: 'Bahnschrift, "DIN Alternate", "Franklin Gothic Medium", "Arial Narrow", sans-serif',
  body: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  mono: '"Cascadia Mono", Consolas, ui-monospace, monospace'
};

FF.FIELD = FIELD;
FF.VIEW = VIEW;
FF.PALETTE = PALETTE;
FF.TEAMS = TEAMS;
FF.FORMATION = FORMATION;
FF.PLAYER = PLAYER;
FF.BALL = BALL;
FF.RUN = RUN;
FF.MATCH = MATCH;
FF.LEVELS = LEVELS;
FF.FONT = FONT;
})(window.FF = window.FF || {});