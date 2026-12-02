/**
 * Advertising one DNS-SD service on the local network, on the process's shared responder.
 */

import { MDNS_DEFAULTS, type MdnsSettings } from '../core/defaults.ts';
import { BonjourEvent } from './load-bonjour.ts';
import { ownMdnsHostname } from './own-service.ts';
import { errorReporter } from './report-error.ts';
import { acquireResponder } from './responder.ts';

/** The announcement did not go out in time, most often because the name is already in use on the network. */
export class AdvertiseError extends Error {
  /** The instance name that was being advertised. */
  readonly serviceName: string;

  /**
   * Builds the error.
   *
   * @param message - What went wrong and what to check.
   * @param serviceName - The instance name that was being advertised.
   * @param [options] - Carries the underlying `cause`.
   */
  constructor(message: string, serviceName: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AdvertiseError';
    this.serviceName = serviceName;
  }
}

/** One service to advertise. */
export interface ServiceAnnouncement {
  /** The DNS-SD service type without underscores or protocol, e.g. `mcp` for `_mcp._tcp`. */
  type: string;
  /** The instance name people see when browsing. Unique on the network for this type. */
  name: string;
  /** The port the service listens on. */
  port: number;
  /** The TXT record. */
  txt: Record<string, string>;
  /** The mDNS hostname to advertise; the machine's own name plus `.local` when unset. */
  host?: string;
  /** Told about socket errors after the announcement; they are emitted as process warnings when unset. */
  onError?: (error: Error) => void;
}

/** A running advertisement. */
export interface Advertisement {
  /** Sends goodbye packets for this service, and closes the socket if nothing else in the process uses it. */
  stop: () => Promise<void>;
}

/**
 * Advertises a DNS-SD service, resolving once the announcement has gone out.
 *
 * @param announcement - The type, instance name, port and TXT record.
 * @param [overrides] - mDNS settings to change.
 * @returns The advertisement, to stop on shutdown.
 * @throws {@link AdvertiseError} If the announcement does not go out in time or the socket fails first.
 * @throws If bonjour-service is not installed.
 *
 * @remarks
 * Every advertisement in a process shares one responder, so advertising several types from one app (an MCP
 * endpoint and a GraphQL API, say) opens one socket, and stopping one leaves the others resolvable.
 */
export async function advertiseService(
  announcement: ServiceAnnouncement,
  overrides: Partial<MdnsSettings> = {},
): Promise<Advertisement> {
  const { announceTimeoutMs } = { ...MDNS_DEFAULTS, ...overrides };
  const { type, name, port, txt, host = ownMdnsHostname() } = announcement;

  let rejectStart: (error: Error) => void = () => undefined;
  let isUp = false;
  const reportLater = errorReporter(announcement.onError);
  const lease = await acquireResponder((error) => {
    const isStarting = isUp === false;
    if (isStarting) {
      rejectStart(error);
      return;
    }
    reportLater(error);
  });

  const service = lease.publish({ name, type, port, txt, host });
  try {
    await new Promise<void>((resolve, reject) => {
      rejectStart = (cause) =>
        reject(new AdvertiseError(`Advertising "${name}" failed: ${cause.message}`, name, { cause }));
      const timer = setTimeout(() => {
        reject(
          new AdvertiseError(
            `"${name}" was not announced within ${announceTimeoutMs} ms; the name may already be in use on the network`,
            name,
          ),
        );
      }, announceTimeoutMs);
      service.once(BonjourEvent.Up, () => {
        clearTimeout(timer);
        isUp = true;
        resolve();
      });
    });
  } catch (error) {
    await lease.release();
    throw error;
  }
  return { stop: () => lease.release() };
}
