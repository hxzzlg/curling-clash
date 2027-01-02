// Tournament ladder: Pip, Aurora AI, then Sniper Sol in the final.
// Lose once and the run ends; the bracket keeps the story.
import { opponentAt } from './opponents.js';

export const TOURNAMENT_ROUNDS = [
  { name: 'QUARTER-FINAL', opponentIndex: 0, ends: 3 },
  { name: 'SEMI-FINAL', opponentIndex: 1, ends: 3 },
  { name: 'FINAL', opponentIndex: 3, ends: 4 },
];

export function createTournamentLadder() {
  return {
    rounds: TOURNAMENT_ROUNDS.map((round) => ({
      ...round,
      result: null, // { won, scoreLine } once the match is played
    })),
    current: 0,
    champion: false,
    eliminated: false,
  };
}

export function currentTournamentRound(ladder) {
  if (!ladder || ladder.champion || ladder.eliminated) return null;
  return ladder.rounds[ladder.current] || null;
}

export function tournamentRoundLabel(ladder) {
  const round = currentTournamentRound(ladder);
  if (!round) return ladder && ladder.champion ? 'CHAMPION' : 'TOURNAMENT';
  return `TOURNAMENT · ${round.name}`;
}

// Record a finished tournament match. Returns what happens next:
// 'advance' to the next round, 'champion' after winning the final, or
// 'eliminated' after a loss.
export function recordTournamentMatch(ladder, won, scoreLine) {
  const round = currentTournamentRound(ladder);
  if (!round) return 'eliminated';
  round.result = { won, scoreLine };
  if (!won) {
    ladder.eliminated = true;
    return 'eliminated';
  }
  if (ladder.current >= ladder.rounds.length - 1) {
    ladder.champion = true;
    return 'champion';
  }
  ladder.current++;
  return 'advance';
}

export function isTournamentComplete(ladder) {
  return Boolean(ladder && (ladder.champion || ladder.eliminated));
}

// Bracket lines for the result screen, e.g.
// "QF · vs PIP THE ROOKIE — WON 4–1".
export function tournamentBracketLines(ladder) {
  if (!ladder) return [];
  const shortRound = ['QF', 'SF', 'FINAL'];
  return ladder.rounds.map((round, i) => {
    const opponent = opponentAt(round.opponentIndex);
    const base = `${shortRound[i]} · vs ${opponent.name}`;
    if (!round.result) {
      return {
        text: base,
        status: i === ladder.current && !ladder.eliminated ? 'NEXT' : '—',
        won: null,
      };
    }
    return {
      text: `${base} — ${round.result.scoreLine}`,
      status: round.result.won ? 'WON' : 'LOST',
      won: round.result.won,
    };
  });
}

export function tournamentWins(ladder) {
  if (!ladder) return 0;
  return ladder.rounds.filter((r) => r.result && r.result.won).length;
}
