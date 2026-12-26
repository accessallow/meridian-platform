import { FederationRuntime } from '@meridian/plugins';
import { bootstrapMeridian } from '@meridian/shell';
import { missionOptions } from './app/mission';

/** Starts Mission Control; `federation` loads the plugins installed from the Plugin Manager. */
export function start(federation: FederationRuntime): Promise<unknown> {
  return bootstrapMeridian(missionOptions(undefined, federation));
}
