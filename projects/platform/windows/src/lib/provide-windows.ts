import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { VIEW_OPENER } from './view';
import { WindowManager } from './window-manager';

/** Provides the window manager next to the platform. The shell calls this. */
export function provideMeridianWindows(): EnvironmentProviders {
  return makeEnvironmentProviders([
    WindowManager,
    { provide: VIEW_OPENER, useExisting: WindowManager },
  ]);
}
