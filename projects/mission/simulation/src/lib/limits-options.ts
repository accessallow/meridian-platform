import { Component, computed, inject, signal } from '@angular/core';
import { OptionsPanel } from '@meridian/options';
import { Button } from '@meridian/ui';
import { Limits } from '@mc/model';
import { LIMIT_KEYS, LimitChanges, limitsProblem, SimulationSettings } from './simulation-settings';
import { TELEMETRY_POINTS } from './telemetry-points';

type LimitKey = (typeof LIMIT_KEYS)[number];

const HEADINGS: Readonly<Record<LimitKey, string>> = {
  alarmLow: 'Alarm below',
  warningLow: 'Warning below',
  warningHigh: 'Warning above',
  alarmHigh: 'Alarm above',
};

/** The points whose limits make sense to change: a switch has nothing in between. */
const POINTS = TELEMETRY_POINTS.filter((point) => point.limits && !point.states);

/** Options › Mission Control › Limits: the bounds beyond which a value is a warning or an alarm. */
@Component({
  selector: 'mc-limits-options',
  imports: [Button],
  template: `
    <p id="mc-limits-hint">New limits apply to telemetry from now on, for every satellite.</p>
    <div class="scroll" tabindex="0" role="group" aria-label="Limits">
      <table aria-describedby="mc-limits-hint">
        <thead>
          <tr>
            <th scope="col">Telemetry point</th>
            @for (key of keys; track key) {
              <th scope="col">{{ headings[key] }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.point.id) {
            <tr>
              <th scope="row">
                {{ row.point.name }} <span>({{ row.point.unit }})</span>
              </th>
              @for (cell of row.cells; track cell.key) {
                <td>
                  @if (cell.text !== null) {
                    <input
                      type="text"
                      inputmode="decimal"
                      [value]="cell.text"
                      [attr.aria-label]="row.point.name + ', ' + headings[cell.key]"
                      [attr.aria-invalid]="row.problem ? true : null"
                      [attr.aria-describedby]="row.problem ? 'mc-limits-problem' : null"
                      (input)="edit(row.point.id, cell.key, $event)"
                    />
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p id="mc-limits-problem" class="problem" role="status">{{ problem() }}</p>
    <button mpButton type="button" (click)="standard()">Standard Limits</button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: start;
      gap: var(--mp-space-3);
    }
    p {
      margin: 0;
    }
    .scroll {
      max-inline-size: 100%;
      overflow-x: auto;
    }
    table {
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--mp-space-1) var(--mp-space-2);
      font-weight: 400;
      text-align: start;
    }
    thead th {
      font-weight: 600;
    }
    span {
      color: var(--mp-color-text-muted);
    }
    input {
      inline-size: 6em;
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    input[aria-invalid] {
      border-color: var(--mp-color-danger);
    }
    .problem {
      min-block-size: 1.4em;
      color: var(--mp-color-danger);
    }
  `,
})
export class LimitsOptions implements OptionsPanel {
  private readonly settings = inject(SimulationSettings);
  protected readonly keys = LIMIT_KEYS;
  protected readonly headings = HEADINGS;
  /** The fields as typed, by point and bound. */
  private readonly texts = signal<Readonly<Record<string, string>>>({});

  protected readonly rows = computed(() =>
    POINTS.map((point) => {
      const cells = LIMIT_KEYS.map((key) => ({
        key,
        text: this.texts()[`${point.id}/${key}`] ?? null,
      }));
      const limits: Record<string, number> = {};
      for (const { key, text } of cells) if (text !== null) limits[key] = numberOf(text);
      return { point, cells, limits: limits, problem: limitsProblem(limits) };
    }),
  );
  protected readonly problem = computed(() => {
    const row = this.rows().find((r) => r.problem !== null);
    return row ? `${row.point.name}: ${row.problem ?? ''}` : '';
  });

  load(): void {
    this.fill((id) => this.settings.limitsOf(pointOf(id)));
  }

  isChanged(): boolean {
    return this.rows().some(({ point, limits }) => {
      const now = this.settings.limitsOf(point);
      return LIMIT_KEYS.some((key) => limits[key] !== now?.[key]);
    });
  }

  isValid(): boolean {
    return this.problem() === '';
  }

  apply(): void {
    const changed = this.rows().filter(({ point, limits }) =>
      LIMIT_KEYS.some((key) => limits[key] !== point.limits?.[key]),
    );
    const changes: LimitChanges = Object.fromEntries(changed.map((r) => [r.point.id, r.limits]));
    this.settings.limits.set(changed.length > 0 ? changes : null);
  }

  cancel(): void {
    this.load();
  }

  protected standard(): void {
    this.fill((id) => pointOf(id).limits);
  }

  protected edit(id: string, key: LimitKey, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.texts.update((texts) => ({ ...texts, [`${id}/${key}`]: value }));
  }

  private fill(limitsOf: (id: string) => Limits | undefined): void {
    const texts: Record<string, string> = {};
    for (const { id } of POINTS) {
      const limits = limitsOf(id);
      for (const key of LIMIT_KEYS) {
        const value = limits?.[key];
        if (value !== undefined) texts[`${id}/${key}`] = String(value);
      }
    }
    this.texts.set(texts);
  }
}

function pointOf(id: string) {
  const point = POINTS.find((p) => p.id === id);
  if (!point) throw new Error(`There is no telemetry point ${id}.`);
  return point;
}

/** `NaN` for an empty field, which `Number` would take for 0. */
function numberOf(text: string): number {
  return text.trim() === '' ? NaN : Number(text.trim().replace(',', '.'));
}
