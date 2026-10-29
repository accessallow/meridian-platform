// Clean: spec files may use devDependencies, including @meridian/testing.
import { harness } from '@meridian/testing';
import { ok } from './ok';

export const spec = [harness, ok];
