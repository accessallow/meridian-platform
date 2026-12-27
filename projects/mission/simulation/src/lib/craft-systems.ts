import { Satellite } from '@mc/model';
import { orbitOf } from '@mc/orbit';
import { AttitudeSystem } from './attitude-system';
import { Answer, CraftSystem, Moment } from './craft-system';
import { DownlinkSystem } from './downlink-system';
import { ManoeuvreSystem } from './manoeuvre-system';
import { PowerSystem } from './power-system';
import { RecoverySystem } from './recovery-system';
import { Spacecraft, Surroundings } from './spacecraft';

/** Places that are kept for the forecasts: some hours of them. */
const KEPT_PLACES = 1500;

/** Every system of one satellite. */
export class CraftSystems implements CraftSystem {
  readonly downlink: DownlinkSystem;
  readonly attitude: AttitudeSystem;
  readonly power: PowerSystem;
  readonly recovery: RecoverySystem;
  readonly manoeuvre: ManoeuvreSystem;
  private readonly all: readonly CraftSystem[];

  constructor(satellite: Satellite, craft: Spacecraft, seed: number, from: number) {
    const [model = '', number = ''] = satellite.name.split(' ');
    const orbit = orbitOf(satellite);
    this.downlink = new DownlinkSystem(craft, `${model.charAt(0)}${number}`, seed);
    this.attitude = new AttitudeSystem(craft, seed);
    // Each forecast asks for nearly the same times as the one before it.
    const known = new Map<number, Surroundings>();
    const outlook = (time: number): Surroundings => {
      const before = known.get(time);
      if (before) return before;
      const state = orbit.stateAt(time);
      const there = {
        sunlit: state?.sunlit ?? true,
        latitude: state?.latitude ?? 0,
        contact: null,
      };
      if (known.size > KEPT_PLACES) known.clear();
      known.set(time, there);
      return there;
    };
    this.power = new PowerSystem(craft, seed, outlook, from);
    this.recovery = new RecoverySystem(craft, seed);
    this.manoeuvre = new ManoeuvreSystem(satellite.mass, (2 * Math.PI) / (orbit.period * 60), seed);
    this.attitude.sensors = () => this.recovery.sensors();
    this.all = [this.recovery, this.downlink, this.attitude, this.power, this.manoeuvre];
  }

  step(seconds: number, moment: Moment): void {
    for (const system of this.all) system.step(seconds, moment);
  }

  execute(commandId: string, time: number): Answer | null {
    for (const system of this.all) {
      const answer = system.execute(commandId, time);
      if (answer) return answer;
    }
    return null;
  }

  values(): Readonly<Record<string, number>> {
    return Object.assign({}, ...this.all.map((system) => system.values())) as Readonly<
      Record<string, number>
    >;
  }
}
