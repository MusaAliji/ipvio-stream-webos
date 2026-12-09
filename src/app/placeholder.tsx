import { useEffect, useState } from 'preact/hooks';
import appinfo from '../../public/appinfo.json';
import { TAB_LIVE, TAB_SEARCH, pushTop, type Nav, type Screen } from '../logic/nav-logic';
import { onVisibility, restartApp } from '../platform/lifecycle';
import { FocusContext, setFocus, useFocusable } from '../ui/focus';

/**
 * Stand-in for every screen until the real ones are ported (M1, M3): shows
 * which screen the shell routed to and offers buttons that open the others, so
 * the screen priority and Back can be checked on the TV. English developer
 * text, not UI strings (CLAUDE.md section 4). Each screen task replaces its
 * case in the shell.
 */

type SetNav = (f: (n: Nav) => Nav) => void;

const ACTIONS: [string, (n: Nav) => Nav][] = [
  ['Detail', (n) => pushTop(n, { kind: 'detail', id: `d${n.trail.length}` })],
  ['Person', (n) => pushTop(n, { kind: 'person', id: `p${n.trail.length}` })],
  ['Browse', (n) => ({ ...n, browse: {} })],
  ['Categories', (n) => ({ ...n, cats: {} })],
  ['Add playlist', (n) => ({ ...n, adding: true })],
  ['Play live', (n) => ({ ...n, play: { live: true } })],
  ['Play movie', (n) => ({ ...n, play: { live: false } })],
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

/** Shows the pauses a player would make while the app is hidden (T-014 pauses for real). */
function useHiddenLog(on: boolean): string[] {
  const [log, setLog] = useState<string[]>([]);
  useEffect(() => {
    if (!on) return;
    return onVisibility((hidden) =>
      setLog((l) =>
        [`${new Date().toLocaleTimeString()} ${hidden ? 'hidden: pause' : 'shown'}`, ...l].slice(
          0,
          4,
        ),
      ),
    );
  }, [on]);
  return log;
}

export function Placeholder({ screen, nav, setNav }: { screen: Screen; nav: Nav; setNav: SetNav }) {
  const row = useFocusable<HTMLDivElement>({ focusKey: 'dev-row' });
  const log = useHiddenLog(screen === 'player');
  useEffect(() => setFocus('dev-0'), []);
  return (
    <main class="hello">
      <img class="hello__logo" src={`./${appinfo.largeIcon}`} alt="" width={130} height={130} />
      <h1 class="hello__title">{appinfo.title}</h1>
      <p class="hello__version">{appinfo.version}</p>
      <p class="dev__state">
        Screen: {screen} · tab {nav.tab} · pages under it {nav.trail.length}
        {nav.play ? ` · playing ${nav.play.live ? 'live' : 'movie'}` : ''}
      </p>
      {log.map((l) => (
        <p class="dev__log">{l}</p>
      ))}
      <FocusContext.Provider value={row.focusKey}>
        <div ref={row.ref} class="dev__row">
          {ACTIONS.map(([label, f], i) => (
            <DevButton key={label} focusKey={`dev-${i}`} label={label} onOk={() => setNav(f)} />
          ))}
          <DevButton label="Restart" onOk={restartApp} />
        </div>
      </FocusContext.Provider>
    </main>
  );
}
