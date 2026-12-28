import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentModal } from './AgentModal';
import { AgentSettingsPanel } from './AgentSettingsPanel';
import { ModelPickerLauncher } from './ModelPicker';
import { WeaveProvider, SESSION_KEY } from '../state/store';
import { FakeSocket } from '../test/fakeSocket';
import type { Agent, AgentOption, AcpProgram, PickerResponse } from '../types/protocol';

const model = (id: string, value: string, choices: { value: string; name: string }[]): AgentOption => ({
  id,
  name: id,
  category: id === 'model' ? 'model' : id === 'effort' ? 'thought_level' : 'mode',
  value: choices[0]?.value,
  options: choices,
});
const alphaOptions = [
  model('model', 'model', [{ value: 'alpha-one', name: 'Alpha One' }, { value: 'alpha-two', name: 'Alpha Two' }]),
  model('effort', 'effort', [{ value: 'low', name: 'Low' }, { value: 'high', name: 'High' }]),
  model('mode', 'mode', [{ value: 'plan', name: 'Plan' }, { value: 'accept-edits', name: 'Allow edits' }]),
];
const betaOptions = [model('model', 'model', [{ value: 'beta-one', name: 'Beta One' }])];
const programs: AcpProgram[] = [
  { name: 'alpha', title: 'Alpha', version: '1.2.3', login: { state: 'signed_in' } },
  { name: 'beta', title: 'Beta', login: { state: 'signed_in' } },
  { name: 'out', title: 'Not ready', login: { state: 'signed_out' } },
];
const agent: Agent = {
  id: 'a_1', name: 'Robin', acp_agent: 'alpha', instructions: 'Help', for: 'A helper', color: 'mint',
  config: { model: 'alpha-one', effort: 'low' }, memory: true, auto_title: true, auto_threads: true, archive_days: 30,
};
const picker: PickerResponse = {
  current: 'alpha', chat: 'alpha', preview: true,
  programs: [
    { name: 'alpha', title: 'Alpha', options: alphaOptions, defaults: { model: 'alpha-one', effort: 'low' }, config: agent.config },
    { name: 'beta', title: 'Beta', options: betaOptions, defaults: {} },
    { name: 'out', title: 'Not ready', options: [], defaults: {} },
  ],
};
const conversations = [{ id: 'c_1', agent: 'a_1', main: true, title: 'Main' }];

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify({ baseUrl: 'https://weave.example', token: 'tok', user: 'u_1', device: 'd_1' }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function welcome(extra: Record<string, unknown> = {}) {
  await act(async () => {
    const socket = FakeSocket.last;
    socket.welcome();
    socket.say({ t: 'snapshot', seq: 1, agents: [agent], groups: [], conversations, messages: [], runs: [], partial: [] });
    socket.say({ t: 'synced', seq: 1, runs: [] });
    socket.answerAll({
      'acp.list': { owner: true, programs },
      'defaults.get': { defaults: { memory: true, memory_review: true, auto_title: true, auto_threads: true, archive_days: 30, skills_off: [], config: { alpha: { model: 'alpha-one', effort: 'low' } } } },
      'acp.picker': picker,
      'acp.models': { options: alphaOptions },
      'agent.summary': { memories: 2, skills: 3, files: 4, bytes: 2048, routines: 1 },
      'routine.list': { routines: [] },
      ...extra,
    });
  });
}

function renderPicker(onCommit = vi.fn()) {
  render(<WeaveProvider><ModelPickerLauncher agent={null} program="alpha" label="Model" onCommit={onCommit} /></WeaveProvider>);
  return onCommit;
}

describe('round 3 new agent and model picker', () => {
  it('keeps the new agent form top to bottom and creates only once', async () => {
    render(<WeaveProvider><AgentModal onClose={vi.fn()} /></WeaveProvider>);
    await welcome();
    const name = screen.getByLabelText('Name');
    expect(document.activeElement).toBe(name);
    expect(screen.getByLabelText('What does this agent do?')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Model/ })).toBeTruthy();
    fireEvent.change(name, { target: { value: 'New helper' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create agent' }));
    const create = FakeSocket.last.of('cmd').find((frame) => frame.name === 'agent.create');
    expect(create).toBeTruthy();
    await act(async () => FakeSocket.last.say({ t: 'result', id: create!.id, ok: true, value: { agent: { id: 'a_new' }, conversation: 'c_new' } }));
    await act(async () => FakeSocket.last.answerAll());
    await act(async () => FakeSocket.last.answerAll());
    expect(FakeSocket.last.of('cmd').filter((frame) => frame.name === 'agent.create')).toHaveLength(1);
  });

  it('shows the brain rail, radio models, standard label and only offered effort', async () => {
    const commit = renderPicker();
    await welcome();
    fireEvent.click(screen.getByRole('button', { name: /^Model/ }));
    await act(async () => FakeSocket.last.answerAll({ 'acp.models': { options: alphaOptions } }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a model' });
    expect(within(dialog).getByRole('button', { name: 'Alpha' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Beta' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Not ready' }).className).toContain('signed-out');
    expect(within(dialog).getByText('1.2.3')).toBeTruthy();
    expect(within(dialog).getByRole('radiogroup')).toBeTruthy();
    expect(within(dialog).getByText('default')).toBeTruthy();
    const levels = Array.from((within(dialog).getByLabelText('Thinking level') as HTMLSelectElement).options).map((option) => option.value);
    expect(levels).toEqual(['', 'low', 'high']);
    expect(within(dialog).getAllByText('Follow default').length).toBeGreaterThan(0);
    // A mode that asks first is no reason to warn.
    expect(within(dialog).queryByText(/Affects permissions/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Work mode'), { target: { value: 'accept-edits' } });
    expect(await within(dialog).findByText(/Affects permissions/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Beta' }));
    await act(async () => {
      const request = FakeSocket.last.of('cmd').filter((frame) => frame.name === 'acp.models').at(-1);
      FakeSocket.last.say({ t: 'result', id: request!.id, ok: true, value: { options: betaOptions } });
    });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Beta One/ }));
    await waitFor(() => expect(commit).toHaveBeenCalled());
    expect(commit.mock.calls.at(-1)?.[0]).toMatchObject({ program: 'beta', own: { model: 'beta-one' } });
  });

  it('offers sign in for a brain at the back of the rail', async () => {
    renderPicker();
    await welcome();
    fireEvent.click(screen.getByRole('button', { name: /^Model/ }));
    await act(async () => FakeSocket.last.answerAll({ 'acp.models': { options: alphaOptions } }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a model' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Not ready' }));
    expect(within(dialog).getByRole('button', { name: 'Sign in: Not ready' })).toBeTruthy();
  });
});

describe('round 3 grouped agent settings', () => {
  it('orders identity, brain, knowing, doing and conversations', async () => {
    render(<WeaveProvider><AgentSettingsPanel agent={agent} /></WeaveProvider>);
    await welcome();
    const groups = Array.from(document.querySelectorAll('[data-setting-group]')).map((node) => node.getAttribute('data-setting-group'));
    expect(groups).toEqual(['brain', 'know', 'do', 'voice', 'conversations']);
    expect(screen.getByLabelText('Title')).toHaveProperty('value', 'A helper');
    expect(screen.getByLabelText('Voice')).toBeTruthy();
  });

  it('puts an explicit null reset and restores the old value after a failure', async () => {
    render(<WeaveProvider><AgentSettingsPanel agent={agent} /></WeaveProvider>);
    await welcome();
    const memory = screen.getByLabelText('Memory') as HTMLSelectElement;
    fireEvent.change(memory, { target: { value: '' } });
    const update = FakeSocket.last.of('cmd').find((frame) => frame.name === 'agent.update');
    expect(update?.args).toMatchObject({ agent: 'a_1', memory: null });
    await act(async () => FakeSocket.last.say({ t: 'result', id: update!.id, ok: false, error: { code: 'bad_request', message: 'Refused' } }));
    await waitFor(() => expect(memory.value).toBe('on'));
    expect(screen.getAllByRole('alert').some((node) => node.textContent?.includes('Refused'))).toBe(true);
  });
});
