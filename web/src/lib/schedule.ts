import type { RoutineItem } from '../types/protocol';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];
const WORKDAYS: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

/** 'other' is a schedule this form cannot show, such as a webhook. It is left as it is. */
export type PlanKind = 'daily' | 'weekdays' | 'days' | 'every' | 'other';

export interface Plan {
  kind: PlanKind;
  times: string[];
  days: Day[];
  minutes: number;
}

export const NEW_PLAN: Plan = { kind: 'daily', times: ['08:00'], days: WORKDAYS, minutes: 60 };

const texts = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((one): one is string => typeof one === 'string' && one !== '');

export function readPlan(schedule: RoutineItem['schedule']): Plan {
  if (!schedule) return { ...NEW_PLAN, kind: 'other' };
  const keys = Object.keys(schedule).filter((key) => schedule[key] !== null && schedule[key] !== undefined);
  const days = texts(schedule.days).filter((day): day is Day => (DAYS as readonly string[]).includes(day));
  if (keys.length === 1 && typeof schedule.every === 'number') return { ...NEW_PLAN, kind: 'every', minutes: schedule.every };
  if (keys.length === 1 && schedule.daily) return { ...NEW_PLAN, times: texts(schedule.daily) };
  if (keys.length === 1 && schedule.weekdays) return { ...NEW_PLAN, kind: 'weekdays', times: texts(schedule.weekdays) };
  if (keys.every((key) => key === 'times' || key === 'days') && texts(schedule.times).length) {
    const times = texts(schedule.times);
    if (days.length === 0 || days.length === 7) return { ...NEW_PLAN, times };
    const workdays = days.length === 5 && WORKDAYS.every((day) => days.includes(day));
    return { ...NEW_PLAN, kind: workdays ? 'weekdays' : 'days', times, days };
  }
  return { ...NEW_PLAN, kind: 'other' };
}

export function planOk(plan: Plan): boolean {
  if (plan.kind === 'other') return true;
  if (plan.kind === 'every') return Number.isInteger(plan.minutes) && plan.minutes >= 5 && plan.minutes <= 10080;
  return plan.times.length > 0 && plan.times.every((time) => /^\d\d:\d\d$/.test(time)) && (plan.kind !== 'days' || plan.days.length > 0);
}

export function writePlan(plan: Plan): Record<string, unknown> | undefined {
  if (plan.kind === 'other') return undefined;
  if (plan.kind === 'every') return { every: plan.minutes };
  const times = [...new Set(plan.times)].sort();
  if (plan.kind === 'daily') return { times };
  return { times, days: plan.kind === 'weekdays' ? WORKDAYS : DAYS.filter((day) => plan.days.includes(day)) };
}
