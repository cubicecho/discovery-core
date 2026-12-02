import { Scheme } from './consts.ts';

/**
 * A host's `scheme://host[:port]` origin, written the way a URL normalizes it.
 *
 * @param isTls - Whether the host speaks HTTPS.
 * @param authority - `host` or `host:port`.
 * @returns E.g. `https://192.168.1.20:3000`.
 */
export function originOf(isTls: boolean, authority: string): string {
  const scheme = isTls ? Scheme.Https : Scheme.Http;
  return new URL(`${scheme}://${authority}`).origin;
}
