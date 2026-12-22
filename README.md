# Keydle

Keydle is a daily music memory game for Reddit. Each day there's a new short melody. You listen to it up to three times, then play it back on a piano keyboard from memory. It works for musicians and non-musicians alike: you choose which aids to use, and turning aids off raises your score multiplier.

## How to play

1. Open today's Keydle post and tap **Play**.
2. Tap **Start listening**. This locks your difficulty settings for today's puzzle.
3. Listen to the melody up to three times. A short chord plays first to set the key.
4. Tap **I'm ready to play** (this happens automatically after the third listen), then play all 8 notes on the keyboard. Every key you press counts, and there is no undo.
5. See your result: a row of coloured squares, your points, accuracy and streak.

Each note is marked:

- 🟩 **Green**: the right key.
- 🟨 **Yellow**: close. One or two keys away, or the right note in another octave.
- 🟥 **Red**: wrong.

After you finish, **Play answer** replays the melody with the keys lit up, and **Play mine** replays what you played, coloured by how each note went.

You get one attempt per daily puzzle. A new puzzle is posted every day at 00:00 UTC. A puzzle you started before then can still be finished.

## Scoring

- A perfect run is worth 1,000 points at 1.0x, up to 2,000 points at 2.0x.
- Mistakes: a red counts as 1, a yellow as ½.
- Each mistake costs more than the last. The score is the higher of `1 − (mistakes ÷ (0.6 × notes))²` and `0.2 × accuracy`, so even a rough attempt earns a few points for every note you got right.
- Accuracy is the share of the melody you got right (a yellow counts as half).
- Your daily points add up to your lifetime total. Playing on consecutive days builds a streak.

## Difficulty settings

Open **Settings** (the sliders icon) to choose your aids. Aids only appear while the melody plays, never while you play it back.

| Setting        | What it does                                                      | When off  |
| -------------- | ----------------------------------------------------------------- | --------- |
| Key highlights | Keys light up as the melody plays                                 | +0.5x     |
| Sheet music    | The melody is written out as it plays                             | +0.3x     |
| Note names     | Note names appear as the melody plays                             | +0.2x     |
| Guide note     | With all three aids off, the first note is marked on the keyboard | No change |
| Key labels     | Note names printed on the keys (Auto, On or Off)                  | No change |

With all three aids off the multiplier is 2.0x. The guide note never changes your score, so players with relative pitch can score the same as players with perfect pitch. Turning it off is an optional challenge, and your results comment shows a 🎯 when you do.

Key labels set to **Auto** appear when note names or key highlights are on.

## Sharing your result

After finishing, tap **Share as a comment**. You can add your own words (optional, up to 500 characters). Keydle adds a small line underneath, for example:

> Whew, that was tricky!
>
> ^(Keydle #12 | Score: 1,914/2,000 | Accuracy: 94% | Multiplier: 2.0x | Highlights off, Sheet music off, Note names off, Guide note off 🎯 | 🟩🟩🟨🟩🟩🟩🟩🟩)

The comment is posted from your own Reddit account (Reddit may ask your permission first), only when you tap **Post comment**. It is never posted automatically, and you can delete it like any other comment.

## Zen mode

Zen is endless practice. Each short phrase (3 to 6 notes) plays once, then there's one bar of silence, then you play it back. A phrase under 60% accuracy costs a life, and you have three. Phrases get longer as you go. Zen uses the same scoring as the daily puzzle, added up across the run. It only counts toward your best Zen run, not your lifetime points.

## Stats and leaderboards

The **Stats** tab shows your lifetime points, puzzles played, current and best streak, and best Zen run, plus leaderboards for the current puzzle, all-time points, and Zen.

## Playing on a computer

You can click the keys, or use your keyboard: `A S D F G H J K L ;` for the white keys and `W E T Y U O P` for the black keys.

## For moderators

- Installing Keydle posts today's puzzle straight away. After that, a new post appears automatically every day at 00:00 UTC.
- Each community counts its own puzzles, starting at **Keydle #1** on the day Keydle is installed. To start again from #1 (say, on launch day), use **Restart at Keydle #1** in the subreddit menu. It asks first, and players keep their stats.
- To post today's puzzle by hand (or jump to it), use **Post today's Keydle** in the subreddit menu.
- If you delete a daily post, Keydle won't repost that day's puzzle automatically. Use the menu item if you want it back.
- Result comments are ordinary Reddit comments, so your usual moderation tools, AutoModerator and reports all apply.

## What Keydle stores

Keydle keeps only what the game needs, linked to your Reddit user ID:

- Your settings, lifetime points, games played, streaks and best Zen run.
- Your attempt and result for each puzzle, and that puzzle's leaderboard. These are deleted after 30 days.
- A Zen run in progress (deleted after a day).

Usernames are looked up from Reddit when leaderboards are shown (cached for a day). Keydle regularly checks player accounts, and when Reddit no longer knows an account, all of that user's data is deleted.

## Development

Built with Devvit Web (React, Tailwind, Hono, Redis) and Tone.js.

- `npm run dev`: playtest on your test subreddit
- `npm run test:unit`: unit tests (rules, melodies, server logic)
- `npm run test:types`, `npm run lint`, `npm run build`: checks
- `npm run deploy`: upload a new version; `npm run launch`: submit for review

Fonts: Young Serif and Noto Music, both under the SIL Open Font License.
