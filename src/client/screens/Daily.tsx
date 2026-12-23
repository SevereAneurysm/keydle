import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { navigateTo } from '@devvit/web/client';
import type {
  DailyState,
  DailyStateResponse,
  ListenResponse,
  PressResponse,
  SubmitResponse,
  UserStats,
} from '../../shared/api';
import {
  formatPercent,
  formatPoints,
  LISTENS_PER_DAILY,
  MAX_POINTS,
  showsGuideNote,
  showsKeyLabels,
  type Settings,
} from '../../shared/game';
import {
  msUntilNextPuzzle,
  puzzleDateLabel,
  puzzleName,
} from '../../shared/daily';
import type { Melody } from '../../shared/melody';
import { syncPresses, type PendingPress } from '../../shared/press';
import { Keyboard } from '../components/Keyboard';
import { Staff } from '../components/Staff';
import {
  NoteNames,
  SettingsLine,
  Slots,
  SoundReminder,
} from '../components/bits';
import { CommentComposer } from '../components/CommentComposer';
import { JoinButton } from '../components/JoinButton';
import { usePlayback } from '../hooks/usePlayback';
import { errorText, isRetryable, request } from '../lib/api';
import { withRetry } from '../../shared/retry';
import { playKey, unlockAudio } from '../lib/audio';
import { keyName, spellerFor } from '../lib/spelling';

type DailyProps = {
  puzzle: number;
  /** "Keydle #number", or null before launch (a preview). */
  number: number | null;
  today: number;
  todayUrl: string | null;
  loggedIn: boolean;
  subreddit: string;
  joined: boolean;
  onJoined: () => void;
  daily: DailyState;
  setDaily: (daily: DailyState) => void;
  settings: Settings;
  stats: UserStats;
  setStats: (stats: UserStats) => void;
  openSettings: () => void;
  goZen: () => void;
  visible: boolean;
};

const melodyOf = (daily: DailyState): Melody | null =>
  'melody' in daily ? daily.melody : null;

const useCountdown = (): string => {
  const [ms, setMs] = useState(() => msUntilNextPuzzle());
  useEffect(() => {
    const id = window.setInterval(() => setMs(msUntilNextPuzzle()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const minutes = Math.ceil(ms / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

const sendPress = async (press: PendingPress): Promise<number> =>
  (await request<PressResponse>('/api/daily/press', press)).saved;

const waitBeforeRetry = (attempt: number): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, 300 * attempt));

export const Daily = (props: DailyProps) => {
  const { puzzle, daily, setDaily, settings, loggedIn } = props;
  const playback = usePlayback();
  const [played, setPlayed] = useState<number[]>(() =>
    daily.status === 'playing' ? daily.played : []
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replay, setReplay] = useState<'answer' | 'mine' | null>(null);
  const [composing, setComposing] = useState(false);
  const onComposerOpen = useCallback((open: boolean) => setComposing(open), []);
  // Key presses are sent one after another, so the server always gets them in order.
  const pressQueue = useRef<Promise<unknown>>(Promise.resolve());
  // What the player has pressed, and how many of those presses the server says it has saved.
  const playedRef = useRef<number[]>(played);
  const savedRef = useRef(daily.status === 'playing' ? daily.played.length : 0);

  const melody = melodyOf(daily);
  const speller = spellerFor(melody);
  const locked =
    daily.status === 'listening' || daily.status === 'playing'
      ? daily.settings
      : null;
  const active: Settings = locked
    ? { ...locked, labels: settings.labels }
    : settings;
  const noteCount = melody?.notes.length ?? 8;

  // ----- Actions -----

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const enterPlay = async () => {
    const res = await request<DailyStateResponse>('/api/daily/ready', {});
    const resumed = res.daily.status === 'playing' ? res.daily.played : [];
    playedRef.current = resumed;
    savedRef.current = resumed.length;
    setPlayed(resumed);
    setDaily(res.daily);
  };

  const listen = (state: Extract<DailyState, { status: 'listening' }>) =>
    run(async () => {
      await unlockAudio();
      const res = await request<ListenResponse>('/api/daily/listen', {});
      const next = { ...state, listens: res.listens };
      setDaily(next);
      setBusy(false);
      await playback.play(state.melody, {
        chord: true,
        light: state.settings.highlights,
      });
      if (res.listens >= LISTENS_PER_DAILY) await enterPlay();
    });

  const start = () =>
    run(async () => {
      await unlockAudio();
      const res = await request<DailyStateResponse>('/api/daily/start', {
        settings,
      });
      setDaily(res.daily);
      if (
        res.daily.status === 'listening' &&
        res.daily.listens < LISTENS_PER_DAILY
      ) {
        setBusy(false);
        await listen(res.daily);
      }
    });

  const submit = (notes: number[]) =>
    run(async () => {
      await pressQueue.current;
      // The server hands back the first result on a repeat submit, so retrying is safe.
      const res = await withRetry(
        () => request<SubmitResponse>('/api/daily/submit', { played: notes }),
        isRetryable
      );
      setDaily(res.daily);
      props.setStats(res.stats);
    });

  const onPress = (midi: number) => {
    void unlockAudio().then(() => playKey(midi));
    if (daily.status !== 'playing' || busy) return;
    if (played.length >= noteCount) return;
    const next = [...played, midi];
    playedRef.current = next;
    setPlayed(next);
    if (next.length === noteCount) {
      void submit(next);
    } else {
      // Each press is saved as you go, so reopening the post can't undo a wrong key.
      // Any earlier press the server missed is sent again first, in order.
      pressQueue.current = pressQueue.current.then(async () => {
        savedRef.current = await syncPresses(
          playedRef.current,
          savedRef.current,
          noteCount,
          sendPress,
          waitBeforeRetry
        );
      });
    }
  };

  const playAnswer = async (mine: boolean) => {
    if (!melody) return;
    await unlockAudio();
    setReplay(mine ? 'mine' : 'answer');
    if (mine && daily.status === 'done') {
      await playback.play(melody, {
        chord: false,
        light: true,
        midis: daily.result.played,
        colors: daily.result.marks,
      });
    } else {
      await playback.play(melody, { chord: false, light: true });
    }
    setReplay(null);
  };

  // ----- What the keyboard shows -----

  const listening = daily.status === 'listening';
  const keyboardEnabled =
    daily.status === 'playing' ||
    daily.status === 'new' ||
    daily.status === 'done' ||
    daily.status === 'missed';
  const guide =
    melody &&
    (daily.status === 'listening' || daily.status === 'playing') &&
    showsGuideNote(active)
      ? (melody.notes[0]?.midi ?? null)
      : null;
  const lights = listening
    ? active.highlights
      ? playback.lights
      : undefined
    : playback.lights;
  const labels = replay === 'answer' || showsKeyLabels(active);

  // ----- Screens -----

  let body: ReactNode;

  if (!loggedIn) {
    body = (
      <Centered>
        <p className="display text-2xl mb-2">Log in to play</p>
        <p className="muted">
          Keydle keeps your score, streak and settings on your Reddit account.
        </p>
      </Centered>
    );
  } else if (daily.status === 'new') {
    body = (
      <Centered>
        <p className="text-lg mb-1">
          Listen to a short melody, then play it back from memory.
        </p>
        <p className="muted mb-4">
          You can listen {LISTENS_PER_DAILY} times. Then play all {noteCount}{' '}
          notes. Every key press counts.
        </p>
        <div className="mb-5">
          <SettingsLine settings={settings} onOpen={props.openSettings} />
        </div>
        <SoundReminder />
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void start()}
        >
          Start listening
        </button>
        <p className="muted text-xs mt-3">
          Starting locks your settings for today’s puzzle.
        </p>
      </Centered>
    );
  } else if (daily.status === 'listening') {
    const left = LISTENS_PER_DAILY - daily.listens;
    body = (
      <div className="flex flex-col items-center gap-3 w-full">
        <p className="muted text-sm">
          {playback.playing
            ? `Listen ${daily.listens} of ${LISTENS_PER_DAILY}`
            : daily.listens === 0
              ? 'Ready when you are.'
              : `You’ve listened ${daily.listens} of ${LISTENS_PER_DAILY} times.`}
        </p>
        <Aids
          melody={daily.melody}
          settings={daily.settings}
          playing={playback.playing}
          active={playback.active}
          speller={speller}
        />
        {!playback.playing && (
          <div className="flex flex-wrap justify-center gap-2">
            {left > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void listen(daily)}
              >
                {daily.listens === 0 ? 'Listen' : `Listen again (${left} left)`}
              </button>
            )}
            {daily.listens > 0 && (
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy}
                onClick={() => void run(enterPlay)}
              >
                I’m ready to play
              </button>
            )}
          </div>
        )}
      </div>
    );
  } else if (daily.status === 'playing') {
    body = (
      <Centered>
        <p className="display text-2xl mb-1">Your turn</p>
        <p className="muted mb-4">
          Play all {noteCount} notes from memory.
          {guide !== null ? ' The dot marks the first note.' : ''}
        </p>
        <Slots count={noteCount} filled={played.length} />
        {busy && <p className="muted text-sm mt-3">Marking…</p>}
        {!busy && error && played.length === noteCount && (
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={() => void submit(played)}
          >
            Try again
          </button>
        )}
      </Centered>
    );
  } else if (daily.status === 'done') {
    const r = daily.result;
    body = (
      <div className="flex flex-col items-center gap-4 w-full">
        <Slots
          count={r.marks.length}
          marks={r.marks}
          active={replay ? playback.active : -1}
          large
        />
        <div className="text-center">
          <div className="display text-5xl leading-none">
            {formatPoints(r.points)}
          </div>
          <div className="muted text-sm mt-1">
            points out of {formatPoints(MAX_POINTS)}
          </div>
        </div>
        <div className="stat-grid w-full">
          <Stat value={formatPercent(r.accuracy)} label="Accuracy" />
          <Stat value={`${r.multiplier.toFixed(1)}x`} label="Multiplier" />
          <Stat value={String(props.stats.streak)} label="Day streak" />
        </div>
        <div className="flex gap-2 w-full">
          <button
            type="button"
            className="btn btn-primary flex-1"
            disabled={playback.playing}
            onClick={() => void playAnswer(false)}
          >
            Play answer
          </button>
          <button
            type="button"
            className="btn btn-quiet flex-1"
            disabled={playback.playing}
            onClick={() => void playAnswer(true)}
          >
            Play mine
          </button>
        </div>
        {daily.melody && (
          <p className="muted text-xs -mt-2">
            The melody was in {keyName(daily.melody)}.
          </p>
        )}
        {puzzle === props.today && (
          <div className="w-full">
            <CommentComposer
              result={r}
              number={props.number}
              onPosted={() =>
                setDaily({ ...daily, result: { ...r, commented: true } })
              }
              onOpenChange={onComposerOpen}
            />
          </div>
        )}
        {!props.joined && (
          <JoinButton subreddit={props.subreddit} onJoined={props.onJoined} />
        )}
        <NextUp {...props} />
      </div>
    );
  } else {
    body = (
      <Centered>
        <p className="display text-2xl mb-1">This puzzle has ended</p>
        <p className="muted mb-4">
          You didn’t play {puzzleName(props.number)}. You can still hear how it
          went.
        </p>
        <button
          type="button"
          className="btn btn-primary mb-3"
          disabled={playback.playing}
          onClick={() => void playAnswer(false)}
        >
          Play answer
        </button>
        <NextUp {...props} />
      </Centered>
    );
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4 flex flex-col items-center">
        <header className="w-full flex items-baseline justify-between mb-4">
          <h1 className="display text-2xl">{puzzleName(props.number)}</h1>
          <span className="muted text-sm">{puzzleDateLabel(puzzle)}</span>
        </header>
        <div className="w-full max-w-md flex-1 flex flex-col items-center justify-center">
          {body}
        </div>
        {error && (
          <p
            className="text-sm mt-3 text-center"
            style={{ color: 'var(--red)' }}
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
      {!composing && (
        <Keyboard
          lights={lights}
          labels={labels}
          speller={speller}
          guide={guide}
          enabled={keyboardEnabled && !playback.playing && props.visible}
          onPress={onPress}
        />
      )}
    </>
  );
};

// ----- Pieces -----

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center text-center w-full">
    {children}
  </div>
);

const Stat = ({ value, label }: { value: string; label: string }) => (
  <div className="stat text-center">
    <div className="stat-value">{value}</div>
    <div className="stat-label">{label}</div>
  </div>
);

/** The aids for this player's settings. They only appear while the melody plays. */
export const Aids = ({
  melody,
  settings,
  playing,
  active,
  speller,
}: {
  melody: Melody;
  settings: Settings;
  playing: boolean;
  active: number;
  speller: ReturnType<typeof spellerFor>;
}) => {
  const visual = settings.sheet || settings.names;
  return (
    <div
      className="w-full rounded-2xl flex flex-col items-center justify-center gap-3 px-3 py-3"
      style={{ background: 'var(--ink-2)', minHeight: visual ? 120 : 64 }}
    >
      {playing && settings.sheet && (
        <Staff melody={melody} speller={speller} active={active} />
      )}
      {playing && settings.names && (
        <NoteNames melody={melody} speller={speller} active={active} />
      )}
      {!playing && visual && (
        <p className="muted text-sm">
          The notes show here while the melody plays.
        </p>
      )}
      {!visual && (
        <p className="muted text-sm text-center">
          {settings.highlights
            ? 'Watch the keys light up as the melody plays.'
            : playing
              ? 'Ears only for this one.'
              : 'Ear only. No aids, double points.'}
        </p>
      )}
    </div>
  );
};

const NextUp = ({ puzzle, today, todayUrl, goZen }: DailyProps) => {
  const countdown = useCountdown();
  return (
    <div className="flex flex-col items-center gap-2 text-sm">
      {puzzle === today ? (
        <p className="muted">Next Keydle in {countdown}.</p>
      ) : todayUrl ? (
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => navigateTo(todayUrl)}
        >
          Go to today’s Keydle
        </button>
      ) : (
        <p className="muted">Today’s Keydle is on its way.</p>
      )}
      <button
        type="button"
        className="underline decoration-dotted"
        onClick={goZen}
      >
        Practise in Zen mode
      </button>
    </div>
  );
};
