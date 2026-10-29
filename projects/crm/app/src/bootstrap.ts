import { bootstrapMeridian } from '@meridian/shell';
import { FederationRuntime } from '@meridian/plugins';
import { studioOptions } from './app/studio';

/** Starts CRM Studio; `federation` loads the plugins installed from the Plugin Manager. */
export function start(federation: FederationRuntime): Promise<unknown> {
  return bootstrapMeridian(studioOptions(undefined, federation));
}
