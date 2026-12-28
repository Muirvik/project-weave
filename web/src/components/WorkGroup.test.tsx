import { describe, expect, it } from 'vitest';
import { ownChoices, optionValue } from './ModelPicker';
import { stepError, stepLabel } from './WorkGroup';
import type { AgentOption, ToolCallState } from '../types/protocol';

const call = (patch: Partial<ToolCallState>) => ({ c: { call: 'c', run: 'r', tool: 'execute', doing: 'Reading the file', did: 'Read the file', status: 'done', ...patch } as ToolCallState });
const item = { block: { kind: 'tool' as const, call: 'c' } };

describe('steps of an answer', () => {
  it('says what it does while it runs and what it did after', () => {
    expect(stepLabel(item, call({ status: 'running' }))).toBe('Reading the file');
    expect(stepLabel(item, call({}))).toBe('Read the file');
  });

  it('shows a fault, but not a refusal by the person', () => {
    expect(stepError(item, call({ status: 'failed', output: 'No such file' }))).toBe('No such file');
    expect(stepError(item, call({ status: 'failed', output: [{ kind: 'text', text: 'The script failed' }] }))).toBe('The script failed');
    expect(stepError(item, call({ status: 'failed', output: [{ kind: 'text', text: '' }] }))).not.toBe('');
    expect(stepError(item, call({ status: 'failed', output: { code: 2 } }))).toBe('{"code":2}');
    expect(stepError(item, call({ status: 'denied' }))).toBe('');
  });
});

describe('choices of one chat', () => {
  const effort: AgentOption = { id: 'effort', name: 'Effort', category: 'thought_level', value: 'medium', options: [{ value: 'low', name: 'Low' }, { value: 'high', name: 'High' }] };

  it('keeps only what differs from the default and is still offered', () => {
    expect(ownChoices([effort], { effort: 'high' }, { effort: 'low' })).toEqual({ effort: 'high' });
    expect(ownChoices([effort], { effort: 'low' }, { effort: 'low' })).toEqual({});
    expect(ownChoices([effort], { effort: 'xhigh', other: 'x' })).toEqual({});
  });

  it('shows the own choice before the default and the program', () => {
    expect(optionValue(effort, { effort: 'high' }, { effort: 'low' })).toBe('high');
    expect(optionValue(effort, {}, { effort: 'low' })).toBe('low');
    expect(optionValue(effort, {}, {})).toBe('medium');
  });
});
