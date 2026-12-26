import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { DefaultLookup, msg } from '@meridian/core';
import { CLOCK_RATES, MissionClock } from '@mc/model';

const clock = () => inject(DefaultLookup).lookup(MissionClock);

/** Mission › Pause Simulation. */
export const pauseAction = defineAction({
  id: 'mc.simulation.pause',
  category: 'Mission',
  displayName: msg('mc.simulation.pause'),
  description: msg('mc.simulation.pause.description'),
  icon: 'mc-pause',
  keybinding: 'Ctrl+Shift+Space',
  references: [
    { path: 'Menu/Mission', position: 100 },
    { path: 'Toolbars/Mission', position: 100 },
  ],
  checked: () => clock()?.paused() ?? false,
  perform: () => {
    const target = clock();
    target?.setPaused(!target.paused());
  },
});

/** Mission › Simulation Speed. */
export const speedAction = defineAction({
  id: 'mc.simulation.speed',
  category: 'Mission',
  displayName: msg('mc.simulation.speed'),
  icon: 'mc-speed',
  references: [{ path: 'Menu/Mission', position: 110 }],
  menuItems: () => {
    const target = clock();
    return CLOCK_RATES.map((rate) => ({
      id: String(rate),
      label: rate === 1 ? 'Real time' : `${String(rate)} times faster`,
      checked: target?.rate() === rate,
      run: () => target?.setRate(rate),
    }));
  },
  perform: () => undefined,
});

/** Mission › Faster: the next speed, then real time again. */
export const fasterAction = defineAction({
  id: 'mc.simulation.faster',
  category: 'Mission',
  displayName: msg('mc.simulation.faster'),
  description: msg('mc.simulation.faster.description'),
  icon: 'mc-speed',
  references: [{ path: 'Toolbars/Mission', position: 110 }],
  perform: () => {
    const target = clock();
    if (!target) return;
    const next = CLOCK_RATES[(CLOCK_RATES.indexOf(target.rate()) + 1) % CLOCK_RATES.length];
    target.setRate(next ?? 1);
  },
});
