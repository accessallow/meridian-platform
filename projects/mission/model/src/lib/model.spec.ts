import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { formatDegrees, formatMissionTime } from './model';
import { missionModelModule } from './model-module';

describe('missionModelModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(missionModelModule, packageJson);
  });
});

describe('formatting', () => {
  it('writes mission time in UTC', () => {
    expect(formatMissionTime(Date.parse('2027-01-15T06:07:08.900Z'))).toBe('2027-01-15 06:07:08');
  });

  it('writes degrees with their hemisphere, and no negative zero', () => {
    expect(formatDegrees(12.34, 'latitude')).toBe('12.3° N');
    expect(formatDegrees(-70.66, 'longitude')).toBe('70.7° W');
    expect(formatDegrees(-0.01, 'latitude')).toBe('0.0° N');
  });
});
