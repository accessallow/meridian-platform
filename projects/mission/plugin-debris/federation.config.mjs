import {
  mappingsFromWorkspace,
  fromPackageJson,
  withNativeFederation,
} from '@angular-architects/native-federation/config';

/**
 * The `mc.debris` remote plugin (ADR 037). It exposes its module descriptor as `./plugin`.
 * Angular, the CDK, RxJS, the `@meridian/*` libraries, `@mc/model` and `@mc/orbit` are shared
 * singletons: at runtime the plugin uses the instances of Mission Control.
 */
export default withNativeFederation({
  name: 'mc-debris',

  exposes: {
    './plugin': './projects/mission/plugin-debris/src/plugin.ts',
  },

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
    // Part of @mc/orbit, as in the host.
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
