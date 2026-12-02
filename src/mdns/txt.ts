/**
 * The conventions every TXT record in the cubicecho discovery packages follows, whatever service type it belongs to.
 */

/** The key that carries a record's layout version. */
export const TXT_VERSION_KEY = 'txtvers';

/** The key present, set to {@link FLAG_ON}, when the advertised host speaks HTTPS. */
export const TXT_TLS_KEY = 'tls';

/** The value a flag key carries when it is on; a bare key does not survive bonjour-service's decoding. */
export const FLAG_ON = '1';

/**
 * A path URL parsing keeps on the host it is resolved against: one leading `/`, and none of the characters
 * the parser reads as another one (a backslash) or drops (tab, newline, carriage return).
 */
const LOCAL_PATH_PATTERN = /^\/(?!\/)[^\\\t\n\r]*$/;

/**
 * Whether a value from the network is safe to resolve against the host as a path.
 *
 * @param value - A TXT value.
 * @returns true for an absolute path; false for anything else, including what a URL parser reads as `//other-host/…`.
 */
export function isLocalPath(value: unknown): value is string {
  return typeof value === 'string' && LOCAL_PATH_PATTERN.test(value);
}

/**
 * Checks paths about to be advertised, since a client resolves each one against the host.
 *
 * @param paths - The paths a TXT record will carry.
 * @throws If a path is not a plain absolute path.
 */
export function assertLocalPaths(paths: readonly string[]): void {
  for (const path of paths) {
    const isUnsafe = isLocalPath(path) === false;
    if (isUnsafe) {
      throw new Error(
        `An advertised path starts with a single "/" and has no backslash, tab or line break; got "${path}"`,
      );
    }
  }
}

/**
 * Reads a path from a TXT record, falling back when it is missing or unsafe.
 *
 * @param txt - The decoded record, or undefined when the service had none.
 * @param key - The key that holds the path.
 * @param fallback - What to answer when the value can't be used.
 * @returns The path.
 */
export function readTxtPath(txt: Readonly<Record<string, unknown>> | undefined, key: string, fallback: string): string {
  const value = txt?.[key];
  return isLocalPath(value) ? value : fallback;
}

/**
 * Reads a flag from a TXT record.
 *
 * @param txt - The decoded record, or undefined when the service had none.
 * @param key - The flag's key.
 * @returns true when the key is set to {@link FLAG_ON}.
 */
export function readTxtFlag(txt: Readonly<Record<string, unknown>> | undefined, key: string): boolean {
  return txt?.[key] === FLAG_ON;
}
