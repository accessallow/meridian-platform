import {
  mappingsFromWorkspace,
  fromPackageJson,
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

  // Every Angular entry point, so that a plugin may use one that the host does not (ADR 037).
  shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
    .patch(['@angular/*'], { includeSecondaries: { keepAll: true } })
    .get(),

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
