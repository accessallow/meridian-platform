import { TestBed } from '@angular/core/testing';
import { MISSION_START, SimulationClock } from './simulation-clock';

describe('SimulationClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [SimulationClock] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts at the fixed mission time and follows real time', () => {
    const clock = TestBed.inject(SimulationClock);
    expect(clock.time()).toBe(MISSION_START);
    vi.advanceTimersByTime(1_000);
    expect(clock.time()).toBe(MISSION_START + 1_000);
    vi.advanceTimersByTime(100);
    expect(clock.time()).toBe(MISSION_START + 1_000);
    expect(clock.now()).toBe(MISSION_START + 1_100);
  });

  it('changes its rate without a jump', () => {
    const clock = TestBed.inject(SimulationClock);
    vi.advanceTimersByTime(1_000);
    clock.setRate(60);
    expect(clock.now()).toBe(MISSION_START + 1_000);
    vi.advanceTimersByTime(1_000);
    expect(clock.time()).toBe(MISSION_START + 61_000);
    clock.setRate(1);
    vi.advanceTimersByTime(1_000);
    expect(clock.time()).toBe(MISSION_START + 62_000);
  });

  it('stands still while paused', () => {
    const clock = TestBed.inject(SimulationClock);
    vi.advanceTimersByTime(500);
    clock.setPaused(true);
    vi.advanceTimersByTime(5_000);
    expect(clock.time()).toBe(MISSION_START + 500);
    expect(clock.now()).toBe(MISSION_START + 500);
    clock.setPaused(false);
    vi.advanceTimersByTime(250);
    expect(clock.time()).toBe(MISSION_START + 750);
  });

  it('stops ticking when its module goes away', () => {
    const clock = TestBed.inject(SimulationClock);
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(1_000);
    expect(clock.time()).toBe(MISSION_START);
    expect(vi.getTimerCount()).toBe(0);
  });
});
