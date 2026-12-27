import { Component, computed, input } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { CommandLog, LogEntry, Satellite } from '@mc/model';
import { DataTable, Row } from './data-table';
import { clockTime } from './mission-data';
import { Panel } from './panel';
import { Tone } from './tones';

const SHOWN = 9;
const KINDS: Readonly<Record<LogEntry['kind'], { readonly name: string; readonly tone: Tone }>> = {
  command: { name: 'CMD', tone: 'info' },
  answer: { name: 'ACK', tone: 'good' },
  operator: { name: 'OPR', tone: 'operator' },
  step: { name: 'PRC', tone: 'data' },
};

/** The newest lines of the command log that are about a satellite. */
@Component({
  selector: 'mc-log-panel',
  imports: [DataTable, Panel],
  template: `
    <mc-panel heading="Command log" note="Newest last">
      <mc-data-table label="Command log" [columns]="columns" [rows]="rows()" />
    </mc-panel>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow: hidden;
    }
    mc-panel {
      block-size: 100%;
    }
  `,
})
export class LogPanel {
  readonly satellite = input.required<Satellite>();
  private readonly log = lookupSignal(CommandLog);
  protected readonly columns = [{ name: 'Time' }, { name: 'Kind' }, { name: 'What' }];
  protected readonly rows = computed<readonly Row[]>(() =>
    (this.log()?.entries() ?? [])
      .filter((entry) => entry.satelliteId === this.satellite().id)
      .slice(-SHOWN)
      .map((entry, i) => ({
        id: `${String(entry.time)} ${String(i)}`,
        cells: [
          clockTime(entry.time),
          { text: KINDS[entry.kind].name, tone: KINDS[entry.kind].tone },
          entry.good === null
            ? entry.text
            : { text: entry.text, tone: entry.good ? ('good' as const) : ('bad' as const) },
        ],
      })),
  );
}
