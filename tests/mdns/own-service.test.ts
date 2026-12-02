import { describe, expect, it } from 'vitest';
import { isOwnService, thisMachine } from '../../src/mdns/own-service.ts';

const machine = { host: 'framework.local', addresses: ['127.0.0.1', '192.168.1.10', 'fe80::1', '::1'] };

describe('isOwnService', () => {
  it('is this machine by its mDNS name, on the advertised port', () => {
    expect(isOwnService({ host: 'Framework.local.', addresses: [], port: 3000 }, 3000, machine)).toBe(true);
  });

  it('is this machine by one of its addresses, zone ids and IPv4-mapped forms included', () => {
    expect(isOwnService({ host: 'other.local', addresses: ['192.168.1.10'], port: 3000 }, 3000, machine)).toBe(true);
    expect(isOwnService({ host: 'other.local', addresses: ['FE80::1%eth0'], port: 3000 }, 3000, machine)).toBe(true);
    expect(isOwnService({ host: 'other.local', addresses: ['::ffff:192.168.1.10'], port: 3000 }, 3000, machine)).toBe(
      true,
    );
  });

  it('is another service on this machine when the port differs', () => {
    expect(isOwnService({ host: 'framework.local', addresses: ['192.168.1.10'], port: 8080 }, 3000, machine)).toBe(
      false,
    );
  });

  it('is another machine at another name and address', () => {
    expect(isOwnService({ host: 'nas.local', addresses: ['192.168.1.20'], port: 3000 }, 3000, machine)).toBe(false);
  });
});

describe('thisMachine', () => {
  it('names the machine under .local and lists loopback among its addresses', () => {
    const own = thisMachine();
    expect(own.host).toMatch(/\.local$/);
    expect(own.addresses).toContain('127.0.0.1');
  });
});
