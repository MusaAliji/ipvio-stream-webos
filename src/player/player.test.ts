import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineEvent, EngineFactory, EngineKind, LoadRequest, PlayerEngine } from './engine';
import { createPlayer, type PlayerDeps, type RetryReason } from './player';

/** A fake engine per load; records which engines hold a decoder. */
class Fake {
  alive = new Set<FakeEngine>();
  made: FakeEngine[] = [];
  maxAlive = 0;
  pending = new Map<EngineKind, () => void>();
  online: (() => void) | null = null;

  factory(kind: EngineKind): EngineFactory {
    return (_stage, req, emit) => {
      const e = new FakeEngine(kind, req, emit, this);
      this.alive.add(e);
      this.made.push(e);
      this.maxAlive = Math.max(this.maxAlive, this.alive.size);
      return e;
    };
  }

  /** Engine code loads at once unless `hold` keeps it pending until `resolve(kind)`. */
  deps(hold: EngineKind[] = []): PlayerDeps {
    return {
      loadEngine: (kind) =>
        new Promise((ok) => {
          if (hold.includes(kind)) this.pending.set(kind, () => ok(this.factory(kind)));
          else ok(this.factory(kind));
        }),
      onOnline: (cb) => {
        this.online = cb;
        return () => (this.online = null);
      },
    };
  }

  get last(): FakeEngine {
    return this.made[this.made.length - 1]!;
  }
}

class FakeEngine implements PlayerEngine {
  pos = 0;
  isPaused = false;
  released = false;
  constructor(
    readonly kind: EngineKind,
    readonly req: LoadRequest,
    readonly emit: (e: EngineEvent) => void,
    private readonly owner: Fake,
  ) {}
  play() {
    this.isPaused = false;
  }
  pause() {
    this.isPaused = true;
  }
  position() {
    return this.pos;
  }
  duration() {
    return 100;
  }
  paused() {
    return this.isPaused;
  }
  seek() {}
  tracks() {
    return { audio: [], audioOn: -1, text: [], textOn: -1 };
  }
  setAudio() {}
  setText() {}
  stats() {
    return { width: 0, height: 0, bufferAhead: 0, droppedFrames: 0, totalFrames: 0 };
  }
  release() {
    this.released = true;
    this.owner.alive.delete(this);
  }
  fail(status = 0, code = 0) {
    this.emit({ type: 'error', error: { code, status, message: 'x' } });
  }
}

const stage = {} as HTMLElement;
const VOD = 'http://h/movie/1.mp4';
const LIVE = 'http://h/live/1.ts';

let fake: Fake;
let retries: [RetryReason, number, number | null][];
let failed: number[];
let states: string[];
const callbacks = {
  onRetry: (r: RetryReason, n: number, max: number | null) => retries.push([r, n, max]),
  onFail: (e: { status: number }) => failed.push(e.status),
  onState: (s: string) => states.push(s),
};

beforeEach(() => {
  vi.useFakeTimers();
  fake = new Fake();
  retries = [];
  failed = [];
  states = [];
});
afterEach(() => vi.useRealTimers());

describe('one engine at a time', () => {
  it('a new load releases the previous engine before the next one is created', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false);
    await p.load(LIVE, true);
    expect(fake.made.map((e) => e.kind)).toEqual(['native', 'mpegts']);
    expect(fake.made[0]!.released).toBe(true);
    expect(fake.maxAlive).toBe(1);
    expect(p.current()).toBe(fake.last);
  });

  it('a slow engine load that was overtaken never takes a decoder', async () => {
    const p = createPlayer(stage, callbacks, fake.deps(['mpegts']));
    const slow = p.load(LIVE, true);
    await p.load(VOD, false);
    fake.pending.get('mpegts')!();
    await slow;
    expect(fake.made.map((e) => e.kind)).toEqual(['native']);
    expect(fake.alive.size).toBe(1);
  });

  it('release frees the engine, and its late events change nothing', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false);
    const e = fake.last;
    p.release();
    expect(e.released).toBe(true);
    e.fail();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fake.made.length).toBe(1);
    expect(p.current()).toBeNull();
  });
});

describe('retry after a mid-play error (Android onPlayerError)', () => {
  it('VOD retries three times with 1.5 / 3 / 4.5 s pauses at the same position, then fails', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false);
    fake.last.emit({ type: 'ready' });
    fake.last.pos = 42;
    for (const pause of [1500, 3000, 4500]) {
      fake.last.fail(503);
      await vi.advanceTimersByTimeAsync(pause - 1);
      const before = fake.made.length;
      await vi.advanceTimersByTimeAsync(1);
      expect(fake.made.length).toBe(before + 1);
      expect(fake.last.req.startSec).toBe(42);
      fake.last.pos = 42;
    }
    expect(retries).toEqual([
      ['error', 1, 3],
      ['error', 2, 3],
      ['error', 3, 3],
    ]);
    fake.last.fail(503);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(failed).toEqual([503]);
    expect(fake.made.length).toBe(4);
    expect(fake.maxAlive).toBe(1);
  });

  it('ready resets the count', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false);
    for (let i = 0; i < 5; i++) {
      fake.last.fail();
      await vi.advanceTimersByTimeAsync(1500);
      fake.last.emit({ type: 'ready' });
    }
    expect(retries.map((r) => r[1])).toEqual([1, 1, 1, 1, 1]);
    expect(failed).toEqual([]);
  });

  it('live retries from the live edge; a permanent HTTP answer fails at once', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(LIVE, true);
    fake.last.pos = 99;
    fake.last.fail(0);
    await vi.advanceTimersByTimeAsync(1500);
    expect(retries).toEqual([['error', 1, null]]);
    expect(fake.last.req).toEqual({ url: LIVE, live: true, startSec: 0 });
    fake.last.fail(404);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(failed).toEqual([404]);
    expect(fake.made.length).toBe(2);
  });
});

describe('reconnects', () => {
  it('watchdog: live buffering for more than 15 s reconnects on the 5 s tick', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(LIVE, true);
    fake.last.emit({ type: 'buffering' });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fake.made.length).toBe(1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fake.made.length).toBe(2);
    expect(retries).toEqual([['stuck', 1, null]]);
  });

  it('watchdog ignores buffering while paused', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(LIVE, true);
    fake.last.emit({ type: 'buffering' });
    fake.last.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fake.made.length).toBe(1);
  });

  it('a live stream the server ended reconnects after 800 ms; VOD reports the end', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(LIVE, true);
    fake.last.emit({ type: 'ended' });
    await vi.advanceTimersByTimeAsync(800);
    expect(fake.made.length).toBe(2);
    expect(retries).toEqual([['ended', 1, null]]);
    await p.load(VOD, false);
    fake.last.emit({ type: 'ended' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fake.made.length).toBe(3);
    expect(states[states.length - 1]).toBe('ended');
  });

  it('a new stream gets a fresh count of live-end reconnects (Android resets liveEnds per URL)', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(LIVE, true);
    for (let i = 0; i < 30; i++) {
      fake.last.emit({ type: 'ended' });
      await vi.advanceTimersByTimeAsync(800);
    }
    fake.last.emit({ type: 'ended' });
    await vi.advanceTimersByTimeAsync(800);
    expect(fake.made.length).toBe(31);
    await p.load('http://h/live/2.ts', true);
    fake.last.emit({ type: 'ended' });
    await vi.advanceTimersByTimeAsync(800);
    expect(fake.made.length).toBe(33);
  });

  it('a resumed VOD that fails before its first frame retries at the resume position', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false, 1200);
    fake.last.fail(); // position() is still 0
    await vi.advanceTimersByTimeAsync(1500);
    expect(fake.last.req.startSec).toBe(1200);
  });

  it('network back reloads a failed stream at once with a fresh count', async () => {
    const p = createPlayer(stage, callbacks, fake.deps());
    await p.load(VOD, false);
    fake.last.fail(403);
    expect(failed).toEqual([403]);
    fake.online!();
    expect(fake.made.length).toBe(2);
    expect(retries).toEqual([['online', 0, null]]);
    fake.online!(); // not in error any more: nothing
    expect(fake.made.length).toBe(2);
    p.release();
    expect(fake.online).toBeNull();
  });
});
