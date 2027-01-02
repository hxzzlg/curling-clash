// Shot replay: deliveries recorded as stone-position frames; V replays
// the last shot as ghost stones in slow motion.

const MAX_FRAMES = 900; // ~30 seconds at 30 fps, far beyond one slide

export function createShotRecorder() {
  return { frames: [], label: '', startedAt: 0 };
}

export function beginShotRecording(recorder, stones, label) {
  recorder.frames = [];
  recorder.label = label || 'Last shot';
  recorder.startedAt = 0;
  recordReplayFrame(recorder, stones, 0);
  return recorder;
}

export function recordReplayFrame(recorder, stones, timeSec) {
  if (recorder.frames.length >= MAX_FRAMES) return;
  recorder.frames.push({
    t: timeSec,
    stones: stones
      .filter((s) => !s.dead)
      .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, angle: s.angle })),
  });
}

export function finishShotRecording(recorder, label) {
  if (label) recorder.label = label;
  return {
    label: recorder.label,
    frames: recorder.frames,
    duration: recorder.frames.length
      ? recorder.frames[recorder.frames.length - 1].t
      : 0,
  };
}

export function replayDuration(recording) {
  if (!recording || !recording.frames.length) return 0;
  return recording.frames[recording.frames.length - 1].t;
}

// Interpolated stone positions at a moment in the replay, so playback is
// smooth even though recording samples at slide-simulation rate.
export function replayFrameAt(recording, timeSec) {
  if (!recording || !recording.frames.length) return [];
  const frames = recording.frames;
  if (timeSec <= frames[0].t) return frames[0].stones;
  const last = frames[frames.length - 1];
  if (timeSec >= last.t) return last.stones;
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= timeSec) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const f = (timeSec - a.t) / span;
  const byId = new Map(b.stones.map((s) => [s.id, s]));
  return a.stones.map((s) => {
    const next = byId.get(s.id);
    if (!next) return s;
    return {
      id: s.id,
      team: s.team,
      x: s.x + (next.x - s.x) * f,
      y: s.y + (next.y - s.y) * f,
      angle: s.angle + (next.angle - s.angle) * f,
    };
  });
}

export function createReplayPlayer(recording) {
  return {
    recording,
    time: 0,
    playing: true,
    speed: 0.65, // slow-motion broadcast replay
  };
}

export function advanceReplayPlayer(player, dt) {
  if (!player.playing) return false;
  player.time += dt * player.speed;
  if (player.time >= replayDuration(player.recording)) {
    player.time = replayDuration(player.recording);
    player.playing = false;
    return true; // finished
  }
  return false;
}

export function replayProgress(player) {
  const duration = replayDuration(player.recording);
  if (!duration) return 1;
  return Math.max(0, Math.min(1, player.time / duration));
}
