import { Component, computed, input } from '@angular/core';
import { Satellite } from '@mc/model';
import { DataTable, Row } from './kit/data-table';
import { forecastChart } from './kit/forecast';
import { GRID } from './kit/grid';
import { LineChart } from './kit/line-chart';
import { LogPanel } from './kit/log-panel';
import { clockTime, missionData } from './kit/mission-data';
import { Panel } from './kit/panel';
import { Reading, Readings } from './kit/readings';
import { DRAWING, Tone } from './kit/tones';

const FLOW_TOP = 26;
const FLOW_HEIGHT = 74;
const ROW = 20;
const LOAD_TONES: Readonly<Record<string, Tone>> = {
  Battery: 'good',
  Computer: 'operator',
  Radio: 'radio',
  Attitude: 'data',
  Payload: 'info',
  'Battery heater': 'heat',
  'Other heaters': 'heat',
};
const GAP = 5;

/** Eclipse preparation: whether the battery will last through the shadow. */
@Component({
  selector: 'mc-power-screen',
  imports: [DataTable, LineChart, LogPanel, Panel, Readings],
  template: `
    <div class="screen">
      <mc-panel
        class="s8"
        heading="Battery charge, this orbit and the next"
        [note]="lowest()"
        [tone]="lowestTone()"
      >
        <mc-line-chart
          class="large"
          [chart]="forecast()"
          label="Battery charge, measured and expected"
        />
      </mc-panel>
      <mc-panel class="s4" heading="Where the power goes" [note]="flowNote()">
        <svg viewBox="0 0 420 210" role="img" [attr.aria-label]="flowNote()">
          <text class="strong" x="2" y="14">{{ flow().source }}</text>
          @if (flow().array > 0) {
            <rect
              class="soft power"
              x="14"
              [attr.y]="flow().top"
              width="130"
              [attr.height]="flow().array"
            />
          }
          @if (flow().battery > 0) {
            <rect
              class="soft good"
              x="14"
              [attr.y]="flow().top + flow().array"
              width="130"
              [attr.height]="flow().battery"
            />
          }
          <rect
            class="fill muted"
            x="144"
            [attr.y]="flow().top"
            width="8"
            [attr.height]="flow().height"
          />
          @for (load of flow().loads; track load.name) {
            <path class="soft" [class]="load.tone" [attr.d]="load.path" />
            <text [class.quiet]="load.power < 1" x="282" [attr.y]="load.y + 4">
              {{ load.name }}
            </text>
            <text class="strong end" x="418" [attr.y]="load.y + 4">
              {{ load.power.toFixed(0) }} W
            </text>
          }
        </svg>
      </mc-panel>
      <mc-panel class="s4" heading="Battery cells, 3 strings of 8" [note]="cellNote()">
        <table aria-label="Voltage and temperature of each cell">
          <tbody>
            @for (string of cells(); track string.name) {
              <tr>
                <th scope="row">{{ string.name }}</th>
                @for (cell of string.cells; track $index) {
                  <td [class.weak]="cell.weak">
                    <strong>{{ cell.voltage }}</strong
                    ><span>{{ cell.temperature }}</span>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
        <p class="note">Volts and °C. {{ weakest() }}</p>
      </mc-panel>
      <mc-panel class="s4" heading="Solar array" [note]="arrayNote()">
        <svg viewBox="0 0 400 100" role="img" [attr.aria-label]="arrayNote()">
          @for (string of array(); track $index) {
            <rect
              class="fill"
              [class]="string.tone"
              [attr.x]="string.x"
              [attr.y]="string.y"
              width="19"
              height="28"
              rx="2"
              [attr.fill-opacity]="string.opacity"
            />
          }
        </svg>
        <mc-readings [readings]="arrayReadings()" />
      </mc-panel>
      <mc-panel class="s4" heading="Temperatures, now and after the shadow" note="°C">
        <mc-data-table label="Temperatures" [columns]="zoneColumns" [rows]="zones()" />
      </mc-panel>
      <mc-panel class="s4" heading="What is switched off, and in which order" [note]="shedNote()">
        <mc-data-table label="Load shedding" [columns]="shedColumns" [rows]="shedding()" />
      </mc-panel>
      <mc-panel class="s4" heading="Lowest charge in the last shadows" note="Warning below 65 %">
        <svg
          viewBox="0 0 400 150"
          role="img"
          aria-label="Lowest charge in the last shadows and the next"
        >
          <path class="line warn dash" d="M10 53.5H390" />
          @for (bar of history(); track bar.name) {
            <rect
              class="fill"
              [class]="bar.tone"
              [attr.x]="bar.x"
              [attr.y]="130 - bar.height"
              width="26"
              [attr.height]="bar.height"
              rx="3"
            />
            <text class="strong mid halo" [attr.x]="bar.x + 13" [attr.y]="124 - bar.height">
              {{ bar.text }}
            </text>
            <text class="quiet mid" [attr.x]="bar.x + 13" y="145">{{ bar.name }}</text>
          }
        </svg>
      </mc-panel>
      <mc-panel class="s4" heading="Power and heat">
        <mc-readings [readings]="readings()" />
      </mc-panel>
      <mc-log-panel [satellite]="satellite()" class="s8" />
      <mc-panel class="s4" heading="Watched on board, without contact">
        <mc-data-table label="Automatic reactions" [columns]="rules.columns" [rows]="rules.rows" />
      </mc-panel>
    </div>
  `,
  styles: `
    ${GRID}
    ${DRAWING}
    :host {
      container-type: inline-size;
    }
    .large {
      block-size: 210px;
    }
    table {
      inline-size: 100%;
      border-spacing: 3px;
      font-variant-numeric: tabular-nums;
    }
    th {
      color: var(--mp-color-text-muted);
      font-weight: 400;
      text-align: start;
    }
    td {
      padding: 3px 0;
      line-height: 1.25;
      text-align: center;
      background: color-mix(
        in srgb,
        var(--mp-color-flow-done, var(--mp-color-accent)) 20%,
        transparent
      );
      border-radius: 4px;
    }
    td.weak {
      background: color-mix(
        in srgb,
        var(--mp-color-flow-power, var(--mp-color-warning)) 32%,
        transparent
      );
    }
    td strong,
    td span {
      display: block;
      font-size: var(--mp-font-size-small);
    }
  `,
})
export class PowerScreen {
  readonly satellite = input.required<Satellite>();
  protected readonly data = missionData(this.satellite);
  private readonly power = computed(() => this.data.systems()?.power(this.satellite().id) ?? null);

  protected readonly forecast = computed(() =>
    forecastChart(
      this.data,
      this.power()?.forecast ?? [],
      [
        { at: 55, text: 'Alarm 55 %', tone: 'bad' },
        { at: 65, text: 'Warning 65 %', tone: 'warn' },
      ],
      true,
    ),
  );
  protected readonly lowest = computed(() => {
    const without = Math.min(...(this.power()?.forecast ?? []).map((f) => f.without));
    const other = Number.isFinite(without) ? `, ${without.toFixed(0)} % without` : '';
    return `Lowest ahead ${this.data.text('power.forecast')}${other}`;
  });
  protected readonly lowestTone = computed<Tone>(() => {
    const lowest = this.data.value('power.forecast');
    return lowest > 65 ? 'good' : lowest > 55 ? 'warn' : 'bad';
  });

  protected readonly flow = computed(() => {
    const array = this.data.value('power.array') || 0;
    const loads = (this.power()?.loads ?? []).map((l) => ({ name: l.name, power: l.power }));
    const used = loads.reduce((sum, l) => sum + l.power, 0);
    const spare = Math.max(0, array - used);
    const charging = Math.max(
      0,
      Math.min(spare, this.data.value('power.current') * this.data.value('power.voltage')),
    );
    const ends = [{ name: 'Battery', power: charging }, ...loads];
    const all = Math.max(1, used + charging);
    const scale = FLOW_HEIGHT / all;
    let from = FLOW_TOP;
    let below = 0;
    return {
      source: array > 1 ? `Array ${array.toFixed(0)} W` : 'From the battery',
      top: FLOW_TOP,
      height: all * scale,
      array: Math.min(all, array) * scale,
      battery: Math.max(0, all - array) * scale,
      loads: ends.map(({ name, power }) => {
        const [half, start] = [Math.max(0.4, (power * scale) / 2), from];
        const room = Math.max(ROW, half * 2 + GAP);
        const y = below + room / 2;
        below += room;
        from += power * scale;
        const middle = start + half;
        const path =
          `M152 ${start.toFixed(1)}C215 ${start.toFixed(1)} 215 ${(y - half).toFixed(1)} 276 ${(y - half).toFixed(1)}` +
          `V${(y + half).toFixed(1)}C215 ${(y + half).toFixed(1)} 215 ${(middle + half).toFixed(1)} 152 ${(middle + half).toFixed(1)}Z`;
        return { name, power, y, path, tone: LOAD_TONES[name] ?? 'muted' };
      }),
    };
  });
  protected readonly flowNote = computed(
    () => `${this.data.text('power.array')} in, ${this.data.text('power.load')} used`,
  );

  protected readonly cells = computed(() => {
    const cells = this.power()?.cells ?? [];
    const lowest = Math.min(...cells.flat().map((c) => c.voltage));
    return cells.map((string, i) => ({
      name: 'ABC'.charAt(i),
      cells: string.map(({ voltage, temperature }) => ({
        voltage: voltage.toFixed(3),
        temperature: `${temperature.toFixed(1)}°`,
        weak: voltage === lowest,
      })),
    }));
  });
  protected readonly cellNote = computed(() => {
    const all = (this.power()?.cells ?? []).flat().map((c) => c.voltage);
    return `Difference ${((Math.max(...all) - Math.min(...all)) * 1000).toFixed(0)} mV`;
  });
  protected readonly weakest = computed(() => {
    for (const string of this.cells()) {
      const at = string.cells.findIndex((c) => c.weak);
      if (at >= 0) return `Cell ${string.name}${String(at + 1)} is the weakest.`;
    }
    return '';
  });

  protected readonly array = computed(() =>
    (this.power()?.array ?? []).map((part, i) => {
      const [wing, column, row] = [Math.floor(i / 24), i % 8, Math.floor((i % 24) / 8)];
      const share = part / Math.max(0.01, ...(this.power()?.array ?? []));
      return {
        x: wing * 210 + column * 23,
        y: row * 32,
        tone: part > 0.02 && share < 0.75 ? ('bad' as const) : ('info' as const),
        opacity: 0.2 + part * 0.75,
      };
    }),
  );
  protected readonly arrayNote = computed(() => {
    const array = this.array();
    const weak = array.filter((s) => s.tone === 'bad').length;
    return weak
      ? `${String(weak)} of ${String(array.length)} strings weak`
      : 'In the shadow: no power';
  });
  protected readonly arrayReadings = computed(() => [
    this.data.reading('power.array', 'Power'),
    this.data.reading('attitude.sun'),
  ]);

  protected readonly zoneColumns = [
    { name: 'Part' },
    { name: 'Now', numeric: true },
    { name: 'After', numeric: true },
    { name: 'Lowest', numeric: true },
    { name: 'Heater', numeric: true },
  ];
  protected readonly zones = computed<readonly Row[]>(() =>
    (this.power()?.zones ?? []).map((zone) => ({
      id: zone.name,
      active: zone.name === 'Battery' && (this.power()?.preheating ?? false),
      cells: [
        zone.name,
        zone.temperature.toFixed(1),
        {
          text: zone.forecast.toFixed(1),
          tone: zone.forecast < zone.lowest ? ('bad' as const) : ('good' as const),
        },
        String(zone.lowest),
        zone.heater > 0 ? `${zone.heater.toFixed(0)} W` : 'Off',
      ],
    })),
  );

  protected readonly shedColumns = [
    { name: 'Level', numeric: true },
    { name: 'Loads' },
    { name: 'Saves', numeric: true },
    { name: 'State' },
  ];
  protected readonly shedding = computed<readonly Row[]>(() =>
    (this.power()?.shedding ?? []).map((level) => ({
      id: String(level.level),
      active: level.off,
      cells: [
        String(level.level),
        level.loads,
        `${String(level.saves)} W`,
        level.off
          ? { text: 'Off', tone: 'info' as const }
          : {
              text: Number.isNaN(level.below) ? 'On' : `Below ${String(level.below)} %`,
              tone: 'muted' as const,
            },
      ],
    })),
  );
  protected readonly shedNote = computed(() => {
    const off = (this.power()?.shedding ?? []).filter((l) => l.off).length;
    return `${String(off)} of ${String(this.power()?.shedding.length ?? 0)} off`;
  });

  protected readonly history = computed(() => {
    const past = (this.power()?.history ?? []).map((h) => ({
      name: clockTime(h.time).slice(0, 5),
      lowest: h.lowest,
      next: false,
    }));
    const next = { name: 'Next', lowest: this.data.value('power.forecast'), next: true };
    return [...past, ...(Number.isNaN(next.lowest) ? [] : [next])].map((bar, i, all) => ({
      name: bar.name,
      text: `${bar.lowest.toFixed(0)} %`,
      height: bar.lowest * 1.18,
      x: 14 + (i + 0.5) * (372 / all.length) - 13,
      tone: bar.lowest < 65 ? 'warn' : bar.next ? 'good' : 'muted',
    }));
  });

  protected readonly readings = computed((): readonly Reading[] =>
    [
      'power.charge',
      'power.voltage',
      'power.current',
      'power.load',
      'thermal.battery',
      'thermal.heater',
      'thermal.payload',
    ].map((id) => this.data.reading(id)),
  );

  protected readonly rules = {
    columns: [{ name: 'When' }, { name: 'Then' }],
    rows: [
      { id: 'cold', cells: ['Battery below 6 °C', 'Battery heater on'] },
      { id: 'warm', cells: ['Battery above 12 °C', 'Battery heater off'] },
      { id: 'full', cells: ['Storage above 90 %', 'Recording stops'] },
      { id: 'safe', cells: ['Charge below 35 %', 'Safe mode'] },
      { id: 'back', cells: ['Charge above 50 %', 'Safe mode ends'] },
    ] satisfies Row[],
  };
}
