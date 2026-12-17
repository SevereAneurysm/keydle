// Daily puzzle numbers. A new Keydle starts at 00:00 UTC (10:30 am in Adelaide).

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Keydle #1 is 16 December 2026 (UTC).
 * Before going public, you may want to move this to launch day so the public sees #1 first.
 */
export const FIRST_PUZZLE_UTC = Date.UTC(2026, 11, 16);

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
