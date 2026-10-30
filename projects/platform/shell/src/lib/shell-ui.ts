import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import { inject, Injectable, Injector, Signal, signal } from '@angular/core';
import { CommandPalette, CommandPaletteMode } from './components/command-palette';

/** Shell-wide UI requests that actions make: focus Quick Search, open the command palette. */
@Injectable()
export class ShellUi {
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);
  private readonly requests = signal(0);
  private palette: DialogRef<unknown, CommandPalette> | null = null;

  /** The Quick Search box's focus, while one is shown. */
  private quickSearch: (() => void) | null = null;

  /** Increments whenever an action asks for the Quick Search box to take focus. */
  readonly quickSearchRequests: Signal<number> = this.requests.asReadonly();

  /**
   * Moves the focus to the Quick Search box. It happens at once, so keys typed right after the
   * shortcut reach the box; the request also counts for a box that is not shown yet.
   */
  focusQuickSearch(): void {
    this.quickSearch?.();
    this.requests.update((n) => n + 1);
  }

  /** @internal The Quick Search box registers how to focus it; the returned function undoes it. */
  attachQuickSearch(focus: () => void): () => void {
    this.quickSearch = focus;
    return () => {
      if (this.quickSearch === focus) this.quickSearch = null;
    };
  }

  /** Opens the command palette, listing actions or, in `shortcuts` mode, key bindings. */
  openCommandPalette(mode: CommandPaletteMode = 'actions'): void {
    this.palette?.close();
    this.palette = this.dialog.open(CommandPalette, {
      data: { mode },
      ariaLabel: mode === 'shortcuts' ? 'Keyboard shortcuts' : 'Command palette',
      panelClass: 'mp-command-palette-panel',
      hasBackdrop: true,
      backdropClass: 'mp-command-palette-backdrop',
      positionStrategy: createGlobalPositionStrategy(this.injector)
        .centerHorizontally()
        .top('12vh'),
      width: 'min(560px, 90vw)',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
    const opened = this.palette;
    opened.closed.subscribe(() => {
      if (this.palette === opened) this.palette = null;
    });
  }

  /** Whether the command palette is open. */
  get isCommandPaletteOpen(): boolean {
    return this.palette !== null;
  }
}
