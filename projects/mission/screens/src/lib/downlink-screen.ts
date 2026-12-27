import { Component, computed, input } from '@angular/core';
import { FileState, Satellite } from '@mc/model';
import { lookAt, orbitOf } from '@mc/orbit';
import { ContactsPanel } from './kit/contacts-panel';
import { DataTable, Row } from './kit/data-table';
import { GRID } from './kit/grid';
import { ChartData, LineChart, Point, timeTicks } from './kit/line-chart';
import { LogPanel } from './kit/log-panel';
import { countdown, fixed, missionData, scatter } from './kit/mission-data';
import { Panel } from './kit/panel';
import { Reading, Readings } from './kit/readings';
import { DRAWING, Tone } from './kit/tones';
import { SkyPlot } from './sky-plot';

const BLOCKS = 480;
const COLUMNS = 40;
const LIGHT = 299_792.458;
const CARRIER = 8_212_500;
const ROWS = 12;
const BITS_PER_SYMBOL = 3;

const FILE_WORDS: Readonly<Record<FileState, { readonly text: string; readonly tone: Tone }>> = {
  waiting: { text: 'Queued', tone: 'muted' },
  sending: { text: 'Sending', tone: 'info' },
  good: { text: 'Good', tone: 'good' },
  again: { text: 'Damaged', tone: 'warn' },
};
const gigabytes = (megabytes: number) => `${(megabytes / 1000).toFixed(1)} GB`;

/** Image downlink: the link, the files and whether the time suffices. */
@Component({
  selector: 'mc-downlink-screen',
  imports: [ContactsPanel, DataTable, LineChart, LogPanel, Panel, Readings, SkyPlot],
  template: `
    <div class="screen">
      <mc-panel
        class="s4 tall"
        [heading]="skyHeading()"
        [note]="antenna().text"
        [tone]="antenna().tone"
      >
        <mc-sky-plot
          [satellite]="satellite()"
          [pass]="data.pass()"
          [time]="data.time()"
          [error]="radio()?.pointingError ?? 0"
        />
        <dl class="figures">
          @for (figure of look(); track figure.name) {
            <div>
              <dt>{{ figure.name }}</dt>
              <dd>{{ figure.value }}</dd>
            </div>
          }
        </dl>
      </mc-panel>
      <mc-panel class="s4" heading="Spectrum at the receiver" note="8,212.5 MHz, dBm">
        <mc-line-chart [chart]="spectrum()" label="Power over frequency around the carrier" />
      </mc-panel>
      <mc-panel class="s4 tall" heading="Files, in the order they are sent" [note]="fileNote()">
        @if (recorder()) {
          <mc-data-table
            label="Files on the recorder"
            [columns]="fileColumns"
            [rows]="fileRows()"
          />
          <dl class="figures">
            @for (figure of totals(); track figure.name) {
              <div>
                <dt>{{ figure.name }}</dt>
                <dd [class]="figure.tone ?? 'plain'">{{ figure.value }}</dd>
              </div>
            }
          </dl>
        } @else {
          <p>No files wait here: {{ satellite().name }} sends what it records by itself.</p>
        }
      </mc-panel>
      <mc-panel class="s2" heading="Constellation" note="8PSK">
        <svg viewBox="0 0 160 160" role="img" [attr.aria-label]="constellationLabel()">
          <path class="grid" d="M80 6V154M6 80H154" />
          <circle class="grid" cx="80" cy="80" r="52" />
          <path class="data points" [attr.d]="constellation()" />
        </svg>
      </mc-panel>
      <mc-panel class="s2" heading="Link budget" note="dB">
        <mc-data-table label="Link budget" [columns]="linkColumns" [rows]="linkRows()" />
      </mc-panel>
      <mc-panel class="s4" heading="Recorder memory" [note]="memoryNote()">
        <svg [attr.viewBox]="'0 0 400 124'" role="img" [attr.aria-label]="memoryNote()">
          @for (layer of memory(); track layer.tone) {
            <path class="fill" [class]="layer.tone" [attr.d]="layer.path" />
          }
        </svg>
        <ul class="legend">
          @for (layer of memory(); track layer.tone) {
            <li [class]="layer.tone"><span></span>{{ layer.name }}</li>
          }
        </ul>
      </mc-panel>
      <mc-panel class="s4" [heading]="contactHeading()" [note]="left()" tone="warn">
        <mc-line-chart
          class="half"
          [chart]="marginChart()"
          label="Signal over the contact, in dB"
        />
        <mc-line-chart class="half" [chart]="rateChart()" label="Data rate over the contact" />
      </mc-panel>
      <mc-panel class="s4" heading="Receiver chain" [note]="chainNote()">
        <mc-readings [readings]="chain()" />
      </mc-panel>
      <mc-contacts-panel class="s6" [satellite]="satellite()" />
      <mc-log-panel [satellite]="satellite()" class="s6" />
    </div>
  `,
  styles: `
    ${GRID}
    ${DRAWING}
    :host {
      container-type: inline-size;
    }
    .figures {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--mp-space-2);
      margin: var(--mp-space-3) 0 0;
    }
    .figures dt {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
    .figures dd {
      margin: 0;
      color: var(--tone, var(--mp-color-text));
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .half {
      block-size: 118px;
      min-block-size: 0;
    }
    path.muted {
      fill-opacity: 0.3;
    }
    .points {
      fill: none;
      stroke: var(--tone);
      stroke-width: 2;
      stroke-linecap: round;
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
      border-radius: 2px;
    }
    p {
      margin: 0;
    }
  `,
})
export class DownlinkScreen {
  readonly satellite = input.required<Satellite>();
  protected readonly data = missionData(this.satellite);
  protected readonly recorder = computed(
    () => this.data.systems()?.recorder(this.satellite().id) ?? null,
  );
  protected readonly radio = computed(
    () => this.data.systems()?.radio(this.satellite().id) ?? null,
  );

  protected readonly skyHeading = computed(() => {
    const pass = this.data.pass();
    return pass ? `Antenna and sky: ${pass.station.name}` : 'Antenna and sky';
  });
  protected readonly antenna = computed((): { readonly text: string; readonly tone: Tone } => {
    const radio = this.radio();
    if (!this.data.station()) return { text: 'Below the horizon', tone: 'muted' };
    if (!radio?.pointed) return { text: 'Not pointed', tone: 'warn' };
    return radio.pointingError > 0.5
      ? { text: 'Turning', tone: 'info' }
      : { text: 'Follows the station', tone: 'good' };
  });
  protected readonly look = computed(() => {
    const [pass, state] = [this.data.pass(), orbitOf(this.satellite()).stateAt(this.data.time())];
    const look = pass && state ? lookAt(pass.station, state) : null;
    return [
      { name: 'Azimuth', value: look ? `${look.azimuth.toFixed(1)}°` : '–' },
      { name: 'Elevation', value: look ? `${look.elevation.toFixed(1)}°` : '–' },
      { name: 'Range', value: look ? `${look.range.toFixed(0)} km` : '–' },
      { name: 'Antenna error', value: `${(this.radio()?.pointingError ?? 0).toFixed(2)}°` },
    ];
  });

  protected readonly spectrum = computed((): ChartData => {
    const radio = this.radio();
    const seed = Math.floor(this.data.time() / 2000) % 1000;
    const width = ((radio?.rate ?? 0) / BITS_PER_SYMBOL) * 0.62;
    const height = radio && radio.rate > 0 ? radio.received + 18 : 0;
    const shape = (f: number) =>
      width > 0 ? height * Math.max(0, 1 - Math.min(1, Math.abs(f) / width) ** 8) : 0;
    const frequencies = Array.from({ length: 181 }, (_, i) => (i - 90) * (150 / 90));
    const points = frequencies.map((f, i): Point => [f, -108 + shape(f) + scatter(seed, i) * 5]);
    return {
      x: [-150, 150],
      y: [-120, -60],
      xTicks: [-150, -75, 0, 75, 150].map((at) => ({
        at,
        text: at === 0 ? '0 MHz' : at > 0 ? `+${String(at)}` : String(at),
      })),
      yTicks: [-120, -100, -80, -60],
      series: [{ name: 'Received', tone: 'radio', points, filled: true }],
    };
  });

  /** The eight phases, blurred by the noise that the link has now. */
  protected readonly constellation = computed(() => {
    const radio = this.radio();
    if (!radio || radio.rate === 0) return '';
    const seed = Math.floor(this.data.time() / 2000) % 1000;
    const blur = 52 * 10 ** (-(radio.received + 5) / 20) * 0.9;
    let path = '';
    for (let i = 0; i < 260; i++) {
      const phase = ((Math.floor(scatter(seed, i) * 8) + 0.5) * Math.PI) / 4;
      const [a, b] = [scatter(seed + 1, i) - 0.5, scatter(seed + 2, i) - 0.5];
      const [c, d] = [scatter(seed + 3, i) - 0.5, scatter(seed + 4, i) - 0.5];
      const x = 80 + 52 * Math.cos(phase) + (a + b) * blur * 1.7;
      const y = 80 + 52 * Math.sin(phase) + (c + d) * blur * 1.7;
      path += `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    }
    return path;
  });
  protected readonly constellationLabel = computed(() =>
    (this.radio()?.rate ?? 0) > 0 ? 'Received symbols in eight groups' : 'No signal',
  );

  protected readonly linkColumns = [{ name: 'Term' }, { name: 'Now', numeric: true }];
  protected readonly linkRows = computed<readonly Row[]>(() => {
    const radio = this.radio();
    if (!radio?.range) return [{ id: 'none', cells: ['No contact', ''] }];
    const margin = radio.received - radio.needed;
    return [
      ...radio.terms.map(({ name, value }) => ({
        id: name,
        cells: [name, fixed(value, 1)],
      })),
      {
        id: 'margin',
        cells: [
          `Margin over ${radio.needed.toFixed(1)}`,
          { text: margin.toFixed(1), tone: margin >= 1 ? ('good' as const) : ('warn' as const) },
        ],
      },
    ];
  });

  protected readonly fileColumns = [
    { name: 'File' },
    { name: 'Target' },
    { name: 'MB', numeric: true },
    { name: 'Prio', numeric: true },
    { name: 'Sent' },
    { name: 'Check' },
  ];
  private readonly queue = computed(() => {
    const recorder = this.recorder();
    if (!recorder) return [];
    return recorder.files
      .filter((f) => recorder.all || f.priority < 3)
      .sort((a, b) => a.priority - b.priority);
  });
  /** The part of the queue around the file that is being sent. */
  protected readonly fileRows = computed<readonly Row[]>(() => {
    const queue = this.queue();
    const sending = queue.findIndex((f) => f.state === 'sending');
    const next = queue.findIndex((f) => f.state === 'waiting');
    const here = sending >= 0 ? sending : next >= 0 ? next : queue.length;
    const first = Math.max(0, Math.min(queue.length - ROWS, here - Math.floor(ROWS / 2)));
    return queue.slice(first, first + ROWS).map((file) => ({
      id: file.id,
      active: file.state === 'sending',
      cells: [
        file.id,
        file.target,
        String(file.size),
        String(file.priority),
        {
          part: file.sent,
          tone: FILE_WORDS[file.state].tone,
          text: `${(file.sent * 100).toFixed(0)} % sent`,
        },
        FILE_WORDS[file.state],
      ],
    }));
  });
  protected readonly fileNote = computed(() => {
    const files = this.recorder()?.files ?? [];
    const size = files.reduce((sum, f) => sum + f.size, 0);
    return files.length ? `${String(files.length)} files, ${gigabytes(size)}` : '';
  });
  protected readonly totals = computed(
    (): readonly { readonly name: string; readonly value: string; readonly tone?: Tone }[] => {
      const [recorder, queue] = [this.recorder(), this.queue()];
      const left = queue.reduce((sum, f) => sum + f.size * (1 - f.sent), 0);
      const sent = queue.reduce((sum, f) => sum + f.size * f.sent, 0);
      const rate = this.data.value('downlink.rate');
      const damaged = queue.filter((f) => f.state === 'again').length;
      return [
        { name: 'Sent', value: gigabytes(sent) },
        { name: 'Rate', value: this.data.text('downlink.rate') },
        {
          name: 'Time needed',
          value: rate > 0 ? countdown((left / (rate / 8)) * 1000) : left > 0 ? '–' : 'None',
        },
        {
          name: 'Damaged',
          value: String(damaged),
          tone: damaged ? 'warn' : 'plain',
        },
        { name: 'Frames', value: (recorder?.frames ?? 0).toLocaleString('en') },
        { name: 'Frames lost', value: String(recorder?.framesLost ?? 0) },
        { name: 'Priority 3', value: recorder?.all ? 'Sent as well' : 'Kept back' },
        { name: 'Transmitter', value: recorder?.sending ? 'On' : 'Off' },
      ];
    },
  );

  protected readonly memory = computed(() => {
    const recorder = this.recorder();
    const layers: Record<string, { name: string; tone: Tone; path: string }> = {
      good: { name: 'Sent', tone: 'good', path: '' },
      sending: { name: 'Sending', tone: 'info', path: '' },
      waiting: { name: 'Waiting', tone: 'data', path: '' },
      again: { name: 'Damaged', tone: 'warn', path: '' },
      free: { name: 'Free', tone: 'muted', path: '' },
    };
    let block = 0;
    const put = (state: string, count: number) => {
      const layer = layers[state];
      for (let i = 0; i < count && block < BLOCKS && layer; i++, block++) {
        const [x, y] = [(block % COLUMNS) * 10, Math.floor(block / COLUMNS) * 10.4];
        layer.path += `M${String(x)} ${y.toFixed(1)}h8.4v8.6h-8.4z`;
      }
    };
    const size = recorder ? recorder.capacity / BLOCKS : 1;
    let filled = 0;
    for (const file of recorder?.files ?? []) {
      filled += file.size / size;
      put(file.state, Math.round(filled) - block);
    }
    const used = recorder ? block : (this.data.value('payload.storage') / 100) * BLOCKS;
    if (!recorder) put('waiting', Math.round(used));
    put('free', BLOCKS - block);
    return Object.values(layers);
  });
  protected readonly memoryNote = computed(
    () => `${this.data.text('payload.storage')} of ${String(BLOCKS)} blocks in use`,
  );

  protected readonly contactHeading = computed(() => {
    const pass = this.data.pass();
    return pass ? `Contact with ${pass.station.name}` : 'Contact';
  });
  protected readonly left = computed(() => {
    const [pass, time] = [this.data.pass(), this.data.time()];
    if (!pass) return '';
    return pass.start > time
      ? `Begins in ${countdown(pass.start - time)}`
      : `${countdown(pass.end - time)} left`;
  });
  private readonly span = computed<Point>(() => {
    const pass = this.data.pass();
    return pass ? [pass.start, pass.end] : [this.data.time() - 600_000, this.data.time()];
  });
  protected readonly marginChart = computed((): ChartData => {
    const span = this.span();
    return {
      x: span,
      y: [0, 12],
      xTicks: [],
      yTicks: [0, 6, 12],
      now: this.data.time(),
      limits: [{ at: 1.5, text: 'Slower below 1.5 dB', tone: 'warn' }],
      series: [{ name: 'Margin', tone: 'radio', points: this.data.history('downlink.margin', 20) }],
    };
  });
  protected readonly rateChart = computed((): ChartData => {
    const span = this.span();
    return {
      x: span,
      y: [0, 260],
      xTicks: timeTicks(span, 120_000),
      yTicks: [0, 120, 240],
      now: this.data.time(),
      series: [
        {
          name: 'Rate',
          tone: 'data',
          filled: true,
          points: this.data.history('downlink.rate', 20),
        },
      ],
    };
  });

  protected readonly chainNote = computed(() =>
    (this.radio()?.rate ?? 0) > 0 ? 'All locked' : 'Not locked',
  );
  protected readonly chain = computed((): readonly Reading[] => {
    const [radio, recorder] = [this.radio(), this.recorder()];
    const locked = (radio?.rate ?? 0) > 0;
    const doppler = -((radio?.rangeRate ?? 0) / LIGHT) * CARRIER;
    const yes = (value: string): Pick<Reading, 'value' | 'tone'> =>
      locked ? { value, tone: 'plain' } : { value: 'No lock', tone: 'muted' };
    const lost = recorder?.framesLost ?? 0;
    return [
      { name: 'Carrier shift (Doppler)', ...yes(`${doppler.toFixed(0)} kHz`) },
      { name: 'Symbol rate', ...yes(`${((radio?.rate ?? 0) / BITS_PER_SYMBOL).toFixed(0)} MBd`) },
      { name: 'Eb/N0', ...yes(`${(radio?.received ?? 0).toFixed(1)} dB`) },
      { name: 'Coming closer', ...yes(`${(-(radio?.rangeRate ?? 0)).toFixed(2)} km/s`) },
      { name: 'Frames lost', value: String(lost), tone: lost ? 'warn' : 'plain' },
      this.data.reading('comms.signal', 'Command link margin'),
      this.data.reading('power.charge'),
      this.data.reading('computer.load'),
    ];
  });
}
