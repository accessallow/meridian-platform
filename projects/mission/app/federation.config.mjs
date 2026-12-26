import {
  mappingsFromWorkspace,
  shareAll,
  withNativeFederation,
} from '@angular-architects/native-federation/config';

/**
 * Mission Control as a Native Federation host (ADR 004, ADR 014). Angular, the CDK, RxJS and every
 * `@meridian/*` library are shared singletons, so remote plugins see the same Lookup, registry
 * and services. Only the entry points the host uses are shared.
 */
export default withNativeFederation({
  name: 'mission-control',

  shared: shareAll({ singleton: true, strictVersion: true, requiredVersion: 'auto' }),

  sharedMappings: mappingsFromWorkspace({ singleton: true }).filter(['@meridian/*', '@mc/*']).get(),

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
