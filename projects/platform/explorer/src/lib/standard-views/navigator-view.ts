import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal, Type, untracked } from '@angular/core';
import {
  capability,
  ContributionRegistry,
  GlobalContext,
  I18nService,
  MessageRef,
  msg,
  ResolvedEntry,
} from '@meridian/core';
import { ViewContext } from '@meridian/windows';
import { NAVIGATOR_PANELS_FOLDER } from './navigator';

interface AvailablePanel {
  readonly id: string;
  readonly entry: ResolvedEntry;
  readonly label: string;
  readonly context: readonly unknown[];
}

/**
 * The standard Navigator view: the panel registered for what the active view's context holds.
 * When several panels apply, a drop-down chooses one. While the Navigator itself is active it
 * keeps showing the previous context.
 */
@Component({
  selector: 'mp-navigator-view',
  imports: [NgComponentOutlet],
  template: `
    @if (panels().length > 1) {
      <div class="mp-navigator-bar">
        <label [for]="selectId">{{ panelLabel() }}</label>
        <select [id]="selectId" [value]="current()?.id ?? ''" (change)="choose($event)">
          @for (panel of panels(); track panel.id) {
            <option [value]="panel.id">{{ panel.label }}</option>
          }
        </select>
      </div>
    }
    <div class="mp-navigator-body">
      @if (current(); as panel) {
        @if (component(); as type) {
          <ng-container *ngComponentOutlet="type; inputs: { context: panel.context }" />
        }
      } @else {
        <p class="mp-navigator-empty">{{ empty() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 0;
      background: var(--mp-color-surface);
    }
    .mp-navigator-bar {
      display: flex;
      flex: none;
      align-items: center;
      gap: var(--mp-space-2);
      padding: var(--mp-space-1) var(--mp-space-2);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .mp-navigator-bar select {
      flex: 1;
      font: inherit;
    }
    .mp-navigator-body {
      flex: 1 1 auto;
      min-block-size: 0;
      overflow: auto;
    }
    .mp-navigator-empty {
      margin: 0;
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class NavigatorView {
  private readonly view = inject(ViewContext);
  private readonly registry = inject(ContributionRegistry);
  private readonly globalContext = inject(GlobalContext);
  private readonly i18n = inject(I18nService);
  private readonly chosen = signal<string | null>(null);
  private readonly loaded = signal<ReadonlyMap<ResolvedEntry, Type<unknown>>>(new Map());
  protected readonly selectId = `mp-navigator-${this.view.instanceId}`;
  protected readonly empty = this.i18n.text(msg('meridian.explorer.noNavigator'));
  protected readonly panelLabel = this.i18n.text(msg('meridian.explorer.navigatorPanel'));

  /** The panels whose context type is in the global context, with those objects. */
  protected readonly panels = linkedSignal<
    { readonly panels: readonly AvailablePanel[]; readonly self: boolean },
    readonly AvailablePanel[]
  >({
    source: () => ({ panels: this.available(), self: this.view.active() }),
    computation: (source, previous) => (source.self && previous ? previous.value : source.panels),
  });

  protected readonly current = computed(() => {
    const panels = this.panels();
    return panels.find((p) => p.id === this.chosen()) ?? panels[0] ?? null;
  });

  protected readonly component = computed(() => {
    const panel = this.current();
    if (!panel) return null;
    const type = this.loaded().get(panel.entry);
    if (type) return type;
    untracked(() => {
      void this.load(panel.entry);
    });
    return null;
  });

  protected choose(event: Event): void {
    this.chosen.set((event.target as HTMLSelectElement).value);
  }

  private available(): AvailablePanel[] {
    return this.registry
      .folder(NAVIGATOR_PANELS_FOLDER)
      .entries()
      .flatMap((entry) => {
        const type = entry.attrs['contextType'];
        if (typeof type !== 'string' || !entry.hasInstance) return [];
        const context = this.globalContext.lookup.lookupAll(capability(type));
        if (context.length === 0) return [];
        const label = this.i18n.format(
          (entry.attrs['displayName'] as MessageRef | undefined) ?? entry.id,
        );
        return [{ id: entry.id, entry, label, context }];
      });
  }

  private async load(entry: ResolvedEntry): Promise<void> {
    const type = await entry.instance();
    if (typeof type !== 'function') return;
    this.loaded.update((map) => new Map(map).set(entry, type as Type<unknown>));
  }
}
