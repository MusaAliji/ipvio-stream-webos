import { useEffect, useRef, useState } from 'preact/hooks';
import { tr } from '../i18n';
import { ASPECT_NAMES, AspectLogic } from '../logic/aspect-logic';
import type { PlayReq } from '../logic/nav-logic';
import { fmtTime, playbackErrorText } from '../logic/player-logic';
import { onVisibility } from '../platform/lifecycle';
import { KEY } from '../platform/keys';
import { RetryLogic } from '../logic/retry-logic';
import { createPlayer, type Player, type PlayerState, type StreamHosts } from '../player/player';
import { loadEngine } from '../player/engines';
import { onOnline } from '../platform/network';
import { candidates, markFailed, markWorking } from '../data/host-failover';
import { playUrl } from '../data/tls-fallback';
import { saveProgress } from '../data/watch';
import type { KeyValueStore } from '../platform/storage';
import { useBack } from './back';
import { Spinner, argb } from './components';
import { FocusContext, setFocus, useFocusable } from './focus';
import { PlayerIcon, type PIcon } from './icons';
import { Look } from './look';
import { OptionPopup } from './overlays';
import { PT } from './tokens';
import './player-screen.css';

/** Backup servers (Android `HostFailover.DataSourceWrapper`), then the TLS fallback for the chosen server. */
const HOSTS: StreamHosts = { candidates, markWorking, markFailed, open: playUrl };

/**
 * The player screen, a skeleton of Android `PlayerScreen.kt`: the video in the
 * chosen aspect mode, spinner, retry and error messages, play/pause, seeking,
 * a small control bar with the aspect choice, pause while the app is hidden.
 * The full OSD, panels and scrubbing come with T-041, live zapping, channel
 * list and guide with T-042. Back closes the bar here and the player in the shell.
 */

// shortcut: fixed 10 s, Android's default `seek_step`; the setting and scrub batching come with T-041.
const STEP_SEC = 10;
// shortcut: Android's default `hide_sec`; the setting comes with T-053.
const HIDE_MS = 4000;
const FLASH_MS = 900;
// OK right after a seek keeps playing instead of pausing (Android `lastStepT`).
const OK_AFTER_SEEK_MS = 1500;
// The TV screen is 16:9 (Android `AspectLogic.sameShape(videoAr, 16f / 9f)`).
const SCREEN_AR = 16 / 9;
const PLAY_KEY = 'player-play';
// Android saves the position on its 5-second tick.
const SAVE_MS = 5000;

interface Flash {
  icon?: PIcon;
  text?: string;
}

/** Android `PRoundButton`: white when focused, with a dark icon. */
function RoundButton({
  icon,
  focusKey,
  onOk,
  btnRef,
}: {
  icon: PIcon;
  focusKey: string;
  onOk: () => void;
  btnRef?: (el: HTMLDivElement | null) => void;
}) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ focusKey, onOk });
  return (
    <div
      ref={(el) => {
        ref.current = el;
        btnRef?.(el);
      }}
      class={focused ? 'player-btn player-btn--focused' : 'player-btn'}
      style={{ background: argb(focused ? 0xffffffff : PT.BtnBg) }}
    >
      <PlayerIcon icon={icon} color={argb(focused ? PT.Ink : 0xffffffff)} />
    </div>
  );
}

export function PlayerScreen({
  req,
  defaultAspect,
  store,
  profile,
  listed,
}: {
  req: PlayReq;
  defaultAspect: number;
  store: KeyValueStore;
  profile: number;
  /** The item is in the loaded playlist (Android `seriesItem != null`). */
  listed: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [state, setState] = useState<PlayerState>('loading');
  // Message box as German keys, translated and joined at display.
  const [msg, setMsg] = useState<string[] | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [controls, setControls] = useState(false);
  const [aspectMenu, setAspectMenu] = useState(false);
  const [aspect, setAspect] = useState(defaultAspect);
  const [time, setTime] = useState({ pos: 0, dur: 0, paused: false, ar: 0 });
  const [interact, setInteract] = useState(0);
  const aspectBtn = useRef<HTMLDivElement | null>(null);
  // The user's intent to play (ExoPlayer `playWhenReady`): kept over errors, restored after hiding.
  const wantPlay = useRef(true);
  const hidden = useRef(false);
  const lastStep = useRef(0);
  const root = useFocusable<HTMLDivElement>({ focusKey: 'player', onArrow: () => false });
  const engine = () => player.current?.current() ?? null;
  // Android `saveProgress`: on the 5-second tick, when hidden and when the player closes.
  const save = (p = player.current) => {
    const e = p?.current();
    if (!e) return;
    const dur = e.duration();
    saveProgress(
      store,
      profile,
      req,
      listed,
      e.position() * 1000,
      isFinite(dur) && dur > 0 ? dur * 1000 : 0,
    );
  };

  // One player per stream; leaving the screen frees the decoder.
  useEffect(() => {
    const p = createPlayer(
      stage.current!,
      {
        onState(s) {
          setState(s);
          if (s !== 'ready') return;
          setMsg(null);
          // A reconnect gets a fresh, autoplaying <video>: keep the user's pause, and never play while hidden.
          if (!wantPlay.current || hidden.current) engine()?.pause();
        },
        onRetry: (reason, n, max) => setMsg([RetryLogic.message(reason, n, max)]),
        onFail: (e) =>
          setMsg([playbackErrorText(e.code, e.status, req.live), 'Zurück mit der Zurück-Taste.']),
      },
      { loadEngine, onOnline, hosts: HOSTS },
    );
    player.current = p;
    void p.load(req.url, req.live, req.startMs / 1000);
    const tick = setInterval(() => save(), SAVE_MS);
    return () => {
      clearInterval(tick);
      save(p);
      p.release();
      player.current = null;
    };
  }, [req.url, req.live]);

  // Position and the picture's shape, every 500 ms like Android's `pos` tick.
  useEffect(() => {
    const t = setInterval(() => {
      const e = engine();
      if (!e) return;
      const s = e.stats();
      setTime({
        pos: e.position(),
        dur: e.duration(),
        paused: e.paused(),
        ar: s.width > 0 && s.height > 0 ? s.width / s.height : 0,
      });
    }, 500);
    return () => clearInterval(t);
  }, []);

  // Android ON_PAUSE / ON_RESUME: pause while hidden, then play on; a stream that failed reloads.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    let resumeAfter = false;
    let resumeAt = 0;
    return onVisibility((isHidden) => {
      hidden.current = isHidden;
      const p = player.current;
      if (!p) return;
      if (isHidden) {
        resumeAfter = wantPlay.current;
        resumeAt = engine()?.position() ?? 0;
        engine()?.pause();
        save();
        return;
      }
      if (!resumeAfter) return;
      resumeAfter = false;
      // Reload: a failed stream starts with a fresh retry count (Android `prepare()`); live has no
      // "seek to the live edge" in the engine interface, so it reloads to get there (Android `seekToDefaultPosition`).
      if (req.live || stateRef.current === 'failed')
        void p.load(req.url, req.live, req.live ? 0 : resumeAt);
      else engine()?.play();
    });
  }, [req.url, req.live]);

  // Flash disappears after 0.9 s; the bar after 4 s without a key while playing (or live).
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);
  const playing = !time.paused;
  useEffect(() => {
    if (!controls || aspectMenu || !(playing || req.live)) return;
    const t = setTimeout(() => setControls(false), HIDE_MS);
    return () => clearTimeout(t);
  }, [controls, aspectMenu, playing, interact, req.live]);
  // Focus on the play button with the bar, on the screen without it.
  useEffect(() => setFocus(controls ? PLAY_KEY : 'player'), [controls]);

  useBack(() => setControls(false), controls);

  const setPlay = (on: boolean) => {
    wantPlay.current = on;
    if (on) engine()?.play();
    else engine()?.pause();
  };
  const togglePlay = () => setPlay(engine()?.paused() ?? false);
  const seekBy = (d: number) => {
    const e = engine();
    if (!e) return;
    const dur = e.duration();
    let t = Math.max(e.position() + d * STEP_SEC, 0);
    if (dur > 0 && isFinite(dur)) t = Math.min(t, Math.max(dur - 1, 0));
    e.seek(t);
    lastStep.current = Date.now();
    setControls(false);
    setFlash({ icon: d < 0 ? 'Replay' : 'Forward', text: fmtTime(t * 1000) });
  };

  // Keys of the screen itself (Android `onKeyEvent` on the player box); the bar uses spatial navigation.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    setInteract((n) => n + 1);
    // shortcut: held keys do nothing; held Left/Right fast seeking comes with T-041.
    if (e.repeat) return;
    const k = e.keyCode;
    if (k === KEY.Play) return setPlay(true);
    if (k === KEY.Pause) return setPlay(false);
    if (aspectMenu) return;
    if (!req.live && (k === KEY.FastForward || k === KEY.Rewind))
      return seekBy(k === KEY.FastForward ? 1 : -1);
    if (controls) return;
    // shortcut: live Left/Right/Up/Down (channel list, guide, zapping) come with T-042.
    if (req.live) {
      if (k === KEY.OK || k === KEY.Menu) setControls(true);
      return;
    }
    if (k === KEY.Left || k === KEY.Right) return seekBy(k === KEY.Right ? 1 : -1);
    if (k === KEY.Up || k === KEY.Down || k === KEY.Menu) return setControls(true);
    if (k !== KEY.OK) return;
    if (Date.now() - lastStep.current < OK_AFTER_SEEK_MS) return setPlay(true);
    const was = !(engine()?.paused() ?? true);
    togglePlay();
    setFlash({ icon: was ? 'Pause' : 'Play' });
    if (was) setControls(true);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const pickAspect = (i: number) => {
    setAspect(i);
    setAspectMenu(false);
    // Crop and stretch change nothing when the picture already has the shape of the screen: say so.
    const same = i >= 1 && i <= 2 && AspectLogic.sameShape(time.ar, SCREEN_AR);
    setFlash({
      text:
        tr(ASPECT_NAMES[i]!) +
        (same ? ` – ${tr('Das Bild hat schon das Format des Fernsehers')}` : ''),
    });
  };

  const W = window.innerWidth;
  const H = window.innerHeight;
  const area = AspectLogic.area(aspect, time.ar, W, H);
  const vod = !req.live && time.dur > 0 && isFinite(time.dur);
  const busy = (state === 'loading' || state === 'buffering') && msg === null;

  return (
    <FocusContext.Provider value={root.focusKey}>
      <div ref={root.ref} class="player">
        <div
          ref={stage}
          class={`player-stage player-stage--${area.fit}`}
          style={{
            left: `${(W - area.w) / 2}px`,
            top: `${(H - area.h) / 2}px`,
            width: `${area.w}px`,
            height: `${area.h}px`,
          }}
        />
        {busy && (
          <div class="player-center">
            <Spinner color={argb(Look.accent2)} size={48} />
          </div>
        )}
        {msg !== null && (
          <div class="player-center">
            <div class="player-msg" style={{ background: argb(PT.PanelBg) }}>
              {msg.map(tr).join('  ')}
            </div>
          </div>
        )}
        {flash && (
          <div class="player-center">
            {flash.icon && (
              <div class="player-flash-icon">
                <PlayerIcon icon={flash.icon} size={44} color="#fff" />
              </div>
            )}
            {flash.text && <div class="player-flash-text">{flash.text}</div>}
          </div>
        )}
        {controls && (
          <div class="player-bar" style={{ background: argb(PT.ScrimBottom) }}>
            <div class="player-bar__title">{req.title}</div>
            {vod && (
              <>
                <div class="player-track" style={{ background: argb(PT.Track) }}>
                  <div
                    class="player-track__played"
                    style={{
                      width: `${Math.min(time.pos / time.dur, 1) * 100}%`,
                      background: argb(Look.accent1),
                    }}
                  />
                </div>
                <div class="player-time">
                  <span>{fmtTime(time.pos * 1000)}</span>
                  <span style={{ color: argb(PT.T2) }}>
                    −{fmtTime(Math.max(time.dur - time.pos, 0) * 1000)}
                  </span>
                </div>
              </>
            )}
            <div class="player-bar__buttons">
              <RoundButton
                focusKey={PLAY_KEY}
                icon={playing ? 'Pause' : 'Play'}
                onOk={togglePlay}
              />
              <RoundButton
                focusKey="player-aspect"
                icon="Aspect"
                onOk={() => setAspectMenu(true)}
                btnRef={(el) => (aspectBtn.current = el)}
              />
            </div>
          </div>
        )}
        {aspectMenu && (
          <OptionPopup
            options={[...ASPECT_NAMES]}
            selected={aspect}
            anchor={aspectBtn.current}
            onDismiss={() => setAspectMenu(false)}
            onPick={pickAspect}
          />
        )}
      </div>
    </FocusContext.Provider>
  );
}
