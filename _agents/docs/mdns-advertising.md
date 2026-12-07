# Advertising on the LAN

Announce a DNS-SD service over mDNS, keep the announcement in step with a live setting, and share one responder across everything in the process.

- [Advertise once](#advertise-once)
- [Instance names](#instance-names)
- [Follow a setting](#follow-a-setting)
- [Several endpoints](#several-endpoints)
- [One responder per process](#one-responder-per-process)

## Advertise once

```ts
import { AdvertiseError, advertiseService, TXT_VERSION_KEY } from '@cubicecho/discovery-core/mdns';

try {
  const advertisement = await advertiseService({
    type: 'example', // announced as _example._tcp
    name: 'nas',
    port: 3000,
    txt: { [TXT_VERSION_KEY]: '1', path: '/api' },
    onError: (error) => console.warn(error.message),
  });
  process.once('SIGTERM', () => void advertisement.stop());
} catch (error) {
  if (error instanceof AdvertiseError) {
    console.warn(error.message);
  } else {
    throw error;
  }
}
```

It resolves once the announcement has gone out, and rejects with `AdvertiseError` after `announceTimeoutMs` (5 seconds), most often because the instance name is already taken on the network. `stop()` sends the goodbyes, so call it on shutdown.

`type` has no underscores or protocol. `host` defaults to the machine's hostname plus `.local`. In a container, use host networking: Docker's default bridge drops multicast.

## Instance names

An instance name is one DNS label: at most 63 bytes of UTF-8. bonjour-service also announces each `.` as a `-`, so a watcher sees another name than the one given. Pass a name built from a hostname, a title or a user's input through `fitInstanceName` before advertising it, and compare what a watch finds with the fitted name, so the process recognises itself:

```ts
import { hostname } from 'node:os';
import { fitInstanceName } from '@cubicecho/discovery-core/mdns';

const name = fitInstanceName(`Skills on ${hostname()}`); // 'Skills on nas-lan', or a long one cut to 63 bytes with ~ and a hash
```

`assertInstanceName(name)` throws for a name that wouldn't go on the wire as it is: empty, over 63 bytes, or with a dot.

## Follow a setting

`createAdvertiser` starts and stops the announcement to match a setting. Nothing is announced until the first `sync()`. A start or stop that fails is logged, and `sync()` and `close()` still resolve.

```ts
import { type AdvertiserOptions, advertiseService, createAdvertiser } from '@cubicecho/discovery-core/mdns';

const settings = { lanDiscovery: true };

const advertiser = createAdvertiser<AdvertiserOptions>({
  isWanted: () => settings.lanDiscovery,
  options: () => ({ name: 'nas', port: 3000 }),
  log: (message) => console.log(message),
  start: ({ name, port, onError }) =>
    advertiseService({ type: 'example', name, port, txt: { txtvers: '1' }, onError }),
});

await advertiser.sync(); // call again whenever the setting changes
await advertiser.close(); // on shutdown
```

Name the options type: without it, TypeScript infers it from `options` and `start` has no `onError`.

## Several endpoints

`createEndpointsAdvertiser` keeps one announcement per endpoint, each under its own name, in step with a list that can change. An endpoint whose `fingerprint` changes is stopped and announced again; the others are left alone. A name listed twice is announced once, from its first entry.

```ts
import { type AdvertiserOptions, advertiseService, createEndpointsAdvertiser } from '@cubicecho/discovery-core/mdns';

interface Endpoint extends AdvertiserOptions {
  path: string;
}

const advertiser = createEndpointsAdvertiser<Endpoint>({
  isWanted: () => settings.lanDiscovery,
  endpoints: () => [
    { name: 'nas', port: 3000, path: '/api' },
    { name: 'nas: team', port: 3000, path: '/api/team' },
  ],
  fingerprint: ({ port, path }) => JSON.stringify([port, path]),
  log: (message) => console.log(message),
  start: ({ name, port, path, onError }) =>
    advertiseService({ type: 'example', name, port, txt: { txtvers: '1', path }, onError }),
});
```

A failed start is logged, not thrown, and the next `sync()` tries again. `sync()` doesn't restart a running announcement, so to apply a new port or name, sync with `isWanted` false and then true.

## One responder per process

Every advertisement and browse goes through `acquireResponder()`, a reference-counted `bonjour-service` instance kept on `globalThis`, so two copies of this package in one process still share it. The last release closes the socket. It exists because stopping a service on one Bonjour instance withdraws the host's address records for every other service on that host.

Use the lease directly only for what `advertiseService` and `watchServices` don't cover:

```ts
import { acquireResponder } from '@cubicecho/discovery-core/mdns';

const lease = await acquireResponder((error) => console.warn(error.message));
const service = lease.publish({ name: 'nas', type: 'example', port: 3000, txt: { txtvers: '1' } });
await lease.unpublish(service); // this service only
await lease.release(); // withdraws whatever this lease still publishes
```

Stop a browser from `lease.find(...)` before releasing. `responderHolders()` is the number of open leases, for a test that checks nothing leaked.
