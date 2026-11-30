/**
 * Turning hosts that come and go into the entries they list (servers, APIs) coming and going, by reading
 * each host's document.
 *
 * Kept apart from mDNS so it can be driven, and tested, by anything that reports hosts.
 */

import { errorReporter } from './report-error.ts';

/**
 * What one read of a host's document gave.
 *
 * @typeParam E - What the host lists.
 */
export interface HostRead<E> {
  /** Every entry that was read. */
  entries: E[];
  /** Every entry that could not be read; reported through `onError`, and the rest still count. */
  failures: Error[];
}

/**
 * What an entry watch tells its caller.
 *
 * @typeParam E - What the host lists.
 */
export interface EntryWatchHandlers<E> {
  /** An entry appeared, or changed. */
  onUp: (entry: E) => void;
  /** An entry's host left, or its document stopped listing it. */
  onDown?: (entry: E) => void;
  /** A document or entry could not be read, a handler threw, or a socket failed; process warnings when unset. */
  onError?: (error: Error) => void;
}

/**
 * How the tracker reads hosts and tells entries apart.
 *
 * @typeParam H - A host; its `name` is its identity.
 * @typeParam E - What the host lists.
 */
export interface EntrySource<H extends { name: string }, E> {
  /** Reads what a host lists; a rejection is reported through `onError` and changes nothing. */
  readHost: (host: H) => Promise<HostRead<E>>;
  /** An entry's network-unique key, e.g. `<instance>/<name>`. */
  keyOf: (entry: E) => string;
  /** A string equal for two reads of an entry that a caller can't tell apart, so an unchanged re-read reports nothing. */
  fingerprint: (entry: E) => string;
}

/**
 * Tracks the entries on a set of hosts.
 *
 * @typeParam H - A host.
 * @typeParam E - What the host lists.
 */
export interface EntryTracker<H, E> {
  /** A host appeared or changed; its document is read, and the differences reported. */
  hostUp: (host: H) => Promise<void>;
  /** A host left; every entry it had is reported down. */
  hostDown: (host: H) => void;
  /** Re-reads every known host's document. */
  refresh: () => Promise<void>;
  /** The entries currently known. */
  entries: () => E[];
  /** Stops reporting; reads still in flight are dropped. */
  close: () => void;
}

/**
 * A tracker that reports entries through `handlers`.
 *
 * @typeParam H - A host; its `name` is its identity.
 * @typeParam E - What the host lists.
 * @param handlers - Told about entries coming, changing and going, and about errors.
 * @param source - Reads a host, and keys and fingerprints entries.
 * @returns The tracker.
 */
export function createEntryTracker<H extends { name: string }, E>(
  handlers: EntryWatchHandlers<E>,
  source: EntrySource<H, E>,
): EntryTracker<H, E> {
  const report = errorReporter(handlers.onError);
  /** The latest record of each host, by instance name. */
  const hosts = new Map<string, H>();
  /** Each host's entries, by key. */
  const known = new Map<string, Map<string, E>>();
  /** Each host's last read, so two reads of one host never overlap. */
  const reads = new Map<string, Promise<void>>();
  let isClosed = false;

  /** Calls a caller's handler; one that throws is reported, so it can't cost the other entries their reports. */
  const notify = (handler: ((entry: E) => void) | undefined, entry: E): void => {
    try {
      handler?.(entry);
    } catch (error) {
      report(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const sync = async (host: H): Promise<void> => {
    let read: HostRead<E>;
    try {
      read = await source.readHost(host);
    } catch (error) {
      report(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    const isCurrent = isClosed === false && hosts.get(host.name) === host;
    if (isCurrent === false) {
      return;
    }
    for (const failure of read.failures) {
      report(failure);
    }
    const next = new Map<string, E>();
    for (const entry of read.entries) {
      next.set(source.keyOf(entry), entry);
    }
    const previous = known.get(host.name) ?? new Map<string, E>();
    known.set(host.name, next);
    for (const [key, entry] of previous) {
      if (next.has(key) === false) {
        notify(handlers.onDown, entry);
      }
    }
    for (const [key, entry] of next) {
      const before = previous.get(key);
      const isNewOrChanged = before === undefined || source.fingerprint(before) !== source.fingerprint(entry);
      if (isNewOrChanged) {
        notify(handlers.onUp, entry);
      }
    }
  };

  const hostUp = (host: H): Promise<void> => {
    hosts.set(host.name, host);
    const readNext = () => sync(host);
    // Runs whether or not the last read rejected, so one failure can't stop every later read.
    const read = (reads.get(host.name) ?? Promise.resolve()).then(readNext, readNext);
    reads.set(host.name, read);
    return read;
  };

  const hostDown = (host: H): void => {
    hosts.delete(host.name);
    const entries = known.get(host.name) ?? new Map<string, E>();
    known.delete(host.name);
    if (isClosed) {
      return;
    }
    for (const entry of entries.values()) {
      notify(handlers.onDown, entry);
    }
  };

  return {
    hostUp,
    hostDown,
    refresh: async () => {
      await Promise.all([...hosts.values()].map(hostUp));
    },
    entries: () => [...known.values()].flatMap((entries) => [...entries.values()]),
    close: () => {
      isClosed = true;
    },
  };
}
