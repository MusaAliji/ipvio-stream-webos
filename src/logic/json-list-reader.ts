/**
 * Reads a provider list (a JSON array of objects, tens of MB for large providers) entry by entry
 * as it arrives, never whole: Android `XtreamApi.stream` with `flat` (1.4.8 `f4a0360`).
 *
 * Only the bounds of each entry are found here (brackets outside strings); the entry itself goes
 * to the native `JSON.parse`. Numbers come back as JavaScript prints them ("7.50" as "7.5"),
 * where Android keeps the provider's text; ids and dates are integers either way.
 */

const WS = (c: number) => c === 32 || c === 10 || c === 13 || c === 9;
const BOM = 0xfeff;
const Q = 34; // "
const BS = 92; // \
const COMMA = 44;
const OPEN_OBJ = 123;
const OPEN_ARR = 91;
const CLOSE_OBJ = 125;
const CLOSE_ARR = 93;

/** Like Java's `MalformedJsonException` / `EOFException`: an `IOException`, retried like a lost connection. */
const ioError = (m: string) => new Error(m);

const scalar = (v: unknown): string | null =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null;

/** Texts and numbers as text, booleans as "true"/"false", of a list only the first text or number. */
export function flat(o: Record<string, unknown>): Map<string, string> {
  const f = new Map<string, string>();
  for (const k of Object.keys(o)) {
    const v = o[k];
    const s = typeof v === 'boolean' ? String(v) : scalar(v);
    if (s !== null) f.set(k, s);
    else if (Array.isArray(v) && !f.has(k)) {
      for (const x of v) {
        const first = scalar(x);
        if (first !== null) {
          f.set(k, first);
          break;
        }
      }
    }
  }
  // Some providers name the category only in category_ids
  const cat = f.get('category_id');
  const ids = f.get('category_ids');
  if ((cat === undefined || cat.trim() === '') && ids !== undefined) f.set('category_id', ids);
  return f;
}

/**
 * [each] gets every object of the list; [check] is called every 1,000 entries and may throw to
 * stop. `end()` is false when the answer was no list (an error object), and throws when it was
 * empty, cut off or broken.
 */
export function createJsonListReader(
  each: (f: Map<string, string>) => void,
  check: () => void = () => {},
) {
  let state: 'start' | 'list' | 'other' | 'done' = 'start';
  /** Holds only the unfinished entry between pushes. */
  let buf = '';
  let pos = 0;
  /** Start of the current entry in [buf], -1 = between entries. */
  let el = -1;
  let depth = 0;
  let inStr = false;
  let esc = false;
  let k = 0;

  function finish(end: number): void {
    const text = buf.slice(el, end);
    el = -1;
    if (text.charCodeAt(0) === OPEN_OBJ) {
      let o: Record<string, unknown>;
      try {
        o = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw ioError('Malformed JSON');
      }
      each(flat(o));
    }
    if (++k % 1000 === 0) check();
  }

  return {
    push(text: string): void {
      if (state === 'other' || state === 'done') return;
      buf += text;
      for (; pos < buf.length; pos++) {
        const c = buf.charCodeAt(pos);
        if (state === 'start') {
          if (WS(c) || c === BOM) continue;
          state = c === OPEN_ARR ? 'list' : 'other';
          if (state === 'other') break;
          continue;
        }
        if (el < 0) {
          if (WS(c) || c === COMMA) continue;
          if (c === CLOSE_ARR) {
            state = 'done';
            break;
          }
          el = pos;
          depth = 0;
        }
        if (inStr) {
          if (esc) esc = false;
          else if (c === BS) esc = true;
          else if (c === Q) {
            inStr = false;
            if (depth === 0) finish(pos + 1);
          }
          continue;
        }
        if (c === Q) inStr = true;
        else if (c === OPEN_OBJ || c === OPEN_ARR) depth++;
        else if (depth === 0 && (WS(c) || c === COMMA || c === CLOSE_ARR)) {
          finish(pos); // end of a number, true, false or null
          if (c === CLOSE_ARR) {
            state = 'done';
            break;
          }
        } else if (c === CLOSE_OBJ || c === CLOSE_ARR) {
          if (depth === 0) throw ioError('Malformed JSON');
          if (--depth === 0) finish(pos + 1);
        }
      }
      if (state === 'list' && el >= 0) {
        buf = buf.slice(el);
        pos -= el;
        el = 0;
      } else {
        buf = '';
        pos = 0;
      }
    },

    end(): boolean {
      if (state === 'start' || state === 'list') throw ioError('End of input');
      return state === 'done';
    },
  };
}
