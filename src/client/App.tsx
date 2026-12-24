import { useCallback, useEffect, useState } from 'react';
import type { DailyState, InitResponse, UserStats } from '../shared/api';
import type { Settings } from '../shared/game';
import { AboutSheet, ReportButton, type AboutPage } from './components/About';
import { HowToPlay } from './components/HowToPlay';
import { SettingsPanel } from './components/SettingsPanel';
import { errorText, request } from './lib/api';
import { unlockAudio } from './lib/audio';
import { Daily } from './screens/Daily';
import { Stats } from './screens/Stats';
import { Zen } from './screens/Zen';

type Tab = 'daily' | 'zen' | 'stats';

const TABS: { key: Tab; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'zen', label: 'Zen' },
  { key: 'stats', label: 'Stats' },
];

const HELP_SEEN_KEY = 'keydle:help-seen';

const seenHelp = (): boolean => {
  try {
    return window.localStorage.getItem(HELP_SEEN_KEY) === '1';
  } catch {
    return true;
  }
};

const markHelpSeen = () => {
  try {
    window.localStorage.setItem(HELP_SEEN_KEY, '1');
  } catch {
    // Storage can be unavailable; the help just shows again next time.
  }
};

export const App = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('daily');
  const [daily, setDaily] = useState<DailyState>({ status: 'new' });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [panel, setPanel] = useState<'settings' | 'help' | AboutPage | null>(
    null
  );
  const [zenActive, setZenActive] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    request<InitResponse>('/api/init')
      .then((data) => {
        setInit(data);
        setDaily(data.daily);
        setSettings(data.settings);
        setStats(data.stats);
        setJoined(data.joined);
        if (data.stats.played === 0 && !seenHelp()) setPanel('help');
      })
      .catch((e: unknown) => setLoadError(errorText(e)));
  }, []);

  // Phones only allow sound after a tap: wake the audio on the first one.
  useEffect(() => {
    const wake = () => void unlockAudio().catch(() => undefined);
    document.addEventListener('pointerup', wake);
    document.addEventListener('keydown', wake);
    return () => {
      document.removeEventListener('pointerup', wake);
      document.removeEventListener('keydown', wake);
    };
  }, []);

  const onZenActive = useCallback(
    (active: boolean) => setZenActive(active),
    []
  );

  if (loadError) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <p className="display text-2xl mb-2">Keydle didn’t load</p>
        <p className="muted mb-4">{loadError}</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
        <div className="muted text-sm mt-2">
          <ReportButton />
        </div>
      </div>
    );
  }

  if (!init || !settings || !stats) {
    return (
      <div className="h-full flex items-center justify-center">
        <p className="display text-2xl muted">Keydle</p>
      </div>
    );
  }

  const dailyLocked =
    daily.status === 'listening' || daily.status === 'playing';
  const lockedReason =
    tab === 'daily' && dailyLocked
      ? 'You’ve started today’s puzzle, so its settings are locked until you finish. Key labels can still change.'
      : tab === 'zen' && zenActive
        ? 'Settings are locked during a Zen run. Key labels can still change.'
        : null;
  const panelSettings: Settings =
    lockedReason && tab === 'daily' && dailyLocked
      ? { ...daily.settings, labels: settings.labels }
      : settings;

  const changeSettings = (next: Settings) => {
    const updated = lockedReason ? { ...settings, labels: next.labels } : next;
    setSettings(updated);
    if (init.loggedIn) {
      request('/api/settings', { settings: updated }).catch(() => undefined);
    }
  };

  return (
    <div className="h-full flex flex-col max-w-xl mx-auto">
      <nav className="flex items-center justify-between gap-2 px-3 pt-2">
        <div className="tabs" role="tablist" aria-label="Keydle">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              className="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex">
          <button
            type="button"
            className="icon-btn"
            aria-label="How to play"
            onClick={() => setPanel('help')}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle
                cx="10"
                cy="10"
                r="8.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M7.7 7.6a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1.1.8-1.1 1.5v.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="10" cy="14.3" r="1" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Settings"
            onClick={() => setPanel('settings')}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M3 5h14M3 10h14M3 15h14"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle
                cx="7"
                cy="5"
                r="1.9"
                fill="var(--ink)"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <circle
                cx="13"
                cy="10"
                r="1.9"
                fill="var(--ink)"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <circle
                cx="8"
                cy="15"
                r="1.9"
                fill="var(--ink)"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
          </button>
        </div>
      </nav>

      <main className="flex-1 min-h-0 flex flex-col" hidden={tab !== 'daily'}>
        <Daily
          puzzle={init.puzzle}
          number={init.number}
          today={init.today}
          todayUrl={init.todayUrl}
          loggedIn={init.loggedIn}
          subreddit={init.subreddit}
          joined={joined}
          onJoined={() => setJoined(true)}
          daily={daily}
          setDaily={setDaily}
          settings={settings}
          stats={stats}
          setStats={setStats}
          openSettings={() => setPanel('settings')}
          goZen={() => setTab('zen')}
          visible={tab === 'daily'}
        />
      </main>
      <main className="flex-1 min-h-0 flex flex-col" hidden={tab !== 'zen'}>
        <Zen
          visible={tab === 'zen'}
          loggedIn={init.loggedIn}
          settings={settings}
          bestSoFar={stats.zenBest}
          onBest={(best) => setStats({ ...stats, zenBest: best })}
          onActiveChange={onZenActive}
          openSettings={() => setPanel('settings')}
        />
      </main>
      {tab === 'stats' && (
        <main className="flex-1 min-h-0 flex flex-col">
          <Stats stats={stats} loggedIn={init.loggedIn} />
        </main>
      )}

      {panel === 'settings' && (
        <SettingsPanel
          settings={panelSettings}
          onChange={changeSettings}
          lockedReason={lockedReason}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'help' && (
        <HowToPlay
          onClose={() => {
            markHelpSeen();
            setPanel(null);
          }}
          onOpenAbout={setPanel}
        />
      )}
      {(panel === 'privacy' || panel === 'terms' || panel === 'licences') && (
        <AboutSheet page={panel} onClose={() => setPanel('help')} />
      )}
    </div>
  );
};
