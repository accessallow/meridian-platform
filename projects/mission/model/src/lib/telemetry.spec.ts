import {
  conditionName,
  conditionOf,
  formatValue,
  fromDisplay,
  toDisplay,
  TelemetryPoint,
} from './telemetry';

const charge: TelemetryPoint = {
  id: 'charge',
  name: 'Battery charge',
  subsystem: 'Power',
  unit: '%',
  decimals: 1,
  limits: { alarmLow: 55, warningLow: 65, warningHigh: 101, alarmHigh: 105 },
};
const heater: TelemetryPoint = {
  id: 'heater',
  name: 'Heater',
  subsystem: 'Thermal',
  unit: '',
  decimals: 0,
  states: ['Off', 'On'],
};

describe('telemetry values', () => {
  it('are judged by their limits; the limit itself is still good', () => {
    const conditions = [80, 65, 64.9, 55, 54.9, 101.1, 105.1].map((v) => conditionOf(charge, v));
    expect(conditions).toEqual([
      'nominal',
      'nominal',
      'warning',
      'warning',
      'alarm',
      'warning',
      'alarm',
    ]);
    expect(conditionOf(charge, NaN)).toBe('nominal');
    expect(conditionOf(heater, 1)).toBe('nominal');
  });

  it('read as a number with its unit, a state, or no data', () => {
    expect(formatValue(charge, 54.84)).toBe('54.8 %');
    expect(formatValue({ ...charge, unit: '' }, 3)).toBe('3.0');
    expect(formatValue(heater, 1)).toBe('On');
    expect(formatValue(heater, 7)).toBe('7');
    expect(formatValue(charge, NaN)).toBe('No data');
    expect((['nominal', 'warning', 'alarm'] as const).map(conditionName)).toEqual([
      'Nominal',
      'Warning',
      'Alarm',
    ]);
  });

  it('read in the unit that the operator prefers', () => {
    const point = { ...charge, unit: '°C', display: { unit: '°F', factor: 1.8, offset: 32 } };
    expect(formatValue(point, 100)).toBe('212.0 °F');
    expect(fromDisplay(point, toDisplay(point, 21))).toBeCloseTo(21);
    expect(toDisplay(charge, 21)).toBe(21);
    expect(fromDisplay(charge, 21)).toBe(21);
  });
});
