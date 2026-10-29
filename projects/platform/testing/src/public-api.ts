/*
 * Public API surface of @meridian/testing.
 */

export {
  createTestPlatform,
  type TestPlatform,
  type TestPlatformOptions,
} from './lib/test-platform';
export {
  descriptorMismatches,
  expectDescriptorMatchesPackage,
  MODULE_SCOPES,
  moduleIdOf,
  type PackageManifest,
} from './lib/descriptor-check';
export { testingModule } from './lib/testing-module';
