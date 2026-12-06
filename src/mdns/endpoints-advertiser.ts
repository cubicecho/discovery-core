/**
 * Keeping one mDNS announcement per endpoint in step with settings that can change while the process runs.
 */

import type { Advertisement } from './advertise-service.ts';
import type { Advertiser, AdvertiserOptions } from './advertiser.ts';
import { toError } from './report-error.ts';

/** What every line the advertiser logs starts with. */
const LOG_PREFIX = 'LAN discovery: ';

/**
 * What the advertiser needs from its host.
 *
 * @typeParam O - What `start` takes for one endpoint.
 */
export interface EndpointsAdvertiserDeps<O extends AdvertiserOptions> {
  /** Whether to announce at all; read on every `sync`, so it can follow a live setting. */
  isWanted: () => boolean;
  /**
   * Every endpoint to announce, each under its own name; read on every `sync`, so an endpoint added, removed or
   * changed follows.
   */
  endpoints: () => readonly O[];
  /**
   * What an endpoint announces, the same however its options were written (defaults filled in, lists sorted), so an
   * endpoint is restarted only when this changes.
   */
  fingerprint: (endpoint: O) => string;
  /** Told when an announcement starts or stops, and why one could not. */
  log: (message: string) => void;
  /** Starts one announcement, e.g. a package's own `advertise`. */
  start: (options: O) => Promise<Advertisement>;
}

/** An announcement that is out, and what it announced. */
interface Running {
  /** What it announced, to tell when the endpoint changed. */
  fingerprint: string;
  advertisement: Advertisement;
}

/**
 * An advertiser for several endpoints that announces nothing until the first `sync`.
 *
 * @typeParam O - What `start` takes for one endpoint.
 * @param deps - The setting, the endpoints, how to fingerprint one, the log and the announcer.
 * @returns The advertiser.
 *
 * @remarks
 * Calls run one after another, so a quick on-off-on never announces an endpoint twice. An endpoint whose fingerprint
 * changed is stopped and announced again. One that could not be announced (its name is taken, multicast is blocked)
 * is logged, and the next `sync` tries it again; the others are unaffected. A name listed twice is announced once,
 * from its first endpoint.
 */
export function createEndpointsAdvertiser<O extends AdvertiserOptions>(deps: EndpointsAdvertiserDeps<O>): Advertiser {
  const running = new Map<string, Running>();
  let queue: Promise<void> = Promise.resolve();

  const stopOne = async (name: string): Promise<void> => {
    const current = running.get(name);
    if (current === undefined) {
      return;
    }
    running.delete(name);
    try {
      await current.advertisement.stop();
      deps.log(`${LOG_PREFIX}stopped advertising "${name}"`);
    } catch (error) {
      deps.log(`${LOG_PREFIX}could not stop advertising "${name}": ${toError(error).message}`);
    }
  };

  const startOne = async (options: O, fingerprint: string): Promise<void> => {
    try {
      const advertisement = await deps.start({
        ...options,
        onError: options.onError ?? ((error: Error) => deps.log(`${LOG_PREFIX}${error.message}`)),
      });
      running.set(options.name, { fingerprint, advertisement });
      deps.log(`${LOG_PREFIX}advertising "${options.name}" on port ${options.port}`);
    } catch (error) {
      deps.log(`${LOG_PREFIX}could not advertise "${options.name}": ${toError(error).message}`);
    }
  };

  /** The endpoints wanted now, one per name: a repeated name keeps its first endpoint, and the rest are logged. */
  const wantedByName = (): Map<string, O> => {
    const byName = new Map<string, O>();
    const endpoints = deps.isWanted() ? deps.endpoints() : [];
    for (const endpoint of endpoints) {
      if (byName.has(endpoint.name)) {
        deps.log(`${LOG_PREFIX}"${endpoint.name}" is listed twice; advertising the first`);
        continue;
      }
      byName.set(endpoint.name, endpoint);
    }
    return byName;
  };

  const apply = async (): Promise<void> => {
    const wanted = wantedByName();
    const stale = [...running].filter(([name, { fingerprint }]) => {
      const endpoint = wanted.get(name);
      return endpoint === undefined || deps.fingerprint(endpoint) !== fingerprint;
    });
    await Promise.all(stale.map(([name]) => stopOne(name)));
    const missing = [...wanted.values()].filter((endpoint) => running.has(endpoint.name) === false);
    await Promise.all(missing.map((endpoint) => startOne(endpoint, deps.fingerprint(endpoint))));
  };

  const stopAll = async (): Promise<void> => {
    await Promise.all([...running.keys()].map(stopOne));
  };

  const enqueue = (step: () => Promise<void>): Promise<void> => {
    queue = queue.then(step, step);
    return queue;
  };

  return { sync: () => enqueue(apply), close: () => enqueue(stopAll) };
}
