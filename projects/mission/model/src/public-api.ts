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
export {
  CommandLog,
  registerScreens,
  SCREENS_FOLDER,
  type LogEntry,
  type ScreenRegistration,
} from './lib/screens';
export {
  Exercises,
  SatelliteSystems,
  type AttitudeState,
  type AxisState,
  type BurnOption,
  type BurnStage,
  type CellState,
  type ChargeForecast,
  type Exercise,
  type FileState,
  type LinkTerm,
  type LoadState,
  type ManoeuvreState,
  type PowerState,
  type RadioState,
  type RecordedFile,
  type RecorderState,
  type RecoveryState,
  type SatelliteEvent,
  type SensorState,
  type SettingState,
  type SheddingLevel,
  type UnitCondition,
  type UnitState,
  type WheelState,
  type ZoneState,
} from './lib/systems';
