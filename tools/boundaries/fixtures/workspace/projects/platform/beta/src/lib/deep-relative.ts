// Violation: relative path to another project's private file.
import { internal } from '../../../alpha/src/lib/internal';

export const viaDeepRelativePath = internal;
