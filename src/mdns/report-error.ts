/**
 * Where an mDNS error goes when it can't be thrown: to the caller's handler, or out as a process warning.
 */

/**
 * A caught value as an `Error`, wrapping anything else that was thrown.
 *
 * @param value - What a `catch` caught.
 * @returns The value itself when it is an `Error`, otherwise a new one carrying its text.
 */
export function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/**
 * A function that hands errors to `onError`, or emits them as process warnings when it is unset.
 *
 * @param [onError] - The caller's handler.
 * @returns The reporter.
 */
export function errorReporter(onError?: (error: Error) => void): (error: Error) => void {
  return (error) => {
    if (onError) {
      onError(error);
      return;
    }
    process.emitWarning(error);
  };
}
