# Browsing the LAN

Find hosts advertising a DNS-SD service type, once or continuously, and turn those hosts into the entries their documents list.

## Find or watch hosts

```ts
import { findServices, readTxtFlag, readTxtPath, TXT_TLS_KEY, toFoundHost, watchServices } from '@cubicecho/discovery-core/mdns';
import type { FoundService } from '@cubicecho/discovery-core/mdns';

const browse = {
  type: 'example',
  toHost: (service: FoundService) =>
    toFoundHost(service, (txt) => ({
      tls: readTxtFlag(txt, TXT_TLS_KEY),
      path: readTxtPath(txt, 'path', '/api'),
    })),
};

// Listens for 3 seconds, then answers.
const hosts = await findServices(browse);
for (const { name, origin, txt } of hosts) {
  console.log(name, `${origin}${txt.path}`);
}

// Reports hosts until stopped.
const watch = await watchServices(browse, {
  onUp: (host) => console.log('up', host.origin),
  onDown: (host) => console.log('down', host.name),
  onError: (error) => console.warn(error.message),
});
await watch.stop();
```

`onUp` also fires when a known host changes its record, so treat it as an upsert by `name`. `toFoundHost` builds `origin` from the first IPv4 address, or the mDNS name when there is none, with `https` when the parsed record has `tls: true`.

## Watch what the hosts list

`watchEntries` reads each host's document, and here what that document points at, as hosts come and go, re-reads every host every `refreshMs` (5 minutes), and reports the differences.

```ts
import { DiscoveryError, fetchJson, parseDocument } from '@cubicecho/discovery-core';
import { type FoundHost, readTxtFlag, toFoundHost, watchEntries } from '@cubicecho/discovery-core/mdns';
import { z } from 'zod';

const documentSchema = z.object({ apis: z.array(z.object({ name: z.string(), url: z.string() })) });
const detailsSchema = z.object({ title: z.string() });
type Host = FoundHost<{ tls: boolean }>;
type Api = { host: string; name: string; url: string; title: string };

const watch = await watchEntries<Host, Api>(
  {
    type: 'example',
    toHost: (service) => toFoundHost(service, (txt) => ({ tls: readTxtFlag(txt, 'tls') })),
  },
  {
    readHost: async (host) => {
      const url = `${host.origin}/.well-known/example.json`;
      const json = await fetchJson(url, 'application/json');
      const { apis } = parseDocument(documentSchema, json, 'example document', url);
      const entries: Api[] = [];
      const failures: Error[] = [];
      const failedNames = new Set<string>();
      for (const { name, url: cardUrl } of apis) {
        try {
          const details = parseDocument(detailsSchema, await fetchJson(cardUrl, 'application/json'), 'API', cardUrl);
          entries.push({ host: host.name, name, url: cardUrl, ...details });
        } catch (error) {
          failures.push(error instanceof Error ? error : new Error(String(error)));
          failedNames.add(name);
        }
      }
      return { entries, failures, isFailed: (api) => failedNames.has(api.name) };
    },
    keyOf: (api) => `${api.host}/${api.name}`,
    fingerprint: (api) => JSON.stringify(api),
  },
  {
    onUp: (api) => console.log('up', api.name, api.url),
    onDown: (api) => console.log('down', api.name),
    onError: (error) => console.warn(error instanceof DiscoveryError ? error.source : '', error.message),
  },
);
await watch.stop();
```

- A `readHost` that rejects is reported through `onError` and leaves that host's known entries in place.
- A `readHost` that resolves replaces them: an entry missing from `entries` is reported down, unless `isFailed` says it is one that failed this time. That one stays known until it fails `entryFailureLimit` reads in a row (3), and a successful read starts the count again.
- Identify the entries in `isFailed` by something known without reading them, such as the URL each was read from.
- `fingerprint` must cover everything a caller can see, because an unchanged fingerprint reports nothing.
- An `onUp` or `onDown` that throws is reported through `onError`, and the other entries are still reported. A promise it returns isn't awaited, so catch inside an async handler.
- `createEntryTracker` is the same logic without mDNS, driven by `hostUp` and `hostDown`, for tests or another source of hosts.

A process that also advertises sees itself. Skip its own instance name, and also any host for which `isOwnService(host, ownPort)` is true: announced from this machine (its mDNS name or one of its interface addresses) on the port the process advertises. Other services on the same machine use other ports, so they are still found.
Anything on the LAN can advertise, so decide what to connect to by policy, not by name.
