// Daily puzzle numbers. A new Keydle starts at 00:00 UTC (10:30 am in Adelaide).

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Puzzles are counted internally from 16 December 2026 (UTC). This internal number is what
 * the game stores things under, so don't change it.
 * What players see is counted per community: see `displayNumber` and `getFirstPuzzle`.
 */
export const FIRST_PUZZLE_UTC = Date.UTC(2026, 11, 16);

/** The number a community sees: its first puzzle is Keydle #1. */
export const displayNumber = (puzzle: number, firstPuzzle: number): number =>
  puzzle - firstPuzzle + 1;

export const puzzleNumber = (now: number = Date.now()): number =>
  Math.floor((now - FIRST_PUZZLE_UTC) / DAY_MS) + 1;

export const puzzleDate = (puzzle: number): Date =>
  new Date(FIRST_PUZZLE_UTC + (puzzle - 1) * DAY_MS);

export const msUntilNextPuzzle = (now: number = Date.now()): number =>
  DAY_MS - ((((now - FIRST_PUZZLE_UTC) % DAY_MS) + DAY_MS) % DAY_MS);

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** e.g. "17 December 2026" */
export const puzzleDateLabel = (puzzle: number): string => {
  const d = puzzleDate(puzzle);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}`;
};
