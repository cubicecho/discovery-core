/**
 * The `Major.Minor` version a discovery document carries, and the rule for reading one: any minor of the
 * supported major is accepted, and a higher major is refused with a message that says so.
 */

import { z } from 'zod';

/** `Major.Minor`, both non-negative integers. */
const SPEC_VERSION_PATTERN = /^(\d+)\.(\d+)$/;

/**
 * A schema for a document's `specVersion` that accepts any minor of one major.
 *
 * @param supportedMajor - The major version the reader understands, e.g. `1`.
 * @returns The schema.
 */
export function specVersionSchema(supportedMajor: number) {
  return z
    .string()
    .regex(SPEC_VERSION_PATTERN, 'Must be Major.Minor, e.g. 1.0')
    .refine((specVersion) => {
      const [, major] = SPEC_VERSION_PATTERN.exec(specVersion) ?? [];
      return Number(major) === supportedMajor;
    }, `Only specVersion ${supportedMajor}.x is supported`);
}
