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
  fromDisplay,
  TELEMETRY_ACTIONS_FOLDER,
  TelemetryChannel,
  TelemetrySource,
  toDisplay,
  type Condition,
  type DisplayUnit,
  type Limits,
  type TelemetryPoint,
  type TelemetrySamples,
} from './lib/telemetry';
export { CommandLink, type Command, type CommandReply } from './lib/commands';
export {
  activityName,
  Pass,
  PASS_ACTIONS_FOLDER,
  PassPlan,
  type Booking,
  type PassActivity,
} from './lib/passes';
export { Procedures, type ProcedureProgress, type RunOutcome } from './lib/procedures';
export {
  Alarm,
  ALARM_ACTIONS_FOLDER,
  AlarmLog,
  AlarmSource,
  type AlarmReport,
  type Severity,
} from './lib/alarms';
