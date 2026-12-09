import { useEffect, useState } from 'preact/hooks';
import { KEY, keyName, type RemoteKey } from '../platform/keys';
import { focusScale } from './look';
import { FocusContext, setFocus, useFocusable } from './focus';
import './keys-page.css';

/**
 * Dev-only key test screen (T-006 acceptance), at `index.html#keys`: lights up
 * every remote key as it is pressed and shows the raw code of unknown keys.
 * The tiles test spatial navigation, OK, long OK, the Menu key and the
 * pointer (hover, short and long press). English developer text, not UI strings (CLAUDE.md section 4).
 */

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const NAMED = Object.keys(KEY) as RemoteKey[];
/** Shown name of a key code; unknown codes as "#<code>". */
const nameOf = (code: number): string => keyName(code) ?? `#${code}`;

interface LastKey {
  code: number;
  key: string;
  name: string;
  repeat: boolean;
}

function Tile({ n, log }: { n: number; log: (s: string) => void }) {
  const { ref, focused } = useFocusable<HTMLDivElement>({
    focusKey: `tile-${n}`,
    onOk: () => log(`OK on tile ${n}`),
    onLongOk: () => log(`Long OK on tile ${n}`),
    onMenu: () => log(`Menu on tile ${n}`),
  });
  return (
    <div
      ref={ref}
      class={focused ? 'keys__tile keys__tile--focused' : 'keys__tile'}
      style={focused ? { transform: `scale(${focusScale(1.08)})` } : undefined}
    >
      {n}
    </div>
  );
}

export function KeysPage() {
  const [down, setDown] = useState<Record<string, boolean>>({});
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [last, setLast] = useState<LastKey | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const grid = useFocusable<HTMLDivElement>({
    focusKey: 'tiles',
    preferredChildFocusKey: 'tile-1',
  });
  const log = (s: string) => setEvents((ev) => [s, ...ev].slice(0, 6));

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const name = nameOf(e.keyCode);
      setLast({ code: e.keyCode, key: e.key, name, repeat: e.repeat });
      setDown((d) => ({ ...d, [name]: true }));
      setSeen((s) => ({ ...s, [name]: true }));
    };
    const onUp = (e: KeyboardEvent) => {
      setDown((d) => ({ ...d, [nameOf(e.keyCode)]: false }));
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    setFocus('tiles');
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const keyCap = (name: string) => (
    <span
      key={name}
      class={
        down[name]
          ? 'keys__cap keys__cap--down'
          : seen[name]
            ? 'keys__cap keys__cap--seen'
            : 'keys__cap'
      }
    >
      {name}
    </span>
  );
  const unknown = Object.keys(seen).filter((n) => n.charAt(0) === '#');

  return (
    <div class="keys">
      <h1 class="keys__h1">Remote keys</h1>
      <p class="keys__sub">
        Press every key: it turns green while held and stays marked once seen. Back does not leave
        the app.
      </p>

      <div class="keys__row">{NAMED.map(keyCap)}</div>
      <div class="keys__row">{DIGITS.map(keyCap)}</div>
      <div class="keys__row">{unknown.map(keyCap)}</div>

      <p class="keys__last">
        {last
          ? `keyCode ${last.code}   key "${last.key}"   ${last.name}${last.repeat ? '   (repeat)' : ''}`
          : 'No key yet'}
      </p>

      <h2 class="keys__h2">Focus: arrows, OK, long OK (0.35 s), Menu, pointer hover and press</h2>
      <FocusContext.Provider value={grid.focusKey}>
        <div ref={grid.ref} class="keys__tiles">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <Tile key={n} n={n} log={log} />
          ))}
        </div>
      </FocusContext.Provider>
      <ul class="keys__log">
        {events.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </div>
  );
}
