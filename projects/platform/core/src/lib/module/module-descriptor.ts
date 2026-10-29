import { EnvironmentInjector, EnvironmentProviders, Provider, Signal, Type } from '@angular/core';
import { MessageBundleLoader, MessageParams, MessageRef } from '../i18n/message';
import { Logger } from '../logging/log-service';
import { Lookup, LookupKey } from '../lookup/lookup';
import { Preferences } from '../preferences/preferences';
import { LayerDefinition } from '../registry/layer';
import { parseVersion } from '../semver/semver';

/**
 * How a module gets enabled.
 *
 * - `regular`: enabled by the application or the user (the default).
 * - `autoload`: enabled only while an enabled module needs it, for API and library modules.
 * - `eager`: enabled as soon as everything it depends on is enabled, for bridges between features.
 */
export type ModuleActivation = 'regular' | 'autoload' | 'eager';

/**
 * A service a module registers in the default lookup (`@ServiceProvider`). Services are created
 * lazily, on first lookup, inside the module's injector, so they can use `inject()`.
 */
export interface ServiceRegistration<T = unknown> {
  /** Globally unique id that other registrations can name in `supersedes`. */
  readonly id?: string;
  /** The key consumers look the service up by. */
  readonly token: LookupKey<T>;
  readonly useClass?: Type<T>;
  readonly useFactory?: (context: ModuleContext) => T;
  readonly useValue?: T;
  /** Order among services for the same key, ascending. Unpositioned services come last. */
  readonly position?: number;
  /** Ids of registrations this one hides while its module is enabled. */
  readonly supersedes?: readonly string[];
}

/** Type-checks a {@link ServiceRegistration} against its token's type. */
export function service<T>(registration: ServiceRegistration<T>): ServiceRegistration<T> {
  return registration;
}

/**
 * A Meridian module: the equivalent of a NetBeans module manifest. Everything except the
 * lifecycle hooks is plain data, readable without running the module.
 */
export interface ModuleDescriptor {
  /** Code name base, e.g. `'com.acme.crm.explorer'`. */
  readonly id: string;
  readonly displayName: MessageRef;
  readonly description?: MessageRef;
  /** Specification version (semver): the version of the public API other modules depend on. */
  readonly version: string;
  /** Identifies the build. */
  readonly implementationVersion?: string;
  /** Default `'regular'`. */
  readonly activation?: ModuleActivation;
  /** Whether a regular module is enabled unless the user disables it. Default `true`. */
  readonly enabledByDefault?: boolean;
  /** Module id to semver range of the specification versions this module works with. */
  readonly dependencies?: Readonly<Record<string, string>>;
  /** If set, only these modules may depend on this one. */
  readonly friends?: readonly string[];
  /** Abstract capability names this module provides, e.g. `'crm.CustomerRepository'`. */
  readonly provides?: readonly string[];
  /** Capability names some enabled module must provide. */
  readonly requires?: readonly string[];
  /** Capability names that should be provided; a warning only. */
  readonly recommends?: readonly string[];
  /** Services for the default lookup. */
  readonly services?: readonly ServiceRegistration[];
  /** Angular providers for the module's own injector: DI inside the module. */
  readonly providers?: readonly (Provider | EnvironmentProviders)[];
  /** Contributions to the registry (`layer.xml`). */
  readonly layer?: LayerDefinition;
  /** Locale to lazily loaded message bundle. */
  readonly messages?: Readonly<Record<string, MessageBundleLoader>>;
  /** Called when the module is enabled, after its services, layer and messages are in place. */
  readonly activate?: (context: ModuleContext) => void | Promise<void>;
  /** Called once the main window is visible (or right after `activate` if it already is). */
  readonly onShowing?: (context: ModuleContext) => void;
  /** Asked before the application exits. Returning `false` vetoes the exit. */
  readonly canExit?: (context: ModuleContext) => boolean | Promise<boolean>;
  /** Called when the module is disabled or the application exits. */
  readonly deactivate?: (context: ModuleContext) => void | Promise<void>;
}

/** What a module gets from the platform while it is enabled. */
export interface ModuleContext {
  readonly id: string;
  readonly descriptor: ModuleDescriptor;
  /** The module's own injector (the class-loader analogue). Destroyed when the module is disabled. */
  readonly injector: EnvironmentInjector;
  readonly logger: Logger;
  /** Preferences namespaced to this module. */
  readonly preferences: Preferences;
  /** The default lookup: services of all enabled modules. */
  readonly lookup: Lookup;
  /** Access to localized messages. */
  messages(): ModuleMessages;
}

/** Localized message access for a module. */
export interface ModuleMessages {
  /** A live, formatted message. */
  text(key: string, params?: MessageParams): Signal<string>;
  /** The message formatted now. */
  format(key: string, params?: MessageParams): string;
}

const MODULE_ID = /^[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)*$/;

/**
 * Declares a module. Checks the descriptor's shape and returns it unchanged.
 *
 * @throws Error if the id or version is malformed.
 */
export function defineModule(descriptor: ModuleDescriptor): ModuleDescriptor {
  if (!MODULE_ID.test(descriptor.id)) {
    throw new Error(
      `Invalid module id "${descriptor.id}". Use dot-separated names such as "com.acme.crm.explorer".`,
    );
  }
  if (!parseVersion(descriptor.version)) {
    throw new Error(
      `Module "${descriptor.id}" has an invalid version "${descriptor.version}". Use semver, e.g. "1.0.0".`,
    );
  }
  return descriptor;
}
