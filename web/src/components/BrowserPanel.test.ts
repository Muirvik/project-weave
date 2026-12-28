import { describe, expect, it } from 'vitest';
import { webAddress } from './BrowserPanel';

describe('the address bar of the agent\'s browser', () => {
  it('reads what someone types as a web address', () => {
    expect(webAddress(' example.com ')).toBe('https://example.com/');
    expect(webAddress('http://10.0.0.10:8790/a')).toBe('http://10.0.0.10:8790/a');
    expect(webAddress('localhost:3000')).toBe('https://localhost:3000/');
  });

  it('takes nothing that is not one', () => {
    for (const typed of ['', 'wool socks', 'socks', 'file:///etc/passwd', 'javascript:alert(1)', 'about:blank']) {
      expect(webAddress(typed)).toBeNull();
    }
  });
});
