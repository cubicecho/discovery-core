/**
 * Keeping an mDNS instance name to what goes on the wire: one DNS label, with no dot.
 */

import { createHash } from 'node:crypto';
import { INSTANCE_NAME_MAX_BYTES } from '../core/consts.ts';

/** How many hex characters of the full name's hash end a shortened name, keeping it unique. */
const HASH_CHARS = 6;

/** What separates a shortened name from its hash. */
const CUT_MARK = '~';

/** The dot that separates DNS labels; bonjour-service announces one in a name as a `-`. */
const DOT = '.';

/** What bonjour-service puts on the wire for a dot. */
const DOT_ON_THE_WIRE = '-';

/**
 * The UTF-8 length of a string.
 *
 * @param text - Any text.
 * @returns Its length in bytes.
 */
function byteLength(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

/**
 * Throws unless a name goes on the wire as it is: one DNS label, and no dot. A dot is refused because
 * bonjour-service announces it as a `-`, so watchers would see another name than the one given.
 *
 * @param name - An instance name.
 * @throws If it is empty, longer than `INSTANCE_NAME_MAX_BYTES` UTF-8 bytes, or has a dot.
 */
export function assertInstanceName(name: string): void {
  const bytes = byteLength(name);
  const isOutOfRange = bytes === 0 || bytes > INSTANCE_NAME_MAX_BYTES;
  if (isOutOfRange) {
    throw new Error(
      `The instance name "${name}" is ${bytes} bytes; it must be 1 to ${INSTANCE_NAME_MAX_BYTES}. ` +
        'Shorten it, or pass it through fitInstanceName.',
    );
  }
  if (name.includes(DOT)) {
    throw new Error(
      `The instance name "${name}" has a dot, which is announced as "-". ` +
        'Remove it, or pass the name through fitInstanceName.',
    );
  }
}

/**
 * The name as it goes on the wire: dots turned into `-`, as bonjour-service announces them, and the name itself
 * when it then fits in one DNS label, or else its start, `~` and 6 hex characters of its hash, so two long names
 * that start alike stay apart.
 *
 * @param name - The instance name wanted, e.g. `MCP Router on nas.lan: w/a-long-workspace-name`.
 * @returns At most `INSTANCE_NAME_MAX_BYTES` bytes, cut between characters, never inside one.
 *
 * @remarks
 * Pass every name through it before advertising, and compare a watch's names with the fitted ones, so a process
 * recognises its own announcements.
 */
export function fitInstanceName(name: string): string {
  const onTheWire = name.replaceAll(DOT, DOT_ON_THE_WIRE);
  const fitsAsIs = byteLength(onTheWire) <= INSTANCE_NAME_MAX_BYTES;
  if (fitsAsIs) {
    return onTheWire;
  }
  const suffix = `${CUT_MARK}${createHash('sha256').update(name).digest('hex').slice(0, HASH_CHARS)}`;
  const room = INSTANCE_NAME_MAX_BYTES - byteLength(suffix);
  let start = '';
  for (const character of onTheWire) {
    const wouldOverflow = byteLength(start + character) > room;
    if (wouldOverflow) {
      break;
    }
    start += character;
  }
  return `${start}${suffix}`;
}
