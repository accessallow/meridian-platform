/*
 * Public API surface of @meridian/core.
 */

// Lookup
export {
  capability,
  isCapabilityToken,
  isLookupProvider,
  lookupKeyName,
  LookupBase,
  type CapabilityToken,
  type ClassKey,
  type Lookup,
  type LookupKey,
  type LookupProvider,
  type LookupResult,
} from './lib/lookup/lookup';
export { AbstractLookup, InstanceContent, type ContentEntry } from './lib/lookup/instance-content';
export { ProxyLookup } from './lib/lookup/proxy-lookup';
export { Lookups } from './lib/lookup/lookups';
export { GlobalContext } from './lib/lookup/global-context';
export {
  defaultLookup,
  injectLookup,
  lookupSignal,
  provideFromLookup,
  type InjectLookupOptions,
} from './lib/lookup/lookup-inject';

// Module system
export {
  defineModule,
  service,
  type ModuleActivation,
  type ModuleContext,
  type ModuleDescriptor,
  type ModuleMessages,
  type ServiceRegistration,
} from './lib/module/module-descriptor';
export {
  resolveModules,
  type EnableReason,
  type ModuleDiagnostic,
  type ModuleDiagnosticCode,
  type Resolution,
} from './lib/module/resolver';
export { DefaultLookup } from './lib/module/default-lookup';
export {
  MODULE_CONTEXT,
  ModuleManager,
  type ApplyOptions,
  type ModuleChange,
  type ModuleChangePlan,
  type ModuleChangeResult,
  type ModuleDisableGuard,
  type ModuleInfo,
  type ModuleState,
} from './lib/module/module-manager';
export {
  compareVersions,
  isValidRange,
  parseVersion,
  satisfies,
  type Version,
} from './lib/semver/semver';

// Contribution registry
export {
  mergeLayers,
  registryPath,
  USER_CONTRIBUTOR,
  type LayerDefinition,
  type LayerEntry,
  type ResolvedEntry,
  type UserEntry,
} from './lib/registry/layer';
export {
  ContributionRegistry,
  type ContributionFolder,
} from './lib/registry/contribution-registry';
export { UserOverlay, type FolderOverlay, type OverlayData } from './lib/registry/user-overlay';
export { FolderLookup } from './lib/registry/folder-lookup';
export { ContributionInspector } from './lib/registry/contribution-inspector';
export { ContributionOutlet } from './lib/registry/contribution-outlet';

// Lifecycle
export {
  EXIT_HANDLER,
  ExitGuard,
  PLUGIN_CATALOGS,
  StartupTask,
  LifecycleManager,
  type UnloadTarget,
} from './lib/lifecycle/lifecycle-manager';
export { StatusDisplayer, type StatusTextOptions } from './lib/lifecycle/status-displayer';

// Storage
export { StorageService } from './lib/storage/storage-service';
export { MemoryStorage, memoryStorage } from './lib/storage/memory-storage';
export {
  defaultStorage,
  IndexedDbStorage,
  indexedDbStorage,
  type IndexedDbStorageOptions,
} from './lib/storage/indexed-db-storage';

// Preferences
export {
  Preferences,
  PreferencesService,
  type Preference,
  type PreferenceListener,
} from './lib/preferences/preferences';

// i18n
export {
  isLocalizedMessage,
  msg,
  type LocalizedMessage,
  type MessageBundle,
  type MessageBundleLoader,
  type MessageParams,
  type MessageRef,
} from './lib/i18n/message';
export { formatMessage, MessageFormatError } from './lib/i18n/icu';
export { I18N_OPTIONS, I18nService, type I18nOptions } from './lib/i18n/i18n-service';
export { MessagePipe } from './lib/i18n/message-pipe';

// Logging
export {
  consoleLogSink,
  LOG_OPTIONS,
  LogService,
  type Logger,
  type LogLevel,
  type LogOptions,
  type LogRecord,
  type LogSink,
} from './lib/logging/log-service';

// Platform
export {
  MeridianPlatform,
  PLATFORM_OPTIONS,
  provideMeridianPlatform,
  type PlatformOptions,
  type StartupPhase,
  type StartupProgress,
  type StartupReport,
} from './lib/platform/meridian-platform';
export { coreModule } from './lib/core-module';
