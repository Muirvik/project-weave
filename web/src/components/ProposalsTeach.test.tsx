import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../App';
import { WeaveProvider } from '../state/store';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Teach a task and proposals', () => {
  it('opens Teach a task from the details panel with password notice and recording controls', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Open agent details from the floating header pill.
    fireEvent.click(await screen.findByTitle(/Open details/i));
    const teachBtn = await screen.findByRole('button', { name: /Teach a task/i });
    fireEvent.click(teachBtn);

    // Browser panel opens in Teach mode, starts recording, counts steps, and states passwords are never saved.
    expect(await screen.findByText(/Passwords and one-time codes are never saved/i)).toBeTruthy();
    expect(await screen.findByText(/Recording task: 1 step/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Stop recording/i }));
    expect(await screen.findByText(/Task recorded/i)).toBeTruthy();
  });

  it('shows learned notes and fixes under a reply and lets the user undo a kept note', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    const strip = await screen.findByLabelText(/Learned from this reply/i);
    expect(within(strip).getByText(/Always verify backup space before updating containers/i)).toBeTruthy();
    expect(within(strip).getByText(/Fix for server-check/i)).toBeTruthy();

    // Undo the auto-kept note directly from under the reply.
    fireEvent.click(within(strip).getByRole('button', { name: /Undo/i }));
    expect(await within(strip).findByText(/Undone/i)).toBeTruthy();
  });

  it('lists, edits, keeps, postpones, drops and undoes proposals with badge counts', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Open user menu -> Memory & Skills -> Proposals tab.
    fireEvent.click(await screen.findByRole('button', { name: /Menu of/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Memory & Skills/i }));
    fireEvent.click(await screen.findByRole('tab', { name: /Proposals \(2\)/i }));

    // Inspect recorded steps of the waiting skill proposal and edit before keeping.
    const card = (await screen.findByText('check-backups-portal')).closest('[data-proposal-id]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(within(card).getByText(/Recorded steps \(3\)/i)).toBeTruthy();
    expect(within(card).getByText(/Typed secret into Password \(not saved\)/i)).toBeTruthy();

    fireEvent.click(within(card).getByRole('button', { name: /^Edit$/i }));
    const nameInput = within(card).getByLabelText(/^Name$/i);
    fireEvent.change(nameInput, { target: { value: 'check-backups-daily' } });
    fireEvent.click(within(card).getByRole('button', { name: /^Keep$/i }));

    // Only 1 waiting proposal remains (the fix for server-check).
    expect(await screen.findByRole('tab', { name: /Proposals \(1\)/i })).toBeTruthy();

    // Test Later, then Drop on the remaining waiting proposal.
    const fixCard = (await screen.findByText('server-check')).closest('[data-proposal-id]') as HTMLElement;
    fireEvent.click(within(fixCard).getByRole('button', { name: /^Later$/i }));
    expect(await within(fixCard).findByText(/^Later$/i)).toBeTruthy();

    fireEvent.click(within(fixCard).getByRole('button', { name: /^Drop$/i }));
    expect(await screen.findByText(/No waiting proposals/i)).toBeTruthy();

    // Switch to All filter and verify Undo is offered on kept note.
    fireEvent.click(screen.getByRole('button', { name: /All \(3\)/i }));
    expect(await screen.findByText('check-backups-daily')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Undo$/i }).length).toBeGreaterThan(0);
  });
});
