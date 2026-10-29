import { defineModule, mergeLayers } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { SAMPLE_LAYER } from './samples/sample-actions';

/**
 * The `crm.studio` module: the application's own contributions. For now the Welcome document,
 * two sample views over sample data (Window › Sample Explorer and Sample Table), the
 * Tools › Samples tasks and the Sample Account template of File › New…; the CRM modules
 * arrive in Phase 9.
 */
export const studioModule = defineModule({
  id: 'crm.studio',
  displayName: 'Meridian CRM Studio',
  version: '0.1.0',
  dependencies: {
    'crm.actions': '^0.1.0',
    'crm.branding': '^0.1.0',
    'crm.data.memory': '^0.1.0',
    'crm.editor': '^0.1.0',
    'crm.explorer': '^0.1.0',
    'crm.model': '^0.1.0',
    'crm.navigator': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.options': '^0.1.0',
    'meridian.output': '^0.1.0',
    'meridian.plugins': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.resources': '^0.1.0',
    'meridian.shell': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  layer: mergeLayers(
    SAMPLE_LAYER,
    registerViews(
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
  ),
});
