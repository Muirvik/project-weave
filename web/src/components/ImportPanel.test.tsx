import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../App';
import { WeaveProvider } from '../state/store';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Import from OpenBot and Grok Bot', () => {
  it('scans sources, explains Docker setup, keeps carry_provider off by default, and shows the server report', async () => {
    window.history.replaceState(null, '', '/?demo=1');
    render(
      <WeaveProvider>
        <App />
      </WeaveProvider>
    );

    // Open Settings -> Import tab (visible for owner).
    fireEvent.click(await screen.findByRole('button', { name: /Menu of/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Settings$/i }));
    fireEvent.click(await screen.findByRole('tab', { name: /^Import$/i }));

    // Docker explanation is shown in plain language.
    expect(await screen.findByText(/Running Weave in Docker/i)).toBeTruthy();
    expect(screen.getByText(/cannot see your OpenBot or Grok Bot folders/i)).toBeTruthy();

    // OpenBot fake scan found, Grok Bot not found until custom path is given.
    const obCard = (await screen.findByText('OpenBot')).closest('[data-import-source="openbot"]') as HTMLElement;
    expect(within(obCard).getByText(/2 agents, 18 messages/i)).toBeTruthy();

    // carry_provider checkbox must be unchecked by default.
    const carryBox = within(obCard).getByRole('checkbox') as HTMLInputElement;
    expect(carryBox.checked).toBe(false);

    // Import without carry_provider first: confirm dialog, then honest server report without provider carried.
    fireEvent.click(within(obCard).getByRole('button', { name: /^Import$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Start import/i }));
    expect(await within(obCard).findByText(/Server import report/i)).toBeTruthy();
    expect(within(obCard).getByText(/Secrets and MCP environment variables were left behind/i)).toBeTruthy();
    expect(within(obCard).queryByText(/Provider carried over/i)).toBeNull();

    // Now tick carry_provider explicitly and import again -> provider carried over reported.
    fireEvent.click(carryBox);
    expect(carryBox.checked).toBe(true);
    fireEvent.click(within(obCard).getByRole('button', { name: /^Import$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Start import/i }));
    expect(await within(obCard).findByText(/Provider carried over to claude-acp/i)).toBeTruthy();

    // Provide a custom server path for Grok Bot and re-scan.
    fireEvent.change(screen.getByLabelText(/Grok Bot folder on server/i), { target: { value: '/sample/grokbot-test' } });
    fireEvent.click(screen.getByRole('button', { name: /^Scan$/i }));
    const gbCard = (await screen.findByText('Grok Bot')).closest('[data-import-source="grokbot"]') as HTMLElement;
    expect(await within(gbCard).findByText(/1 agent, 5 messages/i)).toBeTruthy();
  });
});
