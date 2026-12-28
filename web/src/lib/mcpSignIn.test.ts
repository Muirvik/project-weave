import { afterEach, describe, expect, it, vi } from 'vitest';
import { startMcpSignIn, takeReturn } from './mcpSignIn';

afterEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('signing in to an MCP server', () => {
  it('takes what came back once, and cleans the address', () => {
    window.history.replaceState(null, '', '/?code=abc&state=xyz');
    expect(takeReturn()).toBeNull();
    expect(window.location.search).toBe('?code=abc&state=xyz');
    sessionStorage.setItem('weave.mcp.sign-in', 'notes');
    expect(takeReturn()).toEqual({ name: 'notes', query: 'code=abc&state=xyz' });
    expect(window.location.search).toBe('');
    window.history.replaceState(null, '', '/?code=abc&state=xyz');
    expect(takeReturn()).toBeNull();
  });

  it('leaves an address without a sign-in alone', () => {
    sessionStorage.setItem('weave.mcp.sign-in', 'notes');
    window.history.replaceState(null, '', '/?demo=1');
    expect(takeReturn()).toBeNull();
    expect(window.location.search).toBe('?demo=1');
  });

  it('never opens an address that is not http', async () => {
    const cmd = vi.fn().mockResolvedValue({ url: 'javascript:alert(1)' });
    await expect(startMcpSignIn(cmd, 'notes')).rejects.toThrow();
    expect(cmd).toHaveBeenCalledWith('mcp.sign_in', { name: 'notes', redirect: `${window.location.origin}/` });
    expect(sessionStorage.length).toBe(0);
  });
});

it('comes back to the chat it left from', async () => {
  const cmd = vi.fn().mockResolvedValue({ url: 'javascript:alert(1)' });
  await expect(startMcpSignIn(cmd, 'gmail', 'c_1')).rejects.toThrow();
  expect(sessionStorage.length).toBe(0);
  sessionStorage.setItem('weave.mcp.sign-in', 'gmail');
  sessionStorage.setItem('weave.mcp.sign-in.chat', 'c_1');
  window.history.replaceState(null, '', '/?code=abc&state=xyz');
  expect(takeReturn()).toEqual({ name: 'gmail', query: 'code=abc&state=xyz', chat: 'c_1' });
  expect(sessionStorage.length).toBe(0);
});
