/**
 * Finding hosts on the local network by browsing for one DNS-SD service type.
 */

import { isIPv4 } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { MDNS_DEFAULTS, type MdnsSettings } from '../core/defaults.ts';
import { originOf } from '../core/origin.ts';
import { BonjourEvent, type BonjourService } from './load-bonjour.ts';
import { acquireResponder } from './responder.ts';
import type { DecodedTxt } from './txt.ts';

/** What a found service has that a host reader reads. */
export type FoundService = Pick<BonjourService, 'name' | 'host' | 'port' | 'addresses' | 'txt'>;

/**
 * A host found on the network: where it is, and what its TXT record said.
 *
 * @typeParam T - The parsed TXT record.
 */
export interface FoundHost<T> {
  /** The advertised instance name. */
  name: string;
  /** The host's mDNS name, e.g. `nas.local`. */
  host: string;
  port: number;
  /** Every address the host announced. */
  addresses: string[];
  /** What its TXT record said, with defaults filled in. */
  txt: T;
  /** `scheme://address:port`; an IPv4 address when one was announced, the mDNS name otherwise. */
  origin: string;
}

/**
 * Turns a found service into a host, given how to read its TXT record.
 *
 * @typeParam T - The parsed TXT record; its `tls` picks the scheme.
 * @param service - A service from a bonjour-service browser.
 * @param parseTxt - Reads the TXT record, with defaults for what it leaves out.
 * @returns The host.
 */
export function toFoundHost<T extends { tls: boolean }>(
  service: FoundService,
  parseTxt: (txt: DecodedTxt | undefined) => T,
): FoundHost<T> {
  const txt = parseTxt(service.txt);
  const addresses = service.addresses ?? [];
  // IPv4 first: a link-local IPv6 address needs a zone id a URL can't carry, and not every client resolves .local.
  const address = addresses.find((candidate) => isIPv4(candidate)) ?? service.host;
  const origin = originOf(txt.tls, `${address}:${service.port}`);
  return { name: service.name, host: service.host, port: service.port, addresses, txt, origin };
}

/**
 * What to browse for, and how to read what is found.
 *
 * @typeParam H - What a found service becomes.
 */
export interface ServiceBrowse<H> {
  /** The DNS-SD service type without underscores or protocol, e.g. `graphql` for `_graphql._tcp`. */
  type: string;
  /** Turns a found service into the caller's host. */
  toHost: (service: FoundService) => H;
}

/**
 * What a service watch tells its caller.
 *
 * @typeParam H - What a found service becomes.
 */
export interface ServiceWatchHandlers<H> {
  /** A host appeared, or changed its record. */
  onUp: (host: H) => void;
  /** A host said goodbye or expired. */
  onDown?: (host: H) => void;
  /** Socket errors; they are emitted as process warnings when unset. */
  onError?: (error: Error) => void;
}

/**
 * A running watch.
 *
 * @typeParam H - What a found service becomes.
 */
export interface ServiceWatch<H> {
  /** The hosts currently known. */
  hosts: () => H[];
  /** Stops browsing, and closes the socket if nothing else in the process uses it. */
  stop: () => Promise<void>;
}

/**
 * Browses for one service type until stopped, reporting each host as it comes and goes.
 *
 * @typeParam H - What a found service becomes.
 * @param browse - The service type, and how to read a found service.
 * @param handlers - Called as hosts appear and disappear.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 */
export async function watchServices<H>(
  browse: ServiceBrowse<H>,
  handlers: ServiceWatchHandlers<H>,
): Promise<ServiceWatch<H>> {
  const lease = await acquireResponder(handlers.onError);
  const browser = lease.find({ type: browse.type });
  const report = (service: BonjourService) => handlers.onUp(browse.toHost(service));
  browser.on(BonjourEvent.Up, report);
  browser.on(BonjourEvent.TxtUpdate, report);
  browser.on(BonjourEvent.SrvUpdate, report);
  browser.on(BonjourEvent.Down, (service) => handlers.onDown?.(browse.toHost(service)));
  return {
    hosts: () => browser.services.map(browse.toHost),
    stop: () => {
      browser.stop();
      return lease.release();
    },
  };
}

/**
 * Listens for one service type for a while, then lists what answered.
 *
 * @typeParam H - What a found service becomes.
 * @param browse - The service type, and how to read a found service.
 * @param [overrides] - mDNS settings to change; `browseMs` is how long to listen.
 * @returns The hosts, one per advertised instance.
 * @throws If bonjour-service is not installed.
 */
export async function findServices<H>(browse: ServiceBrowse<H>, overrides: Partial<MdnsSettings> = {}): Promise<H[]> {
  const { browseMs } = { ...MDNS_DEFAULTS, ...overrides };
  const watch = await watchServices(browse, { onUp: () => undefined });
  await setTimeout(browseMs);
  const hosts = watch.hosts();
  await watch.stop();
  return hosts;
}
