import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ExplorerManager, OutlineColumn, OutlineView } from '@meridian/explorer';
import { ArrayChildren, Node } from '@meridian/nodes';
import { IconButton } from '@meridian/ui';
import { Fleet, MissionClock, MissionFocus, Pass, PassPlan } from '@mc/model';
import { PassRequests } from './pass-requests';
import { PassNode } from './pass-node';
import { PassTimeline } from './pass-timeline';

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'start', displayName: 'Starts' },
  { id: 'duration', displayName: 'Duration' },
  { id: 'elevation', displayName: 'Highest elevation' },
  { id: 'plan', displayName: 'Plan', width: 'minmax(10em, 1.5fr)' },
];

const SHOWN = ['all', 'focus', 'booked'] as const;
type Shown = (typeof SHOWN)[number];

/**
 * The Passes view: which satellite each ground station can talk to, and when. A timeline with a
 * row for each station, or the same passes as a table.
 */
@Component({
  selector: 'mc-passes-view',
  imports: [OutlineView, PassTimeline, IconButton],
  providers: [ExplorerManager],
  template: `
    <div class="bar">
      <label>
        Show
        <select (change)="choose($event)">
          <option value="all" [selected]="shown() === 'all'">Whole fleet</option>
          <option value="focus" [selected]="shown() === 'focus'">
            {{ focused()?.name ?? 'Selected satellite' }}
          </option>
          <option value="booked" [selected]="shown() === 'booked'">Booked passes</option>
        </select>
      </label>
      <span class="count">{{ count() }}</span>
      <button
        mpIconButton
        type="button"
        icon="properties"
        label="Show passes as a table"
        [pressed]="table()"
        (click)="table.set(!table())"
      ></button>
    </div>
    @if (table()) {
      <mp-outline-view
        label="Passes"
        treeColumnLabel="Pass"
        [columns]="columns"
        [rootVisible]="false"
      />
    } @else if (plan(); as plan) {
      <mc-pass-timeline
        [passes]="passes()"
        [stations]="stations()"
        [plan]="plan"
        [now]="minute()"
        [selected]="selected()"
        (choose)="select($event)"
      />
    }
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
    .count {
      flex: 1;
      color: var(--mp-color-text-muted);
    }
    mp-outline-view,
    mc-pass-timeline {
      flex: 1;
      min-block-size: 0;
    }
  `,
})
export class PassesView {
  private readonly manager = inject(ExplorerManager);
  private readonly fleet = lookupSignal(Fleet);
  private readonly clock = lookupSignal(MissionClock);
  private readonly focus = lookupSignal(MissionFocus);
  protected readonly plan = lookupSignal(PassPlan);
  private readonly children = new ArrayChildren();
  private readonly nodes = new Map<string, PassNode>();
  protected readonly columns = COLUMNS;
  /** Whether the passes show as a table. */
  readonly table = signal(false);
  readonly shown = signal<Shown>('all');

  protected readonly focused = computed(() => this.focus()?.satellite() ?? null);
  protected readonly stations = computed(() => this.fleet()?.stations() ?? []);
  /** A step of the timeline: fine enough, and it does not move the bars all the time. */
  protected readonly minute = computed(
    () => Math.floor((this.clock()?.time() ?? 0) / 30_000) * 30_000,
  );
  protected readonly passes = computed(() => {
    const plan = this.plan();
    if (!plan) return [];
    const [passes, shown, focused] = [plan.upcoming(), this.shown(), this.focused()];
    if (shown === 'booked') return passes.filter((p) => plan.bookingOf(p));
    return shown === 'focus' ? passes.filter((p) => p.satellite.id === focused?.id) : passes;
  });
  protected readonly count = computed(() => {
    const n = this.passes().length;
    return `${String(n)} ${n === 1 ? 'pass' : 'passes'} in the next 12 hours`;
  });
  protected readonly selected = computed(() => {
    const [node] = this.manager.selectedNodes();
    return node instanceof PassNode ? node.pass.id : null;
  });

  private readonly requests = inject(PassRequests);

  constructor() {
    this.manager.setRootContext(new Node({ displayName: 'Passes', children: this.children }));
    this.children.load();
    effect(() => {
      const [plan, passes] = [this.plan(), this.passes()];
      if (!plan) return;
      untracked(() => {
        this.children.set(passes.map((pass) => this.nodeOf(pass, plan)));
      });
    });
    effect(() => {
      const station = this.requests.requested();
      if (!station) return;
      const pass = this.plan()
        ?.upcoming()
        .find((p) => p.station.id === station.id);
      if (!pass) return;
      // The pass may be one that the view does not show now.
      if (!this.passes().includes(pass)) {
        untracked(() => {
          this.shown.set('all');
        });
        return;
      }
      untracked(() => {
        this.select(pass.id);
        this.requests.done();
      });
    });
  }

  protected choose(event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    this.shown.set(SHOWN.find((s) => s === value) ?? 'all');
  }

  protected select(id: string): void {
    const node = this.nodes.get(id);
    if (node) this.manager.setSelectedNodes([node]);
  }

  /** Remembers how the passes show. */
  serializeState(): unknown {
    return { table: untracked(this.table), shown: untracked(this.shown) };
  }

  restoreState(state: unknown): void {
    const { table, shown } = (state ?? {}) as { table?: unknown; shown?: unknown };
    this.table.set(table === true);
    this.shown.set(SHOWN.find((s) => s === shown) ?? 'all');
  }

  private nodeOf(pass: Pass, plan: PassPlan): PassNode {
    const known = this.nodes.get(pass.id);
    if (known) return known;
    const node = new PassNode(pass, plan);
    this.nodes.set(pass.id, node);
    return node;
  }
}
