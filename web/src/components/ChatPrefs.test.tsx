import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MessageBlock } from '../types/protocol';
import { chatPrefs } from '../lib/prefs';
import { ChatSettings } from './ChatSettings';
import { SoundSettings } from './SoundSettings';
import { WeaveProvider } from '../state/store';
import { groupMessageBlocks } from './WorkGroup';

const blocks = [{ kind: 'thought', text: 'hm' }, { kind: 'tool', call: 'c' }, { kind: 'text', text: 'Done' }] as unknown as MessageBlock[];

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('chat settings', () => {
  it('folds, hides or opens thoughts', () => {
    const shape = (how: 'hidden' | 'folded' | 'open') => JSON.stringify(groupMessageBlocks(blocks, how));
    expect(shape('hidden')).not.toContain('hm');
    expect(groupMessageBlocks(blocks, 'folded')).toHaveLength(2);
    expect(groupMessageBlocks(blocks, 'open')).toHaveLength(3);
  });
  it('saves a choice in this browser', () => {
    render(<WeaveProvider><ChatSettings defaults={null} onDefault={async () => undefined} /><SoundSettings /></WeaveProvider>);
    fireEvent.click(screen.getByRole('switch', { name: /Vibrant bubbles/ }));
    expect(chatPrefs.get().vibrant).toBe(false);
  });
});
