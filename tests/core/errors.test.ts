import { describe, expect, it } from 'vitest';
import { DocumentFetchError, InvalidDocumentError, isCredentialsRefusal, toError } from '../../src/core/errors.ts';
import { HttpStatus } from '../../src/http/vocabulary.ts';

describe('isCredentialsRefusal', () => {
  it.each([HttpStatus.Unauthorized, HttpStatus.Forbidden])('is true for a fetch refused with %i', (status) => {
    expect(isCredentialsRefusal(new DocumentFetchError('refused', 'http://h/x', status))).toBe(true);
  });

  it.each([
    ['another error status', new DocumentFetchError('refused', 'http://h/x', HttpStatus.MethodNotAllowed)],
    ['no response', new DocumentFetchError('timed out', 'http://h/x', null)],
    ['an invalid document', new InvalidDocumentError('not JSON', 'http://h/x')],
    ['something else', new Error('401')],
  ])('is false for %s', (_what, error) => {
    expect(isCredentialsRefusal(error)).toBe(false);
  });
});

describe('toError', () => {
  it('returns an Error as it is', () => {
    const error = new TypeError('bad');
    expect(toError(error)).toBe(error);
  });

  it('wraps anything else, carrying its text', () => {
    const error = toError('timed out');
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('timed out');
  });
});
