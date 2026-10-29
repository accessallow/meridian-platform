import { EnvironmentProviders, Provider, ProviderToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ContributionRegistry,
  DefaultLookup,
  GlobalContext,
  I18nService,
  LifecycleManager,
  LogService,
  memoryStorage,
  MeridianPlatform,
  ModuleDescriptor,
  ModuleManager,
  PlatformOptions,
  provideMeridianPlatform,
  StartupReport,
  StorageService,
} from '@meridian/core';

/** Options for {@link createTestPlatform}. */
export interface TestPlatformOptions extends Partial<Omit<PlatformOptions, 'modules'>> {
  /** The modules to install and enable. Default: none. */
  readonly modules?: readonly ModuleDescriptor[];
  /** Extra providers for the test injector. */
  readonly providers?: readonly (Provider | EnvironmentProviders)[];
  /** Whether to run `MeridianPlatform.start()`. Default `true`. */
  readonly start?: boolean;
  /** Whether to call `markShowing()` after starting. Default `false`. */
  readonly showing?: boolean;
}

/** A booted, headless platform for unit tests. */
export interface TestPlatform {
  readonly platform: MeridianPlatform;
  readonly modules: ModuleManager;
  readonly lookup: DefaultLookup;
  readonly registry: ContributionRegistry;
  readonly globalContext: GlobalContext;
  readonly lifecycle: LifecycleManager;
  readonly i18n: I18nService;
  readonly log: LogService;
  readonly storage: StorageService;
  /** The startup report, or `null` if the platform was not started. */
  readonly report: StartupReport | null;
  /** Injects from the platform's injector. */
  readonly inject: <T>(token: ProviderToken<T>) => T;
}

/**
 * Boots a headless platform with the given modules through Angular's `TestBed`, for unit tests
 * of modules. Defaults suit tests: in-memory storage, no unload guard, and logs recorded at every
 * level in `log.records` but not printed.
 *
 * @example
 * const { lookup } = await createTestPlatform({ modules: [crmModelModule, crmDataMemoryModule] });
 * expect(lookup.lookup(CustomerRepository)).not.toBeNull();
 */
export async function createTestPlatform(options: TestPlatformOptions = {}): Promise<TestPlatform> {
  const {
    modules = [],
    providers = [],
    start = true,
    showing = false,
    ...platformOptions
  } = options;
  TestBed.configureTestingModule({
    providers: [
      provideMeridianPlatform({
        storage: memoryStorage(),
        unloadGuard: false,
        logLevel: 'debug',
        logSinks: [],
        ...platformOptions,
        modules,
      }),
      ...providers,
    ],
  });
  const platform = TestBed.inject(MeridianPlatform);
  const report = start ? await platform.start() : null;
  if (start && showing) platform.markShowing();
  return {
    platform,
    modules: platform.modules,
    lookup: platform.lookup,
    registry: platform.registry,
    globalContext: platform.globalContext,
    lifecycle: platform.lifecycle,
    i18n: platform.i18n,
    log: platform.log,
    storage: platform.storage,
    report,
    inject: (token) => TestBed.inject(token),
  };
}
