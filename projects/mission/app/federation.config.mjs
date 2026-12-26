import {
  mappingsFromWorkspace,
  fromPackageJson,
  withNativeFederation,
} from '@angular-architects/native-federation/config';

/**
 * Mission Control as a Native Federation host (ADR 004, ADR 014). Angular, the CDK, RxJS and every
 * `@meridian/*` library are shared singletons, so remote plugins see the same Lookup, registry
 * and services. Only the entry points the host uses are shared.
 */
export default withNativeFederation({
  name: 'mission-control',

  // Every Angular entry point, so that a plugin may use one that the host does not (ADR 037).
  shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
    .patch(['@angular/*'], { includeSecondaries: { keepAll: true } })
    .get(),

  sharedMappings: mappingsFromWorkspace({ singleton: true }).filter(['@meridian/*', '@mc/*']).get(),

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
    'es-module-shims',
    // Bundled with the modules that use them, so that unused parts are left out and three.js
    // loads only with the globe.
    'satellite.js',
    /^three/,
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
