import { TelemetryPoint } from '@mc/model';

const point = (
  subsystem: string,
  id: string,
  name: string,
  unit: string,
  decimals: number,
  more: Pick<TelemetryPoint, 'limits' | 'key' | 'states'> = {},
): TelemetryPoint => ({ id, name, subsystem, unit, decimals, ...more });

const OFF_ON = ['Off', 'On'] as const;

/** What every satellite of the simulated fleet measures: the keys of `Spacecraft.values()`. */
export const TELEMETRY_POINTS: readonly TelemetryPoint[] = [
  point('Power', 'power.charge', 'Battery charge', '%', 1, {
    limits: { warningLow: 65, alarmLow: 55 },
    key: true,
  }),
  point('Power', 'power.voltage', 'Bus voltage', 'V', 2, {
    limits: { alarmLow: 26, warningLow: 27, warningHigh: 34 },
  }),
  point('Power', 'power.forecast', 'Lowest charge ahead', '%', 1),
  point('Power', 'power.current', 'Battery current', 'A', 1),
  point('Power', 'power.array', 'Solar array power', 'W', 0, { key: true }),
  point('Power', 'power.load', 'Load power', 'W', 0, { key: true }),
  point('Thermal', 'thermal.battery', 'Battery temperature', '°C', 1, {
    limits: { alarmLow: -5, warningLow: 0, warningHigh: 22, alarmHigh: 32 },
    key: true,
  }),
  point('Thermal', 'thermal.payload', 'Payload temperature', '°C', 1, {
    limits: { warningLow: 0, warningHigh: 32, alarmHigh: 40 },
  }),
  point('Thermal', 'thermal.heater', 'Battery heater', '', 0, { states: OFF_ON, key: true }),
  point('Attitude', 'attitude.error', 'Pointing error', '°', 3, {
    limits: { warningHigh: 0.05, alarmHigh: 0.2 },
  }),
  point('Attitude', 'attitude.wheel', 'Wheel speed', 'rpm', 0, {
    limits: { alarmLow: -4500, warningLow: -4000, warningHigh: 4000, alarmHigh: 4500 },
  }),
  point('Attitude', 'attitude.wheel2', 'Wheel 2 speed', 'rpm', 0),
  point('Attitude', 'attitude.wheel3', 'Wheel 3 speed', 'rpm', 0),
  point('Attitude', 'attitude.wheel4', 'Wheel 4 speed', 'rpm', 0),
  point('Attitude', 'attitude.fastest', 'Fastest wheel', 'rpm', 0),
  point('Attitude', 'attitude.momentum', 'Stored momentum', 'Nms', 1),
  point('Attitude', 'attitude.vibration', 'Vibration', '″', 1),
  point('Attitude', 'attitude.sun', 'Angle to the Sun', '°', 1),
  point('Attitude', 'attitude.burn', 'Angle to the burn', '°', 1),
  point('Payload', 'payload.recording', 'Recording', '', 0, { states: OFF_ON }),
  point('Payload', 'payload.storage', 'Storage used', '%', 1, {
    limits: { warningHigh: 85, alarmHigh: 95 },
    key: true,
  }),
  point('Communications', 'comms.signal', 'Signal margin', 'dB', 1, { limits: { warningLow: 3 } }),
  point('Communications', 'downlink.margin', 'Downlink margin', 'dB', 1),
  point('Communications', 'downlink.rate', 'Data rate', 'Mbit/s', 0),
  point('Communications', 'downlink.sent', 'Files sent', '%', 1),
  point('Communications', 'downlink.damaged', 'Damaged files', '', 0),
  point('Propulsion', 'propulsion.bed', 'Catalyst bed', '°C', 0),
  point('Propulsion', 'propulsion.pressure', 'Tank pressure', 'bar', 1),
  point('Propulsion', 'propulsion.gained', 'Speed gained', 'm/s', 3),
  point('Propulsion', 'orbit.miss', 'Miss distance', 'km', 2),
  point('Computer', 'computer.units', 'Working units', '', 0),
  point('Computer', 'computer.load', 'Processor load', '%', 0, { limits: { warningHigh: 85 } }),
  point('Computer', 'computer.safe', 'Safe mode', '', 0, {
    states: OFF_ON,
    limits: { warningHigh: 0.5 },
  }),
];
