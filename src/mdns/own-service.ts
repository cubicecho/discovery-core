/**
 * Telling a host found on the network apart from this process's own announcement.
 */

import { hostname, networkInterfaces } from 'node:os';
import type { FoundHost } from './browse.ts';

/** The domain every mDNS hostname lives under. */
const MDNS_DOMAIN = '.local';

/** The prefix an IPv4 address carries when written as IPv6. */
const IPV4_MAPPED_PREFIX = '::ffff:';

/** What separates an IPv6 address from its zone id, as in `fe80::1%eth0`. */
const IPV6_ZONE_SEPARATOR = '%';

/** How this machine shows up on the network. */
export interface ThisMachine {
  /** Its mDNS hostname, e.g. `nas.local`: what `advertiseService` announces when given no `host`. */
  host: string;
  /** Every address its network interfaces have, loopback included. */
  addresses: string[];
}

/**
 * Writes an address the one way it is compared: lowercase, with no IPv6 zone and no IPv4-mapped prefix.
 *
 * @param address - An IPv4 or IPv6 address.
 * @returns The address, normalized.
 */
function normalizeAddress(address: string): string {
  const withoutZone = address.toLowerCase().split(IPV6_ZONE_SEPARATOR)[0] ?? '';
  const isIpv4Mapped = withoutZone.startsWith(IPV4_MAPPED_PREFIX);
  return isIpv4Mapped ? withoutZone.slice(IPV4_MAPPED_PREFIX.length) : withoutZone;
}

/**
 * Writes an mDNS hostname the one way it is compared: lowercase, with no trailing dot.
 *
 * @param name - A hostname.
 * @returns The name, normalized.
 */
function normalizeHost(name: string): string {
  return name.toLowerCase().replace(/\.$/, '');
}

/**
 * This machine's mDNS hostname: its OS hostname under `.local`.
 *
 * @returns E.g. `nas.local`.
 */
export function ownMdnsHostname(): string {
  return `${hostname()}${MDNS_DOMAIN}`;
}

/**
 * This machine's mDNS hostname and the addresses of its network interfaces, read now.
 *
 * @returns The machine.
 */
export function thisMachine(): ThisMachine {
  const addresses = Object.values(networkInterfaces()).flatMap((entries) =>
    (entries ?? []).map((entry) => entry.address),
  );
  return { host: ownMdnsHostname(), addresses };
}

/**
 * Whether a found host is this process's own announcement: announced from this machine, on the port it advertises.
 *
 * @param found - A host from a browse or watch.
 * @param ownPort - The port this process advertises.
 * @param [machine] - This machine's mDNS hostname and addresses.
 * @returns True when the host is this machine (by its mDNS name or one of its addresses) and the port is `ownPort`.
 *
 * @remarks
 * Use it beside a check of the instance name: it still holds when the name is not the one expected. Other services
 * on this machine listen on other ports, so they are still found.
 */
export function isOwnService(
  found: Pick<FoundHost<unknown>, 'host' | 'addresses' | 'port'>,
  ownPort: number,
  machine: ThisMachine = thisMachine(),
): boolean {
  const isOwnPort = found.port === ownPort;
  if (isOwnPort === false) {
    return false;
  }
  const isOwnHostname = normalizeHost(found.host) === normalizeHost(machine.host);
  if (isOwnHostname) {
    return true;
  }
  const ownAddresses = new Set(machine.addresses.map(normalizeAddress));
  return found.addresses.some((address) => ownAddresses.has(normalizeAddress(address)));
}
