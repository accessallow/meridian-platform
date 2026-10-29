import {
  computed,
  DestroyRef,
  Directive,
  inject,
  Injectable,
  InjectionToken,
  input,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import {
  ContributionRegistry,
  LogService,
  MessageRef,
  PreferencesService,
  StatusDisplayer,
} from '@meridian/core';
import { ActionService } from '../action-service';
import {
  formatKeySequence,
  hasCommandModifier,
  isMacPlatform,
  keyOf,
  keyStrokeFromEvent,
  parseKeySequence,
  parseKeyStroke,
  RESERVED_KEY_STROKES,
} from './keystroke';

/** One effective key binding. */
export interface KeyBinding {
  /** The registry entry id, unique across `Shortcuts` and the profile. */
  readonly id: string;
  /** Canonical strokes; more than one for a chord. */
  readonly keys: readonly string[];
  /** The action id to perform. */
  readonly action: string;
  /** Only active inside an element with this `mpKeyScope`; `null` for global bindings. */
  readonly scope: string | null;
}

/** A keymap profile from the `Keymaps` folder. */
export interface KeymapProfile {
  readonly id: string;
  readonly displayName: MessageRef;
}

/** Settings for the {@link KeybindingService}. */
export interface KeybindingOptions {
  /** Treat the platform as macOS (`Mod` is Meta). Default: detected. */
  readonly isMac?: boolean;
  /** How long a chord waits for its next stroke. Default 3000 ms. */
  readonly chordTimeoutMs?: number;
}

/** Configures the {@link KeybindingService}. */
export const KEYBINDING_OPTIONS = new InjectionToken<KeybindingOptions>('KEYBINDING_OPTIONS', {
  factory: () => ({}),
});

/** The profile used when the user has not chosen one: "Meridian Default". */
export const DEFAULT_KEYMAP = 'default';

/** The attribute {@link KeyScope} sets. */
export const KEY_SCOPE_ATTRIBUTE = 'data-mp-key-scope';

/** Strokes that belong to a focused text field, even though they have a command modifier. */
const TEXT_EDITING = new Set(
  [
    'A',
    'C',
    'V',
    'X',
    'Z',
    'Y',
    'Shift+Z',
    'ArrowLeft',
    'ArrowRight',
    'Shift+ArrowLeft',
    'Shift+ArrowRight',
    'Backspace',
    'Delete',
    'Home',
    'End',
  ]
    .flatMap((k) => [`Ctrl+${k}`, `Meta+${k}`])
    .map((s) => parseKeyStroke(s) ?? s),
);

/**
 * Keyboard shortcuts: the `Shortcuts` folder plus the active `Keymaps/<profile>` folder.
 *
 * - **Profiles.** `Keymaps` entries define profiles ("Meridian Default", "Eclipse-like"). Entries
 *   of `Keymaps/<profile>` override `Shortcuts` entries with the same id; an empty `keys` removes a
 *   binding. The chosen profile is a preference.
 * - **Chords.** `Ctrl+K Ctrl+S` waits for the second stroke and says so in the status bar.
 * - **Scope.** A focused view handles keys first (calling `preventDefault` stops global handling).
 *   Then bindings scoped to the innermost {@link KeyScope} around the focus win, and global
 *   bindings come last.
 * - **Text fields.** Inside inputs, plain keys and text-editing shortcuts (Ctrl+C, Ctrl+Z…) are
 *   left to the field.
 * - **Reserved strokes** that browsers do not let pages override are ignored with a warning.
 */
@Injectable()
export class KeybindingService {
  private readonly registry = inject(ContributionRegistry);
  private readonly actions = inject(ActionService);
  private readonly status = inject(StatusDisplayer);
  private readonly logger = inject(LogService).forSource('meridian.keybindings');
  private readonly options = inject(KEYBINDING_OPTIONS);
  private readonly isMac = this.options.isMac ?? isMacPlatform();
  private readonly preference = inject(PreferencesService)
    .forModule('meridian.actions')
    .get('keymap', DEFAULT_KEYMAP);
  private readonly pendingStrokes = signal<readonly string[]>([]);
  private readonly reported = new Set<string>();
  private chordTimer: ReturnType<typeof setTimeout> | null = null;

  /** The available profiles. */
  readonly profiles: Signal<readonly KeymapProfile[]> = computed(() =>
    this.registry
      .folder('Keymaps')
      .entries()
      .map((e) => ({
        id: e.id,
        displayName: (e.attrs['displayName'] as MessageRef | undefined) ?? e.id,
      })),
  );

  /** The active profile id. Falls back to the default if the chosen one is gone. */
  readonly profile: Signal<string> = computed(() => {
    const chosen = this.preference();
    return this.profiles().some((p) => p.id === chosen) ? chosen : DEFAULT_KEYMAP;
  });

  /** The strokes of a chord in progress. */
  readonly pending: Signal<readonly string[]> = this.pendingStrokes.asReadonly();

  /** Every effective binding. */
  readonly bindings: Signal<readonly KeyBinding[]> = computed(() => {
    const raw = new Map<string, Readonly<Record<string, unknown>>>();
    for (const entry of this.registry.folder('Shortcuts').entries()) raw.set(entry.id, entry.attrs);
    for (const entry of this.registry.folder(`Keymaps/${this.profile()}`).entries()) {
      raw.set(entry.id, { ...raw.get(entry.id), ...entry.attrs });
    }
    const bindings: KeyBinding[] = [];
    for (const [id, attrs] of raw) {
      const { keys, action, scope } = attrs;
      if (keys === '' || typeof action !== 'string') continue;
      const strokes = typeof keys === 'string' ? parseKeySequence(keys, this.isMac) : null;
      if (!strokes) {
        this.reportOnce(id, `Ignoring key binding "${id}": cannot parse "${String(keys)}".`);
        continue;
      }
      const first = strokes[0] ?? '';
      if (RESERVED_KEY_STROKES.has(first)) {
        this.reportOnce(id, `Ignoring key binding "${id}": the browser reserves ${first}.`);
        continue;
      }
      bindings.push({ id, keys: strokes, action, scope: typeof scope === 'string' ? scope : null });
    }
    return bindings;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.resetChord();
    });
  }

  /** Switches the keymap profile, and remembers the choice. */
  setProfile(id: string): void {
    this.preference.set(id);
  }

  /** The bindings that perform `actionId`. Reads signals. */
  bindingsFor(actionId: string): readonly KeyBinding[] {
    return this.bindings().filter((b) => b.action === actionId);
  }

  /** The shortcut to show next to `actionId` in menus, preferring global bindings. Reads signals. */
  shortcutFor(actionId: string): string | null {
    const bindings = this.bindingsFor(actionId);
    const binding = bindings.find((b) => b.scope === null) ?? bindings[0];
    return binding ? formatKeySequence(binding.keys, this.isMac) : null;
  }

  /** Formats strokes for display on this platform. */
  format(strokes: readonly string[]): string {
    return formatKeySequence(strokes, this.isMac);
  }

  /**
   * Handles a keydown event: performs the bound action, or advances a chord. Returns whether the
   * event was used, in which case its default is prevented. The shell calls this for every
   * keydown on the document.
   */
  handle(event: KeyboardEvent): boolean {
    if (event.defaultPrevented) return false;
    const stroke = keyStrokeFromEvent(event);
    if (stroke === null) return false;
    const pending = untracked(this.pendingStrokes);
    if (pending.length === 0 && this.belongsToTextField(event, stroke)) return false;

    if (pending.length > 0 && stroke === 'Escape') {
      this.resetChord();
      this.status.clear();
      event.preventDefault();
      return true;
    }

    const sequence = [...pending, stroke];
    const scopes = activeScopes(event.target);
    const candidates = untracked(this.bindings).filter(
      (b) => b.scope === null || scopes.includes(b.scope),
    );
    const exact = candidates.filter((b) => sameStrokes(b.keys, sequence));
    if (exact.length > 0) {
      const binding = this.choose(exact, scopes);
      this.resetChord();
      if (pending.length > 0) this.status.clear();
      event.preventDefault();
      if (binding) void this.actions.perform(binding.action);
      return true;
    }
    if (
      candidates.some(
        (b) =>
          b.keys.length > sequence.length &&
          sameStrokes(b.keys.slice(0, sequence.length), sequence),
      )
    ) {
      this.startChord(sequence);
      event.preventDefault();
      return true;
    }
    if (pending.length > 0) {
      this.resetChord();
      this.status.setText(`The key combination ${this.format(sequence)} is not a command.`);
      event.preventDefault();
      return true;
    }
    return false;
  }

  /**
   * Picks among bindings of the same strokes: innermost scope first, then the binding registered
   * last (later modules win, as in the registry), preferring one whose action is enabled. So the
   * global Delete goes to the active view's handler if it has one, and to another Delete action
   * otherwise.
   */
  private choose(
    bindings: readonly KeyBinding[],
    scopes: readonly string[],
  ): KeyBinding | undefined {
    const order = untracked(this.bindings);
    const rank = (b: KeyBinding) => (b.scope === null ? scopes.length : scopes.indexOf(b.scope));
    const sorted = [...bindings].sort(
      (a, b) => rank(a) - rank(b) || order.indexOf(b) - order.indexOf(a),
    );
    const enabled = (b: KeyBinding) => {
      const action = untracked(() => this.actions.find(b.action)?.action);
      return action !== undefined && untracked(this.actions.state(action).enabled);
    };
    return sorted.find(enabled) ?? sorted[0];
  }

  private startChord(sequence: readonly string[]): void {
    this.resetChord();
    this.pendingStrokes.set(sequence);
    this.status.setText(`${this.format(sequence)} was pressed. Waiting for the next key…`, {
      clearAfterMs: 0,
    });
    this.chordTimer = setTimeout(() => {
      this.resetChord();
      this.status.clear();
    }, this.options.chordTimeoutMs ?? 3000);
  }

  private resetChord(): void {
    if (this.chordTimer !== null) clearTimeout(this.chordTimer);
    this.chordTimer = null;
    this.pendingStrokes.set([]);
  }

  private belongsToTextField(event: KeyboardEvent, stroke: string): boolean {
    if (!isEditable(event.target)) return false;
    const key = keyOf(stroke);
    if (key === 'Escape' || /^F\d+$/.test(key)) return false;
    return !hasCommandModifier(stroke) || TEXT_EDITING.has(stroke);
  }

  private reportOnce(id: string, message: string): void {
    if (this.reported.has(id)) return;
    this.reported.add(id);
    this.logger.warn(message);
  }
}

/**
 * Marks a key scope: bindings whose `scope` attribute equals the given name are active while the
 * focus is inside this element, and win over global bindings. `<div mpKeyScope="crm.editor">`.
 */
@Directive({
  selector: '[mpKeyScope]',
  host: { '[attr.data-mp-key-scope]': 'mpKeyScope()' },
})
export class KeyScope {
  readonly mpKeyScope = input.required<string>();
}

/** Key scopes around `target`, innermost first. */
function activeScopes(target: EventTarget | null): string[] {
  const scopes: string[] = [];
  let element = target instanceof Element ? target.closest(`[${KEY_SCOPE_ATTRIBUTE}]`) : null;
  while (element) {
    const scope = element.getAttribute(KEY_SCOPE_ATTRIBUTE);
    if (scope) scopes.push(scope);
    element = element.parentElement?.closest(`[${KEY_SCOPE_ATTRIBUTE}]`) ?? null;
  }
  return scopes;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(
      target.type,
    );
  }
  return false;
}

function sameStrokes(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i]);
}
