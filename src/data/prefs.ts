import type { KeyValueStore } from '../platform/storage';
import { scopedName } from './profiles';

/**
 * Preferences mirror: one Android SharedPreferences file as a [KeyValueStore]
 * entry (ADR 0004). The file keeps the same name and keys as on Android, and
 * each value keeps its type (string, boolean, int, long, float, string set).
 *
 * The whole file is one JSON object in the backing entry, mapping each key to a
 * tagged value `[tag, value]`. The tags are the ones the backup format uses
 * (`Backup.kt`), so a string set is `['t', [...]]` — the backup tag `t` — and a
 * future backup writer reuses this representation unchanged.
 *
 * Reads and writes match `SharedPreferences`: a typed getter returns its value
 * only when the stored type matches (otherwise the default), and an [Editor]
 * batches changes until `commit()` or `apply()`.
 */

/** Value type tag, identical to the backup format tags (`Backup.prefsToJson`). */
export type PrefTag = 's' | 'b' | 'i' | 'l' | 'f' | 't';

/** A stored entry: its type tag and value. A string set keeps unique strings. */
export type StoredValue =
  ['s', string] | ['b', boolean] | ['i', number] | ['l', number] | ['f', number] | ['t', string[]];

/** A value as the caller sees it; a string set comes back as a `Set`. */
export type PrefValue = string | boolean | number | Set<string>;

/**
 * Reports a storage failure (most often the quota is full). The mirror never
 * throws out of a write: it reports and returns `false` from `commit()` instead,
 * so a full disk never crashes the app.
 */
export type StorageErrorReporter = (error: unknown, file: string) => void;

const defaultReporter: StorageErrorReporter = (error, file) => {
  // Only the file name is logged, never a value: preference files hold user data.
  console.warn(`storage write failed for "${file}":`, error);
};

type PutOp = { kind: 'put'; key: string; value: StoredValue };
type RemoveOp = { kind: 'remove'; key: string };
type Op = PutOp | RemoveOp;

/** Batches changes to one file; nothing is written until `commit()`/`apply()`. */
export class Editor {
  private readonly ops: Op[] = [];
  private cleared = false;

  constructor(private readonly prefs: Prefs) {}

  putString(key: string, value: string): this {
    return this.put(key, ['s', value]);
  }

  putBoolean(key: string, value: boolean): this {
    return this.put(key, ['b', value]);
  }

  putInt(key: string, value: number): this {
    return this.put(key, ['i', Math.trunc(value)]);
  }

  putLong(key: string, value: number): this {
    return this.put(key, ['l', Math.trunc(value)]);
  }

  putFloat(key: string, value: number): this {
    return this.put(key, ['f', value]);
  }

  putStringSet(key: string, value: Iterable<string>): this {
    return this.put(key, ['t', [...new Set(value)]]);
  }

  remove(key: string): this {
    this.ops.push({ kind: 'remove', key });
    return this;
  }

  /**
   * Clears every key of the file. As on Android, `clear()` is applied before the
   * puts of the same editor, whatever the call order, so puts survive it.
   */
  clear(): this {
    this.cleared = true;
    return this;
  }

  /** Writes the changes. Returns `false` on a storage failure (reported). */
  commit(): boolean {
    return this.prefs.write(this.cleared, this.ops);
  }

  /** Writes the changes, ignoring the result (failures are still reported). */
  apply(): void {
    this.prefs.write(this.cleared, this.ops);
  }

  private put(key: string, value: StoredValue): this {
    this.ops.push({ kind: 'put', key, value });
    return this;
  }
}

export class Prefs {
  constructor(
    private readonly store: KeyValueStore,
    /** The scoped file name, e.g. `ipvio_settings` or `ipvio_settings_p1`. */
    readonly file: string,
    private readonly onError: StorageErrorReporter = defaultReporter,
  ) {}

  getString(key: string, fallback: string | null = null): string | null {
    const v = this.read()[key];
    return v && v[0] === 's' ? v[1] : fallback;
  }

  getBoolean(key: string, fallback = false): boolean {
    const v = this.read()[key];
    return v && v[0] === 'b' ? v[1] : fallback;
  }

  getInt(key: string, fallback = 0): number {
    const v = this.read()[key];
    return v && v[0] === 'i' ? v[1] : fallback;
  }

  getLong(key: string, fallback = 0): number {
    const v = this.read()[key];
    return v && v[0] === 'l' ? v[1] : fallback;
  }

  getFloat(key: string, fallback = 0): number {
    const v = this.read()[key];
    return v && v[0] === 'f' ? v[1] : fallback;
  }

  getStringSet(key: string): Set<string> | null;
  getStringSet(key: string, fallback: Set<string>): Set<string>;
  getStringSet(key: string, fallback: Set<string> | null = null): Set<string> | null {
    const v = this.read()[key];
    return v && v[0] === 't' ? new Set(v[1]) : fallback;
  }

  contains(key: string): boolean {
    return key in this.read();
  }

  /** Every entry as the caller sees it (a string set as a `Set`). */
  all(): Record<string, PrefValue> {
    const map = this.read();
    const out: Record<string, PrefValue> = {};
    for (const key of Object.keys(map)) {
      const v = map[key] as StoredValue;
      out[key] = v[0] === 't' ? new Set(v[1]) : v[1];
    }
    return out;
  }

  /**
   * Every entry in the tagged form the backup format uses. A copy, so callers
   * cannot mutate the stored data; the single place the type tags are produced.
   */
  entriesTagged(): Record<string, StoredValue> {
    const map = this.read();
    const out: Record<string, StoredValue> = {};
    for (const key of Object.keys(map)) {
      const v = map[key] as StoredValue;
      out[key] = v[0] === 't' ? ['t', [...v[1]]] : ([v[0], v[1]] as StoredValue);
    }
    return out;
  }

  edit(): Editor {
    return new Editor(this);
  }

  /** Applies an editor's batch. Returns `false` on a storage failure. @internal */
  write(cleared: boolean, ops: readonly Op[]): boolean {
    const map = cleared ? {} : this.read();
    for (const op of ops) {
      if (op.kind === 'remove') delete map[op.key];
      else map[op.key] = op.value;
    }
    try {
      this.store.setItem(this.file, JSON.stringify(map));
      return true;
    } catch (error) {
      this.onError(error, this.file);
      return false;
    }
  }

  /** Parses the backing entry. A missing or corrupt entry reads as empty. */
  private read(): Record<string, StoredValue> {
    const raw = this.store.getItem(this.file);
    if (raw === null) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredValue>) : {};
    } catch {
      return {};
    }
  }
}

/**
 * Opens the preference file [baseName] for profile [profileId], applying the
 * profile suffix rule (`Profiles.sp`). Profile 0 uses the plain name.
 */
export function openPrefs(
  store: KeyValueStore,
  baseName: string,
  profileId: number,
  onError?: StorageErrorReporter,
): Prefs {
  return new Prefs(store, scopedName(baseName, profileId), onError);
}
