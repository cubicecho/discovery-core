import { describe, expect, it } from 'vitest';
import { DocumentFetchError, InvalidDocumentError, isCredentialsRefusal } from '../../src/core/errors.ts';

describe('isCredentialsRefusal', () => {
  it.each([401, 403])('is true for a fetch refused with %i', (status) => {
    expect(isCredentialsRefusal(new DocumentFetchError('refused', 'http://h/x', status))).toBe(true);
  });

  it.each([
    ['a server error', new DocumentFetchError('down', 'http://h/x', 500)],
    ['no response', new DocumentFetchError('timed out', 'http://h/x', null)],
    ['an invalid document', new InvalidDocumentError('not JSON', 'http://h/x')],
    ['something else', new Error('401')],
  ])('is false for %s', (_what, error) => {
    expect(isCredentialsRefusal(error)).toBe(false);
  });
});
