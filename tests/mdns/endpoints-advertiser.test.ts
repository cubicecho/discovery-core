import { describe, expect, it, vi } from 'vitest';
import type { Advertisement } from '../../src/mdns/advertise-service.ts';
import { createEndpointsAdvertiser } from '../../src/mdns/endpoints-advertiser.ts';

/** One endpoint's options, as a package's `advertise` would take them. */
interface Endpoint {
  name: string;
  port: number;
  path?: string;
  headers?: string[];
  onError?: (error: Error) => void;
}

/**
 * What an endpoint announces, defaults filled in and headers sorted.
 *
 * @param endpoint - Its options.
 * @returns The fingerprint.
 */
function fingerprint({ port, path = '/x', headers = [] }: Endpoint): string {
  return JSON.stringify([port, path, [...headers].sort()]);
}

/**
 * An advertiser over a fake announcer, with the setting and the endpoints under the test's control.
 *
 * @returns The advertiser, the setting, the endpoints, the fakes, and which names were stopped.
 */
function setup() {
  const setting = { on: false };
  const endpoints: Endpoint[] = [
    { name: 'Router on nas', port: 3000, path: '/mcp' },
    { name: 'Router on nas: w/team', port: 3000, path: '/mcp/w/team', headers: ['Authorization'] },
  ];
  const stopped: string[] = [];
  const start = vi.fn(
    async (options: Endpoint): Promise<Advertisement> => ({
      stop: async () => {
        stopped.push(options.name);
      },
    }),
  );
  const log = vi.fn();
  const advertiser = createEndpointsAdvertiser({
    isWanted: () => setting.on,
    endpoints: () => endpoints,
    fingerprint,
    log,
    start,
  });
  return { advertiser, setting, endpoints, start, stopped, log };
}

/**
 * The names a fake announcer was asked to start, in order.
 *
 * @param start - The fake.
 * @returns The names.
 */
function startedNames(start: ReturnType<typeof setup>['start']): string[] {
  return start.mock.calls.map(([options]) => options.name);
}

describe('createEndpointsAdvertiser', () => {
  it('announces nothing while the setting is off', async () => {
    const { advertiser, start } = setup();
    await advertiser.sync();
    expect(start).not.toHaveBeenCalled();
  });

  it('announces each endpoint once, and stops them all when the setting turns off', async () => {
    const { advertiser, setting, start, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    await advertiser.sync();
    expect(startedNames(start)).toEqual(['Router on nas', 'Router on nas: w/team']);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ headers: ['Authorization'] }));
    setting.on = false;
    await advertiser.sync();
    expect(stopped.sort()).toEqual(['Router on nas', 'Router on nas: w/team']);
  });

  it('follows an endpoint added, removed or changed, and leaves the others alone', async () => {
    const { advertiser, setting, endpoints, start, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    endpoints.splice(1, 1, { name: 'Router on nas: w/ops', port: 3000, path: '/mcp/w/ops' });
    endpoints[0] = { name: 'Router on nas', port: 4000, path: '/mcp' };
    await advertiser.sync();
    expect(stopped.sort()).toEqual(['Router on nas', 'Router on nas: w/team']);
    expect(startedNames(start).slice(2).sort()).toEqual(['Router on nas', 'Router on nas: w/ops']);
  });

  it('does not restart an endpoint whose fingerprint is unchanged', async () => {
    const { advertiser, setting, endpoints, start } = setup();
    setting.on = true;
    await advertiser.sync();
    endpoints[1] = { headers: ['Authorization'], path: '/mcp/w/team', port: 3000, name: 'Router on nas: w/team' };
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('never announces an endpoint twice, even when a sync arrives mid-start', async () => {
    const { advertiser, setting, endpoints, start } = setup();
    endpoints.splice(1);
    let finishStart: () => void = () => undefined;
    start.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishStart = () => resolve({ stop: async () => undefined });
        }),
    );
    setting.on = true;
    const first = advertiser.sync();
    const second = advertiser.sync();
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    finishStart();
    await Promise.all([first, second]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('acts on the setting as it is when a queued sync runs', async () => {
    const { advertiser, setting, start } = setup();
    setting.on = true;
    const first = advertiser.sync();
    setting.on = false;
    await Promise.all([first, advertiser.sync()]);
    expect(start).not.toHaveBeenCalled();
  });

  it('logs an endpoint that could not be announced, keeps the others, and tries it again next sync', async () => {
    const { advertiser, setting, start, log } = setup();
    start.mockRejectedValueOnce(new Error('the name may already be in use'));
    setting.on = true;
    await advertiser.sync();
    expect(log).toHaveBeenCalledWith(
      'LAN discovery: could not advertise "Router on nas": the name may already be in use',
    );
    await advertiser.sync();
    expect(startedNames(start)).toEqual(['Router on nas', 'Router on nas: w/team', 'Router on nas']);
  });

  it('stops everything on close, whatever the setting says', async () => {
    const { advertiser, setting, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    await advertiser.close();
    expect(stopped).toHaveLength(2);
  });
});

describe('createEndpointsAdvertiser, when the host gets things wrong', () => {
  it('announces a repeated name once, and stops it on close', async () => {
    const stopped: number[] = [];
    const start = vi.fn(
      async (options: Endpoint): Promise<Advertisement> => ({
        stop: async () => {
          stopped.push(options.port);
        },
      }),
    );
    const log = vi.fn();
    const advertiser = createEndpointsAdvertiser({
      isWanted: () => true,
      endpoints: () => [
        { name: 'A', port: 1 },
        { name: 'A', port: 2 },
      ],
      fingerprint,
      log,
      start,
    });
    await advertiser.sync();
    await advertiser.sync();
    await advertiser.close();
    expect(start).toHaveBeenCalledTimes(1);
    expect(stopped).toEqual([1]);
    expect(log).toHaveBeenCalledWith('LAN discovery: "A" is listed twice; advertising the first');
  });

  it('logs a stop that fails, and still starts what changed', async () => {
    const endpoints: Endpoint[] = [{ name: 'A', port: 1 }];
    const start = vi.fn(
      async (_options: Endpoint): Promise<Advertisement> => ({
        stop: async () => {
          throw new Error('socket closed');
        },
      }),
    );
    const log = vi.fn();
    const advertiser = createEndpointsAdvertiser({
      isWanted: () => true,
      endpoints: () => endpoints,
      fingerprint,
      log,
      start,
    });
    await advertiser.sync();
    endpoints[0] = { name: 'A', port: 2 };
    await expect(advertiser.sync()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith('LAN discovery: could not stop advertising "A": socket closed');
    expect(start).toHaveBeenLastCalledWith(expect.objectContaining({ port: 2 }));
  });
});
