import { inject, Injectable } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { IOProvider, LinkHandler } from '@meridian/output';
import {
  Command,
  CommandLink,
  CommandReply,
  formatMissionTime,
  MissionClock,
  Satellite,
} from '@mc/model';

/** The Output tab that every command is written to. */
export const COMMAND_LOG = 'Command Log';

const RED = '\u001b[31m';
const GREEN = '\u001b[32m';
const RESET = '\u001b[0m';

/** What the operator did to the fleet, with the mission time: the command log. */
@Injectable()
export class MissionLog {
  private readonly output = inject(IOProvider);
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  private readonly link = lookupSignal(CommandLink, inject(DefaultLookup));

  /** Writes a line. */
  write(text: string, tone: 'plain' | 'good' | 'bad' = 'plain', link?: LinkHandler): void {
    const time = formatMissionTime(this.clock()?.now() ?? 0).slice(11);
    const { out } = this.output.getIO(COMMAND_LOG);
    out.print(`${time}  `);
    out.println(tone === 'plain' ? text : `${tone === 'good' ? GREEN : RED}${text}${RESET}`, link);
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
      this.write(`${satellite.name} ← ${command.id}`);
      const reply = await link.send(satellite.id, command.id);
      this.write(
        `${satellite.name} → ${reply.accepted ? '' : 'refused: '}${reply.detail} (${reply.station.name})`,
        reply.accepted ? 'good' : 'bad',
      );
      return reply;
    } catch (error) {
      this.write(
        `${satellite.name}: ${error instanceof Error ? error.message : String(error)}`,
        'bad',
      );
      throw error;
    }
  }
}
