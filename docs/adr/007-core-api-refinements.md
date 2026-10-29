# ADR 007: Core API refinements

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Phase 1 implements the contracts in the specification's "Core API design" sections 1 to 3 (module
system, Lookup, contribution registry) plus lifecycle, storage, i18n, logging and the test harness.
A few contracts had to be refined to work in Angular, or were left open. The specification asks for an
ADR whenever a name or shape changes.

## Decision

### Messages: `msg()` returns data, not a signal

The specification says `msg('key', params)` "returns a signal", but it also uses `msg()` at module top
level inside descriptors (`displayName: msg('crm.delete')`), where there is no injection context and no
platform. So:

- `msg(key, params?, fallback?)` returns a `LocalizedMessage`, which is plain data.
- `MessageRef = LocalizedMessage | string`. A plain string is literal text, which keeps the
  "hello module" path simple.
- `I18nService.text(ref, params?)` returns the `Signal<string>`. `I18nService.format()` formats now,
  tracking signals when read inside a reactive context. The impure `mpMessage` pipe formats in
  templates. `ModuleContext.messages()` gives `text(key)` and `format(key)`.
- Message keys are global and prefixed with the module id by convention. When two modules define a
  key, the module enabled later wins and a warning is logged. `setOverrides()` (branding) beats every
  module. Locale fallback goes `de-CH`, then `de`, then the default locale, then the message's fallback,
  then the key. Parameter values may be signals.
- ICU support is implemented in core (`formatMessage`), with no dependency: arguments, `number`,
  `date` and `time`, `plural` (`=N`, `offset:`, `#`), `selectordinal` and `select`, nesting, and
  apostrophe quoting.

### Module descriptor additions

`ModuleDescriptor` gains three optional fields:

- `description`, for the Plugin Manager.
- `enabledByDefault`, so `crm.data.rest` can ship disabled.
- `providers`, Angular providers for the module's own injector ("DI inside a module").

`ModuleContext` also exposes `lookup`, the default lookup.

### Lookup semantics

- **Capability tokens are interned by name.** `capability('x')` always returns the same token, so a
  separately built plugin shares keys with the host, and `provides: ['x']` strings match the token.
- **Lookups are reactive by construction.** Every implementation's `lookupAll` reads signals, so any
  lookup call inside a `computed`, effect or template is tracked. `result(key)` is cached per key, and
  its `instances` signal uses identity-based array equality, so it notifies only when the matching set
  or its order changes.
- `ProxyLookup` returns an object found in several delegates once, at its first position.
- `InstanceContent.add` of an object that is already present merges its capabilities and keeps its
  position.
- `defaultLookup()`, `injectLookup()`, `lookupSignal()` and `Lookups.forPath()` use `inject()`, so
  they need an injection context unless a lookup or registry is passed explicitly. There is no global
  platform singleton, so several platforms can coexist, for example in tests.
- `injectLookup(key)` throws when nothing matches. `{ optional: true }` returns `null` instead.
- `provideFromLookup(token, key)` resolves once, when the token is first injected. Code that must follow
  a replaced service uses `lookupSignal()`.

### Services

- A registration matches by its **declared token**, not by the implementation class. A class token also
  matches lookups for its superclasses. This keeps services lazy: nothing is created to answer
  `instanceof`.
- `useClass` classes are providers of the module's injector, so they can `inject()` and get
  `ngOnDestroy` when the module is disabled. `useFactory` runs in the module's injection context.
- `supersedes` lists registration `id`s. `DefaultLookup.superseded()` reports what is hidden.
- A service whose creation throws is logged and left out, and its consumers keep working.

### `Lookups.forPath(folder, registry?)`

Class keys match instances with `instanceof`, which means creating them. Capability tokens match the
entry attribute `instanceOf` (a string or string array), which needs no instance, just like NetBeans'
`instanceOf` attribute. Asynchronous instances appear in the lookup, and its live results, once loaded.

### Registry merge rules

- Entries with the same id in a folder merge. Attributes merge shallowly in module order, and the later
  contributor's `position`, `ref` and `instance` win.
- An entry with only `id` and `hidden` is a hiding marker and is not listed.
- Links (`ref`) take the target's attributes and instance, overridden by their own attributes. Broken
  or cyclic links are dropped with a warning.
- Order is by ascending position, then contribution order. Unpositioned entries come last.
- The user overlay records, per folder, `hidden`, `order`, `added` (plain-data entries, usually links)
  and `attrs` overrides. It is stored at `meridian.registry/overlay` and survives modules coming and
  going.

### Module resolution and runtime changes

- The **requested** set is the default-enabled regular modules plus the user's choices, which are
  stored at `meridian.modules/overrides`.
- Enabling a module pulls in its regular and autoload dependencies, and autoload providers of
  capabilities it `requires`. `ModuleManager.plan()` previews this, for the Plugin Manager.
- Disabling a module removes from the requested set every module that depends on it. A module that
  `requires` a capability whose only provider is disabled is refused, but stays requested, so it returns
  when a provider does.
- Eager modules cannot be disabled directly; they follow their dependencies.
- `friends` is enforced at resolution: a non-friend cannot depend on the module.
- If `activate` throws, the module rolls back (contributions removed, injector destroyed), and every
  module depending on it is not enabled. The next change retries it.
- Changes are serialised. `ModuleDisableGuard`s can veto a change that disables modules. The window
  system will use this to ask views' `canClose`.

### Preferences live in core

`ModuleContext` must provide namespaced preferences, and core cannot depend on `@meridian/options`. So
`Preferences` and `PreferencesService.forModule(id)` (not a static `Preferences.forModule`) live in
core. Phase 7 builds the Options dialog on top of them. A preference is typed by its default value. A
stored value of a different primitive type is ignored.

### Lifecycle

- `ExitGuard` is a capability that modules register as a service. The `SavableRegistry` (Phase 6) will
  register one.
- `exit()` asks modules' `canExit` (last enabled first), then the guards. Only then does it disable
  everything and call `onExit`.
- A `canExit` that throws is logged and ignored, so a broken module cannot trap the user.
- `beforeunload` cannot await anything, so the unload guard asks only the synchronous
  `ExitGuard.hasUnsavedChanges()`.

### Smaller decisions

- **Semver** is a small built-in implementation covering npm range syntax, so federated plugins have no
  extra shared dependency.
- **`StorageService.get` returns `unknown`.** Callers validate stored data instead of trusting a type
  parameter. Values must be structured-cloneable. IndexedDB uses one object store keyed by
  `[namespace, key]`.
- **`LogService`** keeps the last 500 records in a signal for the future output window and exception
  reporter. Logging is safe inside a `computed`.
- **`MeridianPlatform.start()`** performs the first half of the specified startup sequence: load
  persisted state, then resolve and activate modules, with progress reported to the splash screen. The
  shell restores the layout, shows the window and calls `markShowing()` (`onShowing`).
- **The descriptor–`package.json` check** (`expectDescriptorMatchesPackage` in `@meridian/testing`)
  runs in each library's `<name>-module.spec.ts`, as ADR 003 planned.

## Consequences

- Platform library descriptors are minimal for now, with no activation type chosen. Each phase decides
  its library's activation type and contributions when the library gets real code.
- The DI helpers' reliance on injection contexts is documented in their TSDoc. Calling them outside an
  injection context fails with Angular's standard error.
