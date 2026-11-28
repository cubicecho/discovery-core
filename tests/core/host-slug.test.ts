import { describe, expect, it } from 'vitest';
import { hostSlug } from '../../src/core/host-slug.ts';

describe('hostSlug', () => {
  it.each([
    ['NAS', 'nas'],
    ['my_box.lan', 'my-box'],
    ['linux-dev.local', 'linux-dev'],
    ['--edge--', 'edge'],
    ['---', 'host'],
    ['', 'host'],
  ])('%j → %s', (hostname, expected) => {
    expect(hostSlug(hostname)).toBe(expected);
  });

  it('answers the fallback it is given when nothing is usable', () => {
    expect(hostSlug('___', 'router')).toBe('router');
  });

  it('stays within one DNS label, without a dash left at the cut', () => {
    const slug = hostSlug(`${'a'.repeat(62)}_b`);
    expect(slug).toBe('a'.repeat(62));
    expect(hostSlug('x'.repeat(80))).toHaveLength(63);
  });
});
