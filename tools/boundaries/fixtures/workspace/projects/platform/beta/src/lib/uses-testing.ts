// Violation: production code importing the test harness (a devDependency).
import { harness } from '@meridian/testing';

export const testingInProduction = harness;
