import '@fontsource/young-serif/latin-400.css';
import './index.css';

import {
  StrictMode,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';
import { formatPoints } from '../shared/game';
import { puzzleDateLabel } from '../shared/daily';
import { Slots } from './components/bits';
import { request } from './lib/api';

// The little keyboard in the feed: one octave, with a short tune lighting up once.
const WHITE = 8;
const BLACK_AFTER = [0, 1, 3, 4, 5];
const TUNE = [0, 2, 4, 2, 5, 4];

const MiniKeys = () => (
  <div className="mini-keys" aria-hidden="true">
    {Array.from({ length: WHITE }, (_, i) => {
      const order = TUNE.indexOf(i);
      return (
        <span
          key={i}
          className="mini-white"
          data-lit={order >= 0}
          style={
            order >= 0
              ? { animationDelay: `${0.3 + order * 0.32}s` }
              : undefined
          }
        />
      );
    })}
    {BLACK_AFTER.map((i) => (
      <span
        key={i}
        className="mini-black"
        style={{ left: `calc(${((i + 1) * 100) / WHITE}% - 7.5px)` }}
      />
    ))}
  </div>
);

export const Splash = () => {
  const [data, setData] = useState<InitResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    request<InitResponse>('/api/init')
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const open = (event: MouseEvent) =>
    requestExpandedMode(event.nativeEvent, 'game');

  let status: ReactNode =
    'Listen to a short melody, then play it back from memory.';
  let action = 'Play';
  let onAction: (event: MouseEvent) => void = open;

  if (data) {
    const d = data.daily;
    if (d.status === 'listening' || d.status === 'playing') {
      status = 'You’ve started this puzzle. Pick up where you left off.';
      action = 'Continue';
    } else if (d.status === 'done') {
      status = (
        <span className="flex flex-col items-center gap-2">
          <Slots count={d.result.marks.length} marks={d.result.marks} />
          <span>
            {formatPoints(d.result.points)} points
            {data.stats.streak > 1 ? `, ${data.stats.streak}-day streak` : ''}
          </span>
        </span>
      );
      action = 'See your result';
    } else if (d.status === 'missed') {
      status = 'This puzzle has ended.';
      const url = data.todayUrl;
      if (url) {
        action = 'Play today’s Keydle';
        onAction = () => navigateTo(url);
      } else {
        action = 'Hear the answer';
      }
    }
  }

  const puzzle = data?.puzzle;
  const number = data?.number;

  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 px-4 text-center">
      <div className="flex items-baseline gap-2">
        <h1 className="display text-4xl">Keydle</h1>
        {number !== undefined && (
          <span className="display text-xl muted">
            {number === null ? 'preview' : `#${number}`}
          </span>
        )}
      </div>
      <MiniKeys />
      <div className="text-[0.95rem] max-w-xs" style={{ minHeight: '2.6em' }}>
        {failed ? 'Open the game to play.' : status}
      </div>
      <button type="button" className="btn btn-primary" onClick={onAction}>
        {action}
      </button>
      {puzzle !== undefined && (
        <p className="muted text-xs">{puzzleDateLabel(puzzle)}</p>
      )}
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
