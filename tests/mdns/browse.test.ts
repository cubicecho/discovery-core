import { describe, expect, it } from 'vitest';
import { toFoundHost } from '../../src/mdns/browse.ts';
import { readTxtFlag } from '../../src/mdns/txt.ts';

const parseTxt = (txt: Readonly<Record<string, unknown>> | undefined) => ({ tls: readTxtFlag(txt, 'tls') });

describe('toFoundHost', () => {
  it('prefers an IPv4 address for the origin', () => {
    const host = toFoundHost(
      { name: 'nas', host: 'nas.local', port: 3000, addresses: ['fe80::1', '192.168.1.20'], txt: {} },
      parseTxt,
    );
    expect(host).toMatchObject({ name: 'nas', origin: 'http://192.168.1.20:3000', txt: { tls: false } });
  });

  it('falls back to the mDNS name, and uses https when the record says tls', () => {
    const host = toFoundHost({ name: 'nas', host: 'nas.local', port: 443, addresses: [], txt: { tls: '1' } }, parseTxt);
    expect(host.origin).toBe('https://nas.local');
  });
});
