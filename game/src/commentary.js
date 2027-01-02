// Broadcast commentary booth: lines generated from live match state
// (lying score, hammer, scoreboard), kept in a rolling feed for the
// match centre. Template banks rotate deterministically.

const SHOT_LINES = {
  takeout: [
    '{name} cleans house — that stone is gone.',
    'Granite on granite, and {name} wins the exchange.',
    'Removed with authority by {name}.',
  ],
  double: [
    'A double takeout from {name}! The house is turned upside down.',
    'Two for the price of one — {name} clears the front and the button.',
  ],
  button: [
    '{name} parks it on the button. Textbook draw weight.',
    'Right on the pin from {name}. The skip could not ask for more.',
    'That is as close as it gets — {name} owns the button.',
  ],
  shotStone: [
    '{name} sits shot stone and dares a reply.',
    'Shot stone for {name}; the pressure moves across the sheet.',
  ],
  inHouse: [
    '{name} finds the house and keeps the end alive.',
    'Into the rings for {name} — counting pressure builds.',
  ],
  guard: [
    '{name} sets the guard. The house just got harder to reach.',
    'A guard from {name}, right on the centre line.',
  ],
  lost: [
    'That one gets away from {name}.',
    'Too much weight from {name} — the stone is out of play.',
    '{name} will want that delivery back.',
  ],
  blank: [
    'Nothing counting. The end stays wide open.',
  ],
};

const END_LINES = {
  score: [
    '{name} take {points} from the end and the hammer changes hands.',
    'A {points}-point end for {name}. Scoreboard pressure is real now.',
  ],
  steal: [
    'A steal for {name} — scoring without the hammer hurts twice.',
    '{name} steal the end. The hammer team let that one slip.',
  ],
  blank: [
    'Blank end. The hammer stays where it is, and so does the tension.',
    'No score, no harm — but the hammer is still loaded.',
  ],
};

const SITUATION_LINES = {
  hammerStone: [
    'Hammer stone coming up — this delivery decides the end.',
    'Last rock of the end, with the hammer. Everything on this one.',
  ],
  comeback: [
    '{name} need a big end to climb back into this match.',
    'The comeback has to start now for {name}.',
  ],
  protecting: [
    '{name} are protecting a lead — expect guards and patience.',
    'Front-end curling from {name}: nothing fancy, nothing free.',
  ],
  tiedLate: [
    'Level scores, late in the match. One mistake decides it.',
    'Dead level. The next counting stone could win the whole thing.',
  ],
  extraEnd: [
    'We are going to an extra end. Winner takes the match.',
    'Tied after regulation — one more end, hammer and all.',
  ],
};

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
}

export class CommentaryFeed {
  constructor(capacity = 24) {
    this.capacity = capacity;
    this.lines = [];
    this.counters = new Map();
  }

  // Pick the next line from a bank, rotating so consecutive calls differ.
  nextFrom(bankName, bank, vars) {
    const i = this.counters.get(bankName) || 0;
    this.counters.set(bankName, i + 1);
    return fill(bank[i % bank.length], vars);
  }

  push(text, tone = 'play') {
    if (!text) return null;
    const line = { text, tone };
    this.lines.push(line);
    if (this.lines.length > this.capacity) {
      this.lines.splice(0, this.lines.length - this.capacity);
    }
    return line;
  }

  latest(count = 2) {
    return this.lines.slice(-count);
  }

  clear() {
    this.lines = [];
    this.counters.clear();
  }
}

export function describeShotForCommentary(feed, outcome) {
  const bank = SHOT_LINES[outcome.kind] || SHOT_LINES.inHouse;
  return feed.push(
    feed.nextFrom(`shot:${outcome.kind}`, bank, { name: outcome.teamName }),
    outcome.kind === 'lost' ? 'warn' : 'play',
  );
}

export function describeEndForCommentary(feed, result, hammerTeam, teamNames) {
  if (result.team === -1) {
    return feed.push(feed.nextFrom('end:blank', END_LINES.blank, {}), 'info');
  }
  const stole = result.team !== hammerTeam;
  const bank = stole ? END_LINES.steal : END_LINES.score;
  return feed.push(
    feed.nextFrom(stole ? 'end:steal' : 'end:score', bank, {
      name: teamNames[result.team],
      points: result.points,
    }),
    'score',
  );
}

// Situation colour at the start of a turn: hammer stones, comebacks,
// protecting a lead, tied-late tension. Returns null when the booth
// would rather let the stones talk.
export function describeSituationForCommentary(feed, situation) {
  const {
    isHammerStone, scores, end, endsTotal, turnTeamName, teamNames,
  } = situation;
  const diff = scores[0] - scores[1];
  const lateMatch = end >= endsTotal - 1;
  if (isHammerStone && lateMatch) {
    return feed.push(
      feed.nextFrom('sit:hammer', SITUATION_LINES.hammerStone, {}), 'info',
    );
  }
  if (diff === 0 && lateMatch && end > 1) {
    return feed.push(
      feed.nextFrom('sit:tied', SITUATION_LINES.tiedLate, {}), 'info',
    );
  }
  if (Math.abs(diff) >= 3 && lateMatch) {
    const trailing = diff > 0 ? teamNames[1] : teamNames[0];
    const leading = diff > 0 ? teamNames[0] : teamNames[1];
    const bank = turnTeamName === trailing
      ? SITUATION_LINES.comeback
      : SITUATION_LINES.protecting;
    const name = turnTeamName === trailing ? trailing : leading;
    return feed.push(
      feed.nextFrom(`sit:${name}`, bank, { name }), 'info',
    );
  }
  return null;
}

export function openingCommentary(feed, modeLabel, opponentName, iceName) {
  return feed.push(
    `${modeLabel} at the Aurora Arena — you against ${opponentName} on ${iceName.toLowerCase()} ice.`,
    'info',
  );
}

export function extraEndCommentary(feed) {
  return feed.push(
    feed.nextFrom('sit:extra', SITUATION_LINES.extraEnd, {}), 'score',
  );
}

export function challengeCommentary(feed, points, stonesLeft) {
  if (stonesLeft === 0) {
    return feed.push(`Challenge complete on ${points} points.`, 'score');
  }
  return feed.push(
    `${points} points banked, ${stonesLeft} stone${stonesLeft === 1 ? '' : 's'} to come.`,
    'info',
  );
}
