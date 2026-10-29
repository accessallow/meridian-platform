import {
  mappingsFromWorkspace,
  shareAll,
  withNativeFederation,
} from '@angular-architects/native-federation/config';

/**
 * The `crm.reports` remote plugin (ADR 014). It exposes its module descriptor as `./plugin`.
 * Angular, the CDK, RxJS and the `@meridian/*` libraries are shared singletons: at runtime the
 * plugin uses the host's instances, so it sees the host's Lookup, registry and services.
 */
export default withNativeFederation({
  name: 'crm-reports',

  exposes: {
    './plugin': './projects/crm/plugin-reports/src/plugin.ts',
  },

  shared: shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),

  sharedMappings: mappingsFromWorkspace({ singleton: true })
    .filter(['@meridian/*', '@crm/*'])
    .get(),

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
    'es-module-shims',
    '@angular/localize',
    /^@angular\/cdk\/schematics/,
  ],

  features: {
    ignoreUnusedDeps: true,
    denseChunking: true,
    denseExternals: true,
    integrityHashes: true,
    strictImports: false,
  },
});
