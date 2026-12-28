import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { WeaveProvider } from '../state/store';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Public file sharing UI', () => {
  it('shares an HTML file from chat with expiry, copies the link, and revokes it in modal and Settings', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Click Share on the sample HTML file in chat.
    const shareBtn = await screen.findByRole('button', { name: 'Share server-report.html' });
    fireEvent.click(shareBtn);

    expect(await screen.findByText(/Anyone with this link can view this file without signing in/i)).toBeTruthy();
    const expiry = screen.getByLabelText('Link expires') as HTMLSelectElement;
    expect(expiry.value).toBe('7'); // 7 days default

    fireEvent.change(expiry, { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create public link' }));

    const urlInput = (await screen.findByLabelText('Public link')) as HTMLInputElement;
    expect(urlInput.value).toContain('/s/');

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(urlInput.value);

    // Revoke directly from the dialog.
    fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
    expect(await screen.findByText(/This link has been revoked and no longer works/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Open Settings > Shared links and revoke the remaining active sample link.
    fireEvent.click(screen.getByRole('button', { name: /Menu of/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Settings$/i }));
    fireEvent.click(await screen.findByRole('tab', { name: /^Shared links$/i }));

    expect((await screen.findAllByText('server-report.html')).length).toBeGreaterThanOrEqual(2);
    const stopBtns = screen.getAllByRole('button', { name: 'Stop sharing' });
    expect(stopBtns.length).toBe(1);
    fireEvent.click(stopBtns[0]);
    expect(await screen.findByText('Sharing stopped')).toBeTruthy();
  });
});
