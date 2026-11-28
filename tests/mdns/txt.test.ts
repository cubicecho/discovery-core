import { describe, expect, it } from 'vitest';
import { assertLocalPaths, isLocalPath, readTxtFlag, readTxtPath } from '../../src/mdns/txt.ts';

describe('TXT helpers', () => {
  it.each([
    ['/graphql', true],
    ['/.well-known/x.json', true],
    ['//other-host/x', false],
    ['http://other-host/x', false],
    ['relative', false],
    [7, false],
  ])('isLocalPath(%j) is %s', (value, expected) => {
    expect(isLocalPath(value)).toBe(expected);
  });

  it('refuses to advertise a path a client would resolve against another host', () => {
    expect(() => assertLocalPaths(['/ok', '//evil/x'])).toThrow(/single "\/"/);
    expect(() => assertLocalPaths(['/ok'])).not.toThrow();
  });

  it('falls back for a missing or unsafe path', () => {
    expect(readTxtPath({ path: '/api' }, 'path', '/graphql')).toBe('/api');
    expect(readTxtPath({ path: '//evil/api' }, 'path', '/graphql')).toBe('/graphql');
    expect(readTxtPath(undefined, 'path', '/graphql')).toBe('/graphql');
  });

  it('reads a flag only when it is set to 1', () => {
    expect(readTxtFlag({ tls: '1' }, 'tls')).toBe(true);
    expect(readTxtFlag({ tls: 'true' }, 'tls')).toBe(false);
    expect(readTxtFlag(undefined, 'tls')).toBe(false);
  });
});
