/**
 * Keeping an mDNS announcement in step with a setting that can change while the process runs.
 */

import { toError } from '../core/errors.ts';
import type { Advertisement } from './advertise-service.ts';

/** What every line an advertiser logs starts with. */
export const LOG_PREFIX = 'LAN discovery: ';

/** What every advertiser's options carry, whatever the service type. */
export interface AdvertiserOptions {
  /** The instance name, for the log. */
  name: string;
  /** The port, for the log. */
  port: number;
  /** Told about socket errors after the announcement. */
  onError?: (error: Error) => void;
}

/**
 * What the advertiser needs from its host.
 *
 * @typeParam O - What `start` takes.
 */
export interface AdvertiserDeps<O extends AdvertiserOptions> {
  /** Whether the host should be announced; read on every `sync`, so it can follow a live setting. */
  isWanted: () => boolean;
  /** What to announce; read when an announcement starts, so a changed port or path takes effect on the next one. */
  options: () => O;
  /** Told when the announcement starts or stops, and why one could not start. */
  log: (message: string) => void;
  /** Starts an announcement, e.g. a package's own `advertise`. */
  start: (options: O) => Promise<Advertisement>;
}

/** Keeps the announcement in step with `isWanted()`. */
export interface Advertiser {
  /** Starts or stops the announcement to match `isWanted()` as it is when this call runs. */
  sync: () => Promise<void>;
  /** Stops the announcement, if any; call on shutdown so browsers drop the host at once. */
  close: () => Promise<void>;
}

/**
 * An advertiser that announces nothing until the first `sync`.
 *
 * @typeParam O - What `start` takes.
 * @param deps - The setting, what to announce, the log and the announcer.
 * @returns The advertiser.
 *
 * @remarks
 * Calls run one after another, so a quick on-off-on never runs two announcements. One that fails (the name is
 * taken, multicast is blocked) is logged and the host carries on; the next `sync` tries again. A stop that fails is
 * logged too.
 */
export function createAdvertiser<O extends AdvertiserOptions>(deps: AdvertiserDeps<O>): Advertiser {
  let current: Advertisement | null = null;
  const enqueue = serialQueue();

  const stop = async (): Promise<void> => {
    if (!current) {
      return;
    }
    const stopping = current;
    current = null;
    try {
      await stopping.stop();
      deps.log(`${LOG_PREFIX}stopped advertising`);
    } catch (error) {
      deps.log(`${LOG_PREFIX}could not stop advertising: ${toError(error).message}`);
    }
  };

  const apply = async (): Promise<void> => {
    const isUnwanted = deps.isWanted() === false;
    if (isUnwanted) {
      await stop();
      return;
    }
    if (current) {
      return;
    }
    const options = deps.options();
    try {
      current = await deps.start(withLoggedErrors(options, deps.log));
      deps.log(`${LOG_PREFIX}advertising "${options.name}" on port ${options.port}`);
    } catch (error) {
      deps.log(`${LOG_PREFIX}could not advertise: ${toError(error).message}`);
    }
  };

  return { sync: () => enqueue(apply), close: () => enqueue(stop) };
}

/**
 * The options with `onError` filled in, so socket errors reach the log when the caller set no handler.
 *
 * @typeParam O - The options type.
 * @param options - One announcement's options.
 * @param log - The advertiser's log.
 * @returns A copy of the options.
 */
export function withLoggedErrors<O extends AdvertiserOptions>(options: O, log: (message: string) => void): O {
  return { ...options, onError: options.onError ?? ((error: Error) => log(`${LOG_PREFIX}${error.message}`)) };
}

/**
 * A queue that runs each step once the one before has settled, whether it succeeded or failed.
 *
 * @returns The function that adds a step and resolves when that step has run.
 */
export function serialQueue(): (step: () => Promise<void>) => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  return (step) => {
    queue = queue.then(step, step);
    return queue;
  };
}
