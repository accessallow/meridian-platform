/**
 * Key strokes in canonical form: modifiers in the order `Ctrl+Alt+Shift+Meta`, then one key.
 * Letters are upper case (`Ctrl+S`), named keys use `KeyboardEvent.key` names (`Delete`, `F2`,
 * `ArrowUp`), and the space bar is `Space`. A sequence (chord) is strokes separated by spaces:
 * `Ctrl+K Ctrl+S`. In bindings, `Mod` means `Meta` on macOS and `Ctrl` elsewhere.
 */

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'] as const;
type Modifier = (typeof MODIFIER_ORDER)[number];

const MODIFIER_NAMES: Readonly<Record<string, Modifier | 'Mod'>> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  meta: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  win: 'Meta',
  super: 'Meta',
  mod: 'Mod',
};

const KEY_NAMES: Readonly<Record<string, string>> = {
  esc: 'Escape',
  escape: 'Escape',
  del: 'Delete',
  delete: 'Delete',
  ins: 'Insert',
  insert: 'Insert',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  space: 'Space',
  spacebar: 'Space',
  backspace: 'Backspace',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  plus: '+',
  contextmenu: 'ContextMenu',
};

const IGNORED_KEYS = new Set([
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'AltGraph',
  'CapsLock',
  'Dead',
  'Unidentified',
  'OS',
]);

/** Whether the browser runs on macOS or iOS. */
export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
}

/** Parses one stroke such as `'ctrl+shift+p'` into canonical form, or `null` if malformed. */
export function parseKeyStroke(text: string, isMac = false): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed === '+') return '+';
  // A trailing "+" names the plus key: "Ctrl++".
  const parts = trimmed.endsWith('++')
    ? [...trimmed.slice(0, -2).split('+'), '+']
    : trimmed.split('+');
  const modifiers = new Set<Modifier>();
  let key: string | null = null;
  for (const [i, part] of parts.entries()) {
    const name = part.trim();
    if (!name) return null;
    const modifier = MODIFIER_NAMES[name.toLowerCase()];
    if (modifier && i < parts.length - 1) {
      modifiers.add(modifier === 'Mod' ? (isMac ? 'Meta' : 'Ctrl') : modifier);
      continue;
    }
    // A modifier cannot be the key itself ("Shift+Ctrl"): no key event produces it.
    if (i !== parts.length - 1 || modifier) return null;
    key = normalizeKey(name);
  }
  if (key === null) return null;
  return [...MODIFIER_ORDER.filter((m) => modifiers.has(m)), key].join('+');
}

/** Parses a space-separated stroke sequence, or returns `null` if any stroke is malformed. */
export function parseKeySequence(text: string, isMac = false): string[] | null {
  const strokes = text.trim().split(/\s+/).filter(Boolean);
  if (strokes.length === 0) return null;
  const parsed = strokes.map((s) => parseKeyStroke(s, isMac));
  return parsed.every((s): s is string => s !== null) ? parsed : null;
}

/** The canonical stroke of a keyboard event, or `null` for a lone modifier key. */
export function keyStrokeFromEvent(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
): string | null {
  if (IGNORED_KEYS.has(event.key)) return null;
  // Use the physical key for letters and digits, so Shift and Alt (which change the character,
  // especially on macOS) still give "Alt+S" rather than "Alt+ß".
  const physical = /^Key([A-Z])$|^Digit(\d)$/.exec(event.code);
  const key = physical ? (physical[1] ?? physical[2] ?? '') : normalizeKey(event.key);
  const modifiers = MODIFIER_ORDER.filter(
    (m) =>
      ({ Ctrl: event.ctrlKey, Alt: event.altKey, Shift: event.shiftKey, Meta: event.metaKey })[m],
  );
  return [...modifiers, key].join('+');
}

/** Formats a sequence for display: `Ctrl+K Ctrl+S`, using `Cmd` for Meta on macOS. */
export function formatKeySequence(strokes: readonly string[], isMac = false): string {
  return strokes
    .map((stroke) =>
      stroke
        .split('+')
        .map((part, i, all) =>
          i < all.length - 1 && part === 'Meta' ? (isMac ? 'Cmd' : 'Meta') : part,
        )
        .join('+'),
    )
    .join(' ');
}

/** Whether a stroke has Ctrl, Alt or Meta. */
export function hasCommandModifier(stroke: string): boolean {
  const modifiers = stroke.split('+').slice(0, -1);
  return modifiers.includes('Ctrl') || modifiers.includes('Alt') || modifiers.includes('Meta');
}

/** The key part of a stroke: `'Ctrl+S'` gives `'S'`. */
export function keyOf(stroke: string): string {
  return stroke.endsWith('++') ? '+' : (stroke.split('+').pop() ?? '');
}

/**
 * Strokes browsers keep for themselves (new or closed windows and tabs, tab switching). A web
 * page cannot override them, so bindings to them are ignored. See `docs/guide/keyboard.md` for the
 * substitutes Meridian uses.
 */
export const RESERVED_KEY_STROKES: ReadonlySet<string> = new Set([
  'Ctrl+N',
  'Ctrl+T',
  'Ctrl+W',
  'Ctrl+Shift+N',
  'Ctrl+Shift+T',
  'Ctrl+Shift+W',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
  'Ctrl+PageUp',
  'Ctrl+PageDown',
  'Ctrl+F4',
  'Alt+F4',
  'Meta+N',
  'Meta+T',
  'Meta+W',
  'Meta+Q',
  'Shift+Meta+N',
  'Shift+Meta+T',
]);

function normalizeKey(name: string): string {
  if (name === ' ') return 'Space';
  const alias = KEY_NAMES[name.toLowerCase()];
  if (alias) return alias;
  if (/^f\d{1,2}$/i.test(name)) return name.toUpperCase();
  if (name.length === 1) return name.toUpperCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}
