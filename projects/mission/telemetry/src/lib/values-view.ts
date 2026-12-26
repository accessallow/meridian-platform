import { Component, computed, inject } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { Icon } from '@meridian/ui';
import { WindowManager } from '@meridian/windows';
import {
  conditionName,
  conditionOf,
  formatMissionTime,
  formatValue,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import { openChart } from './chart-view-id';
import { injectFocus } from './focus-context';

interface Row {
  readonly point: TelemetryPoint;
  readonly value: string;
  readonly condition: string;
  readonly state: string;
}

/** The Telemetry view: every value of the satellite in focus, and which are out of limits. */
@Component({
  selector: 'mc-values-view',
  imports: [Icon],
  template: `
    @if (satellite(); as satellite) {
      <table>
        <caption>
          {{
            satellite.name
          }}
          <span>{{ time() }}</span>
        </caption>
        <thead class="hidden">
          <tr>
            <th scope="col">Point</th>
            <th scope="col">Value</th>
            <th scope="col">State</th>
          </tr>
        </thead>
        @for (group of groups(); track group.name) {
          <tbody>
            <tr>
              <th colspan="3" scope="rowgroup">{{ group.name }}</th>
            </tr>
            @for (row of group.rows; track row.point.id) {
              <tr [class]="row.condition" [attr.data-point]="row.point.id">
                <td>
                  <button type="button" title="Open a chart" (click)="open(row.point)">
                    {{ row.point.name }}
                  </button>
                </td>
                <td class="value">{{ row.value }}</td>
                <td class="state">
                  @if (row.condition !== 'nominal') {
                    <mp-icon
                      [name]="row.condition === 'alarm' ? 'error' : 'warning'"
                      [size]="14"
                      [label]="row.state"
                    />
                  } @else {
                    <span class="hidden">{{ row.state }}</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        }
      </table>
    } @else {
      <p>No satellite is selected.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
      overflow: auto;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    caption {
      padding: var(--mp-space-2) var(--mp-space-3);
      font-weight: 600;
      text-align: start;
    }
    caption span {
      float: inline-end;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      color: var(--mp-color-text-muted);
    }
    th[colspan] {
      padding: var(--mp-space-1) var(--mp-space-3);
      font-weight: 600;
      text-align: start;
      background: var(--mp-color-chrome);
    }
    td {
      padding: 0 var(--mp-space-2);
      border-block-end: 1px solid var(--mp-color-border);
    }
    button {
      min-block-size: 24px;
      padding-inline: var(--mp-space-1);
      font: inherit;
      color: inherit;
      text-align: start;
      background: none;
      border: 0;
      cursor: pointer;
    }
    button:hover {
      text-decoration: underline;
    }
    button:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }
    .value {
      font-variant-numeric: tabular-nums;
      text-align: end;
      white-space: nowrap;
    }
    /* As wide with a mark as without, so that the values stay in line. */
    td.state {
      inline-size: 14px;
      min-inline-size: 14px;
      padding-inline-start: 0;
    }
    .state mp-icon {
      display: flex;
    }
    .warning .value,
    .warning .state {
      font-weight: 600;
      color: var(--mp-color-warning);
    }
    .alarm .value,
    .alarm .state {
      font-weight: 600;
      color: var(--mp-color-danger);
    }
    .hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    p {
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class ValuesView {
  private readonly windows = inject(WindowManager);
  private readonly telemetry = lookupSignal(TelemetrySource);
  protected readonly satellite = injectFocus();
  protected readonly time = computed(() =>
    formatMissionTime(this.telemetry()?.updated() ?? 0).slice(11),
  );

  protected readonly groups = computed(() => {
    const [telemetry, satellite] = [this.telemetry(), this.satellite()];
    const groups = new Map<string, Row[]>();
    if (!telemetry || !satellite) return [];
    for (const point of telemetry.points) {
      const value = telemetry.value(satellite.id, point.id);
      const condition = conditionOf(point, value);
      const rows = groups.get(point.subsystem) ?? [];
      groups.set(point.subsystem, rows);
      const state = conditionName(condition);
      rows.push({ point, value: formatValue(point, value), condition, state });
    }
    return [...groups].map(([name, rows]) => ({ name, rows }));
  });

  protected open(point: TelemetryPoint): void {
    const satellite = this.satellite();
    if (satellite) void openChart(this.windows, { satellite, point });
  }
}
