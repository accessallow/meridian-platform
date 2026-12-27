import { ChargeForecast, PowerState } from '@mc/model';
import { accepted, Answer, CraftSystem, Moment } from './craft-system';
import { noise, PREHEATED, SAFE_MODE_CHARGE, Spacecraft, Surroundings } from './spacecraft';

/** What the Sun still warms an aged battery to, in °C. */
const AGED_WARMTH = 9;
/** The forecast looks two revolutions ahead, in steps of half a minute. */
const FORECAST_STEP = 30;
const FORECAST_STEPS = 390;
/** In steps of the simulation: the forecast is made again every two minutes. */
const FORECAST_EVERY = 60;
const STRINGS = 48;
/** Strings of the array that have lost power since launch. */
const WEAK_STRINGS = [15, 39];
/** The cell with the least capacity. */
const WEAK_CELL = 13;
const KEPT_SHADOWS = 6;

/** Where a satellite will be: the sunlight and the latitude at a time to come. */
export type Outlook = (time: number) => Surroundings;

/** The battery cell by cell, the array, the loads, and what they will be. */
export class PowerSystem implements CraftSystem {
  private count = 0;
  private time = 0;
  private forecast: readonly ChargeForecast[] = [];
  private lowestAhead = NaN;
  private lowest = 100;
  private wasLit = true;
  private history: { readonly time: number; readonly lowest: number }[] = [];
  private readonly zones = { computer: 24, radio: 27, wheels: 32, tank: 17 };

  constructor(
    private readonly craft: Spacecraft,
    private readonly seed: number,
    private readonly outlook: Outlook,
    /** Before this time nobody asks for a forecast. */
    private readonly from: number,
  ) {}

  /** The battery holds less than when it was new, and has cooled down. */
  age(): void {
    this.craft.batteryHealth = 0.52;
    this.craft.sunWarmth = AGED_WARMTH;
    this.craft.batteryTemperature = AGED_WARMTH;
    this.forecast = [];
  }

  step(seconds: number, { sunlit, time, contact }: Moment): void {
    this.count++;
    this.time = time;
    this.lowest = Math.min(this.lowest, this.craft.charge);
    if (sunlit && !this.wasLit) {
      this.history = [...this.history, { time, lowest: this.lowest }].slice(-KEPT_SHADOWS);
    }
    if (sunlit !== this.wasLit) this.lowest = this.craft.charge;
    this.wasLit = sunlit;
    const { zones } = this;
    const ease = (from: number, to: number, slow: number) => from + ((to - from) * seconds) / slow;
    zones.computer = ease(zones.computer, sunlit ? 27 : 17, 2600);
    zones.radio = ease(zones.radio, (sunlit ? 26 : 12) + (contact === null ? 0 : 16), 1500);
    zones.wheels = ease(zones.wheels, sunlit ? 35 : 25, 3000);
    zones.tank = ease(zones.tank, sunlit ? 19 : 11, 4200);
    if (time < this.from) return;
    if (this.forecast.length === 0 || this.count % FORECAST_EVERY === 0) this.look();
  }

  execute(commandId: string): Answer | null {
    if (commandId !== 'battery.preheat' && commandId !== 'battery.normal') return null;
    this.craft.preheating = commandId === 'battery.preheat';
    this.forecast = [];
    return accepted(
      this.craft.preheating
        ? `In sunlight the battery is kept at ${String(PREHEATED)} °C`
        : 'The thermostat decides again',
    );
  }

  values(): Readonly<Record<string, number>> {
    return { 'power.forecast': this.lowestAhead };
  }

  state(): PowerState {
    const { craft, zones } = this;
    const cell = (string: number, place: number) => {
      const n = string * 8 + place;
      const odd = noise(this.seed + 61, n);
      return {
        voltage: craft.voltage / 8 + odd * 0.005 - (n === WEAK_CELL ? 0.014 : 0),
        temperature:
          craft.batteryTemperature + noise(this.seed + 62, n) * 0.7 + (n === WEAK_CELL ? 1.2 : 0),
      };
    };
    const sun = craft.arrayShare;
    const { base, payload, heater, transmitter } = craft.draws;
    const shadow = this.forecast.find((f, i) => !f.sunlit && this.forecast[i + 1]?.sunlit);
    const minutes = shadow ? 35 * 60 : 0;
    const cooled = (value: number, cold: number, slow: number) =>
      cold + (value - cold) * Math.exp(-minutes / slow);
    return {
      cells: [0, 1, 2].map((s) => Array.from({ length: 8 }, (_, i) => cell(s, i))),
      array: Array.from(
        { length: STRINGS },
        (_, i) => sun * (WEAK_STRINGS.includes(i) ? 0.52 : 0.95 + noise(this.seed + 63, i) * 0.05),
      ),
      loads: [
        { name: 'Computer', power: base * 0.24 },
        { name: 'Radio', power: base * 0.17 + transmitter },
        { name: 'Attitude', power: base * 0.25 },
        { name: 'Payload', power: payload },
        { name: 'Battery heater', power: heater },
        { name: 'Other heaters', power: base * 0.12 },
        { name: 'Regulator loss', power: base * 0.22 },
      ],
      zones: [
        {
          name: 'Battery',
          temperature: craft.batteryTemperature,
          forecast: this.temperatureAhead(),
          lowest: 0,
          heater,
        },
        {
          name: 'Payload optics',
          temperature: craft.payloadTemperature,
          forecast: cooled(craft.payloadTemperature, 2, 1500),
          lowest: 0,
          heater: base * 0.06,
        },
        {
          name: 'Computer',
          temperature: zones.computer,
          forecast: cooled(zones.computer, 17, 2600),
          lowest: -10,
          heater: 0,
        },
        {
          name: 'Radio',
          temperature: zones.radio,
          forecast: cooled(zones.radio, 12, 1500),
          lowest: -10,
          heater: 0,
        },
        {
          name: 'Wheels',
          temperature: zones.wheels,
          forecast: cooled(zones.wheels, 25, 3000),
          lowest: 0,
          heater: 0,
        },
        {
          name: 'Tank',
          temperature: zones.tank,
          forecast: cooled(zones.tank, 11, 4200),
          lowest: 8,
          heater: base * 0.06,
        },
      ],
      shedding: [
        {
          level: 1,
          loads: 'Payload, by command',
          saves: craft.design.payloadPower,
          below: NaN,
          off: !craft.payloadAllowed,
        },
        ...craft.shedding.map(({ loads, saves, below, off }, i) => ({
          level: i + 2,
          loads,
          saves,
          below,
          off,
        })),
        {
          level: craft.shedding.length + 2,
          loads: 'Everything but safe mode',
          saves: craft.design.payloadPower,
          below: SAFE_MODE_CHARGE,
          off: craft.isSafe,
        },
      ],
      forecast: this.forecast,
      history: this.history,
      preheating: craft.preheating,
    };
  }

  private predictedTemperature = NaN;

  private temperatureAhead(): number {
    return this.predictedTemperature;
  }

  /** Runs copies of the satellite into the future. */
  private look(): void {
    const asIs = this.craft.copy();
    const without = this.craft.copy();
    without.payloadAllowed = true;
    without.preheating = false;
    if (this.craft.preheating) {
      without.batteryTemperature = Math.min(without.batteryTemperature, without.sunWarmth);
    }
    const forecast: ChargeForecast[] = [];
    let coldest = NaN;
    for (let i = 0; i <= FORECAST_STEPS; i++) {
      const time = this.time + i * FORECAST_STEP * 1000;
      const surroundings = this.outlook(time);
      if (i > 0) {
        asIs.step(FORECAST_STEP, surroundings);
        without.step(FORECAST_STEP, surroundings);
      }
      const last = forecast.at(-1);
      if (last && !last.sunlit && surroundings.sunlit && Number.isNaN(coldest)) {
        coldest = asIs.batteryTemperature;
      }
      forecast.push({
        time,
        charge: asIs.charge,
        without: without.charge,
        sunlit: surroundings.sunlit,
      });
    }
    this.predictedTemperature = Number.isNaN(coldest) ? this.craft.batteryTemperature : coldest;
    this.forecast = forecast;
    this.lowestAhead = Math.min(...forecast.map((f) => f.charge));
  }
}
