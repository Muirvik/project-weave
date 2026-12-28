import { describe, expect, it } from 'vitest';
import { NEW_PLAN, planOk, readPlan, writePlan } from './schedule';

describe('the schedule form', () => {
  it('reads back what it wrote', () => {
    for (const schedule of [
      { every: 30 },
      { times: ['08:00', '17:30'] },
      { times: ['09:00'], days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
      { times: ['09:00'], days: ['sat', 'sun'] },
    ]) {
      expect(writePlan(readPlan(schedule))).toEqual(schedule);
    }
  });

  it('leaves a schedule it cannot show alone', () => {
    expect(readPlan({ every: 30, from: '08:00', to: '18:00' }).kind).toBe('other');
    expect(readPlan(null).kind).toBe('other');
    expect(writePlan(readPlan(null))).toBeUndefined();
  });

  it('knows an unfinished schedule', () => {
    expect(planOk(NEW_PLAN)).toBe(true);
    expect(planOk({ ...NEW_PLAN, kind: 'days', days: [] })).toBe(false);
    expect(planOk({ ...NEW_PLAN, kind: 'every', minutes: 1 })).toBe(false);
  });
});
