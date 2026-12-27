import { inject, Injectable, signal } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { IOProvider, LinkHandler } from '@meridian/output';
import {
  Command,
  CommandLink,
  CommandLog,
  CommandReply,
  formatMissionTime,
  LogEntry,
  MissionClock,
  Satellite,
} from '@mc/model';

/** The Output tab that every command is written to. */
export const COMMAND_LOG = 'Command Log';

/** So many entries are kept for the operating screens. */
const KEPT = 200;

const RED = '\u001b[31m';
const GREEN = '\u001b[32m';
const RESET = '\u001b[0m';

/** What the operator did to the fleet, with the mission time: the command log. */
@Injectable()
export class MissionLog implements CommandLog {
  private readonly output = inject(IOProvider);
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  private readonly link = lookupSignal(CommandLink, inject(DefaultLookup));

  private readonly kept = signal<readonly LogEntry[]>([]);
  readonly entries = this.kept.asReadonly();

  /** Writes a line about a satellite. */
  write(
    satellite: Satellite,
    text: string,
    tone: 'plain' | 'good' | 'bad' = 'plain',
    link?: LinkHandler,
    kind: LogEntry['kind'] = 'step',
  ): void {
    const now = this.clock()?.now() ?? 0;
    const good = tone === 'plain' ? null : tone === 'good';
    this.kept.update((entries) =>
      [...entries, { time: now, satelliteId: satellite.id, kind, text, good }].slice(-KEPT),
    );
    const time = formatMissionTime(now).slice(11);
    const { out } = this.output.getIO(COMMAND_LOG);
    out.print(`${time}  `);
    // Several procedures can run at the same time, so each line says which satellite it is about.
    const sent = kind === 'command' || kind === 'answer';
    const line = `${satellite.name}${sent ? '' : ':'} ${text}`;
    out.println(tone === 'plain' ? line : `${tone === 'good' ? GREEN : RED}${line}${RESET}`, link);
  }

  /** Brings the log to the front. */
  show(): void {
    this.output.getIO(COMMAND_LOG).select();
  }

  /** Sends a command and logs it with its answer. Rejects if it does not reach the satellite. */
  async send(satellite: Satellite, command: Command): Promise<CommandReply> {
    const link = this.link();
    try {
      if (!link) throw new Error('No command link is available.');
      this.write(satellite, `← ${command.id}`, 'plain', undefined, 'command');
      const reply = await link.send(satellite.id, command.id);
      this.write(
        satellite,
        `→ ${reply.accepted ? '' : 'refused: '}${reply.detail} (${reply.station.name})`,
        reply.accepted ? 'good' : 'bad',
        undefined,
        'answer',
      );
      return reply;
    } catch (error) {
      this.write(satellite, error instanceof Error ? error.message : String(error), 'bad');
      throw error;
    }
  }
}
