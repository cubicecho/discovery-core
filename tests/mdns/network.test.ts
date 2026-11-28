import { describe, expect, it } from 'vitest';
import { advertiseService } from '../../src/mdns/advertise-service.ts';
import { type FoundHost, type FoundService, findServices, toFoundHost, watchServices } from '../../src/mdns/browse.ts';
import { responderHolders } from '../../src/mdns/responder.ts';
import { readTxtFlag } from '../../src/mdns/txt.ts';

// Real multicast on this machine's network. Hosted CI runners don't reliably route it, so it runs locally only.
const isCi = process.env.CI === 'true';

type Host = FoundHost<{ tls: boolean }>;

const toHost = (service: FoundService): Host => toFoundHost(service, (txt) => ({ tls: readTxtFlag(txt, 'tls') }));

/** A promise and the function that settles it. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe.skipIf(isCi)('two service types from one process, over real mDNS', () => {
  const name = `discovery-core-test-${process.pid}`;
  const first = { type: 'cdtest-first', toHost };
  const second = { type: 'cdtest-second', toHost };

  it('shares one responder, keeps the types apart, and stopping one leaves the other resolvable', async () => {
    const holdersBefore = responderHolders();
    const sawFirst = deferred<Host>();
    const sawSecond = deferred<Host>();
    const secondDown = deferred<Host>();
    const watchFirst = await watchServices(first, {
      onUp: (host) => host.name === name && sawFirst.resolve(host),
    });
    const watchSecond = await watchServices(second, {
      onUp: (host) => host.name === name && sawSecond.resolve(host),
      onDown: (host) => host.name === name && secondDown.resolve(host),
    });
    try {
      // The same instance name on both types is legal DNS-SD: the full service names differ.
      const one = await advertiseService({ type: first.type, name, port: 45_201, txt: { txtvers: '1' } });
      const two = await advertiseService({ type: second.type, name, port: 45_202, txt: { txtvers: '1' } });
      expect(responderHolders()).toBe(holdersBefore + 4);

      await expect(sawFirst.promise).resolves.toMatchObject({ port: 45_201 });
      await expect(sawSecond.promise).resolves.toMatchObject({ port: 45_202 });
      expect(watchFirst.hosts().every((host) => host.port !== 45_202)).toBe(true);

      await two.stop();
      await expect(secondDown.promise).resolves.toMatchObject({ name });

      // A browse that starts now must still get an address for the first service: the second's goodbye
      // took the host's address records with it, and the shared responder put them back.
      const found = (await findServices(first, { browseMs: 1500 })).find((host) => host.name === name);
      expect(found?.port).toBe(45_201);
      expect(found?.addresses.length).toBeGreaterThan(0);

      await one.stop();
    } finally {
      await watchFirst.stop();
      await watchSecond.stop();
    }
    expect(responderHolders()).toBe(holdersBefore);
  }, 20_000);
});
