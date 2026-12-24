# Keydle

Keydle is a daily music memory game for Reddit. Each day there's a new short melody, the same one in every subreddit. You listen up to three times, then play it back on a piano keyboard from memory. It's for musicians and non-musicians alike: you choose which aids to use, and turning them off raises your score.

## How to play

1. Turn your sound on, open today's Keydle post and tap **Play**.
2. Tap **Start listening**. This locks your difficulty settings for today's puzzle.
3. Listen to the melody up to three times. A short chord plays first to set the key.
4. Tap **I'm ready to play** (automatic after the third listen), then play all 8 notes. Every key you press counts, and there is no undo.
5. See your result: a row of coloured squares, your points, accuracy and streak.

Each note is marked:

- 🟩 **Green**: the right key.
- 🟨 **Yellow**: close. One or two keys away, or the right note in another octave.
- 🟥 **Red**: wrong.

Afterwards, **Play answer** replays the melody with the keys lit up, and **Play mine** replays your attempt.

You get one attempt per puzzle. A new puzzle is posted every day at 00:00 UTC. If you'd already started, you can still finish.

## Scoring

- A perfect run is worth 1,000 points at 1.0x, up to 2,000 points at 2.0x.
- Each mistake costs more than the last, but even a rough attempt earns a few points.
- Accuracy is the share of the melody you got right. A yellow counts as half.
- Daily points add up to your lifetime total. Playing on consecutive days builds a streak.

## Difficulty settings

Open **Settings** (the sliders icon) to choose your aids. They only appear while the melody plays.

| Setting        | What it does                                                      | When off  |
| -------------- | ----------------------------------------------------------------- | --------- |
| Key highlights | Keys light up as the melody plays                                 | +0.5x     |
| Sheet music    | The melody is written out as it plays                             | +0.3x     |
| Note names     | Note names appear as the melody plays                             | +0.2x     |
| Guide note     | With all three aids off, the first note is marked on the keyboard | No change |
| Key labels     | Note names printed on the keys (Auto, On or Off)                  | No change |

With all three aids off the multiplier is 2.0x. The guide note never changes your score, so relative pitch can score as well as perfect pitch. Turning it off is an optional challenge, marked with a 🎯 in your comment.

Key labels set to **Auto** appear when note names or key highlights are on.

## Sharing your result

After finishing, tap **Share as a comment**. You can add your own words (up to 500 characters). Keydle adds a small line underneath:

> Whew, that was tricky!
>
> ^(Keydle #12 | Score: 1,914/2,000 | Accuracy: 94% | Multiplier: 2.0x | Highlights off, Sheet music off, Note names off, Guide note off 🎯 | 🟩🟩🟨🟩🟩🟩🟩🟩)

With your own words, it's a comment on the post. Without any, it's a reply to the pinned scores comment. Either way it comes from your Reddit account, only when you tap **Post comment**, and you can delete it like any other.

**Join** on the results screen joins the subreddit from your account. Sharing and joining are both optional, and Reddit may ask your permission first.

## Zen mode

Zen is endless practice. Each short phrase (3 to 6 notes) plays once, then after a bar of silence you play it back. A phrase under 60% accuracy costs one of your three lives. Zen only counts toward your best Zen run, not your lifetime points.

## Stats and leaderboards

The **Stats** tab shows your points, puzzles played, streaks and best Zen run, plus leaderboards for the current puzzle, all-time points and Zen. Each subreddit keeps its own.

## Playing on a computer

Click the keys, or use your keyboard: `A S D F G H J K L ;` for the white keys and `W E T Y U O P` for the black keys.

## For moderators

- Installing Keydle posts today's puzzle straight away, then a new one every day at 00:00 UTC. The puzzle and its number are the same in every subreddit.
- Each new puzzle is pinned in place of the last one. To stop this, turn off **Pin the daily post** in the app's settings. Your other pinned posts are left alone.
- If you delete a daily post, Keydle won't repost it. To bring it back, use **Post today's Keydle** in the subreddit menu.
- Result comments are ordinary Reddit comments, so your usual tools apply.

## What Keydle stores

Keydle keeps only what the game needs, linked to your Reddit user ID and kept separately per subreddit:

- Your settings, lifetime points, games played, streaks, best Zen run, and whether you used the Join button.
- Your attempt and result for each puzzle, and that puzzle's leaderboard (deleted after 30 days).
- A Zen run in progress (deleted after a day).

Usernames are looked up from Reddit for leaderboards (cached for a day). When Reddit no longer knows an account, all of its data is deleted.

## Help and policies

Something wrong? Tap **?** in the game, then **Report a problem**, or message the moderators of r/PitchedGame.

- [Privacy policy](https://github.com/SevereAneurysm/keydle/blob/main/PRIVACY.md)
- [Terms](https://github.com/SevereAneurysm/keydle/blob/main/TERMS.md)

Both are also in the game under **?**, with the licences of the libraries and fonts it uses.

## Development

Built with Devvit Web (React, Tailwind, Hono, Redis) and Tone.js.

- `npm run dev`: playtest on your test subreddit
- `npm run test:types`, `npm run lint`, `npm run test:unit`, `npm run build`: checks
- `npm run deploy`: upload a new version; `npm run launch`: submit for review
- `npx devvit settings set launchDate`: set the day of Keydle #1 in UTC, like `2027-01-05`. Until then, scores don't count.
- `npx devvit settings set melodySecret`: set a long random text, so every subreddit gets the same melody.

Set both before launch, then leave them alone.

Fonts: Young Serif and Noto Music, both under the SIL Open Font License.
