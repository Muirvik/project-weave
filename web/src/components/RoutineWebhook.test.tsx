import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RoutineItem } from '../types/protocol';
import { RoutineEditor } from './RoutineEditor';
import { RoutinesView } from './RoutinesView';

const cmd = vi.fn();
let routines: RoutineItem[] = [];
vi.mock('../state/store', () => ({
  useWeave: () => ({
    agents: [{ id: 'a_1', name: 'Juniper' }],
    routines,
    runs: {},
    cmd,
    act: vi.fn(),
    pushToast: vi.fn(),
    refreshRoutines: vi.fn(async () => undefined),
  }),
}));

afterEach(() => {
  cleanup();
  cmd.mockReset();
});

const hooked: RoutineItem = { id: 'rt_1', name: 'Build', agent: 'a_1', prompt: 'hi', on: true, hook: 'h_1', webhook: true, when: 'by webhook' };

it('shows the webhook address, and the secret only when asked', async () => {
  cmd.mockImplementation(async (name: string) => (name === 'routine.secret' ? { id: 'rt_1', hook: 'h_1', secret: 'example' } : {}));
  render(<RoutineEditor routine={hooked} onClose={() => undefined} />);
  expect((screen.getByLabelText('Webhook address') as HTMLInputElement).value).toBe(`${window.location.origin}/hooks/h_1`);
  expect(cmd.mock.calls.some(([name]) => name === 'routine.secret')).toBe(false);
  fireEvent.click(screen.getByText('Show secret'));
  expect(((await screen.findByLabelText('Webhook secret')) as HTMLInputElement).value).toBe('example');
});

it('lets a step of a deleted agent get another one', async () => {
  cmd.mockResolvedValue({});
  const flow = [{ name: 'check', agent: 'a_gone', prompt: 'x', after: ['routine'] }];
  render(<RoutineEditor routine={{ ...hooked, on: false, missing: ['a_gone'], flow }} onClose={() => undefined} />);
  const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
  expect(save().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Agent for step check'), { target: { value: 'a_1' } });
  expect(save().disabled).toBe(false);
  fireEvent.click(save());
  await vi.waitFor(() => expect(cmd.mock.calls.find(([name]) => name === 'routine.put')?.[1].flow).toEqual([{ ...flow[0], agent: 'a_1' }]));
});

it('says so when the run history does not load', async () => {
  cmd.mockImplementation(async (name: string) => {
    if (name === 'routine.runs') throw new Error('no');
    return {};
  });
  render(<RoutineEditor routine={hooked} onClose={() => undefined} />);
  expect(await screen.findByText('Could not load the run history.')).toBeTruthy();
  expect(screen.queryByText('It has not run yet.')).toBeNull();
});

it('keeps a routine off until it has an agent again', () => {
  cmd.mockResolvedValue({});
  routines = [{ ...hooked, agent: 'a_gone', on: false }];
  render(<RoutinesView onOpenMenu={() => undefined} />);
  expect(screen.getByText('Agent deleted')).toBeTruthy();
  expect((screen.getByRole('switch') as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Run Build now' }) as HTMLButtonElement).disabled).toBe(true);
  cleanup();
  render(<RoutineEditor routine={routines[0]} onClose={() => undefined} />);
  expect((screen.getByLabelText('Agent') as HTMLSelectElement).value).toBe('');
  expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
});
