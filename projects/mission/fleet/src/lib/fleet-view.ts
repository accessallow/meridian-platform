import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ExplorerManager, OutlineColumn, OutlineView, TreeView } from '@meridian/explorer';
import { IconButton } from '@meridian/ui';
import {
  AlarmLog,
  conditionName,
  Fleet,
  MissionClock,
  MissionFocus,
  Satellite,
  TelemetrySource,
} from '@mc/model';
import { fleetTree, satelliteIcon } from './fleet-nodes';

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'status', displayName: 'Status' },
  { id: 'latitude', displayName: 'Latitude' },
  { id: 'longitude', displayName: 'Longitude' },
  { id: 'altitude', displayName: 'Altitude' },
  { id: 'speed', displayName: 'Speed' },
  { id: 'light', displayName: 'Light' },
];

/**
 * The Fleet view: the satellites and ground stations as a tree, or the satellites as a table
 * with their live positions, which is also the text equivalent of the globe and the map.
 * It selects the satellite the mission focus is on, wherever that was chosen.
 */
@Component({
  selector: 'mc-fleet-view',
  imports: [TreeView, OutlineView, IconButton],
  providers: [ExplorerManager],
  template: `
    <div class="bar">
      <span>{{ count() }}</span>
      <button
        mpIconButton
        type="button"
        icon="properties"
        label="Show positions as a table"
        [pressed]="table()"
        (click)="table.set(!table())"
      ></button>
    </div>
    @if (!tree()) {
      <p class="empty">No fleet is available. Enable a module that provides one.</p>
    } @else if (table()) {
      <mp-outline-view label="Satellite positions" [columns]="columns" [rootVisible]="false" />
    } @else {
      <mp-tree-view label="Fleet" />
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
      justify-content: space-between;
      padding-inline: var(--mp-space-2);
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
      border-block-end: 1px solid var(--mp-color-border);
    }
    mp-tree-view,
    mp-outline-view {
      flex: 1;
      min-block-size: 0;
    }
    .empty {
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class FleetView {
  private readonly manager = inject(ExplorerManager);
  private readonly treeView = viewChild(TreeView);
  private readonly fleet = lookupSignal(Fleet);
  private readonly clock = lookupSignal(MissionClock);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly alarms = lookupSignal(AlarmLog);
  protected readonly columns = COLUMNS;
  /** Whether the satellites show as a table. */
  readonly table = signal(false);

  protected readonly tree = computed(() => {
    const fleet = this.fleet();
    const clock = this.clock();
    if (!fleet || !clock) return null;
    const sources = { clock, telemetry: this.telemetry(), alarms: this.alarms() };
    const [satellites, stations] = [fleet.satellites(), fleet.stations()];
    // Only another fleet makes another tree: a new one would lose what the operator has opened.
    return untracked(() => fleetTree(fleet, sources, satellites, stations));
  });
  protected readonly count = computed(
    () => `${String(this.fleet()?.satellites().length ?? 0)} satellites`,
  );

  constructor() {
    effect(() => {
      const alarms = this.alarms();
      for (const [id, node] of this.tree()?.byId ?? []) {
        const condition = alarms?.condition(id) ?? 'nominal';
        const payload = node.lookup.lookup(Satellite)?.payload ?? '';
        untracked(() => {
          node.icon.set(satelliteIcon(condition));
          node.shortDescription.set(
            condition === 'nominal' ? payload : `${conditionName(condition)}. ${payload}`,
          );
        });
      }
    });
    effect(() => {
      const tree = this.tree();
      const table = this.table();
      untracked(() => {
        this.manager.setRootContext(tree ? (table ? tree.satellites : tree.root) : null);
        this.selectFocused();
      });
    });
    effect(() => {
      this.focus()?.satellite();
      this.treeView();
      untracked(() => {
        this.selectFocused();
      });
    });
  }

  /**
   * Selects the focused satellite's node and shows it, unless the selection already is that
   * satellite or a part of it.
   */
  private selectFocused(): void {
    const id = this.focus()?.satellite()?.id;
    const tree = this.tree();
    const node = id === undefined ? undefined : tree?.byId.get(id);
    if (!tree || !node) return;
    this.treeView()?.expand(tree.satellites);
    const selected = this.manager.selectedNodes();
    if (selected.some((n) => n.lookup.lookup(Satellite)?.id === id)) return;
    this.manager.setSelectedNodes([node]);
  }

  /** Remembers the table toggle. */
  serializeState(): unknown {
    return { table: untracked(this.table) };
  }

  restoreState(state: unknown): void {
    if ((state as { table?: unknown } | null)?.table === true) this.table.set(true);
  }
}
