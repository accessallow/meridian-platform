import { Signal } from '@angular/core';
import { ResolvedEntry } from '@meridian/core';

/** A panel of the Options dialog. */
export interface OptionsPanelInfo {
  readonly id: string;
  readonly category: string;
  /** `'<category>/<panel>'`, what {@link OptionsService.open} takes. */
  readonly path: string;
  readonly displayName: string;
  readonly keywords: readonly string[];
  readonly entry: ResolvedEntry;
}

/** A category of the Options dialog with its panels. */
export interface OptionsCategory {
  readonly id: string;
  readonly displayName: string;
  readonly icon: string | null;
  readonly keywords: readonly string[];
  readonly panels: readonly OptionsPanelInfo[];
}

/** The categories and search the Options dialog shows: the `OptionsService`. */
export interface OptionsSource {
  readonly categories: Signal<readonly OptionsCategory[]>;
  search(query: string): readonly OptionsPanelInfo[];
}

/** What the dialog is opened with. */
export interface OptionsDialogData {
  /** `'<category>'` or `'<category>/<panel>'` to show first. */
  readonly target: string | null;
  /** Where the dialog finds the categories. */
  readonly source: OptionsSource;
}
