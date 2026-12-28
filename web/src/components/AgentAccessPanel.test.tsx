import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AgentAccess } from '../types/protocol';

const cmd = vi.fn();
const pushToast = vi.fn();
const agents = [
  { id: 'a_1', name: 'Rover', isolated: false },
  { id: 'a_2', name: 'Boxed', isolated: true },
];
vi.mock('../state/store', () => ({ useWeave: () => ({ cmd, pushToast, agents }) }));

import { AgentAccessPanel } from './AgentAccessPanel';

let access: AgentAccess;
const start = (over: Partial<AgentAccess> = {}) => {
  access = { sudo: false, ssh: false, key: 'ssh-ed25519 AAAA weave', servers: [], sandboxes: true, guarded: true, installed: [], ...over };
  cmd.mockImplementation(async (name: string, args: object = {}) => {
    if (name === 'access.put') access = { ...access, ...args };
    if (name === 'access.check') return { ok: false, error: "The server didn't answer." };
    return name.startsWith('access.') ? { access } : {};
  });
  render(<AgentAccessPanel />);
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Agent access', () => {
  it('turns sudo on for every agent with one switch', async () => {
    start({ installed: ['jq'] });
    const sudo = (await screen.findByRole('switch', { name: 'Agents may use sudo' })) as HTMLInputElement;
    expect(sudo.checked).toBe(false);
    fireEvent.click(sudo);
    await waitFor(() => expect(sudo.checked).toBe(true));
    expect(cmd).toHaveBeenCalledWith('access.put', { sudo: true });
    expect(screen.getByText('jq')).toBeTruthy();
  });

  it('adds, tests and removes a server once SSH is on', async () => {
    start({ ssh: true });
    expect(await screen.findByText('ssh-ed25519 AAAA weave')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'nas' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '10.0.0.5' } });
    fireEvent.change(screen.getByLabelText('User'), { target: { value: 'max' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add server' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Test' }));
    expect(await screen.findByText("The server didn't answer.")).toBeTruthy();
    expect(access.servers).toEqual([{ name: 'nas', host: '10.0.0.5', user: 'max', port: 22 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove nas' }));
    expect(await screen.findByText('No servers yet.')).toBeTruthy();

    // Port 0 or non-numeric input must not silently become 22.
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'badport' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '10.0.0.6' } });
    fireEvent.change(screen.getByLabelText('User'), { target: { value: 'max' } });
    fireEvent.change(screen.getByLabelText('Port'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add server' }));
    await waitFor(() => expect(cmd).toHaveBeenCalledWith('access.put', { servers: [{ name: 'badport', host: '10.0.0.6', user: 'max', port: 0 }] }));
  });

  it('puts one agent in a sandbox, or says there are none', async () => {
    start();
    const rover = (await screen.findByRole('switch', { name: 'Rover' })) as HTMLInputElement;
    expect((screen.getByRole('switch', { name: 'Boxed' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(rover);
    await waitFor(() => expect(cmd).toHaveBeenCalledWith('agent.update', { agent: 'a_1', isolated: true }));
    cleanup();
    start({ sandboxes: false });
    expect(await screen.findByText('This Weave was started without sandboxes.')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Rover' })).toBeNull();
  });
});
