import { Component, computed, input } from '@angular/core';
import { ManoeuvreState, Satellite } from '@mc/model';
import { driftAfterBurn, orbitOf } from '@mc/orbit';
import { DataTable, Row } from './kit/data-table';
import { GRID } from './kit/grid';
import { ChartData, LineChart, Point } from './kit/line-chart';
import { LogPanel } from './kit/log-panel';
import { clockTime, countdown, missionData } from './kit/mission-data';
import { Panel } from './kit/panel';
import { Reading, Readings } from './kit/readings';
import { DRAWING, Tone } from './kit/tones';

const HOUR = 3600_000;
const BED_READY = 180;
const TURN = 87.1;
/** Kilometres that the plot shows to each side of the object, and units of the drawing for one. */
const REACH = 13;
const UNIT = 20;
const CENTRE = { x: 280, y: 120 };
const OPTION_TONES: Readonly<Record<string, Tone>> = {
  A: 'radio',
  B: 'good',
  C: 'operator',
  D: 'warn',
};
const STAGES = {
  none: 'No burn loaded',
  loaded: 'Loaded',
  armed: 'Armed',
  burning: 'Burning',
  done: 'Burn done',
} as const;

/** A probability as people say it: one in so many. */
export function odds(risk: number): string {
  if (risk < 1e-9) return 'Below 1 in a billion';
  const [n, word] = risk < 1e-6 ? [1 / risk / 1e6, ' million'] : [Math.round(1 / risk), ''];
  return `1 in ${word ? n.toFixed(n < 10 ? 1 : 0) : n.toLocaleString('en', { maximumSignificantDigits: 2 })}${word}`;
}

/** Debris avoidance: what comes close, and the burn that gets out of its way. */
@Component({
  selector: 'mc-manoeuvre-screen',
  imports: [DataTable, LineChart, LogPanel, Panel, Readings],
  template: `
    @if (state(); as s) {
      <div class="screen">
        <mc-panel class="s5 tall" heading="Where it passes the object" [note]="approach()">
          <svg viewBox="0 0 560 250" role="img" [attr.aria-label]="missLabel()">
            @for (line of grid; track line.path) {
              <path class="grid" [attr.d]="line.path" />
              <text class="quiet mid" [attr.x]="line.x" y="246">{{ line.text }}</text>
            }
            <path class="grid" d="M20 120H540" />
            @for (n of [3, 2, 1]; track n) {
              <ellipse
                class="soft bad"
                cx="280"
                cy="120"
                [attr.rx]="n * s.spread.along * 20"
                [attr.ry]="n * s.spread.radial * 20"
              />
            }
            <circle class="fill bad" cx="280" cy="120" r="4" />
            <text class="strong mid" x="280" y="164">{{ s.object }}</text>
            @for (option of places(); track option.id) {
              @if (option.shown) {
                <circle
                  class="body"
                  [class]="option.tone"
                  [attr.cx]="option.x"
                  [attr.cy]="option.y"
                  r="8"
                />
                <text class="strong mid" [attr.x]="option.x" [attr.y]="option.y - 13">
                  {{ option.id }}
                </text>
              }
            }
            <circle class="info body" [attr.cx]="here().x" [attr.cy]="here().y" r="8" />
            <circle class="info fill" [attr.cx]="here().x" [attr.cy]="here().y" r="4" />
            <text class="strong mid" [attr.x]="here().x" [attr.y]="here().y + 22">
              {{ satellite().name }}
            </text>
            <text class="quiet" x="22" y="14">
              Kilometres along the track; up is away from the Earth
            </text>
          </svg>
          <mc-readings [readings]="encounter()" />
        </mc-panel>
        <mc-panel class="s4" heading="What each burn would do" note="Kilometres from the old orbit">
          <mc-line-chart [chart]="drift()" label="Distance from the old orbit until the approach" />
        </mc-panel>
        <mc-panel class="s3" heading="Go or no-go" [note]="goNote()">
          <mc-readings [readings]="positions()" />
        </mc-panel>
        <mc-panel class="s7" heading="Choose a burn" [note]="warning()">
          <mc-data-table label="Burns" [columns]="optionColumns" [rows]="options()" />
        </mc-panel>
        <mc-panel
          class="s5"
          heading="Burn sequence"
          [note]="stage()"
          [tone]="s.stage === 'burning' ? 'heat' : 'muted'"
        >
          <mc-data-table label="Burn sequence" [columns]="sequenceColumns" [rows]="sequence()" />
        </mc-panel>
        <mc-panel
          class="s3"
          heading="Thrusters and tank"
          [note]="
            s.heating ? 'Beds heated' : data.value('propulsion.bed') > 40 ? 'Cooling' : 'Cold'
          "
        >
          <svg viewBox="0 0 300 170" role="img" [attr.aria-label]="tankLabel()">
            <rect class="body info" x="112" y="44" width="76" height="76" rx="8" />
            <path class="body info" d="M16 66h86v32H16zM198 66h86v32h-86z" />
            <path class="grid" d="M37 66v32M59 66v32M80 66v32M219 66v32M241 66v32M262 66v32" />
            <circle class="body heat" cx="150" cy="82" r="24" />
            <text class="strong mid" x="150" y="80">{{ s.fuel.toFixed(1) }}</text>
            <text class="quiet mid" x="150" y="94">kg</text>
            @for (thruster of thrusters(); track thruster.name) {
              <path class="body" [class]="thruster.tone" [attr.d]="thruster.path" />
              @if (thruster.firing) {
                <path class="fill heat" [attr.d]="thruster.flame" />
              }
              <text class="mid" [attr.x]="thruster.x" [attr.y]="thruster.y">
                {{ thruster.text }}
              </text>
            }
          </svg>
        </mc-panel>
        <mc-panel class="s4" heading="The burn stops by itself when" note="Watched on board">
          <mc-data-table label="Limits of the burn" [columns]="stopColumns" [rows]="stops()" />
        </mc-panel>
        <mc-panel
          class="s5"
          heading="Higher after the burn, over one revolution, m"
          [note]="heightNote()"
        >
          <mc-line-chart [chart]="heights()" label="Change of height after the burn" />
        </mc-panel>
        <mc-panel class="s4" heading="Catalyst beds, °C" [note]="data.text('propulsion.bed')">
          <mc-line-chart [chart]="beds()" label="Temperature of the catalyst beds" />
        </mc-panel>
        <mc-panel class="s3" heading="Propulsion">
          <mc-readings [readings]="propulsion()" />
        </mc-panel>
        <mc-log-panel [satellite]="satellite()" class="s8" />
      </div>
    } @else {
      <p>Nothing is known to come close to {{ satellite().name }}.</p>
    }
  `,
  styles: `
    ${GRID}
    ${DRAWING}
    :host {
      container-type: inline-size;
    }
  `,
})
export class ManoeuvreScreen {
  readonly satellite = input.required<Satellite>();
  protected readonly data = missionData(this.satellite);
  protected readonly state = computed(
    () => this.data.systems()?.manoeuvre(this.satellite().id) ?? null,
  );
  private readonly motion = computed(() => (2 * Math.PI) / (orbitOf(this.satellite()).period * 60));

  protected readonly grid = [-12, -8, -4, 0, 4, 8, 12].map((km) => {
    const x = CENTRE.x + km * UNIT;
    return { x, text: String(km), path: `M${String(x)} 20V232` };
  });
  protected readonly approach = computed(() => {
    const at = this.state()?.approach ?? 0;
    const left = at - this.data.time();
    return left > 0 ? `${clockTime(at)}, in ${countdown(left)}` : `Passed at ${clockTime(at)}`;
  });
  protected readonly here = computed(() => onPlot(this.state()));
  protected readonly places = computed(() => {
    const state = this.state();
    if (!state || state.gained > 0) return [];
    return state.options.map((option) => ({
      id: option.id,
      tone: OPTION_TONES[option.id] ?? 'muted',
      shown: Math.abs(option.along) <= REACH,
      ...onPlot(option),
    }));
  });
  protected readonly missLabel = computed(() => {
    const state = this.state();
    return state
      ? `${this.satellite().name} passes ${state.object} at ${distance(state)} kilometres`
      : '';
  });
  protected readonly encounter = computed((): readonly Reading[] => {
    const state = this.state();
    if (!state) return [];
    return [
      {
        name: 'Miss distance',
        value: `${distance(state)} km`,
        tone: Number(distance(state)) < 5 ? 'bad' : 'good',
      },
      {
        name: 'Risk of a collision',
        value: odds(state.risk),
        tone: state.risk > 1e-5 ? 'bad' : 'good',
      },
      {
        name: 'Along the track, and in height',
        value: `${state.along.toFixed(2)} km, ${state.radial.toFixed(2)} km`,
      },
      {
        name: 'Known to within (1 sigma)',
        value: `${state.spread.along.toFixed(1)} km, ${state.spread.radial.toFixed(2)} km`,
      },
    ];
  });

  protected readonly drift = computed((): ChartData => {
    const [state, motion] = [this.state(), this.motion()];
    const hours = Math.max(1, ((state?.approach ?? 0) - this.data.time()) / HOUR);
    const steps = Array.from({ length: 121 }, (_, i) => (i / 120) * hours);
    return {
      x: [0, hours],
      y: [-16, 12],
      xTicks: Array.from({ length: Math.floor(hours) + 1 }, (_, at) => ({
        at,
        text: `${String(at)} h`,
      })),
      yTicks: [-16, -8, 0, 8],
      series: (state?.options ?? []).map(({ id, speed }) => ({
        name: `${id}, ${speed.toFixed(2)} m/s`,
        tone: OPTION_TONES[id] ?? 'muted',
        points: steps.map((h): Point => [h, driftAfterBurn(speed, motion, h * 3600).along]),
      })),
    };
  });

  protected readonly optionColumns = [
    { name: 'Burn' },
    { name: 'Speed, m/s', numeric: true },
    { name: 'Miss, km', numeric: true },
    { name: 'Fuel, kg', numeric: true },
    { name: 'Risk', numeric: true },
    { name: 'Next object, km', numeric: true },
    { name: '' },
  ];
  protected readonly options = computed<readonly Row[]>(() => {
    const state = this.state();
    if (!state) return [];
    return state.options.map((option) => ({
      id: option.id,
      active: option.id === state.chosen?.id,
      cells: [
        option.id,
        option.speed.toFixed(3),
        distance(option),
        option.fuel.toFixed(3),
        {
          text: odds(option.risk),
          tone: option.risk > 1e-6 ? ('bad' as const) : ('good' as const),
        },
        {
          text: String(option.next),
          tone: option.next < 10 ? ('bad' as const) : ('plain' as const),
        },
        option.recommended ? { text: 'Recommended', tone: 'good' as const } : '',
      ],
    }));
  });

  protected readonly warning = computed(() => {
    const close = this.state()?.options.find((o) => o.next < 10);
    return close ? `${close.id} would meet another object at ${String(close.next)} km` : '';
  });

  protected readonly positions = computed((): readonly Reading[] => {
    const { data } = this;
    const state = this.state();
    const go = (name: string, met: boolean, wait = 'Wait'): Reading => ({
      name,
      value: met ? '✓ Go' : `○ ${wait}`,
      tone: met ? 'good' : 'warn',
    });
    return [
      go('Flight dynamics: a burn is loaded', state?.chosen != null),
      go('Attitude: turned for the burn', state?.turned ?? false),
      go('Propulsion: beds above 180 °C', data.value('propulsion.bed') > BED_READY),
      go('Power: charge above 70 %', data.value('power.charge') > 70),
      go('Payload: not recording', data.value('payload.recording') === 0),
      go('Ground station in contact', data.station() !== null, 'No contact'),
    ];
  });
  protected readonly goNote = computed(() => {
    const all = this.positions();
    return `${String(all.filter((p) => p.tone === 'good').length)} of ${String(all.length)} are go`;
  });

  protected readonly stage = computed(() => {
    const state = this.state();
    if (!state) return '';
    const left = (state.ignition ?? 0) - this.data.time();
    return state.stage === 'armed' ? `Ignition in ${countdown(left)}` : STAGES[state.stage];
  });
  protected readonly sequenceColumns = [
    { name: 'Part' },
    { name: 'Progress' },
    { name: 'Now', numeric: true },
  ];
  protected readonly sequence = computed<readonly Row[]>(() => {
    const state = this.state();
    if (!state) return [];
    const row = (id: string, part: number, text: string, active = false): Row => ({
      id,
      active,
      cells: [id, { part, tone: part >= 0.999 ? 'good' : 'info', text: `${id}: ${text}` }, text],
    });
    const { stage } = state;
    const bed = this.data.value('propulsion.bed');
    const angle = this.data.value('attitude.burn');
    const wanted = Math.abs(state.chosen?.speed ?? 0);
    const waited = state.ignition === null ? 0 : 1 - (state.ignition - this.data.time()) / 60_000;
    const done = stage === 'done' || stage === 'burning';
    return [
      row(
        'Heat the beds',
        bed / BED_READY,
        this.data.text('propulsion.bed'),
        state.heating && bed < BED_READY,
      ),
      row('Turn to the burn', 1 - angle / TURN, this.data.text('attitude.burn')),
      row('Load the burn', state.chosen ? 1 : 0, state.chosen ? `Burn ${state.chosen.id}` : 'None'),
      row('Count down', done ? 1 : stage === 'armed' ? waited : 0, this.stage(), stage === 'armed'),
      row(
        'Burn',
        wanted ? state.gained / wanted : 0,
        `${state.gained.toFixed(3)} m/s`,
        stage === 'burning',
      ),
    ];
  });

  protected readonly thrusters = computed(() => {
    const state = this.state();
    return (state?.thrusters ?? []).map((temperature, i) => {
      const [low, right] = [i < 2, i % 2 === 1];
      const x = right ? 172 : 128;
      const y = low ? 120 : 44;
      const d = low ? 1 : -1;
      return {
        name: `T${String(i + 1)}`,
        text: `T${String(i + 1)}  ${temperature.toFixed(0)} °C`,
        x: right ? 238 : 62,
        y: low ? 138 : 34,
        tone: temperature > BED_READY ? 'good' : temperature > 40 ? 'heat' : 'muted',
        path: `M${String(x - 5)} ${String(y)}l-5 ${String(11 * d)}h20l-5 ${String(-11 * d)}z`,
        flame: `M${String(x - 7)} ${String(y + 13 * d)}h14l-7 ${String(28 * d)}z`,
        firing: low && state?.stage === 'burning',
      };
    });
  });
  protected readonly tankLabel = computed(
    () => `${(this.state()?.fuel ?? 0).toFixed(1)} kilograms of fuel in the tank`,
  );

  protected readonly stopColumns = [
    { name: 'Value' },
    { name: 'Stops at', numeric: true },
    { name: 'Now', numeric: true },
    { name: 'Used' },
  ];
  protected readonly stops = computed<readonly Row[]>(() => {
    const state = this.state();
    if (!state) return [];
    const wanted = Math.abs(state.chosen?.speed ?? 0.12);
    const angle = this.data.value('attitude.burn');
    const row = (id: string, stop: string, now: string, part: number): Row => ({
      id,
      cells: [
        id,
        stop,
        now,
        { part, tone: 'info', text: `${(Math.min(1, part) * 100).toFixed(0)} % of the limit` },
      ],
    });
    return [
      row(
        'Speed gained',
        `${wanted.toFixed(3)} m/s`,
        state.gained.toFixed(3),
        state.gained / wanted,
      ),
      row(
        'Burn time',
        `${(state.duration * 1.2).toFixed(1)} s`,
        ((state.gained / wanted) * state.duration).toFixed(1),
        state.gained / wanted / 1.2,
      ),
      row('Pointing error', '1.0°', `${angle.toFixed(2)}°`, angle),
      row('Tank pressure', '18 bar', state.pressure.toFixed(1), 18 / state.pressure),
      row(
        'Bus voltage',
        '26 V',
        this.data.value('power.voltage').toFixed(1),
        26 / this.data.value('power.voltage'),
      ),
    ];
  });

  /** The burn in the computer, or else the recommended one. */
  private readonly considered = computed(() => {
    const state = this.state();
    return state?.chosen ?? state?.options.find((o) => o.recommended) ?? null;
  });
  protected readonly heights = computed((): ChartData => {
    const [burn, motion] = [this.considered(), this.motion()];
    const turn = (2 * Math.PI) / motion;
    const points = Array.from({ length: 73 }, (_, i): Point => [
      i * 5,
      driftAfterBurn(burn?.speed ?? 0, motion, (i / 72) * turn).radial * 1000,
    ]);
    return {
      x: [0, 360],
      y: [0, 600],
      xTicks: [0, 90, 180, 270, 360].map((at) => ({ at, text: `${String(at)}°` })),
      yTicks: [0, 200, 400, 600],
      series: [
        {
          name: `Burn ${burn?.id ?? ''}`,
          tone: OPTION_TONES[burn?.id ?? ''] ?? 'muted',
          filled: true,
          points,
        },
      ],
    };
  });
  protected readonly heightNote = computed(() => {
    const burn = this.considered();
    return burn
      ? `Burn ${burn.id}: up to ${((4000 * burn.speed) / this.motion() / 1000).toFixed(0)} m higher`
      : '';
  });

  protected readonly beds = computed((): ChartData => {
    const now = this.data.time();
    return {
      x: [now - 20 * 60_000, now],
      y: [0, 240],
      xTicks: [20, 15, 10, 5, 0].map((m) => ({
        at: now - m * 60_000,
        text: m ? `−${String(m)} min` : 'now',
      })),
      yTicks: [0, 80, 160, 240],
      limits: [{ at: BED_READY, text: 'Ready from 180 °C', tone: 'good' }],
      series: [
        {
          name: 'Beds',
          tone: 'heat',
          filled: true,
          points: this.data.history('propulsion.bed', 20),
        },
      ],
    };
  });
  protected readonly propulsion = computed((): readonly Reading[] => [
    this.data.reading('propulsion.pressure'),
    { name: 'Fuel', value: `${(this.state()?.fuel ?? 0).toFixed(2)} kg` },
    this.data.reading('propulsion.gained'),
    this.data.reading('attitude.burn'),
    this.data.reading('power.charge'),
    this.data.reading('power.voltage'),
  ]);
}

type Miss = Pick<ManoeuvreState, 'along' | 'radial'>;

function distance({ along, radial }: Miss): string {
  return Math.hypot(along, radial).toFixed(2);
}

/** A place beside the object, kept within the plot. */
function onPlot(miss: Miss | null): { readonly x: number; readonly y: number } {
  const along = Math.max(-REACH, Math.min(REACH, miss?.along ?? 0));
  const radial = Math.max(-5, Math.min(4.5, miss?.radial ?? 0));
  return { x: CENTRE.x + along * UNIT, y: CENTRE.y - radial * UNIT };
}
