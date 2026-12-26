# Plugin security

Meridian plugins are JavaScript modules loaded at runtime with Native Federation (ADR 014). A
plugin runs in the application's page with the application's privileges: it can read the
application's data, call its services and change its UI. This page describes what the platform
does to decide which code may run, and what a deployment must add.

## The trust model

**Only allow-listed catalogues are trusted.** The application names its catalogues:

```ts
bootstrapMeridian({ catalogs: ['https://plugins.example.com/catalog.json'], … });
```

`PluginService` reads only these URLs. Anything not listed in one of them cannot be installed.
Installed plugins whose catalogue is later removed from the allow-list are not loaded at the next
startup. A catalogue is an endorsement: whoever controls a listed catalogue can run code in the
application.

**A plugin's code must come from its catalogue's origin.** `readCatalogue` skips entries whose
`remoteEntry` is on another origin. A compromised CDN outside that origin therefore cannot
substitute code.

**Every entry carries an integrity hash.** `integrity` is a subresource-integrity value
(`sha384-…`) of the plugin's `remoteEntry.json`.

- The loader fetches the remote entry, computes its digest with Web Crypto, and refuses the
  plugin if it differs.
- The hash is checked before any of the plugin's code is imported, at install and at every
  startup.
- When an installed plugin no longer fits its stored hash, its catalogue is read again. If that lists
  another hash, the present files are checked against it and loaded (ADR 037). If not, the plugin is
  refused.
- The remote entry lists the plugin's chunks. Native Federation's `integrityHashes` feature adds
  hashes for them, so the chain of trust runs from the catalogue to each file.

**The loaded module must be the one listed.** The descriptor a plugin exports must have the
catalogue entry's id and version; otherwise loading fails.

**The user consents.** Installing shows what will be installed and enabled, and each plugin's
licence, which the user must accept.

## What the platform does not do

- **No sandbox.** Plugins are not isolated from the application or from each other. Code review
  of plugins, and control of the catalogue, is what keeps malicious code out.
- **No code signing.** Integrity hashes prove that the files match the catalogue, not who wrote
  them. A signed catalogue (for example a detached signature verified with a public key built
  into the application) would add publisher authenticity.
- **No unloading.** Uninstalling disables a plugin's module and removes its contributions and
  services. JavaScript already evaluated stays in memory until the page reloads.

## Deployment checklist

1. Serve the application, the catalogues and the plugins over **HTTPS** only.
2. Allow-list catalogues on origins you control. Keep the list in the application build, not in
   user-editable settings.
3. Generate catalogue integrity hashes from the files you publish, in the release pipeline.
   `tools/plugins.mjs` shows how: SHA-384 of each `remoteEntry.json`.
4. Set a **Content Security Policy**. For example:

   ```text
   default-src 'self';
   script-src 'self' https://plugins.example.com;
   connect-src 'self' https://plugins.example.com;
   worker-src 'self' blob:;
   style-src 'self' 'unsafe-inline';
   img-src 'self' data:;
   ```

   - `connect-src` must allow the catalogue and plugin origins, because the loader fetches the
     remote entry to check its hash.
   - `worker-src blob:` is needed only if you use `runInWorker` (ADR 011).
   - `'unsafe-inline'` styles cover Angular's component styles; drop it if you use a CSP nonce.

5. Serve plugin files with `Cache-Control` that matches your release process. A changed file
   with a cached, outdated catalogue fails the integrity check, which is safe but blocks the
   plugin.
6. Review every plugin version before adding it to a catalogue, and keep the catalogue under
   change control.

## Reporting a problem

Plugin-load failures are logged under `meridian.plugins`, shown as "Failed to load" in the
Plugin Manager, and appear in the log for diagnosis. An integrity failure always means the
published files and the catalogue disagree: investigate before republishing either.
