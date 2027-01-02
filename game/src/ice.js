// Ice conditions: keen runs long, heavy grabs early, swingy bends
// late. The profile scales friction and curl in the physics step, so
// preview, coach and AI solver read the ice the stone slides on.
import { powerToSpeed, speedToPower } from './config.js';

export const ICE_CONDITIONS = [
  {
    id: 'standard',
    name: 'STANDARD',
    tagline: 'Championship pebble, honest weight',
    frictionScale: 1.0,
    curlScale: 1.0,
    temperatureC: -4.5,
  },
  {
    id: 'keen',
    name: 'KEEN',
    tagline: 'Fast, polished ice — stones run long',
    frictionScale: 0.82,
    curlScale: 0.88,
    temperatureC: -6.0,
  },
  {
    id: 'heavy',
    name: 'HEAVY',
    tagline: 'Slow, frosty sheet — hit it harder',
    frictionScale: 1.18,
    curlScale: 1.1,
    temperatureC: -2.5,
  },
  {
    id: 'swingy',
    name: 'SWINGY',
    tagline: 'Big late curl — aim wide of the broom',
    frictionScale: 0.95,
    curlScale: 1.48,
    temperatureC: -5.0,
  },
];

export function iceConditionAt(index) {
  const n = ICE_CONDITIONS.length;
  return ICE_CONDITIONS[((index % n) + n) % n];
}

export function nextIceIndex(index) {
  return (index + 1) % ICE_CONDITIONS.length;
}

// The power that carries the same distance on this ice as `basePower`
// carries on standard ice. Stopping distance grows with speed squared and
// shrinks with friction, so the release speed scales with the square
// root of the friction change. Used for the power-meter zone ticks so
// GUARD / DRAW / TAKEOUT stay honest when the ice changes.
export function powerForIce(basePower, ice) {
  const speed = powerToSpeed(basePower) * Math.sqrt(ice.frictionScale);
  return Math.max(5, Math.min(100, speedToPower(speed)));
}

export function powerGuideForIce(ice) {
  return {
    guard: powerForIce(34, ice),
    draw: powerForIce(46, ice),
    takeout: powerForIce(80, ice),
  };
}

// A one-line scouting report for the match-centre panel and title screen.
export function describeIce(ice) {
  const pace = ice.frictionScale < 0.9
    ? 'running fast'
    : ice.frictionScale > 1.08
      ? 'running heavy'
      : 'true championship pace';
  const bend = ice.curlScale > 1.3
    ? 'with a big late swing'
    : ice.curlScale < 0.95
      ? 'holding a straight line'
      : 'with a normal finish';
  return `${ice.name} ice at ${ice.temperatureC.toFixed(1)}°C, ${pace} ${bend}.`;
}
