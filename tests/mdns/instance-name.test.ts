import { describe, expect, it } from 'vitest';
import { INSTANCE_NAME_MAX_BYTES } from '../../src/core/consts.ts';
import { assertInstanceName, fitInstanceName } from '../../src/mdns/instance-name.ts';

describe('fitInstanceName', () => {
  it('keeps a name that fits', () => {
    expect(fitInstanceName('MCP Router on nas')).toBe('MCP Router on nas');
  });

  it('shortens a long name to one DNS label, ending in a hash that keeps names that start alike apart', () => {
    const base = `MCP Router on nas: w/${'a'.repeat(60)}`;
    const one = fitInstanceName(`${base}-one`);
    const two = fitInstanceName(`${base}-two`);
    expect(Buffer.byteLength(one)).toBe(INSTANCE_NAME_MAX_BYTES);
    expect(one).toMatch(/^MCP Router on nas: w\/a+~[0-9a-f]{6}$/);
    expect(one).not.toBe(two);
    expect(fitInstanceName(`${base}-one`)).toBe(one);
  });

  it('counts bytes, not characters, and never cuts inside one', () => {
    const fitted = fitInstanceName(`Skills on ${'é'.repeat(40)}`);
    expect(Buffer.byteLength(fitted)).toBeLessThanOrEqual(INSTANCE_NAME_MAX_BYTES);
    expect(fitted).not.toContain('�');
    expect(() => assertInstanceName(fitted)).not.toThrow();
  });
});

describe('assertInstanceName', () => {
  it.each(['', 'x'.repeat(INSTANCE_NAME_MAX_BYTES + 1), 'é'.repeat(32)])('refuses "%s"', (name) => {
    expect(() => assertInstanceName(name)).toThrow(`must be 1 to ${INSTANCE_NAME_MAX_BYTES}`);
  });
});

describe('dots', () => {
  it('fitInstanceName turns them into dashes, as bonjour-service announces them', () => {
    expect(fitInstanceName('AI Router on nas.lan')).toBe('AI Router on nas-lan');
  });

  it('keeps two long names apart that differ only in a dot', () => {
    const base = `MCP Router on nas: ${'a'.repeat(50)}`;
    expect(fitInstanceName(`${base}.x`)).not.toBe(fitInstanceName(`${base}-x`));
  });

  it('assertInstanceName refuses a name with one', () => {
    expect(() => assertInstanceName('Skills on nas.lan')).toThrow(/has a dot/);
  });
});
