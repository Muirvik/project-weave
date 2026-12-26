import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { MovedNotice, ServerInfo } from '../types/protocol';
import { followMoved, movedText } from './moved';

let key = '';
let otherKey = '';
let notice: MovedNotice;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function pair() {
  const p = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = await crypto.subtle.exportKey('raw', p.publicKey);
  return { p, key: btoa(String.fromCharCode(...new Uint8Array(raw))) };
}
beforeAll(async () => {
  const mine = await pair();
  key = mine.key;
  otherKey = (await pair()).key;
  const bare = { instance: 'i_1', address: 'https://new.example', at: 123, signature: '' };
  const sig = await crypto.subtle.sign({ name: 'Ed25519' }, mine.p.privateKey, new TextEncoder().encode(movedText(bare)));
  notice = { ...bare, signature: hex(sig) };
});
const info = (over: Partial<ServerInfo> = {}) =>
  vi.fn(async () => ({ instance: 'i_1', key, protocol: [2], version: '1', setup: false, moved: null, ...over }));

describe('followMoved', () => {
  it('follows a signed move to the same server', async () => {
    await expect(followMoved(notice, 'https://old.example', key, info())).resolves.toEqual({
      baseUrl: 'https://new.example',
      key,
    });
  });
  it('refuses a changed address before it contacts it', async () => {
    const read = info();
    await expect(
      followMoved({ ...notice, address: 'https://evil.example' }, 'https://old.example', key, read)
    ).rejects.toThrow('not signed');
    expect(read).not.toHaveBeenCalled();
  });
  it('refuses another instance or key at the new address', async () => {
    await expect(followMoved(notice, 'https://old.example', key, info({ instance: 'i_2' }))).rejects.toThrow('Another');
    await expect(followMoved(notice, 'https://old.example', key, info({ key: otherKey }))).rejects.toThrow('Another');
  });
  it('refuses to go from https to plain http', async () => {
    await expect(
      followMoved({ ...notice, address: 'http://new.example' }, 'https://old.example', key, info())
    ).rejects.toThrow('not encrypted');
  });
});
