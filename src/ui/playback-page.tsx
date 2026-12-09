import { useEffect, useRef, useState } from 'preact/hooks';
import { KEY } from '../platform/keys';
import { localStorageStore } from '../platform/storage';
import { setFocus, useFocusable } from './focus';
import { PUBLIC_STREAMS, STREAM_STORE, parseStreams, type TestStream } from './playback-streams';
import './playback-page.css';
// The package's `exports` hide this path, so it is imported by file.
import dashUrl from '../../node_modules/dashjs/dist/legacy/umd/dash.all.min.js?url';
// hls.js's ESM build has no inline worker: without workerPath it transmuxes on the main thread.
import hlsWorkerUrl from 'hls.js/dist/hls.worker.js?url';

/**
 * Dev-only playback probe for the T-012 spike, at `index.html#playback`: plays
 * a test stream with native `<video>`, hls.js, mpegts.js or dash.js and shows
 * time to first frame, track lists, SourceBuffers, dropped frames, JS heap and
 * errors. Channel up/down zaps through the list. "Capabilities" lists
 * `canPlayType` / `MediaSource.isTypeSupported` results. Throwaway spike code:
 * the real engines come with T-013. English developer text, not UI strings
 * (CLAUDE.md section 4). The JS engines are loaded only when used.
 */

const ENGINES = ['native', 'hls.js', 'mpegts.js', 'dash.js'] as const;
type Engine = (typeof ENGINES)[number];

type DashJs = typeof import('dashjs');
// shortcut: dash.js's ES5 build as a plain script tag. Bundling its modern
// build breaks it (Babel's object-rest helper ends up reading a shadowed
// variable after minification); T-013 decides how the real engine is built.
function loadDash(): Promise<DashJs> {
  const w = window as { dashjs?: DashJs };
  if (w.dashjs) return Promise.resolve(w.dashjs);
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = dashUrl;
    s.onload = () => (w.dashjs ? ok(w.dashjs) : fail(new Error('dash.js: no global after load')));
    s.onerror = () => fail(new Error('dash.js: script failed to load'));
    document.head.appendChild(s);
  });
}

const TYPES = [
  'video/mp4; codecs="avc1.640028"',
  'video/mp4; codecs="hvc1.1.6.L120.90"',
  'video/mp4; codecs="hvc1.2.4.L153.B0"',
  'video/mp4; codecs="dvh1.05.06"',
  'audio/mp4; codecs="mp4a.40.2"',
  'audio/mp4; codecs="ac-3"',
  'audio/mp4; codecs="ec-3"',
  'audio/mp4; codecs="dtsc"',
  'audio/mp4; codecs="dtse"',
  'video/mp2t',
  'video/mp2t; codecs="avc1.640028,mp4a.40.2"',
  'application/vnd.apple.mpegurl',
  'application/x-mpegURL',
  'application/dash+xml',
  'video/x-matroska',
  'video/webm; codecs="vp9"',
];

interface Tracks {
  audio: string[];
  audioOn: number;
  text: string[];
  textOn: number;
}

/** One running engine on one `<video>`. */
interface Session {
  tracks(): Tracks;
  audio(i: number): void;
  /** -1 turns subtitles off. */
  text(i: number): void;
  stop(): void;
}

interface AudioTrackLike {
  label: string;
  language: string;
  enabled: boolean;
}
// Not in TypeScript's DOM types; whether webOS has it is one of the questions.
const audioTracksOf = (v: HTMLVideoElement): AudioTrackLike[] =>
  Array.from((v as unknown as { audioTracks?: ArrayLike<AudioTrackLike> }).audioTracks ?? []);

const errorText = (e: unknown): string =>
  e instanceof Error ? `${e.name}: ${e.message}` : (JSON.stringify(e) ?? String(e));

/**
 * A fresh `<video>` per stream: an engine leaves state on its element (dash.js
 * keeps its text tracks, and the next stream stayed paused), which would skew
 * the next measurement.
 */
function newVideo(stage: HTMLElement, cls: string, muted: boolean): HTMLVideoElement {
  const v = document.createElement('video');
  v.className = cls;
  v.autoplay = true;
  v.muted = muted;
  stage.appendChild(v);
  return v;
}

function disposeVideo(v: HTMLVideoElement): void {
  v.removeAttribute('src');
  v.load();
  v.remove();
}

/** Tracks as the `<video>` element reports them (native, mpegts.js). */
function elementTracks(v: HTMLVideoElement): Omit<Session, 'stop'> {
  return {
    tracks: () => {
      const a = audioTracksOf(v);
      const t = Array.from(v.textTracks);
      return {
        audio: a.map((x) => `${x.language} ${x.label}`),
        audioOn: a.findIndex((x) => x.enabled),
        text: t.map((x) => `${x.kind} ${x.language} ${x.label}`),
        textOn: t.findIndex((x) => x.mode === 'showing'),
      };
    },
    audio: (i) => audioTracksOf(v).forEach((x, j) => (x.enabled = j === i)),
    text: (i) =>
      Array.from(v.textTracks).forEach((x, j) => (x.mode = j === i ? 'showing' : 'disabled')),
  };
}

async function start(
  engine: Engine,
  v: HTMLVideoElement,
  s: TestStream,
  log: (m: string) => void,
): Promise<Session> {
  switch (engine) {
    case 'native':
      v.src = s.url;
      return { ...elementTracks(v), stop: () => disposeVideo(v) };
    case 'hls.js': {
      const Hls = (await import('hls.js')).default;
      if (!Hls.isSupported()) throw new Error('hls.js: not supported here');
      const h = new Hls({ workerPath: hlsWorkerUrl });
      h.on(Hls.Events.ERROR, (_e, d) => log(`hls.js ${d.fatal ? 'FATAL ' : ''}${d.details}`));
      h.loadSource(s.url);
      h.attachMedia(v);
      const name = (t: { lang?: string; name: string }) => `${t.lang ?? ''} ${t.name}`;
      return {
        tracks: () => ({
          audio: h.audioTracks.map(name),
          audioOn: h.audioTrack,
          text: h.subtitleTracks.map(name),
          textOn: h.subtitleTrack,
        }),
        audio: (i) => (h.audioTrack = i),
        text: (i) => (h.subtitleTrack = i),
        stop: () => {
          h.destroy();
          disposeVideo(v);
        },
      };
    }
    case 'mpegts.js': {
      const mpegts = (await import('mpegts.js')).default;
      if (!mpegts.isSupported()) throw new Error('mpegts.js: not supported here');
      const p = mpegts.createPlayer({ type: 'mpegts', isLive: s.live, url: s.url });
      p.on(mpegts.Events.ERROR, (type: string, detail: string) =>
        log(`mpegts.js ${type} ${detail}`),
      );
      p.attachMediaElement(v);
      p.load();
      return {
        ...elementTracks(v),
        stop: () => {
          p.destroy();
          disposeVideo(v);
        },
      };
    }
    case 'dash.js': {
      const { MediaPlayer } = await loadDash();
      const p = MediaPlayer().create();
      p.on('error', (e) => log(`dash.js ${errorText((e as { error?: unknown }).error)}`));
      p.initialize(v, s.url, true);
      return {
        tracks: () => {
          const a = p.getTracksFor('audio');
          const on = p.getCurrentTrackFor('audio');
          return {
            audio: a.map((x) => `${x.lang ?? ''} ${x.codec ?? ''}`),
            audioOn: a.findIndex((x) => x.id === on?.id),
            text: p.getTracksFor('text').map((x) => `${x.lang ?? ''} ${x.mimeType ?? ''}`),
            textOn: p.getCurrentTextTrackIndex(),
          };
        },
        audio: (i) => {
          const t = p.getTracksFor('audio')[i];
          if (t) p.setCurrentTrack(t);
        },
        text: (i) => p.setTextTrack(i),
        stop: () => {
          p.destroy();
          disposeVideo(v);
        },
      };
    }
  }
}

/** SourceBuffers the engines create, for the audio delay test (MSE `timestampOffset`). */
interface TrackedBuffer {
  ms: MediaSource;
  sb: SourceBuffer;
  mime: string;
}
const buffers: TrackedBuffer[] = [];
let watching = false;

/** Records every SourceBuffer from now on; only this page patches MediaSource. */
function watchBuffers(): void {
  if (watching || typeof MediaSource === 'undefined') return;
  watching = true;
  const add = MediaSource.prototype.addSourceBuffer;
  MediaSource.prototype.addSourceBuffer = function (this: MediaSource, mime: string) {
    const sb = add.call(this, mime);
    buffers.push({ ms: this, sb, mime });
    return sb;
  };
}

/** Buffers still attached to an open MediaSource; drops the others. */
function liveBuffers(): TrackedBuffer[] {
  const live = buffers.filter(
    (b) =>
      b.ms.readyState !== 'closed' && Array.prototype.indexOf.call(b.ms.sourceBuffers, b.sb) >= 0,
  );
  buffers.splice(0, buffers.length, ...live);
  return live;
}

function shiftAudio(delta: number, log: (m: string) => void): void {
  const audio = liveBuffers().filter((b) => b.mime.indexOf('audio') === 0);
  if (!audio.length) log('No audio SourceBuffer (native playback or a muxed buffer)');
  for (const b of audio) {
    const set = () => {
      try {
        b.sb.timestampOffset += delta;
        log(`Audio timestampOffset now ${b.sb.timestampOffset.toFixed(2)} s`);
      } catch (e) {
        log(`timestampOffset: ${errorText(e)}`);
      }
    };
    // No `{ once: true }` on Chromium 53.
    const later = () => {
      b.sb.removeEventListener('updateend', later);
      set();
    };
    if (b.sb.updating) b.sb.addEventListener('updateend', later);
    else set();
  }
}

async function capabilities(): Promise<string[]> {
  const v = document.createElement('video');
  const mse = typeof MediaSource !== 'undefined';
  const lines = TYPES.map(
    (t) =>
      `${t}   canPlayType "${v.canPlayType(t)}"   MSE ${mse ? MediaSource.isTypeSupported(t) : 'none'}`,
  );
  lines.push(
    `audioTracks API ${'audioTracks' in v}   videoTracks API ${'videoTracks' in v}`,
    `HDR media query ${matchMedia('(dynamic-range: high)').matches}   screen ${screen.width}x${screen.height} depth ${screen.colorDepth}`,
  );
  const [hls, mpegts, dash] = await Promise.all([
    import('hls.js'),
    import('mpegts.js'),
    loadDash(),
  ]);
  lines.push(
    `hls.js ${hls.default.version} supported ${hls.default.isSupported()}`,
    `mpegts.js ${mpegts.default.version} ${JSON.stringify(mpegts.default.getFeatureList())}`,
    `dash.js ${dash.MediaPlayer().create().getVersion()} MSE ${dash.supportsMediaSource()}`,
    navigator.userAgent,
  );
  return lines;
}

function Btn(props: { id: string; label: string; on?: boolean; onOk: () => void }) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ focusKey: props.id, onOk: props.onOk });
  useEffect(() => {
    const el = ref.current as { scrollIntoViewIfNeeded?: (center: boolean) => void } | null;
    if (focused) el?.scrollIntoViewIfNeeded?.(false);
  }, [focused]);
  const cls = `pb__btn${props.on ? ' pb__btn--on' : ''}${focused ? ' pb__btn--focused' : ''}`;
  return (
    <div ref={ref} class={cls}>
      {props.label}
    </div>
  );
}

const MiB = (n: number) => `${(n / 1048576).toFixed(0)} MiB`;

export function PlaybackPage() {
  const [streams] = useState(() => [
    ...parseStreams(localStorageStore().getItem(STREAM_STORE)),
    ...PUBLIC_STREAMS,
  ]);
  const stage = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLVideoElement | null>(null);
  const session = useRef<Session | null>(null);
  const second = useRef<Session | null>(null);
  const pip = useRef<HTMLVideoElement | null>(null);
  const secondStarting = useRef(false);
  const [engine, setEngine] = useState<Engine>('native');
  const [index, setIndex] = useState(-1);
  const [timing, setTiming] = useState('');
  const [events, setEvents] = useState<string[]>([]);
  const [caps, setCaps] = useState<string[] | null>(null);
  const [, tick] = useState(0);
  const log = (m: string) => setEvents((ev) => [m, ...ev].slice(0, 8));
  const latest = useRef({ engine, index });
  latest.current = { engine, index };
  // Starts run one after another, so a fast zap never runs two engines at once.
  const chain = useRef(Promise.resolve());

  const stop = () => {
    session.current?.stop();
    session.current = null;
    main.current = null;
  };

  const play = (i: number) => {
    const box = stage.current;
    const n = (i + streams.length) % streams.length;
    const s = streams[n];
    if (!box || !s) return;
    latest.current.index = n;
    setIndex(n);
    const eng = latest.current.engine;
    // From the key press: zapping time includes stopping the previous engine.
    const t0 = performance.now();
    chain.current = chain.current.then(async () => {
      stop();
      const v = newVideo(box, 'pb__video', false);
      main.current = v;
      const ms = () => `${Math.round(performance.now() - t0)} ms`;
      let meta = '';
      setTiming('loading…');
      setEvents([]);
      v.onloadedmetadata = () => (meta = ms());
      v.onplaying = () => {
        setTiming(`metadata ${meta}, first playing ${ms()}`);
        v.onplaying = null;
      };
      v.onerror = () => log(`<video> error ${v.error?.code ?? ''} ${v.error?.message ?? ''}`);
      try {
        session.current = await start(eng, v, s, log);
      } catch (e) {
        log(errorText(e));
        disposeVideo(v);
        main.current = null;
      }
    });
  };

  const toggleSecond = () => {
    const box = stage.current;
    if (!box) return;
    if (secondStarting.current) return;
    if (second.current) {
      second.current.stop();
      second.current = null;
      pip.current = null;
      tick((n) => n + 1);
      return;
    }
    // The stream already playing, so the format suits the engine and a failure means a decoder limit.
    const s = streams[latest.current.index];
    if (!s) return log('2nd: start a stream first');
    const v = newVideo(box, 'pb__pip', true);
    secondStarting.current = true;
    start(latest.current.engine, v, s, (m) => log(`2nd: ${m}`)).then(
      (x) => {
        second.current = x;
        pip.current = v;
        secondStarting.current = false;
        tick((n) => n + 1);
      },
      (e: unknown) => {
        log(`2nd: ${errorText(e)}`);
        disposeVideo(v);
        secondStarting.current = false;
      },
    );
  };

  const cycle = (kind: 'audio' | 'text') => {
    const x = session.current;
    if (!x) return;
    const t = x.tracks();
    if (kind === 'audio') {
      if (t.audio.length) x.audio((t.audioOn + 1) % t.audio.length);
    } else if (t.text.length) {
      x.text(t.textOn + 1 >= t.text.length ? -1 : t.textOn + 1);
    }
  };

  useEffect(() => {
    watchBuffers();
    setFocus('s-0');
    const timer = setInterval(() => tick((n) => n + 1), 500);
    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === KEY.ChannelUp) play(latest.current.index + 1);
      else if (e.keyCode === KEY.ChannelDown) play(latest.current.index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      stop();
      second.current?.stop();
    };
  }, []);

  const v = main.current;
  const t = session.current?.tracks();
  const heap = (performance as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } })
    .memory;
  // Chromium 53 has only the prefixed counters.
  const old = v as { webkitDecodedFrameCount?: number; webkitDroppedFrameCount?: number } | null;
  const q =
    v && 'getVideoPlaybackQuality' in v
      ? v.getVideoPlaybackQuality()
      : old?.webkitDecodedFrameCount !== undefined
        ? {
            totalVideoFrames: old.webkitDecodedFrameCount,
            droppedVideoFrames: old.webkitDroppedFrameCount ?? 0,
          }
        : null;
  const p2 = pip.current;
  const end = v && v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
  const info = [
    `${engine}   ${streams[index]?.name ?? 'nothing playing'}`,
    `Start: ${timing}`,
    v
      ? `${v.videoWidth}x${v.videoHeight}   t ${v.currentTime.toFixed(1)} s   buffered to ${end.toFixed(1)} s   readyState ${v.readyState}`
      : '',
    q ? `Frames ${q.totalVideoFrames}, dropped ${q.droppedVideoFrames}` : 'Frames: no quality API',
    heap ? `JS heap ${MiB(heap.usedJSHeapSize)} of ${MiB(heap.jsHeapSizeLimit)}` : 'JS heap: n/a',
    t ? `Audio [${t.audioOn}]: ${t.audio.join(' | ') || 'none'}` : '',
    t ? `Subtitles [${t.textOn}]: ${t.text.join(' | ') || 'none'}` : '',
    p2
      ? `2nd: ${p2.videoWidth}x${p2.videoHeight}   t ${p2.currentTime.toFixed(1)} s   readyState ${p2.readyState}${p2.paused ? '   paused' : ''}`
      : '',
    `SourceBuffers: ${
      liveBuffers()
        .map((b) => `${b.mime} offset ${b.sb.timestampOffset.toFixed(2)}`)
        .join(' | ') || 'none'
    }`,
  ];

  return (
    <div class="pb">
      <div class="pb__side">
        <div class="pb__row">
          {ENGINES.map((e) => (
            <Btn key={e} id={`e-${e}`} label={e} on={e === engine} onOk={() => setEngine(e)} />
          ))}
        </div>
        <div class="pb__row">
          <Btn
            id="stop"
            label="Stop"
            onOk={() => {
              latest.current.index = -1;
              setIndex(-1);
              chain.current = chain.current.then(stop);
            }}
          />
          <Btn id="audio" label="Next audio" onOk={() => cycle('audio')} />
          <Btn id="text" label="Next subs" onOk={() => cycle('text')} />
          <Btn id="minus" label="Audio −100 ms" onOk={() => shiftAudio(-0.1, log)} />
          <Btn id="plus" label="Audio +100 ms" onOk={() => shiftAudio(0.1, log)} />
          <Btn id="second" label="2nd player" on={!!second.current} onOk={toggleSecond} />
          <Btn
            id="caps"
            label="Capabilities"
            on={!!caps}
            onOk={() =>
              caps
                ? setCaps(null)
                : capabilities().then(setCaps, (e: unknown) => setCaps([errorText(e)]))
            }
          />
        </div>
        <div class="pb__list">
          {streams.map((s, i) => (
            <Btn key={i} id={`s-${i}`} label={s.name} on={i === index} onOk={() => play(i)} />
          ))}
        </div>
      </div>
      <div class="pb__main">
        <div ref={stage} class="pb__stage" />
        <div class="pb__info">
          {(caps ?? info).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
          {!caps &&
            events.map((l, i) => (
              <div key={`ev${i}`} class="pb__event">
                {l}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
