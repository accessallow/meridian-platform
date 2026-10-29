import { computed, inject, Injectable, Signal } from '@angular/core';
import { ActionService, DynamicMenuItem, parseMnemonic } from '@meridian/actions';
import { ContributionRegistry, I18nService, MessageRef } from '@meridian/core';

/** A toolbar of the `Toolbars` folder. */
export interface ToolbarInfo {
  readonly id: string;
  /** Its folder, e.g. `Toolbars/Edit`. */
  readonly folder: string;
  readonly label: string;
  readonly visible: boolean;
}

/** A button of a toolbar, as the Customize Toolbars dialog lists it. */
export interface ToolbarItemInfo {
  readonly id: string;
  readonly label: string;
  readonly icon: string | null;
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
  private readonly actions = inject(ActionService);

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

  /**
   * The buttons of a toolbar in order, then the ones the user hid. Separators are left out.
   * Reads signals.
   */
  items(folder: string): readonly ToolbarItemInfo[] {
    const shown = this.registry
      .folder(folder)
      .entries()
      .filter((e) => e.attrs['separator'] !== true)
      .map((e) => this.item(e.id, e.attrs, true));
    const hidden = (this.registry.overlay.folder(folder).hidden ?? []).map((id) =>
      this.item(id, this.actions.find(id)?.entry.attrs ?? {}, false),
    );
    return [...shown, ...hidden];
  }

  /** Shows or hides a toolbar button. */
  setItemVisible(folder: string, id: string, visible: boolean): void {
    if (visible) this.registry.overlay.show(folder, id);
    else this.registry.overlay.hide(folder, id);
  }

  /** Moves a toolbar button one place earlier (`-1`) or later (`1`). */
  moveItem(folder: string, id: string, delta: -1 | 1): void {
    const ids = this.registry
      .folder(folder)
      .entries()
      .map((e) => e.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to] ?? id, ids[from] ?? id];
    this.registry.overlay.setOrder(folder, ids);
  }

  private item(
    id: string,
    attrs: Readonly<Record<string, unknown>>,
    visible: boolean,
  ): ToolbarItemInfo {
    const action = this.actions.find(id)?.action;
    const label = (attrs['displayName'] as MessageRef | undefined) ?? action?.displayName ?? id;
    return {
      id,
      label: parseMnemonic(this.i18n.format(label)).text,
      icon: (attrs['icon'] as string | undefined) ?? action?.icon ?? null,
      visible,
    };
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
