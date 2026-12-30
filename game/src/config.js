// Aurora House — Curling Club: shared constants and team definitions.
'use strict';
window.AuroraCurling = window.AuroraCurling || {};

AuroraCurling.CONFIG = {
  sheet: {
    hackX: 5,          // delivery point
    nearHogX: 21,
    farHogX: 67,       // a thrown stone must cross this line untouched
    houseX: 83,        // button (centre of the house)
    houseY: 0,
    houseRadius: 6,    // 12-foot ring, in sheet units
    teeX: 83,
    backX: 91,
    halfWidth: 7.4,    // side boards at y = +/- halfWidth
    minX: 0,
    maxX: 96
  },
  stoneRadius: 0.58,
  frictionDecel: 1.12,     // sheet units / s^2 on clean ice
  curlStrength: 0.105,     // lateral accel scale; grows as the stone slows
  restitution: 0.93,       // stone-on-stone elasticity
  stonesPerTeam: 6,
  endsInMatch: 6,
  weight: { min: 9.2, max: 21.5, draw: 13.25, guard: 11.45, takeout: 18.6 },
  sweep: { frictionFactor: 0.76, curlFactor: 0.42, powerDrain: 24, powerRegen: 16 },
  teams: {
    player: { id: 'player', name: 'Crimson', skip: 'You', color: '#c8102e', dark: '#7d0a1e', light: '#ff5a6e' },
    ai:     { id: 'ai',     name: 'Amber',   skip: 'Amber skip', color: '#e8a013', dark: '#9a6408', light: '#ffd25e' }
  },
  difficulties: {
    club:  { label: 'Club',  angleError: 0.011, speedError: 0.55, candidates: 14 },
    pro:   { label: 'Pro',   angleError: 0.0055, speedError: 0.28, candidates: 30 },
    elite: { label: 'Elite', angleError: 0.0022, speedError: 0.13, candidates: 52 }
  }
};
