import { WindowManager } from '@meridian/windows';
import { TelemetryChannel } from '@mc/model';

/** The id of the view with one large chart. Each channel has its own instance. */
export const CHART_VIEW = 'mc.chartView';

/** Opens the chart of a channel, or activates it if it is open. */
export function openChart(windows: WindowManager, channel: TelemetryChannel): Promise<unknown> {
  return windows.open(CHART_VIEW, { key: `${channel.satellite.id}/${channel.point.id}` });
}
