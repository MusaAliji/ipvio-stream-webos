import { useEffect, useMemo, useState } from 'preact/hooks';
import appinfo from '../../public/appinfo.json';
import { urlId } from '../data/item-id';
import { watchStore } from '../data/watch';
import { fmtTime } from '../logic/player-logic';
import { TAB_LIVE, TAB_SEARCH, pushTop, type Nav, type Screen } from '../logic/nav-logic';
import { restartApp } from '../platform/lifecycle';
import { localStorageStore, type KeyValueStore } from '../platform/storage';
import { FocusContext, setFocus, useFocusable } from '../ui/focus';
import { PUBLIC_STREAMS, STREAM_STORE, parseStreams } from '../ui/playback-streams';
import { PlaylistEditDialog } from '../ui/playlist-edit-dialog';
import type { PlaylistStore } from '../data/playlist-store';

/**
 * Stand-in for every screen until the real ones are ported (M1, M3): shows
 * which screen the shell routed to and offers buttons that open the others, so
 * the screen priority and Back can be checked on the TV. English developer
 * text, not UI strings (CLAUDE.md section 4). Each screen task replaces its
 * case in the shell. The second row plays the test streams of the playback
 * probe (T-012), plus the maintainer's own saved under `dev_playback_streams`,
 * in the player screen (T-014). The third row lists "Continue watching" and
 * resumes at the remembered position (T-015), until Home has the real row (T-030). The fourth row
 * opens the edit window of each saved playlist (T-024), until Settings > Playlists exists (T-054).
 */

type SetNav = (f: (n: Nav) => Nav) => void;

const ACTIONS: [string, (n: Nav) => Nav][] = [
  ['Detail', (n) => pushTop(n, { kind: 'detail', id: `d${n.trail.length}` })],
  ['Person', (n) => pushTop(n, { kind: 'person', id: `p${n.trail.length}` })],
  ['Browse', (n) => ({ ...n, browse: {} })],
  ['Categories', (n) => ({ ...n, cats: {} })],
  ['Add playlist', (n) => ({ ...n, adding: true })],
  ['Tab Live TV', (n) => ({ ...n, tab: TAB_LIVE })],
  ['Tab Search', (n) => ({ ...n, tab: TAB_SEARCH })],
];

function DevButton({
  label,
  onOk,
  focusKey,
}: {
  label: string;
  onOk: () => void;
  focusKey?: string;
}) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ onOk, focusKey });
  return (
    <div ref={ref} class={focused ? 'dev__btn dev__btn--focused' : 'dev__btn'}>
      {label}
    </div>
  );
}

export function Placeholder({
  screen,
  nav,
  setNav,
  store,
  profile,
  playlists,
}: {
  screen: Screen;
  nav: Nav;
  setNav: SetNav;
  store: KeyValueStore;
  profile: number;
  playlists: PlaylistStore;
}) {
  const row = useFocusable<HTMLDivElement>({ focusKey: 'dev-row' });
  const streams = useFocusable<HTMLDivElement>({ focusKey: 'dev-streams' });
  const resume = useFocusable<HTMLDivElement>({ focusKey: 'dev-resume' });
  const pls = useFocusable<HTMLDivElement>({ focusKey: 'dev-playlists' });
  const [editing, setEditing] = useState<number | null>(null);
  const list = useMemo(
    () => [...PUBLIC_STREAMS, ...parseStreams(localStorageStore().getItem(STREAM_STORE))],
    [],
  );
  // Re-read on each mount (after the player closes).
  const watching = useMemo(() => watchStore(store, profile).entries(), [store, profile]);
  useEffect(() => setFocus('dev-0'), []);
  return (
    <main class="hello">
      <img class="hello__logo" src={`./${appinfo.largeIcon}`} alt="" width={130} height={130} />
      <h1 class="hello__title">{appinfo.title}</h1>
      <p class="hello__version">{appinfo.version}</p>
      <p class="dev__state">
        Screen: {screen} · tab {nav.tab} · pages under it {nav.trail.length}
      </p>
      <FocusContext.Provider value={row.focusKey}>
        <div ref={row.ref} class="dev__row">
          {ACTIONS.map(([label, f], i) => (
            <DevButton key={label} focusKey={`dev-${i}`} label={label} onOk={() => setNav(f)} />
          ))}
          <DevButton label="Restart" onOk={restartApp} />
        </div>
      </FocusContext.Provider>
      <FocusContext.Provider value={streams.focusKey}>
        <div ref={streams.ref} class="dev__row dev__row--streams">
          {list.map((s, i) => (
            <DevButton
              key={i}
              label={`${s.live ? 'Live' : 'VOD'}: ${s.name}`}
              onOk={() =>
                setNav((n) => ({
                  ...n,
                  play: {
                    title: s.name,
                    url: s.url,
                    itemId: urlId(s.url),
                    live: s.live,
                    startMs: 0,
                    season: 0,
                    episode: 0,
                  },
                }))
              }
            />
          ))}
        </div>
      </FocusContext.Provider>
      <FocusContext.Provider value={resume.focusKey}>
        <div ref={resume.ref} class="dev__row dev__row--streams">
          {watching.map((e) => (
            <DevButton
              key={e.itemId}
              label={`Resume: ${e.title} · ${fmtTime(e.pos)}`}
              onOk={() =>
                setNav((n) => ({
                  ...n,
                  play: {
                    title: e.title,
                    url: e.url,
                    itemId: e.itemId,
                    live: false,
                    startMs: e.pos,
                    season: e.season,
                    episode: e.ep,
                  },
                }))
              }
            />
          ))}
        </div>
      </FocusContext.Provider>
      <FocusContext.Provider value={pls.focusKey}>
        <div ref={pls.ref} class="dev__row dev__row--streams">
          {playlists.lists.map((p, i) => (
            <DevButton
              key={p.url}
              label={`Edit: ${p.name}${i === playlists.active ? ' (main)' : ''}`}
              onOk={() => setEditing(i)}
            />
          ))}
        </div>
      </FocusContext.Provider>
      {editing !== null && (
        <PlaylistEditDialog
          store={playlists}
          index={editing}
          onAdd={() => setNav((n) => ({ ...n, adding: true }))}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}
