import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinWithInvite, loginUser, MAX_UPLOAD_BYTES, setupOwner, uploadFile } from './api';

afterEach(() => vi.unstubAllGlobals());

const file = () => new File(['hi'], 'a.txt', { type: 'text/plain' });
function answer(body: string, status: number, type: string) {
  const fetcher = vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': type } }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
const upload = (f = file()) => uploadFile('https://weave.example', 'tok', f);

describe('uploadFile', () => {
  it('refuses more than 64 MB before it sends anything', async () => {
    const fetcher = answer('{}', 200, 'application/json');
    const big = file();
    Object.defineProperty(big, 'size', { value: MAX_UPLOAD_BYTES + 1 });
    await expect(upload(big)).rejects.toMatchObject({ status: 413, message: expect.stringContaining('64.0 MB') });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('lets exactly 64 MB through', async () => {
    const fetcher = answer('{"file":"f1","name":"a.txt","mime":"text/plain","size":2}', 200, 'application/json');
    const edge = file();
    Object.defineProperty(edge, 'size', { value: MAX_UPLOAD_BYTES });
    await expect(upload(edge)).resolves.toMatchObject({ file: 'f1' });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('explains a 413 in JSON', async () => {
    answer('{"error":"File too large (max 64 MB)"}', 413, 'application/json');
    await expect(upload()).rejects.toMatchObject({ status: 413, message: expect.stringContaining('a.txt is larger') });
  });
  it('explains a 413 that is an HTML page', async () => {
    answer('<html><h1>413 Request Entity Too Large</h1></html>', 413, 'text/html');
    await expect(upload()).rejects.toMatchObject({ status: 413, message: expect.stringContaining('a.txt is larger') });
  });
  it('explains a dropped connection and a page that is no answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('x'))));
    await expect(upload()).rejects.toMatchObject({ code: 'network' });
    answer('<html></html>', 200, 'text/html');
    await expect(upload()).rejects.toMatchObject({ code: 'bad_reply' });
  });
});

describe('usernames', () => {
  it.each([
    ['first setup', () => setupOwner('https://weave.example', 'c', ' Robin ', 'Secret-Pw')],
    ['invite', () => joinWithInvite('https://weave.example', 'c', 'Robin ', 'Secret-Pw')],
    ['sign-in', () => loginUser('https://weave.example', ' Robin', 'Secret-Pw')],
  ])('keeps capitals on %s and leaves the password alone', async (_name, send) => {
    const fetcher = answer('{}', 200, 'application/json');
    await send();
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ username: 'Robin', password: 'Secret-Pw' });
  });
});
