import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { ContributionRegistry, I18nService, MessageRef, registryPath } from '@meridian/core';
import { OPTIONS_FOLDER } from './options-registry';
import {
  OptionsCategory,
  OptionsDialogData,
  OptionsPanelInfo,
  OptionsSource,
} from './options-types';

function strings(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/**
 * The Options dialog's content and how to open it: the `OptionsDisplayer` equivalent. Categories
 * come from the `Options` folder, their panels from `Options/<category>`.
 */
@Injectable({ providedIn: 'root' })
export class OptionsService implements OptionsSource {
  private readonly registry = inject(ContributionRegistry);
  private readonly i18n = inject(I18nService);
  private readonly dialog = inject(Dialog);
  private readonly open = signal<DialogRef | null>(null);

  /** Whether the Options dialog is open. */
  readonly isOpen: Signal<boolean> = computed(() => this.open() !== null);

  /** Every category that has panels, in order. */
  readonly categories: Signal<readonly OptionsCategory[]> = computed(() =>
    this.registry
      .folder(OPTIONS_FOLDER)
      .entries()
      .map((entry) => ({
        id: entry.id,
        displayName: this.format(entry.attrs['displayName'], entry.id),
        icon: typeof entry.attrs['icon'] === 'string' ? entry.attrs['icon'] : null,
        keywords: strings(entry.attrs['keywords']),
        panels: this.registry
          .folder(registryPath(OPTIONS_FOLDER, entry.id))
          .entries()
          .filter((p) => p.hasInstance)
          .map((p) => ({
            id: p.id,
            category: entry.id,
            path: `${entry.id}/${p.id}`,
            displayName: this.format(p.attrs['displayName'], p.id),
            keywords: strings(p.attrs['keywords']),
            entry: p,
          })),
      }))
      .filter((c) => c.panels.length > 0),
  );

  /**
   * The panels matching `query`: every word must appear in the category's or panel's name or
   * keywords, ignoring case. An empty query matches every panel.
   */
  search(query: string): readonly OptionsPanelInfo[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.categories().flatMap((category) =>
      category.panels.filter((panel) => {
        const haystack = [
          category.displayName,
          ...category.keywords,
          panel.displayName,
          ...panel.keywords,
        ]
          .join(' ')
          .toLowerCase();
        return words.every((w) => haystack.includes(w));
      }),
    );
  }

  /** Opens the Options dialog, showing `target` (`'<category>'` or `'<category>/<panel>'`). */
  async show(target: string | null = null): Promise<void> {
    const current = this.open();
    if (current) current.close();
    const { OptionsDialog } = await import('./options-dialog');
    const ref = this.dialog.open<unknown, OptionsDialogData>(OptionsDialog, {
      data: { target, source: this },
      role: 'dialog',
      ariaLabelledBy: 'mp-options-title',
      ariaModal: true,
      disableClose: true,
      autoFocus: 'dialog',
      restoreFocus: true,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-dark-backdrop',
      panelClass: 'mp-dialog-panel',
      width: 'min(820px, 95vw)',
      height: 'min(560px, 90vh)',
    });
    this.open.set(ref);
    ref.closed.subscribe(() => {
      if (this.open() === ref) this.open.set(null);
    });
  }

  private format(ref: unknown, fallback: string): string {
    return this.i18n.format((ref as MessageRef | undefined) ?? fallback);
  }
}
