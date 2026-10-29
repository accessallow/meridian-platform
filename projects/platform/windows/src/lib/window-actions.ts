import { inject } from '@angular/core';
import { ActionDefinition, defineAction } from '@meridian/actions';
import { I18nService, msg } from '@meridian/core';
import { modeOf } from './layout/layout';
import { WindowManager } from './window-manager';

const windows = () => inject(WindowManager);

/** The mode kind of the active view, or `null`. Reads signals. */
function activeKind(): string | null {
  const manager = windows();
  const active = manager.active();
  const mode = active ? modeOf(manager.layout(), active) : null;
  return mode ? (manager.layout().modes[mode]?.kind ?? null) : null;
}

export const closeAllDocumentsAction = defineAction({
  id: 'meridian.windows.closeAllDocuments',
  category: 'Window',
  displayName: msg('meridian.windows.closeAllDocuments'),
  keybinding: 'Ctrl+Alt+Shift+W',
  references: [{ path: 'Menu/Window', position: 1100 }],
  enabledWhen: () =>
    windows()
      .instances()
      .some((i) => windows().layout().modes[i.mode]?.kind === 'editor'),
  perform: () =>
    windows()
      .closeDocuments()
      .then(() => undefined),
});

export const closeOtherDocumentsAction = defineAction({
  id: 'meridian.windows.closeOtherDocuments',
  category: 'Window',
  displayName: msg('meridian.windows.closeOtherDocuments'),
  references: [{ path: 'Menu/Window', position: 1110 }],
  enabledWhen: () => activeKind() === 'editor',
  perform: () =>
    windows()
      .closeDocuments(windows().active() ?? undefined)
      .then(() => undefined),
});

export const maximizeAction = defineAction({
  id: 'meridian.windows.maximize',
  category: 'Window',
  displayName: msg('meridian.windows.maximize'),
  icon: 'maximize',
  keybinding: 'Shift+Escape',
  references: [{ path: 'Menu/Window', position: 1200 }],
  enabledWhen: () => activeKind() === 'editor' || activeKind() === 'view',
  checked: () => windows().layout().maximized !== null,
  perform: () => {
    windows().toggleMaximize();
  },
});

export const minimizeAction = defineAction({
  id: 'meridian.windows.minimize',
  category: 'Window',
  displayName: msg('meridian.windows.minimize'),
  icon: 'minimize',
  references: [{ path: 'Menu/Window', position: 1210 }],
  enabledWhen: () => activeKind() === 'view' || activeKind() === 'floating',
  perform: () => {
    const active = windows().active();
    if (active) windows().minimize(active);
  },
});

export const floatAction = defineAction({
  id: 'meridian.windows.float',
  category: 'Window',
  displayName: msg('meridian.windows.float'),
  references: [{ path: 'Menu/Window', position: 1220 }],
  enabledWhen: () => activeKind() === 'editor' || activeKind() === 'view',
  perform: () => {
    const active = windows().active();
    if (active) windows().float(active);
  },
});

export const dockAction = defineAction({
  id: 'meridian.windows.dock',
  category: 'Window',
  displayName: msg('meridian.windows.dock'),
  icon: 'restore',
  references: [{ path: 'Menu/Window', position: 1230 }],
  enabledWhen: () => activeKind() === 'floating' || activeKind() === 'sliding',
  perform: () => {
    const active = windows().active();
    if (active) windows().dock(active);
  },
});

// Browsers reserve Ctrl+Tab and Ctrl+PageUp/PageDown for switching tabs.
export const nextWindowAction = defineAction({
  id: 'meridian.windows.next',
  category: 'Window',
  displayName: msg('meridian.windows.next'),
  keybinding: 'Ctrl+F6',
  references: [{ path: 'Menu/Window', position: 1300 }],
  enabledWhen: () => windows().instances().length > 0,
  perform: () => {
    windows().cycle(1);
  },
});

export const previousWindowAction = defineAction({
  id: 'meridian.windows.previous',
  category: 'Window',
  displayName: msg('meridian.windows.previous'),
  keybinding: 'Ctrl+Shift+F6',
  references: [{ path: 'Menu/Window', position: 1310 }],
  enabledWhen: () => windows().instances().length > 0,
  perform: () => {
    windows().cycle(-1);
  },
});

/** Window › Roles: one checkbox per role. */
export const rolesAction = defineAction({
  id: 'meridian.windows.roles',
  category: 'Window',
  displayName: msg('meridian.windows.roles'),
  references: [{ path: 'Menu/Window', position: 1400 }],
  menuItems: () => {
    const manager = windows();
    const i18n = inject(I18nService);
    return manager.roles().map((role) => ({
      id: `role-${role.id}`,
      label: i18n.format(role.displayName),
      checked: manager.role() === role.id,
      run: () => manager.setRole(role.id),
    }));
  },
  perform: () => undefined,
});

export const resetWindowsAction = defineAction({
  id: 'meridian.windows.reset',
  category: 'Window',
  displayName: msg('meridian.windows.reset'),
  references: [{ path: 'Menu/Window', position: 1500 }],
  perform: () => windows().reset(),
});

/** Every window-system action. */
export const WINDOW_ACTIONS: readonly ActionDefinition[] = [
  closeAllDocumentsAction,
  closeOtherDocumentsAction,
  maximizeAction,
  minimizeAction,
  floatAction,
  dockAction,
  nextWindowAction,
  previousWindowAction,
  rolesAction,
  resetWindowsAction,
];
