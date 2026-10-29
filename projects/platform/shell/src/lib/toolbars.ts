import { computed, inject, Injectable, Signal } from '@angular/core';
import { DynamicMenuItem, parseMnemonic } from '@meridian/actions';
import { ContributionRegistry, I18nService, MessageRef } from '@meridian/core';

/** A toolbar of the `Toolbars` folder. */
export interface ToolbarInfo {
  readonly id: string;
  /** Its folder, e.g. `Toolbars/Edit`. */
  readonly folder: string;
  readonly label: string;
  readonly visible: boolean;
}

/**
 * The toolbars and the user's choice of which to show. Visibility is a user-overlay attribute
 * (`visible: false`) on the `Toolbars` entry, so it persists and "Reset Toolbars" restores it.
 */
@Injectable()
export class ToolbarsService {
  private readonly registry = inject(ContributionRegistry);
  private readonly i18n = inject(I18nService);

  /** Every toolbar, in order. */
  readonly toolbars: Signal<readonly ToolbarInfo[]> = computed(() =>
    this.registry
      .folder('Toolbars')
      .entries()
      .map((entry) => ({
        id: entry.id,
        folder: `Toolbars/${entry.id}`,
        label: parseMnemonic(
          this.i18n.format((entry.attrs['displayName'] as MessageRef | undefined) ?? entry.id),
        ).text,
        visible: entry.attrs['visible'] !== false,
      })),
  );

  /** Shows or hides a toolbar. */
  setVisible(id: string, visible: boolean): void {
    this.registry.overlay.setAttributes('Toolbars', id, { visible: visible ? undefined : false });
  }

  /** Restores the default toolbars, including any the user rearranged. */
  reset(): void {
    this.registry.overlay.reset('Toolbars');
  }

  /** Items for a "Toolbars" submenu: a checkbox per toolbar, then "Reset Toolbars". */
  menuItems(resetLabel: string): readonly DynamicMenuItem[] {
    return [
      ...this.toolbars().map((t) => ({
        id: `toolbar-${t.id}`,
        label: t.label,
        checked: t.visible,
        run: () => {
          this.setVisible(t.id, !t.visible);
        },
      })),
      {
        id: 'reset-toolbars',
        label: resetLabel,
        separatorBefore: true,
        run: () => {
          this.reset();
        },
      },
    ];
  }
}
