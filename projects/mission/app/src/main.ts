import { initFederation } from '@angular-architects/native-federation';

// Mission Control is a Native Federation host (ADR 014): set up the shared singletons first, then
// start the application, handing it the federation runtime for loading plugins.
initFederation('federation.manifest.json', { hostRemoteEntry: { url: './remoteEntry.json' } })
  .then((federation) => import('./bootstrap').then((m) => m.start(federation)))
  .catch((error: unknown) => {
    console.error(error);
  });
