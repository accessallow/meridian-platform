# Writing a plugin

A plugin is a module built and served separately, listed in a catalogue, and installed by users
at runtime from **Tools › Plugins**: the NetBeans update centre and `.nbm`. Meridian uses Native
Federation (ADR 004, ADR 014). `projects/crm/plugin-reports` is a complete example.

## 1. Create a remote project

Generate an Angular application and make it a Native Federation remote:

```bash
npx ng generate application my-plugin --project-root=projects/acme/my-plugin --prefix=acme --ssr=false
npx ng g @angular-architects/native-federation:init --project my-plugin --port 4320 --type remote
```

Then copy `projects/crm/plugin-reports/federation.config.mjs`. What matters:

```js
export default withNativeFederation({
  name: 'acme-my-plugin',
  exposes: { './plugin': './projects/acme/my-plugin/src/plugin.ts' },
  shared: fromPackageJson({ singleton: true, strictVersion: true, requiredVersion: 'auto' })
    .patch(['@angular/*'], { includeSecondaries: { keepAll: true } })
    .get(),
  sharedMappings: mappingsFromWorkspace({ singleton: true })
    .filter(['@meridian/*', '@crm/*'])
    .get(),
  features: { ignoreUnusedDeps: true, integrityHashes: true },
});
```

Everything is a **shared singleton**: the plugin runs on the host's Angular and the host's
`@meridian/*` instances, so it sees the same Lookup, registry and services. Share the same way in the
host and the plugin: `keepAll` shares the Angular entry points that only one of them uses.

## 2. Export the module descriptor

```ts
// src/plugin.ts
export const plugin = defineModule({
  id: 'acme.myplugin',
  displayName: 'My Plugin',
  version: '1.0.0',
  dependencies: { 'meridian.core': '^0.1.0', 'meridian.windows': '^0.1.0' },
  layer: registerViews({ id: 'acme.myplugin.view', component: () => import('./view').then((m) => m.MyView), … }),
});
```

A plugin can contribute anything a bundled module can: views, actions, menus, options panels,
roles, Quick Search providers, MultiView elements on another module's file types, services.
Keep contributions lazy so installing is cheap.

## 3. Publish a catalogue

```json
{
  "plugins": [
    {
      "id": "acme.myplugin",
      "version": "1.0.0",
      "displayName": "My Plugin",
      "description": "What it does.",
      "provider": "Acme",
      "licence": { "name": "MIT", "text": "…" },
      "dependencies": { "meridian.core": "^0.1.0", "meridian.windows": "^0.1.0" },
      "remoteEntry": "my-plugin/remoteEntry.json",
      "exposedModule": "./plugin",
      "integrity": "sha384-…"
    }
  ]
}
```

- `remoteEntry` must be on the catalogue's origin.
- `integrity` is the SRI hash of the built `remoteEntry.json`. Compute it in your release
  pipeline; `tools/plugins.mjs` shows how.
- `id`, `version` and `dependencies` must match the descriptor.
- A static host needs no server of yours: put the plugin's files and the catalogue beside the
  application, as `npm run build` does for Mission Control and `projects/mission/plugin-debris` (ADR 037).
- Files published anew at the same address are taken at the next start, once the catalogue lists their
  hash. Give a new version its own address if users should decide when to update.

## 4. Allow the catalogue in the application

```ts
bootstrapMeridian({ catalogs: ['https://plugins.acme.com/catalog.json'], … });
```

The host passes its federation runtime to the plugin loader (see
`projects/crm/app/src/main.ts`).

## 5. Test it

- Unit-test the plugin's components like any module, with `createTestPlatform`.
- End to end, serve it next to the host (Playwright can start both) and install it from the
  Plugin Manager, as `e2e/plugins.spec.ts` does.

## What users get

Install (with a dependency preview and the licence), Enable, Disable, Update and Uninstall,
without a page reload. Installed plugins load again at every startup. Read
[Plugin security](security.md) before publishing a catalogue.
