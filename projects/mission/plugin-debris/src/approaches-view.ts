import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ExplorerManager, OutlineColumn, OutlineView } from '@meridian/explorer';
import { ArrayChildren, Node } from '@meridian/nodes';
import { MissionFocus } from '@mc/model';
import { ApproachNode, heightOf } from './approach-node';
import { ApproachRequests } from './approach-requests';
import { ApproachWatch } from './approach-watch';
import { DEBRIS } from './debris-data';
import { EncounterPlot } from './encounter-plot';

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'risk', displayName: 'Risk', width: '6em' },
  { id: 'time', displayName: 'Closest at', width: '6.5em' },
  { id: 'in', displayName: 'In', width: '7em' },
  { id: 'distance', displayName: 'Distance', width: '6em' },
  { id: 'speed', displayName: 'Speed', width: '6em' },
];

/** The Close Approaches view: what will pass the fleet in the next six hours, and how close. */
@Component({
  selector: 'mc-approaches-view',
  imports: [EncounterPlot, OutlineView],
  providers: [ExplorerManager],
  template: `
    <div class="bar">
      <label>
        Show
        <select (change)="choose($event)">
          <option value="all" [selected]="!focusOnly()">Whole fleet</option>
          <option value="focus" [selected]="focusOnly()">
            {{ focused()?.name ?? 'Selected satellite' }}
          </option>
        </select>
      </label>
      <span class="count">{{ count() }}</span>
    </div>
    <div class="area">
      <mp-outline-view
        label="Close approaches"
        treeColumnLabel="Approach"
        [columns]="columns"
        [rootVisible]="false"
      />
      <figure>
        <mc-encounter-plot [approaches]="shown()" [selected]="selected()?.approach?.id ?? null" />
        <figcaption>{{ caption() }}</figcaption>
      </figure>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--mp-space-4);
      padding: var(--mp-space-2) var(--mp-space-3);
      border-block-end: 1px solid var(--mp-color-border);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    select {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: var(--mp-color-text);
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .count,
    figcaption {
      color: var(--mp-color-text-muted);
    }
    .area {
      display: flex;
      flex: 1;
      min-block-size: 0;
    }
    mp-outline-view {
      flex: 1;
      min-inline-size: 0;
    }
    figure {
      display: flex;
      flex-direction: column;
      inline-size: min(280px, 35%);
      margin: 0;
      padding: var(--mp-space-2);
      border-inline-start: 1px solid var(--mp-color-border);
    }
    mc-encounter-plot {
      flex: 1;
      min-block-size: 0;
    }
    figcaption {
      min-block-size: 2.6em;
      font-size: var(--mp-font-size-small);
    }
  `,
})
export class ApproachesView {
  private readonly manager = inject(ExplorerManager);
  private readonly watch = inject(ApproachWatch);
  private readonly requests = inject(ApproachRequests);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly children = new ArrayChildren();
  private readonly nodes = new Map<string, ApproachNode>();
  protected readonly columns = COLUMNS;
  /** Whether to show only the satellite in focus. */
  readonly focusOnly = signal(false);

  protected readonly focused = computed(() => this.focus()?.satellite() ?? null);
  protected readonly shown = computed(
    () => {
      const [approaches, focused] = [this.watch.upcoming(), this.focused()];
      return this.focusOnly()
        ? approaches.filter((a) => a.satellite.id === focused?.id)
        : approaches;
    },
    { equal: (a, b) => a.length === b.length && a.every((approach, i) => approach === b[i]) },
  );
  protected readonly count = computed(() => {
    if (!this.watch.ready()) return 'Looking for close approaches…';
    const n = this.shown().length;
    const objects = `${String(DEBRIS.length)} objects`;
    return `${String(n)} within 25 km in the next 6 hours, of ${objects} watched`;
  });
  protected readonly selected = computed(() => {
    const [node] = this.manager.selectedNodes();
    return node instanceof ApproachNode ? node : null;
  });
  protected readonly caption = computed(() => {
    const approach = this.selected()?.approach;
    if (!approach) return 'Select an approach to see it here.';
    return `${approach.object.name} passes ${approach.satellite.name} at ${approach.distance.toFixed(2)} km, ${heightOf(approach)}.`;
  });

  constructor() {
    this.manager.setRootContext(
      new Node({ displayName: 'Close approaches', children: this.children }),
    );
    this.children.load();
    effect(() => {
      const approaches = this.shown();
      untracked(() => {
        this.children.set(
          approaches.map((approach) => {
            const node =
              this.nodes.get(approach.id) ?? new ApproachNode(approach, this.watch.second);
            this.nodes.set(approach.id, node);
            return node;
          }),
        );
      });
    });
    effect(() => {
      const approach = this.requests.requested();
      if (!approach) return;
      const listed = this.shown().includes(approach);
      const node = this.nodes.get(approach.id);
      untracked(() => {
        if (!listed) {
          // It may be about another satellite than the one shown now.
          this.focusOnly.set(false);
        } else if (node) {
          this.manager.setSelectedNodes([node]);
          this.requests.done();
        }
      });
    });
  }

  protected choose(event: Event): void {
    this.focusOnly.set((event.target as HTMLSelectElement).value === 'focus');
  }
}
