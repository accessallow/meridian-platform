import { Component, computed, DestroyRef, inject, signal, untracked } from '@angular/core';
import {
  ActionService,
  KeybindingService,
  keyStrokeFromEvent,
  parseKeySequence,
  parseMnemonic,
  RESERVED_KEY_STROKES,
} from '@meridian/actions';
import { ContributionRegistry, I18nService } from '@meridian/core';
import { Button } from '@meridian/ui';
import { OptionsPanel } from '../options-registry';
import { PANEL_STYLES } from './panel-styles';

interface Row {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  /** The effective shortcut, or `''`. */
  readonly shortcut: string;
  /** The edited shortcut, if any (`''` removes the binding). */
  readonly edited: string | undefined;
  readonly conflict: string | null;
}

/** How long a recorded key waits for a second one that makes it a two-step shortcut. */
export const CHORD_RECORDING_MS = 2000;

/**
 * Options › Keymap: the profile, and every action's shortcut. Focus a shortcut field and press
 * the new keys; a second key within two seconds makes a two-step shortcut (`Ctrl+K Ctrl+S`).
 * Backspace removes the shortcut. Edits apply to the selected profile through the user overlay
 * (`Keymaps/<profile>`), so Restore Defaults can undo them.
 */
@Component({
  selector: 'mp-keymap-options',
  imports: [Button],
  template: `
    <div class="row">
      <label for="mp-keymap-profile">Profile:</label>
      <select id="mp-keymap-profile" (change)="setProfile($event)">
        @for (option of keys.profiles(); track option.id) {
          <option [value]="option.id" [selected]="option.id === profile()">
            {{ format(option.displayName) }}
          </option>
        }
      </select>
      <button mpButton type="button" (click)="restoreDefaults()">Restore Defaults</button>
    </div>
    <div class="row">
      <label for="mp-keymap-filter">Filter:</label>
      <input id="mp-keymap-filter" type="search" [value]="filter()" (input)="setFilter($event)" />
    </div>
    <table>
      <thead>
        <tr>
          <th scope="col">Action</th>
          <th scope="col">Category</th>
          <th scope="col">Shortcut</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.id) {
          <tr>
            <th scope="row">{{ row.name }}</th>
            <td>{{ row.category }}</td>
            <td>
              <input
                type="text"
                class="shortcut"
                readonly
                [attr.aria-label]="'Shortcut for ' + row.name"
                [attr.aria-describedby]="row.conflict ? 'mp-conflict-' + row.id : null"
                [value]="row.edited ?? row.shortcut"
                [class.edited]="row.edited !== undefined"
                [class.pending]="pending()?.action === row.id"
                (keydown)="record($event, row.id)"
                (blur)="endChord()"
              />
              @if (row.conflict; as conflict) {
                <div class="hint error" [id]="'mp-conflict-' + row.id">{{ conflict }}</div>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
    <p class="hint" aria-live="polite">
      @if (pending(); as chord) {
        {{ chord.first }}: press a second key for a two-step shortcut, or Enter to keep it.
      } @else {
        Focus a shortcut and press the keys; a second key right after makes a two-step shortcut.
        Backspace removes it.
      }
    </p>
  `,
  styles: [
    PANEL_STYLES,
    `
      table {
        border-collapse: collapse;
        inline-size: 100%;
      }
      th,
      td {
        padding: var(--mp-space-1) var(--mp-space-3);
        text-align: start;
        font-weight: normal;
        border-block-end: 1px solid var(--mp-color-border);
      }
      thead th {
        font-weight: 600;
      }
      .shortcut {
        inline-size: 160px;
        font-family: var(--mp-font-family-mono);
      }
      .shortcut.edited {
        font-weight: 700;
      }
      .shortcut.pending {
        border-style: dashed;
        border-color: var(--mp-color-accent);
      }
    `,
  ],
})
export class KeymapOptions implements OptionsPanel {
  protected readonly keys = inject(KeybindingService);
  private readonly actions = inject(ActionService);
  private readonly registry = inject(ContributionRegistry);
  private readonly i18n = inject(I18nService);

  readonly profile = signal('');
  readonly filter = signal('');
  /** Edited shortcuts by action id. */
  readonly edits = signal<ReadonlyMap<string, string>>(new Map());
  private readonly restoring = signal(false);
  /** A first key that a second one could still extend into a two-step shortcut. */
  readonly pending = signal<{ readonly action: string; readonly first: string } | null>(null);
  private chordTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.endChord();
    });
  }

  readonly rows = computed((): readonly Row[] => {
    const words = this.filter().toLowerCase().split(/\s+/).filter(Boolean);
    const edits = this.edits();
    const all = this.actions.actions().map(({ action }) => {
      const shortcut = this.restoring() ? '' : (this.keys.shortcutFor(action.id) ?? '');
      return {
        id: action.id,
        name: parseMnemonic(this.i18n.format(action.displayName)).text,
        category: action.category,
        shortcut,
        edited: edits.get(action.id),
      };
    });
    const bound = all.flatMap((row) => {
      const value = row.edited ?? row.shortcut;
      return value ? [{ name: row.name, value }] : [];
    });
    return all
      .map((row) => {
        const value = row.edited ?? row.shortcut;
        if (!value) return { ...row, conflict: null };
        const others = bound.filter((b) => b.name !== row.name);
        const same = others.filter((b) => b.value === value).map((b) => b.name);
        // One shortcut that starts another hides it: the first step already runs an action.
        const overlapping = others
          .filter((b) => b.value.startsWith(`${value} `) || value.startsWith(`${b.value} `))
          .map((b) => `${b.name} (${b.value})`);
        const conflicts = [
          ...(same.length ? [`Also bound to ${same.join(', ')}`] : []),
          ...(overlapping.length ? [`Overlaps with ${overlapping.join(', ')}`] : []),
        ];
        return { ...row, conflict: conflicts.length ? conflicts.join('. ') : null };
      })
      .filter((row) =>
        words.every((w) => `${row.name} ${row.category} ${row.shortcut}`.toLowerCase().includes(w)),
      )
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  });

  load(): void {
    this.profile.set(this.keys.profile());
    this.edits.set(new Map());
    this.restoring.set(false);
  }

  isChanged(): boolean {
    return this.profile() !== this.keys.profile() || this.edits().size > 0 || this.restoring();
  }

  isValid(): boolean {
    return true;
  }

  apply(): void {
    const profile = this.profile();
    const folder = `Keymaps/${profile}`;
    if (untracked(this.restoring)) this.registry.overlay.reset(folder);
    if (profile !== untracked(this.keys.profile)) this.keys.setProfile(profile);
    for (const [action, keys] of untracked(this.edits)) {
      const existing = untracked(() => this.keys.bindingsFor(action))[0]?.id;
      this.registry.overlay.add(folder, { id: existing ?? action, attrs: { keys, action } });
    }
    this.load();
  }

  cancel(): void {
    this.load();
  }

  /** Marks every shortcut of the profile for reset; Apply restores them. */
  restoreDefaults(): void {
    this.edits.set(new Map());
    this.restoring.set(true);
  }

  /**
   * Records the pressed keys as the shortcut of `actionId`. A second key while the first is
   * {@link pending} makes a two-step shortcut; Enter keeps the first key alone.
   */
  record(event: KeyboardEvent, actionId: string): void {
    const pending = untracked(this.pending);
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
    if (event.key === 'Tab' || event.key === 'Escape') {
      this.endChord();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter' && plain && pending?.action === actionId) {
      this.endChord();
      return;
    }
    if ((event.key === 'Backspace' || event.key === 'Delete') && plain) {
      this.endChord();
      this.edit(actionId, '');
      return;
    }
    const stroke = keyStrokeFromEvent(event);
    if (!stroke || RESERVED_KEY_STROKES.has(stroke) || !parseKeySequence(stroke)) return;
    if (pending?.action === actionId) {
      this.endChord();
      this.edit(actionId, `${pending.first} ${stroke}`);
      return;
    }
    this.edit(actionId, stroke);
    this.endChord();
    this.pending.set({ action: actionId, first: stroke });
    this.chordTimer = setTimeout(() => {
      this.chordTimer = null;
      this.pending.set(null);
    }, CHORD_RECORDING_MS);
  }

  /** Stops waiting for the second key of a two-step shortcut. */
  endChord(): void {
    if (this.chordTimer !== null) clearTimeout(this.chordTimer);
    this.chordTimer = null;
    this.pending.set(null);
  }

  protected format(ref: Parameters<I18nService['format']>[0]): string {
    return this.i18n.format(ref);
  }

  protected setProfile(event: Event): void {
    this.profile.set((event.target as HTMLSelectElement).value);
  }

  protected setFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  private edit(actionId: string, keys: string): void {
    this.edits.update((edits) => new Map(edits).set(actionId, keys));
  }
}
