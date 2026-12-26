/*
 * Public API surface of @mc/model.
 */

export { missionModelModule } from './lib/model-module';
export {
  CLOCK_RATES,
  Fleet,
  formatDegrees,
  formatMissionTime,
  GroundStation,
  MissionClock,
  MissionFocus,
  Satellite,
  SATELLITE_ACTIONS_FOLDER,
  type ClockRate,
  type OrbitalElements,
} from './lib/model';
export {
  conditionName,
  conditionOf,
  formatValue,
  TELEMETRY_ACTIONS_FOLDER,
  TelemetryChannel,
  TelemetrySource,
  type Condition,
  type Limits,
  type TelemetryPoint,
  type TelemetrySamples,
} from './lib/telemetry';
export { Alarm, ALARM_ACTIONS_FOLDER, AlarmLog, type Severity } from './lib/alarms';
