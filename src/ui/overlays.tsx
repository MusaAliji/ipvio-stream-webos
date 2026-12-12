import { render, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { tr } from '../i18n';
import { useBack } from './back';
import { opaque, withAlpha } from './color';
import { FilterPill, OptionRow, Stack, argb, dp, sp } from './components';
import { FocusContext, useFocusTrap, useFocusable } from './focus';
import { AppIcon, type AIcon, type FIcon } from './icons';
import { Look } from './look';

/**
 * Popups, dialogs and toasts, ported from the Android `Dropdown.kt`
 * (`OptionPopup`, `DropdownPill`), the screens' Compose `Dialog`s and
 * `Toast`. Android shows them in their own window; here they render into a
 * layer on `<body>`, so a transformed or clipped card cannot cut them off.
 */

/** Renders its children into a fresh element on `<body>` (a portal without `preact/compat`). */
function Layer({ children }: { children: ComponentChildren }) {
  const el = useMemo(() => document.createElement('div'), []);
  useLayoutEffect(() => {
    document.body.appendChild(el);
    return () => {
      render(null, el);
      el.remove();
    };
  }, [el]);
  useLayoutEffect(() => render(<>{children}</>, el));
  return null;
}

interface OptionPopupProps {
  options: string[];
  /** Index with the check mark; -1 = none. */
  selected: number;
  onDismiss: () => void;
  onPick: (index: number) => void;
  /** Icon per option (Android `icons`). */
  icons?: (AIcon | undefined)[];
  /** The element the popup opens below (Android `belowAnchor`). */
  anchor: HTMLElement | null;
  raw?: boolean;
}

let popups = 0;

/**
 * Android `OptionPopup`: a list below the anchor, focus on the selected entry
 * (or the first), Back or a press outside closes it.
 */
export function OptionPopup(props: OptionPopupProps) {
  return (
    <Layer>
      <PopupBody {...props} />
    </Layer>
  );
}

function PopupBody({ options, selected, onDismiss, onPick, icons, anchor, raw }: OptionPopupProps) {
  const id = useMemo(() => `popup${++popups}`, []);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0, shown: false });
  const { ref } = useFocusable<HTMLDivElement>({
    focusKey: id,
    isFocusBoundary: true,
    preferredChildFocusKey: `${id}-${Math.max(selected, 0)}`,
  });
  useFocusTrap(id);
  useBack(onDismiss);
  // Below the anchor, kept inside the screen (Android `belowAnchor`).
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const a = anchor?.getBoundingClientRect() ?? { left: 0, bottom: 0 };
    const left = Math.min(a.left, Math.max(0, window.innerWidth - el.offsetWidth));
    const top = Math.min(a.bottom + 8, Math.max(0, window.innerHeight - el.offsetHeight));
    setPos({ left, top, shown: true });
  }, [anchor]);
  return (
    <FocusContext.Provider value={id}>
      <div class="popup-catcher" onClick={onDismiss} />
      <div
        ref={(el) => {
          box.current = el;
          ref.current = el;
        }}
        class="popup"
        style={{
          left: pos.left,
          top: pos.top,
          visibility: pos.shown ? 'visible' : 'hidden',
          background: argb(withAlpha(opaque(Look.surf), 0.97)),
        }}
      >
        {options.map((o, i) => (
          <OptionRow
            key={i}
            focusKey={`${id}-${i}`}
            label={o}
            raw={raw}
            selected={i === selected}
            icon={icons?.[i]}
            onOk={() => onPick(i)}
          />
        ))}
      </div>
    </FocusContext.Provider>
  );
}

interface DropdownPillProps {
  label: string;
  value: string;
  options: string[];
  selected: number;
  active?: boolean;
  icon?: FIcon;
  onPick: (index: number) => void;
  focusKey?: string;
}

/** Android `DropdownPill`: a filter pill that opens an `OptionPopup`. With an icon it shows only the value. */
export function DropdownPill({
  label,
  value,
  options,
  selected,
  active = false,
  icon,
  onPick,
  focusKey,
}: DropdownPillProps) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <div ref={anchor} class="inline">
      <FilterPill
        focusKey={focusKey}
        label={icon ? value : `${label}: ${value}`}
        active={active}
        icon={icon}
        caret
        onOk={() => setOpen(true)}
      />
      {open && (
        <OptionPopup
          options={options}
          selected={selected}
          anchor={anchor.current}
          onDismiss={() => setOpen(false)}
          onPick={(i) => {
            onPick(i);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Android `SelectRow` (`SettingsHub.kt`): title left, current value right, OK opens the options.
 * [options] are German keys; [value] is shown as given (translate it when it is a key).
 */
export function SelectRow({
  label,
  value,
  options,
  selected,
  active = false,
  onPick,
}: {
  label: string;
  value: string;
  options: string[];
  selected: number;
  active?: boolean;
  onPick: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const { ref, focused } = useFocusable<HTMLDivElement>({ onOk: () => setOpen(true) });
  return (
    <div ref={ref} class={focused ? 'select-row select-row--focused' : 'select-row'}>
      <span class="select-row__label ellipsis">{tr(label)}</span>
      <span
        class="select-row__value ellipsis"
        style={{ color: active ? 'var(--c-accent2)' : 'var(--c-text-soft)' }}
      >
        {value}
      </span>
      <AppIcon icon="Caret" size={18} color="var(--c-muted)" />
      {open && (
        <OptionPopup
          options={options}
          selected={selected}
          anchor={ref.current}
          onDismiss={() => setOpen(false)}
          onPick={(i) => {
            onPick(i);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** One entry of a card context menu: German key, icon, action. */
export interface MenuAction {
  label: string;
  icon?: AIcon;
  run: () => void;
}

/**
 * Card context menu, opened by a long OK or the Menu key on a card (Android
 * `ChannelMenu` and the other card menus): an `OptionPopup` with icons and no
 * check mark that closes before running the action.
 */
export function CardMenu({
  actions,
  anchor,
  onClose,
}: {
  actions: MenuAction[];
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  return (
    <OptionPopup
      options={actions.map((a) => a.label)}
      selected={-1}
      icons={actions.map((a) => a.icon)}
      anchor={anchor}
      onDismiss={onClose}
      onPick={(i) => {
        onClose();
        actions[i]!.run();
      }}
    />
  );
}

interface DialogProps {
  onClose: () => void;
  /** Focus key of the element focused on open (Android `FocusRequester` on the safe choice). */
  initialFocus?: string;
  title?: string;
  /** Panel width in dp (Android 520-560). */
  width?: number;
  children: ComponentChildren;
}

let dialogs = 0;

/**
 * A modal window in the style shared by the Android dialogs (`ResetAllDialog`,
 * `NameDialog`): dark scrim, surface panel with a fine border, title, content.
 * Back closes it; focus stays inside.
 */
export function Dialog(props: DialogProps) {
  return (
    <Layer>
      <DialogBody {...props} />
    </Layer>
  );
}

function DialogBody({ onClose, initialFocus, title, width = 560, children }: DialogProps) {
  const id = useMemo(() => `dialog${++dialogs}`, []);
  const { ref } = useFocusable<HTMLDivElement>({
    focusKey: id,
    isFocusBoundary: true,
    preferredChildFocusKey: initialFocus,
  });
  useFocusTrap(id);
  useBack(onClose);
  return (
    <FocusContext.Provider value={id}>
      <div class="dialog-scrim">
        <div ref={ref} class="dialog" style={{ width: dp(width) }}>
          <Stack gap={16}>
            {title && <h2 class="dialog__title">{tr(title)}</h2>}
            {children}
          </Stack>
        </div>
      </div>
    </FocusContext.Provider>
  );
}

/** Android `Toast.LENGTH_SHORT` and `LENGTH_LONG`. */
const SHORT_MS = 2000;
const LONG_MS = 3500;

let push: ((message: string, ms: number) => void) | null = null;

/** Android `Toast.makeText(...).show()`; pass the text already translated, as Android does with `Lang.tr`. */
export function showToast(message: string, long = false): void {
  push?.(message, long ? LONG_MS : SHORT_MS);
}

/** Where toasts appear; mount once at the top of the app. */
export function ToastHost() {
  const [toast, setToast] = useState<{ message: string; ms: number; n: number } | null>(null);
  useEffect(() => {
    push = (message, ms) => setToast((t) => ({ message, ms, n: (t?.n ?? 0) + 1 }));
    return () => {
      push = null;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.ms);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    toast && (
      <div class="toast" style={{ fontSize: sp(16) }}>
        {toast.message}
      </div>
    )
  );
}
