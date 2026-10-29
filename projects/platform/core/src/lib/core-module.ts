import { defineModule } from './module/module-descriptor';

/**
 * The `meridian.core` module. The runtime container itself is not a module, but core is one so
 * that every other module can declare its dependency on the core API version.
 */
export const coreModule = defineModule({
  id: 'meridian.core',
  displayName: 'Meridian Core',
  description:
    'Module system, Lookup, contribution registry, lifecycle, storage, i18n and logging.',
  version: '0.1.0',
});
