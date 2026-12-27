import { Component, computed, input } from '@angular/core';
import { Satellite, SensorState } from '@mc/model';
import { DataTable, Row } from './kit/data-table';
import { GRID } from './kit/grid';
import { ChartData, LineChart, timeTicks } from './kit/line-chart';
import { LogPanel } from './kit/log-panel';
import { fixed, missionData, scatter } from './kit/mission-data';
import { Panel } from './kit/panel';
import { Readings } from './kit/readings';
import { DRAWING, Tone } from './kit/tones';

const WARNING = 4000;
const LIMIT = 6000;
const LARGEST = 12;
const STARS = 90;
const GUIDE_STARS = 14;
const SPEEDS = [
  { id: 'attitude.wheel', tone: 'warn' },
  { id: 'attitude.wheel2', tone: 'radio' },
  { id: 'attitude.wheel3', tone: 'good' },
  { id: 'attitude.wheel4', tone: 'operator' },
] as const;
const SENSOR_WORDS: Readonly<
  Record<SensorState['state'], { readonly text: string; readonly tone: Tone }>
> = {
  used: { text: 'Used', tone: 'good' },
  spare: { text: 'Spare', tone: 'muted' },
  blinded: { text: 'Sun in view', tone: 'warn' },
  excluded: { text: 'Left out', tone: 'warn' },
  off: { text: 'Off', tone: 'muted' },
};

/** The arc of a circle around (50, 48), between two angles in degrees from the top. */
function arc(radius: number, from: number, to: number): string {
  const at = (angle: number) => {
    const a = (angle * Math.PI) / 180;
    return `${(50 + radius * Math.sin(a)).toFixed(1)} ${(48 - radius * Math.cos(a)).toFixed(1)}`;
  };
  const large = to - from > 180 ? '1' : '0';
  return `M${at(from)}A${String(radius)} ${String(radius)} 0 ${large} 1 ${at(to)}`;
}

/** Wheel desaturation: the attitude, and the wheels that hold it. */
@Component({
  selector: 'mc-attitude-screen',
  imports: [DataTable, LineChart, LogPanel, Panel, Readings],
  template: `
    <div class="screen">
      <mc-panel class="s4 tall" heading="Attitude" note="Payload to the Earth">
        <svg viewBox="0 0 320 236" role="img" [attr.aria-label]="attitudeLabel()">
          <defs>
            <clipPath id="mc-attitude-ball"><circle cx="160" cy="118" r="104" /></clipPath>
          </defs>
          <g clip-path="url(#mc-attitude-ball)">
            <g [attr.transform]="ball()">
              <rect class="sky" x="-100" y="-300" width="520" height="418" />
              <rect class="soft info" x="-100" y="118" width="520" height="300" />
              <path class="line info" d="M-100 118H420" />
              @for (step of ladder; track step.y) {
                <path class="frame" [attr.d]="step.path" />
                <text class="quiet" [attr.x]="196" [attr.y]="step.y + 4">{{ step.text }}</text>
              }
            </g>
          </g>
          <circle class="frame" cx="160" cy="118" r="104" />
          <path class="line info thick" d="M96 118h38M186 118h38M160 92v-18" />
          <circle class="line info thick" cx="160" cy="118" r="17" />
          <circle class="fill heat" [attr.cx]="target().x" [attr.cy]="target().y" r="4" />
        </svg>
        <mc-data-table label="Attitude by axis" [columns]="axisColumns" [rows]="axes()" />
      </mc-panel>
      <mc-panel class="s3" heading="Star tracker A" [note]="starNote()">
        <svg viewBox="0 0 300 150" role="img" [attr.aria-label]="starNote()">
          <rect class="night" width="300" height="150" rx="5" />
          <path class="stars" [attr.d]="stars().all" />
          <path class="line good" [attr.d]="stars().guides" />
        </svg>
      </mc-panel>
      <mc-panel class="s5" heading="Reaction wheels" note="Warning 4,000 rpm, limit 6,000 rpm">
        <div class="wheels">
          @for (wheel of wheels(); track wheel.name) {
            <div>
              <svg
                viewBox="0 0 100 82"
                role="img"
                [attr.aria-label]="wheel.name + ': ' + wheel.speed + ' rpm'"
              >
                <path class="gauge" [attr.d]="track" />
                <path class="gauge value" [class]="wheel.tone" [attr.d]="wheel.arc" />
                <path class="line bad" [attr.d]="red" />
                <text class="strong mid" x="50" y="50">{{ wheel.speed }}</text>
                <text class="quiet mid" x="50" y="63">rpm</text>
              </svg>
              <strong>{{ wheel.name }}</strong>
              <span>{{ wheel.current }}</span>
              <span>{{ wheel.torque }}</span>
              <span>{{ wheel.temperature }}</span>
            </div>
          }
        </div>
      </mc-panel>
      <mc-panel class="s3" heading="Momentum in the wheels" [note]="data.text('attitude.momentum')">
        <svg
          viewBox="0 0 220 170"
          role="img"
          [attr.aria-label]="data.text('attitude.momentum') + ' of 12 Nms'"
        >
          <circle class="frame" cx="110" cy="85" r="75" />
          <circle class="line warn dash" cx="110" cy="85" r="60" />
          <path class="grid" d="M25 85H195M110 5V165" />
          <path class="line operator" [attr.d]="momentum().path" />
          <circle class="fill operator" [attr.cx]="momentum().x" [attr.cy]="momentum().y" r="5" />
          <text class="quiet" x="114" y="14">Limit 12 Nms</text>
        </svg>
      </mc-panel>
      <mc-panel class="s5" heading="Wheel speeds, rpm" note="Last three hours">
        <mc-line-chart [chart]="speeds()" label="Speed of the four wheels over three hours" />
      </mc-panel>
      <mc-panel class="s4" heading="Magnetic coils" [note]="coilNote()">
        <div class="coils">
          @for (coil of coils(); track coil.name) {
            <span>{{ coil.name }}</span>
            <span class="coil" aria-hidden="true"
              ><span
                [style.inset-inline-start.%]="coil.from"
                [style.inline-size.%]="coil.width"
              ></span
            ></span>
            <strong>{{ coil.moment }}</strong>
            <span class="field">{{ coil.field }}</span>
          }
        </div>
        <p class="note">Magnetic moment of each coil, and the field of the Earth along it.</p>
      </mc-panel>
      <mc-panel class="s3" heading="Sensors" note="How much each one counts">
        <mc-data-table label="Attitude sensors" [columns]="sensorColumns" [rows]="sensors()" />
      </mc-panel>
      <mc-panel class="s2" heading="Pointing error" [note]="data.text('attitude.error')">
        <mc-line-chart [chart]="errors()" label="Pointing error over the last ten minutes" />
      </mc-panel>
      <mc-panel class="s3" heading="What turns the satellite" note="µNm">
        <mc-data-table label="Torques from outside" [columns]="torqueColumns" [rows]="torques()" />
      </mc-panel>
      <mc-panel class="s7" heading="Slowing plan" [note]="planNote()">
        <mc-data-table label="Slowing plan" [columns]="planColumns" [rows]="plan()" />
        <mc-readings [readings]="figures()" />
      </mc-panel>
      <mc-log-panel [satellite]="satellite()" class="s5" />
    </div>
  `,
  styles: `
    ${GRID}
    ${DRAWING}
    :host {
      container-type: inline-size;
    }
    .sky {
      fill: var(--mp-color-background);
    }
    .night {
      fill: var(--mp-color-map-ocean, var(--mp-color-background));
    }
    .thick {
      stroke-width: 2.6;
    }
    .stars {
      fill: none;
      stroke: var(--mp-color-text);
      stroke-width: 1.8;
      stroke-linecap: round;
    }
    .gauge {
      fill: none;
      stroke: var(--mp-color-border);
      stroke-width: 7;
    }
    .gauge.value {
      stroke: var(--tone);
    }
    .wheels {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .wheels strong,
    .wheels span {
      display: block;
    }
    .wheels span {
      color: var(--mp-color-text-muted);
    }
    .coils {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 10px var(--mp-space-4);
      padding-block: var(--mp-space-3);
      font-variant-numeric: tabular-nums;
    }
    .coils > :nth-child(4n - 1),
    .field {
      text-align: end;
    }
    .field {
      color: var(--mp-color-text-muted);
    }
    .coil {
      position: relative;
      block-size: 9px;
      background: var(--mp-color-border);
      border-radius: 4px;
    }
    .coil > span {
      position: absolute;
      inset-block: 0;
      background: var(--mp-color-accent);
      border-radius: 4px;
    }
  `,
})
export class AttitudeScreen {
  readonly satellite = input.required<Satellite>();
  protected readonly data = missionData(this.satellite);
  private readonly state = computed(
    () => this.data.systems()?.attitude(this.satellite().id) ?? null,
  );

  protected readonly ladder = [-40, -20, 20, 40].map((angle) => {
    const y = 118 - angle * 1.8;
    return { y, text: `${String(angle)}°`, path: `M130 ${String(y)}h60` };
  });
  /** Roll turns the horizon and pitch lifts it. */
  protected readonly ball = computed(() => {
    const [roll, pitch] = this.state()?.axes ?? [];
    const [turn, lift] = [-(roll?.angle ?? 0), (pitch?.angle ?? 0) * 1.8];
    return `rotate(${turn.toFixed(2)} 160 118) translate(0 ${lift.toFixed(2)})`;
  });
  protected readonly target = computed(() => {
    const [roll, pitch] = this.state()?.axes ?? [];
    const off = (axis: typeof roll) => (axis ? axis.angle - axis.target : 0);
    // Seconds of arc would not be seen: a hundredth of a degree is three units here.
    const reach = (angle: number) => Math.max(-90, Math.min(90, angle * 300));
    return { x: 160 + reach(off(roll)), y: 118 + reach(off(pitch)) };
  });
  protected readonly attitudeLabel = computed(
    () => `Attitude, ${this.data.text('attitude.error')} from where it should be`,
  );
  protected readonly axisColumns = [
    { name: 'Axis' },
    { name: 'Angle', numeric: true },
    { name: 'Target', numeric: true },
    { name: 'Rate, °/s', numeric: true },
    { name: 'Error', numeric: true },
  ];
  protected readonly axes = computed<readonly Row[]>(() =>
    (this.state()?.axes ?? []).map(({ name, angle, target, rate }) => ({
      id: name,
      cells: [
        name,
        `${angle.toFixed(3)}°`,
        `${target.toFixed(3)}°`,
        fixed(rate, 4),
        `${(angle - target).toFixed(3)}°`,
      ],
    })),
  );

  private readonly tracking = computed(
    () => this.state()?.sensors.find((s) => s.name === 'Star tracker A')?.state === 'used',
  );
  protected readonly starNote = computed(() =>
    this.tracking() ? `${String(GUIDE_STARS)} stars matched` : 'Off',
  );
  /** The sky goes by as the satellite turns once a revolution. */
  protected readonly stars = computed(() => {
    if (!this.tracking()) return { all: '', guides: '' };
    const drift = (this.data.time() / 1000) * 0.6;
    let [all, guides] = ['', ''];
    for (let i = 0; i < STARS; i++) {
      const x = 5 + ((((scatter(3, i) * 290 - drift) % 290) + 290) % 290);
      const y = 5 + scatter(4, i) * 140;
      all += `M${x.toFixed(1)} ${y.toFixed(1)}h${i < GUIDE_STARS ? '1.2' : '0'}`;
      if (i >= GUIDE_STARS) continue;
      const [l, r, t, b] = [x - 7, x + 7, y - 7, y + 7].map((v) => v.toFixed(1));
      guides += `M${l ?? ''} ${(y - 3).toFixed(1)}V${t ?? ''}h4M${r ?? ''} ${(y + 3).toFixed(1)}V${b ?? ''}h-4`;
    }
    return { all, guides };
  });

  protected readonly track = arc(38, -130, 130);
  protected readonly red = arc(45, -130 + (260 * 5000) / LIMIT, 130);
  protected readonly wheels = computed(() =>
    (this.state()?.wheels ?? []).map((wheel, i) => {
      const part = Math.min(1, Math.abs(wheel.speed) / LIMIT);
      return {
        name: `Wheel ${String(i + 1)}`,
        speed: Math.round(wheel.speed).toLocaleString('en'),
        tone: Math.abs(wheel.speed) > WARNING ? 'warn' : 'good',
        arc: arc(38, -130, -130 + 260 * Math.max(0.005, part)),
        current: `${wheel.current.toFixed(2)} A`,
        torque: `${wheel.torque.toFixed(1)} mNm`,
        temperature: `${wheel.temperature.toFixed(1)} °C`,
      };
    }),
  );

  /** The momentum over the last hour: its size, in the direction of the pair of wheels that leads. */
  protected readonly momentum = computed(() => {
    const [first, second, third, fourth] = SPEEDS.map(({ id }) => this.data.history(id, 60));
    const last = first?.length ?? 0;
    const scale = (0.00111 * 75) / LARGEST;
    const place = (i: number) => {
      const speed = (points: typeof first) => points?.[i]?.[1] ?? 0;
      const [x, y] = [speed(first) - speed(second), speed(third) + speed(fourth)];
      const size = Math.hypot(speed(first), speed(second), speed(third), speed(fourth));
      const length = Math.hypot(x, y) || 1;
      return { x: 110 + (x / length) * size * scale, y: 85 - (y / length) * size * scale };
    };
    let path = '';
    for (let i = 0; i < last; i += 4) {
      const { x, y } = place(i);
      path += `${path ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return { path, ...place(Math.max(0, last - 1)) };
  });

  protected readonly speeds = computed((): ChartData => {
    const now = this.data.time();
    const span = [now - 180 * 60_000, now] as const;
    return {
      x: span,
      y: [-6000, 6000],
      xTicks: timeTicks(span, 30 * 60_000),
      yTicks: [-6000, -3000, 0, 3000, 6000],
      limits: [{ at: WARNING, text: 'Warning', tone: 'warn' }],
      series: SPEEDS.map(({ id, tone }, i) => ({
        name: `Wheel ${String(i + 1)}`,
        tone,
        points: this.data.history(id, 180),
      })),
    };
  });

  protected readonly coilNote = computed(() => {
    const state = this.state();
    return state?.slowing ? 'Slowing the wheels' : state?.coilsOn ? 'On' : 'Off';
  });
  protected readonly coils = computed(() => {
    const { coils = [], field = [] } = this.state() ?? {};
    return ['X', 'Y', 'Z'].map((axis, i) => {
      const moment = coils[i] ?? 0;
      const width = Math.abs(moment) / 2;
      return {
        name: `Coil ${axis}`,
        moment: `${moment.toFixed(0)} A·m²`,
        field: `${(field[i] ?? 0).toFixed(1)} µT`,
        width,
        from: moment < 0 ? 50 - width : 50,
      };
    });
  });

  protected readonly sensorColumns = [
    { name: 'Sensor' },
    { name: 'State' },
    { name: 'Age', numeric: true },
    { name: 'Weight', numeric: true },
  ];
  protected readonly sensors = computed<readonly Row[]>(() =>
    (this.state()?.sensors ?? []).map(({ name, state, age, weight }) => ({
      id: name,
      cells: [name, SENSOR_WORDS[state], `${age.toFixed(1)} s`, weight.toFixed(2)],
    })),
  );

  protected readonly errors = computed((): ChartData => {
    const now = this.data.time();
    return {
      x: [now - 10 * 60_000, now],
      y: [0, 0.08],
      xTicks: [
        { at: now - 10 * 60_000, text: '−10 min' },
        { at: now, text: 'now' },
      ],
      yTicks: [0, 0.04, 0.08],
      limits: [{ at: 0.05, text: 'Warning', tone: 'warn' }],
      series: [{ name: 'Error', tone: 'data', points: this.data.history('attitude.error', 10) }],
    };
  });

  protected readonly torqueColumns = [
    { name: 'Cause' },
    { name: 'Share' },
    { name: 'Torque', numeric: true },
  ];
  protected readonly torques = computed<readonly Row[]>(() => {
    const torques = this.state()?.torques ?? [];
    const most = Math.max(1, ...torques.map((t) => t.value));
    return torques.map(({ name, value }) => ({
      id: name,
      cells: [
        name,
        { part: value / most, tone: 'info' as const, text: `${value.toFixed(1)} µNm` },
        value.toFixed(1),
      ],
    }));
  });

  protected readonly planColumns = [
    { name: 'Wheel' },
    { name: 'Start', numeric: true },
    { name: 'Now', numeric: true },
    { name: 'Target', numeric: true },
    { name: 'To go', numeric: true },
    { name: 'Progress' },
  ];
  protected readonly plan = computed<readonly Row[]>(() =>
    (this.state()?.wheels ?? []).map(({ speed, target, started }, i) => {
      const number = (value: number) => Math.round(value).toLocaleString('en');
      const name = `Wheel ${String(i + 1)}`;
      if (target === null) return { id: name, cells: [name, '–', number(speed), '–', '–', '–'] };
      const part = started === target ? 1 : (started - speed) / (started - target);
      return {
        id: name,
        cells: [
          name,
          number(started),
          { text: number(speed), tone: Math.abs(speed) > WARNING ? 'warn' : 'plain' },
          number(target),
          number(Math.abs(speed - target)),
          {
            part,
            tone: part >= 0.995 ? 'good' : 'info',
            text: `${(Math.min(1, part) * 100).toFixed(0)} %`,
          },
        ],
      };
    }),
  );
  protected readonly planNote = computed(() => {
    const state = this.state();
    if (state?.slowing) return 'All wheels arrive together';
    return state?.wheels.some((w) => w.target !== null) ? 'Finished' : 'Not started';
  });
  protected readonly figures = computed(() => [
    this.data.reading('attitude.wheel', 'Wheel 1, limits'),
    this.data.reading('attitude.vibration'),
  ]);
}
