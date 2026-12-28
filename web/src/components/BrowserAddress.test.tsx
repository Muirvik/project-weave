import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearFrames, setFrame } from '../lib/frames';
import { BrowserPanel } from './BrowserPanel';

const cmd = vi.fn(async () => ({}));

vi.mock('../state/store', () => ({
  useWeave: () => ({
    browserStates: { a_1: { agent: 'a_1', open: true, person: true } },
    cmd,
    demoMode: false,
    wsStatus: 'connected',
    pushToast: vi.fn(),
    openMemory: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  act(() => clearFrames());
});

describe('the address bar of the live browser', () => {
  it('keeps what is typed while pictures of the page come in, and opens it', async () => {
    render(<BrowserPanel agentId="a_1" agentName="Mia" onClose={() => undefined} />);
    const address = screen.getByLabelText('Website address') as HTMLInputElement;
    fireEvent.change(address, { target: { value: 'example.com' } });
    act(() => setFrame({ agent: 'a_1', width: 10, height: 10, url: 'blob:one' }));
    act(() => setFrame({ agent: 'a_1', width: 10, height: 10, url: 'blob:two' }));
    expect(address.value).toBe('example.com');

    fireEvent.submit(address.closest('form') as HTMLFormElement);
    await waitFor(() => expect(cmd).toHaveBeenCalledWith('browser.input', expect.objectContaining({ kind: 'open', url: 'https://example.com/' })));
    await waitFor(() => expect(address.value).toBe(''));
  });
});
