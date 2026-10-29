// Violation: deep import through the package name.
import { internal } from '@meridian/alpha/src/lib/internal';

export const viaDeepPackagePath = internal;
