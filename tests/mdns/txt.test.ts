import { describe, expect, it } from 'vitest';
import { assertLocalPaths, isLocalPath, readTxtFlag, readTxtPath } from '../../src/mdns/txt.ts';

describe('TXT helpers', () => {
  it.each([
    ['/graphql', true],
    ['/.well-known/x.json', true],
    ['//other-host/x', false],
    ['http://other-host/x', false],
    ['/\\other-host/x', false],
    ['/\t/other-host/x', false],
    ['/\n\\other-host/x', false],
    ['/\r/other-host/x', false],
    ['/a\\b', false],
    ['/a//b', true],
    ['/', true],
    ['/api?x=1#y', true],
    ['relative', false],
    [7, false],
  ])('isLocalPath(%j) is %s', (value, expected) => {
    expect(isLocalPath(value)).toBe(expected);
  });

  it('accepts no path that resolves to another host', () => {
    const joints = ['', '/', '\\', '\t', '\n', '\r', '.', '@', ' ', ':'];
    for (const first of joints) {
      for (const second of joints) {
        for (const third of joints) {
          const path = `/${first}${second}${third}evil/x`;
          if (isLocalPath(path)) {
            expect(new URL(path, 'http://host').host, JSON.stringify(path)).toBe('host');
          }
        }
      }
    }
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
