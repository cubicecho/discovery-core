/**
 * Watching the local network for entries: mDNS finds the hosts, and each host's document says what it lists.
 */

import { MDNS_DEFAULTS, type MdnsSettings } from '../core/defaults.ts';
import { type ServiceBrowse, watchServices } from './browse.ts';
import { createEntryTracker, type EntrySource, type EntryWatchHandlers } from './entry-tracker.ts';

/**
 * A running entry watch.
 *
 * @typeParam E - What the hosts list.
 */
export interface EntryWatch<E> {
  /** The entries currently known. */
  entries: () => E[];
  /** Re-reads every known host's document now, instead of waiting for the next refresh. */
  refresh: () => Promise<void>;
  /** Stops browsing and refreshing. */
  stop: () => Promise<void>;
}

/**
 * Watches the network for the entries hosts of one service type list, reporting each as it appears, changes and goes.
 *
 * @typeParam H - A host; its `name` is its identity.
 * @typeParam E - What the host lists.
 * @param browse - The service type, and how to read a found service.
 * @param source - Reads a host's document, and keys and fingerprints entries.
 * @param handlers - Told about entries and errors.
 * @param [overrides] - mDNS settings to change; `refreshMs` is how often documents are re-read, and `entryFailureLimit` how many failed
 *   reads in a row an entry survives.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 *
 * @remarks
 * Anything on the LAN can advertise, and its documents are unauthenticated: decide what to connect to by
 * policy, not by a name alone. A process that also advertises sees itself; skip its own instance name.
 */
export async function watchEntries<H extends { name: string }, E>(
  browse: ServiceBrowse<H>,
  source: EntrySource<H, E>,
  handlers: EntryWatchHandlers<E>,
  overrides: Partial<MdnsSettings> = {},
): Promise<EntryWatch<E>> {
  const { refreshMs } = { ...MDNS_DEFAULTS, ...overrides };
  const tracker = createEntryTracker(handlers, source, overrides);
  const serviceWatch = await watchServices(browse, {
    // hostUp reports a document that can't be read through onError rather than rejecting.
    onUp: (host) => void tracker.hostUp(host),
    onDown: (host) => tracker.hostDown(host),
    onError: handlers.onError,
  });
  const timer = setInterval(() => void tracker.refresh(), refreshMs);
  timer.unref();
  return {
    entries: tracker.entries,
    refresh: tracker.refresh,
    stop: async () => {
      clearInterval(timer);
      tracker.close();
      await serviceWatch.stop();
    },
  };
}
