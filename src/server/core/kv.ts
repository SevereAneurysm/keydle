// The slice of Devvit's Redis client that Keydle uses.
// Server code takes a `Kv` instead of importing `redis` directly, so the game logic
// can be tested against an in-memory fake (see src/server/tests/fakeKv.ts).
// Devvit's `redis` object satisfies this type as-is.

export type Kv = {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: { nx?: boolean; expiration?: Date }
  ): Promise<string>;
  del(...keys: string[]): Promise<void>;
  incrBy(key: string, value: number): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  /** Unix seconds when the key expires; negative if it has no expiry or doesn't exist. */
  expireTime(key: string): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<number>;
  zRem(key: string, members: string[]): Promise<number>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options?: { by: 'rank' | 'score'; reverse?: boolean }
  ): Promise<{ member: string; score: number }[]>;
};
