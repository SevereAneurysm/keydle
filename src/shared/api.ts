// Request and response shapes shared by the browser and the server.

import type { Mark, Settings } from './game.ts';
import type { Melody } from './melody.ts';

export type UserStats = {
  /** Lifetime points from daily puzzles. */
  points: number;
  /** Daily puzzles played. */
  played: number;
  /** Days in a row, counting today or yesterday. */
  streak: number;
  bestStreak: number;
  /** Best Zen run. */
  zenBest: number;
};

export type DailyResult = {
  puzzle: number;
  played: number[];
  marks: Mark[];
  points: number;
  accuracy: number;
  multiplier: number;
  settings: Settings;
  commented: boolean;
};

export type DailyState =
  /** Not started yet. Settings can still change. */
  | { status: 'new' }
  /** Settings locked; listening (up to 3 times). */
  | { status: 'listening'; settings: Settings; listens: number; melody: Melody }
  /** Listening is over; every key press now counts. */
  | { status: 'playing'; settings: Settings; melody: Melody; played: number[] }
  | { status: 'done'; result: DailyResult; melody: Melody }
  /** An earlier puzzle that this player didn't play. */
  | { status: 'missed'; melody: Melody };

export type InitResponse = {
  type: 'init';
  /** The puzzle this post belongs to (internal number; use for dates). */
  puzzle: number;
  /** "Keydle #number", the same in every subreddit. Null before launch (a preview). */
  number: number | null;
  /** Today's puzzle number. */
  today: number;
  /** Link to today's post, when this post is an older puzzle. */
  todayUrl: string | null;
  loggedIn: boolean;
  /** The subreddit this post is in, without the r/. */
  subreddit: string;
  /** Whether the player has already joined it with Keydle's Join button. */
  joined: boolean;
  settings: Settings;
  stats: UserStats;
  daily: DailyState;
};

export type DailyStateResponse = { daily: DailyState };
export type ListenResponse = { listens: number };
export type PressResponse = { saved: number };

export type SubmitRequest = { played: number[] };
export type SubmitResponse = { daily: DailyState; stats: UserStats };

export type CommentRequest = { text: string };
export type CommentResponse = { url: string | null };

export type SettingsRequest = { settings: Settings };
export type SettingsResponse = { settings: Settings };

export type JoinResponse = { joined: true };

export type LeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  me: boolean;
};
export type LeaderboardResponse = {
  puzzle: number;
  /** "Keydle #number", or null before launch (a preview). */
  number: number | null;
  players: number;
  today: LeaderboardEntry[];
  allTime: LeaderboardEntry[];
  zen: LeaderboardEntry[];
};

export type ZenStartRequest = { settings: Settings };
export type ZenStartResponse = {
  seed: string;
  lives: number;
  score: number;
  index: number;
  best: number;
};

export type ZenPhraseRequest = { index: number; played: number[] };
export type ZenPhraseResponse = {
  marks: Mark[];
  accuracy: number;
  points: number;
  score: number;
  lives: number;
  lostLife: boolean;
  gameOver: boolean;
  nextIndex: number;
  best: number;
  newBest: boolean;
};

export type ErrorResponse = { status: 'error'; message: string };
