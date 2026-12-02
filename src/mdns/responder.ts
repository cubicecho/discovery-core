/**
 * One mDNS responder per process, shared by every advertisement and browse that any discovery package starts.
 *
 * Two packages (say mcp-discovery and graphql-mdns-discovery) in one app would otherwise open a Bonjour
 * instance each. That works, but stopping one of them sends goodbyes for the host's address records, which
 * the other still needs, so peers drop the address of a service that is still up. With one responder, a
 * stop can put the shared records straight back.
 */

import type BonjourModule from 'bonjour-service';
import { type Bonjour, type BonjourService, loadBonjour } from './load-bonjour.ts';

/** What `publish` takes: bonjour-service's service config. */
export type ServiceConfig = BonjourModule.ServiceConfig;

/** What `find` takes: bonjour-service's browser config. */
export type BrowserConfig = BonjourModule.BrowserConfig;

/** A bonjour-service browser. */
export type BonjourBrowser = BonjourModule.Browser;

/** One DNS record as bonjour-service builds it. */
type ServiceRecord = ReturnType<BonjourService['records']>[number];

/** The part of bonjour-service's private record server that a stop needs to put shared records back. */
interface RecordServer {
  register: (records: ServiceRecord[]) => void;
  mdns: { respond: (records: ServiceRecord[], callback: () => void) => void };
}

/** The process-wide responder, while anything holds it. */
interface SharedResponder {
  bonjour: Bonjour;
  /** How many leases are open. */
  holders: number;
  /** Told about socket errors; one per lease that asked. */
  listeners: Set<(error: Error) => void>;
  /** Every service published through a lease and not yet stopped. */
  services: Set<BonjourService>;
}

/** What lives on `globalThis`, so two copies of this package in one process still share. */
interface ResponderSlot {
  /** The responder, or null when nobody holds one. */
  current: SharedResponder | null;
  /** The last acquire or release, so they run one after another. */
  queue: Promise<void>;
}

/** A hold on the shared responder; release it when done. */
export interface ResponderLease {
  /**
   * Publishes a service on the shared responder.
   *
   * @param config - The service.
   * @returns The service; listen for its `up` event.
   */
  publish: (config: ServiceConfig) => BonjourService;
  /**
   * Withdraws one service, sending goodbyes for it alone as far as peers can tell.
   *
   * @param service - A service this lease published.
   * @returns Once the goodbyes have gone out.
   */
  unpublish: (service: BonjourService) => Promise<void>;
  /**
   * Starts browsing on the shared responder.
   *
   * @param config - The service type to browse for.
   * @returns The browser; stop it before releasing.
   */
  find: (config: BrowserConfig) => BonjourBrowser;
  /**
   * Gives the hold back; the last release closes the socket.
   *
   * @returns Once the hold is released, and the socket closed if this was the last.
   */
  release: () => Promise<void>;
}

/** Where the slot lives on `globalThis`. */
const SLOT_KEY = Symbol.for('@cubicecho/discovery-core/responder');

/**
 * Whether a value is a responder slot this package put on `globalThis`.
 *
 * @param value - What is under the slot's key.
 * @returns true for a slot.
 */
function isResponderSlot(value: unknown): value is ResponderSlot {
  return typeof value === 'object' && value !== null && 'current' in value && 'queue' in value;
}

/**
 * The process's responder slot, made on first use.
 *
 * @returns The slot.
 */
function responderSlot(): ResponderSlot {
  const existing: unknown = Reflect.get(globalThis, SLOT_KEY);
  if (isResponderSlot(existing)) {
    return existing;
  }
  const slot: ResponderSlot = { current: null, queue: Promise.resolve() };
  Reflect.set(globalThis, SLOT_KEY, slot);
  return slot;
}

/**
 * Runs a step after every acquire and release before it.
 *
 * @typeParam T - What the step answers.
 * @param slot - The responder slot.
 * @param step - The step.
 * @returns What the step answered.
 */
function inTurn<T>(slot: ResponderSlot, step: () => Promise<T>): Promise<T> {
  const result = slot.queue.then(step);
  slot.queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Whether a value has what {@link RecordServer} describes.
 *
 * @param value - bonjour-service's private `server` field.
 * @returns true when it can register records and respond with them.
 */
function isRecordServer(value: unknown): value is RecordServer {
  const isPrimitive = typeof value !== 'object' || value === null;
  if (isPrimitive) {
    return false;
  }
  const hasRegister = 'register' in value && typeof value.register === 'function';
  const mdns: unknown = 'mdns' in value ? value.mdns : null;
  const canRespond =
    typeof mdns === 'object' && mdns !== null && 'respond' in mdns && typeof mdns.respond === 'function';
  return hasRegister && canRespond;
}

/**
 * The key two records share when they describe the same name and type.
 *
 * @param record - A record.
 * @returns `<type> <name>`, lowercased as DNS compares names.
 */
function recordKey(record: ServiceRecord): string {
  return `${record.type} ${record.name.toLowerCase()}`;
}

/**
 * Puts back the records a stop took from the services that are still published.
 *
 * @param bonjour - The shared instance.
 * @param stopped - The records of the service that was stopped.
 * @param remaining - The services still published.
 * @returns Once the restored records have been announced.
 *
 * @remarks
 * bonjour-service unregisters a stopped service's records by name, so the host's A and AAAA records and the
 * `_services._dns-sd._udp` pointer go for every service, and it sends goodbyes for the address records. This
 * registers the remaining services' records again and announces the ones that shared a name with the stopped
 * service. RFC 6762 §10.1 has a cache keep a goodbye'd record for one second, so the announcement arrives
 * before any peer drops the address. Without the private `server` field (a future bonjour-service), it
 * does nothing, which is the behaviour of separate responders.
 */
function restoreShared(bonjour: Bonjour, stopped: ServiceRecord[], remaining: BonjourService[]): Promise<void> {
  const server: unknown = Reflect.get(bonjour, 'server');
  const hasNothingToRestore = remaining.length === 0 || isRecordServer(server) === false;
  if (hasNothingToRestore) {
    return Promise.resolve();
  }
  const records = remaining.flatMap((service) => service.records());
  server.register(records);
  const stoppedKeys = new Set(stopped.map(recordKey));
  const shared = records.filter((record) => stoppedKeys.has(recordKey(record)));
  if (shared.length === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => server.mdns.respond(shared, () => resolve()));
}

/**
 * Opens the shared responder, or joins the one already open.
 *
 * @param [onError] - Told about socket errors while the lease is held; process warnings get them when nobody listens.
 * @returns The lease.
 * @throws If bonjour-service is not installed.
 */
export function acquireResponder(onError?: (error: Error) => void): Promise<ResponderLease> {
  const slot = responderSlot();
  return inTurn(slot, async () => {
    if (slot.current === null) {
      const Bonjour = await loadBonjour();
      const listeners = new Set<(error: Error) => void>();
      const report = (error: Error) => {
        const hasListeners = listeners.size > 0;
        if (hasListeners) {
          for (const listener of listeners) {
            listener(error);
          }
          return;
        }
        process.emitWarning(error);
      };
      slot.current = { bonjour: new Bonjour({}, report), holders: 0, listeners, services: new Set() };
    }
    const shared = slot.current;
    shared.holders += 1;
    if (onError) {
      shared.listeners.add(onError);
    }
    const own = new Set<BonjourService>();
    let isReleased = false;

    const unpublish = async (service: BonjourService): Promise<void> => {
      const isForeign = own.delete(service) === false;
      if (isForeign) {
        return;
      }
      shared.services.delete(service);
      const stopped = service.records();
      await new Promise<void>((resolve) => service.stop(() => resolve()));
      await restoreShared(shared.bonjour, stopped, [...shared.services]);
    };

    return {
      publish: (config) => {
        const service = shared.bonjour.publish(config);
        own.add(service);
        shared.services.add(service);
        return service;
      },
      unpublish,
      find: (config) => shared.bonjour.find(config),
      release: async () => {
        if (isReleased) {
          return;
        }
        isReleased = true;
        await Promise.all([...own].map(unpublish));
        await inTurn(slot, async () => {
          if (onError) {
            shared.listeners.delete(onError);
          }
          shared.holders -= 1;
          const isStillHeld = shared.holders > 0;
          if (isStillHeld) {
            return;
          }
          slot.current = null;
          await new Promise<void>((resolve) => shared.bonjour.destroy(() => resolve()));
        });
      },
    };
  });
}

/**
 * How many leases the shared responder has open, for tests and diagnostics.
 *
 * @returns 0 when no responder is open.
 */
export function responderHolders(): number {
  return responderSlot().current?.holders ?? 0;
}
