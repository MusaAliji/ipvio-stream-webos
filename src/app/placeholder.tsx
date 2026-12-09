import { useEffect, useMemo } from 'preact/hooks';
import appinfo from '../../public/appinfo.json';
import { TAB_LIVE, TAB_SEARCH, pushTop, type Nav, type Screen } from '../logic/nav-logic';
import { restartApp } from '../platform/lifecycle';
import { localStorageStore } from '../platform/storage';
import { FocusContext, setFocus, useFocusable } from '../ui/focus';
import { PUBLIC_STREAMS, STREAM_STORE, parseStreams } from '../ui/playback-streams';

/**
 * Stand-in for every screen until the real ones are ported (M1, M3): shows
 * which screen the shell routed to and offers buttons that open the others, so
 * the screen priority and Back can be checked on the TV. English developer
 * text, not UI strings (CLAUDE.md section 4). Each screen task replaces its
 * case in the shell. The second row plays the test streams of the playback
 * probe (T-012), plus the maintainer's own saved under `dev_playback_streams`,
 * in the player screen (T-014).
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

export function Placeholder({ screen, nav, setNav }: { screen: Screen; nav: Nav; setNav: SetNav }) {
  const row = useFocusable<HTMLDivElement>({ focusKey: 'dev-row' });
  const streams = useFocusable<HTMLDivElement>({ focusKey: 'dev-streams' });
  const list = useMemo(
    () => [...PUBLIC_STREAMS, ...parseStreams(localStorageStore().getItem(STREAM_STORE))],
    [],
  );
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
                setNav((n) => ({ ...n, play: { title: s.name, url: s.url, live: s.live } }))
              }
            />
          ))}
        </div>
      </FocusContext.Provider>
    </main>
  );
}
