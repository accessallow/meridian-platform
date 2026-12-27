import { Component, computed, input } from '@angular/core';
import { Satellite, UnitCondition } from '@mc/model';
import { DataTable, Row } from './kit/data-table';
import { forecastChart } from './kit/forecast';
import { GRID } from './kit/grid';
import { ChartData, LineChart } from './kit/line-chart';
import { LogPanel } from './kit/log-panel';
import { clockTime, missionData } from './kit/mission-data';
import { Panel } from './kit/panel';
import { Reading, Readings } from './kit/readings';
import { DRAWING, Tone } from './kit/tones';

/** Where each unit stands: its column and its row. */
const PLACES: Readonly<Record<string, readonly [number, number]>> = {
  array: [0, 0],
  battery: [0, 2],
  regulator: [1, 1],
  computerA: [2, 0],
  computerB: [2, 2],
  heaters: [2, 4],
  memory: [3, 0],
  data: [3, 2],
  receiver: [4, 0],
  transmitter: [4, 2],
  gyros: [4, 4],
  sun: [4, 6],
  recorder: [5, 2],
  wheels: [5, 4],
  coils: [5, 6],
  xband: [6, 1],
  tracker: [6, 4],
  imaging: [6, 6],
  camera: [7, 5],
};
const [WIDTH, HEIGHT, ACROSS, DOWN] = [92, 42, 107, 34];
const TONES_OF: Readonly<Record<UnitCondition, Tone>> = {
  working: 'good',
  starting: 'info',
  standby: 'operator',
  off: 'muted',
};
const LEGEND = [
  { tone: 'good', name: 'Working' },
  { tone: 'info', name: 'Coming up' },
  { tone: 'operator', name: 'Standby' },
  { tone: 'muted', name: 'Off' },
] as const;

/** Safe mode recovery: what happened, and what may be switched on next. */
@Component({
  selector: 'mc-recovery-screen',
  imports: [DataTable, LineChart, LogPanel, Panel, Readings],
  template: `
    <div class="screen">
      <mc-panel class="s8 tall" heading="Bring-up order: what needs what" [note]="working()">
        <svg viewBox="0 0 850 262" role="group" aria-label="Units of the satellite">
          @for (line of lines(); track line.id) {
            <path
              class="line"
              [class]="line.tone"
              [class.dash]="line.waiting"
              [attr.d]="line.path"
            />
          }
          @for (unit of units(); track unit.id) {
            <g
              [attr.transform]="'translate(' + unit.x + ' ' + unit.y + ')'"
              role="img"
              [attr.aria-label]="unit.name + ': ' + unit.word + ', ' + unit.detail"
            >
              <rect class="body" [class]="unit.tone" width="92" height="42" rx="8" />
              <circle class="fill" [class]="unit.tone" cx="11" cy="14" r="4" />
              <text class="strong" x="20" y="18">{{ unit.name }}</text>
              <text class="quiet" x="11" y="34">{{ unit.detail }}</text>
            </g>
          }
        </svg>
        <ul class="legend" aria-hidden="true">
          @for (item of legend; track item.name) {
            <li [class]="item.tone"><span></span>{{ item.name }}</li>
          }
        </ul>
      </mc-panel>
      <mc-panel class="s4" heading="Why it protected itself" [note]="since()">
        <mc-line-chart [chart]="fault()" label="Pointing error and sun sensor around the fault" />
      </mc-panel>
      <mc-panel class="s4" heading="Events around the fault" [note]="eventNote()">
        @if (eventRows().length) {
          <mc-data-table label="Event memory" [columns]="eventColumns" [rows]="eventRows()" />
        } @else {
          <p>The event memory has not been read yet.</p>
        }
      </mc-panel>
      <mc-panel
        class="s4"
        heading="Angle to the Sun"
        [note]="data.text('attitude.sun')"
        [tone]="sunTone()"
      >
        <mc-line-chart [chart]="sunChart()" label="Angle between the array and the Sun" />
      </mc-panel>
      <mc-panel class="s4" heading="Settings: as they should be, and as they are" [note]="differ()">
        <mc-data-table
          label="Settings on board"
          [columns]="settingColumns"
          [rows]="settingRows()"
        />
      </mc-panel>
      <mc-panel class="s2" heading="Computer A">
        <mc-readings [readings]="computer()" />
      </mc-panel>
      <mc-panel class="s2" heading="Restarts, last 90 days" [note]="restartNote()">
        <svg viewBox="0 0 150 72" role="img" [attr.aria-label]="restartNote()">
          @for (layer of restarts(); track layer.tone) {
            <path class="fill" [class]="layer.tone" [attr.d]="layer.path" />
          }
        </svg>
      </mc-panel>
      <mc-panel class="s5" heading="Battery until everything works" [note]="lowest()">
        <mc-line-chart [chart]="battery()" label="Battery charge, measured and expected" />
      </mc-panel>
      <mc-panel class="s3" heading="Before the next unit" [note]="gateNote()">
        <mc-readings [readings]="gates()" />
      </mc-panel>
      <mc-log-panel [satellite]="satellite()" class="s4" />
    </div>
  `,
  styles: `
    ${GRID}
    ${DRAWING}
    :host {
      container-type: inline-size;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 2px var(--mp-space-4);
      margin: var(--mp-space-2) 0 0;
      padding: 0;
      font-size: var(--mp-font-size-small);
      list-style: none;
    }
    .legend span {
      display: inline-block;
      inline-size: 9px;
      block-size: 9px;
      margin-inline-end: 5px;
      background: var(--tone);
      border-radius: 50%;
    }
    p {
      margin: 0;
    }
  `,
})
export class RecoveryScreen {
  readonly satellite = input.required<Satellite>();
  protected readonly data = missionData(this.satellite);
  protected readonly legend = LEGEND;
  private readonly state = computed(
    () => this.data.systems()?.recovery(this.satellite().id) ?? null,
  );
  private readonly power = computed(() => this.data.systems()?.power(this.satellite().id) ?? null);

  protected readonly units = computed(() =>
    (this.state()?.units ?? []).map((unit) => {
      const [column, row] = PLACES[unit.id] ?? [0, 0];
      const word = LEGEND.find((l) => l.tone === TONES_OF[unit.condition])?.name ?? '';
      return {
        ...unit,
        word,
        tone: TONES_OF[unit.condition],
        x: column * ACROSS + 2,
        y: row * DOWN + 6,
      };
    }),
  );
  protected readonly lines = computed(() => {
    const units = new Map(this.units().map((unit) => [unit.id, unit]));
    return [...units.values()].flatMap((unit) =>
      unit.needs.flatMap((need) => {
        const from = units.get(need);
        if (!from) return [];
        const waiting = unit.condition === 'off' || unit.condition === 'standby';
        const same = from.x === unit.x;
        const [x1, y1] = same
          ? [from.x + WIDTH / 2, from.y + HEIGHT]
          : [from.x + WIDTH, from.y + HEIGHT / 2];
        const [x2, y2] = same ? [unit.x + WIDTH / 2, unit.y] : [unit.x, unit.y + HEIGHT / 2];
        const middle = (x1 + x2) / 2;
        const p = (x: number, y: number) => `${String(x)} ${String(y)}`;
        const path = same
          ? y2 > y1
            ? `M${p(x1, y1)}L${p(x2, y2)}`
            : `M${p(x1, from.y)}L${p(x2, unit.y + HEIGHT)}`
          : `M${p(x1, y1)}C${p(middle, y1)} ${p(middle, y2)} ${p(x2, y2)}`;
        return [{ id: `${need} ${unit.id}`, tone: unit.tone, waiting, path }];
      }),
    );
  });
  protected readonly working = computed(() => {
    const units = this.units();
    const count = units.filter((u) => u.condition === 'working').length;
    return `${String(count)} of ${String(units.length)} units work`;
  });

  protected readonly since = computed(() => {
    const at = this.state()?.safeSince;
    return at == null ? 'Not in safe mode' : `Safe mode since ${clockTime(at)}`;
  });
  protected readonly fault = computed((): ChartData => {
    const fault = this.state()?.fault ?? [];
    return {
      x: [-60, 240],
      y: [0, 45],
      xTicks: [-60, 0, 60, 120, 180, 240].map((at) => ({ at, text: `${String(at)} s` })),
      yTicks: [0, 15, 30, 45],
      limits: [{ at: 5, text: 'Protection above 5° for 60 s', tone: 'bad' }],
      series: [
        { name: 'Pointing error, °', tone: 'info', points: fault.map((f) => [f.time, f.error]) },
        { name: 'Sun sensor 2, mA', tone: 'warn', points: fault.map((f) => [f.time, f.current]) },
      ],
    };
  });
  protected readonly eventColumns = [{ name: 'Time' }, { name: 'Kind' }, { name: 'What' }];
  protected readonly eventRows = computed<readonly Row[]>(() =>
    (this.state()?.events ?? []).map((event, i) => ({
      id: String(i),
      cells: [
        clockTime(event.time),
        event.kind === 'alarm' ? { text: 'ALM', tone: 'bad' } : { text: 'EVT', tone: 'warn' },
        event.text,
      ],
    })),
  );
  protected readonly eventNote = computed(() =>
    this.eventRows().length ? 'Read from memory' : '',
  );

  protected readonly sunTone = computed<Tone>(() =>
    this.data.value('attitude.sun') < 1 ? 'good' : 'warn',
  );
  protected readonly sunChart = computed((): ChartData => {
    const now = this.data.time();
    const points = this.data.history('attitude.sun', 20);
    const most = Math.max(10, ...points.map(([, y]) => y));
    const top = Math.ceil(most / 10) * 10;
    return {
      x: [now - 20 * 60_000, now],
      y: [0, top],
      xTicks: [20, 15, 10, 5, 0].map((m) => ({
        at: now - m * 60_000,
        text: m ? `−${String(m)} min` : 'now',
      })),
      yTicks: [0, top / 2, top],
      limits: [{ at: 1, text: 'Wheels from 1°', tone: 'good' }],
      series: [{ name: 'Angle', tone: 'power', points, filled: true }],
    };
  });

  protected readonly settingColumns = [
    { name: 'Setting' },
    { name: 'Should be', numeric: true },
    { name: 'Is', numeric: true },
    { name: '' },
  ];
  protected readonly settingRows = computed<readonly Row[]>(() =>
    (this.state()?.settings ?? []).map(({ name, wanted, actual }) => {
      const same = wanted === actual;
      return {
        id: name,
        cells: [
          name,
          wanted,
          { text: actual, tone: same ? ('plain' as const) : ('bad' as const) },
          same
            ? { text: 'Same', tone: 'good' as const }
            : { text: 'Differs', tone: 'warn' as const },
        ],
      };
    }),
  );
  protected readonly differ = computed(() => {
    const settings = this.state()?.settings ?? [];
    const count = settings.filter((s) => s.wanted !== s.actual).length;
    return `${String(count)} of ${String(settings.length)} differ`;
  });

  protected readonly computer = computed((): readonly Reading[] => {
    const state = this.state();
    return [
      this.data.reading('computer.load', 'Load'),
      {
        name: 'Memory used',
        value: `${(state?.memoryUsed ?? 0).toFixed(0)} %`,
        at: (state?.memoryUsed ?? 0) / 100,
      },
      { name: 'Bit errors fixed', value: String(state?.errorsFixed ?? 0) },
      this.data.reading('computer.safe'),
      this.data.reading('attitude.error'),
      this.data.reading('power.voltage'),
    ];
  });
  protected readonly restarts = computed(() => {
    const paths = { good: '', bad: '' };
    (this.state()?.restarts ?? []).forEach((count, i) => {
      const [x, y] = [(i % 15) * 10, Math.floor(i / 15) * 12];
      paths[count ? 'bad' : 'good'] += `M${String(x)} ${String(y)}h8v10h-8z`;
    });
    return [
      { tone: 'good', path: paths.good },
      { tone: 'bad', path: paths.bad },
    ] as const;
  });
  protected readonly restartNote = computed(() => {
    const all = this.state()?.restarts ?? [];
    return `${String(all.reduce((a, b) => a + b, 0))}, today ${String(all.at(-1) ?? 0)}`;
  });

  protected readonly battery = computed(() =>
    forecastChart(this.data, this.power()?.forecast ?? [], [
      { at: 35, text: 'Safe mode below 35 %', tone: 'bad' },
    ]),
  );
  protected readonly lowest = computed(() => `Lowest ahead ${this.data.text('power.forecast')}`);

  protected readonly gates = computed((): readonly Reading[] => {
    const { data } = this;
    const gate = (name: string, met: boolean, value: string): Reading => ({
      name: `${met ? '✓' : '○'} ${name}`,
      value,
      tone: met ? 'good' : 'warn',
    });
    const excluded = this.state()?.settings.find((s) => s.name === 'attitude.sensor.sun');
    return [
      gate('Broken sensor left out', excluded?.actual === '1', excluded?.actual ?? '–'),
      gate('Sun closer than 1°', data.value('attitude.sun') < 1, data.text('attitude.sun')),
      gate('Charge above 60 %', data.value('power.charge') > 60, data.text('power.charge')),
      gate('In contact', data.station() !== null, data.station()?.name ?? 'No'),
      gate(
        'Event memory read',
        this.eventRows().length > 0,
        this.eventRows().length ? 'Yes' : 'No',
      ),
    ];
  });
  protected readonly gateNote = computed(() => {
    const open = this.gates().filter((g) => g.tone === 'warn').length;
    return open ? `${String(open)} to go` : 'All met';
  });
}
