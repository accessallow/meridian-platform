import { defineModule } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/**
 * The `crm.studio` module: the application's own contributions. For now the Welcome document
 * and two sample views over sample data (Window › Sample Explorer and Sample Table); the CRM
 * modules arrive in Phase 9.
 */
export const studioModule = defineModule({
  id: 'crm.studio',
  displayName: 'Meridian CRM Studio',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.shell': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  layer: registerViews(
    {
      id: 'crm.welcome',
      component: () => import('./welcome/welcome-view').then((m) => m.WelcomeView),
      mode: 'editor',
      displayName: 'Welcome',
      icon: 'info',
      openAtStartup: true,
      menuPath: 'Menu/Help',
      menuPosition: 10,
    },
    {
      id: 'crm.sampleExplorer',
      component: () => import('./samples/sample-views').then((m) => m.SampleExplorerView),
      mode: 'explorer',
      displayName: 'Sample Explorer',
      icon: 'folder',
      menuPosition: 300,
    },
    {
      id: 'crm.sampleTable',
      component: () => import('./samples/sample-views').then((m) => m.SampleTableView),
      mode: 'editor',
      displayName: 'Sample Table',
      icon: 'file',
      menuPosition: 310,
    },
  ),
});
