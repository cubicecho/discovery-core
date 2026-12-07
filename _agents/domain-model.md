# Domain model

What `@cubicecho/discovery-core` is made of: its concepts, who may change them, and what always holds. This
file lives at `_agents/domain-model.md` and describes the code **as it is on this branch**. Proposed changes
are `M` items in the pull request that makes them; they are written in here by the commit that makes them
true. The one exception is an approved rename: the glossary uses the new
word at once and says, after `Owner:`, what the code still calls it and which item renames it. Use these
terms, and only these, in code, tests, docs and reviews.

## Purpose

The shared ground under `@cubicecho/mcp-discovery` and `@cubicecho/graphql-mdns-discovery`: serving a public
discovery document, fetching one from a host nobody vetted, and advertising and finding services on the LAN
over mDNS through one responder per process. It knows no service type, TXT layout or document schema; the
packages built on it bring those.

## Flow

```
request → document handler / answering middleware → document source → document response (CORS, cache, ETag, 304) → client
URL → bounded fetch (time, size, status) → JSON → parse against schema (spec version) → document | discovery error
setting → advertiser sync → package's start → advertise service → responder lease publish → announced
service type → service watch (responder lease find) → found host → entry tracker → host read → entry up / down
```

Dependencies point from specific to general: `serve`, `client` and `mdns` depend on `core`; `core` depends on
nothing of theirs; nothing reachable from the `.` entry depends on `mdns`. The entry tracker knows nothing of
mDNS and is driven by whatever reports hosts. The packages built on this depend on it, never the reverse.

## Actors

Who can change things, and through what.

| Actor | Is | Reaches the system through | May change |
|---|---|---|---|
| Building package | `mcp-discovery`, `graphql-mdns-discovery`, or an app using this directly | The two entry points | Everything it starts: its leases, advertisements, advertisers, watches; the settings it overrides per call |
| Host setting | The live config an advertiser reads (`isWanted`, `options`, `endpoints`) | Read on each `sync` | Whether, and what, the advertiser announces on the next `sync` |
| Document client | Anything that requests a served document over HTTP | The document handler or middleware | Nothing; it reads. Its `Host` header shapes only the origin in its own reply |
| Remote host | A machine whose document is fetched, or that advertises on the LAN | HTTP responses; mDNS packets | What it reports about itself: found hosts, TXT values, documents, entries. All unauthenticated |
| mDNS socket | bonjour-service under the shared responder | Up, down and update events; socket errors | Whether an announcement goes out; found hosts appearing and leaving |
| Refresh timer | The entry watch's interval | `refresh` on the tracker | Triggers re-reads of every known host |

## Lifecycles

### Responder

```
none --first acquire--> open (holders = 1) --acquire / release--> open (holders = n) --last release--> none (socket destroyed)
```

Acquires and releases run one at a time. A release first withdraws every service its lease published.
Owner: `acquireResponder` in `src/mdns/responder.ts`.

### Responder lease

```
held --publish / unpublish / find--> held --release--> released (a second release does nothing)
```

### Advertisement

```
publishing --up event--> announced --stop--> withdrawn
publishing --timeout or socket error--> failed (lease released, AdvertiseError thrown)
```

A socket error after `announced` goes to the announcement's `onError`, or a process warning. Owner:
`advertiseService` in `src/mdns/advertise-service.ts`.

### Advertiser (one announcement, or one per endpoint)

```
idle --sync while wanted, start ok--> announced --sync while unwanted, or close--> idle
idle --sync while wanted, start fails--> idle (logged; the next sync tries again)
announced --stop fails--> idle (logged; the advertiser carries on)
announced (endpoint) --sync with a changed fingerprint--> stopped, then announced again
```

Calls run one after another. `sync` reads the setting each time, but a running announcement's port or path
changes only when it is stopped and started again: the single advertiser by turning it off and on, the
endpoints advertiser by a changed fingerprint. A name listed twice is announced once, from its first
endpoint. Owners: `createAdvertiser` in `src/mdns/advertiser.ts`, `createEndpointsAdvertiser` in
`src/mdns/endpoints-advertiser.ts`.

### Found host

```
unseen --up / txt-update / srv-update--> up (reported) --goodbye or expiry--> down (reported)
```

Owner: `watchServices` in `src/mdns/browse.ts`. A timed browse (`findServices`) lists what is up after
`browseMs`.

### Entry

```
unknown --listed by a host read--> known (up) --re-read, fingerprint changed--> known (up again)
known --read fails for it (isFailed), count < entryFailureLimit--> kept (failing) --listed again--> known
kept --count reaches entryFailureLimit--> down
known --no longer listed, or host down--> down
```

An entry without `isFailed` that is missing from a read goes down at once. A read that finishes after its host
was replaced, went down, or the tracker closed is dropped. After `close` nothing is reported. Owner:
`createEntryTracker` in `src/mdns/entry-tracker.ts`; driven by `watchEntries` in `src/mdns/watch-entries.ts`.

## Invariants

| Invariant | Enforced by |
|---|---|
| A process has at most one responder, shared by every copy of this package in it | `acquireResponder`: one slot on `globalThis` under `Symbol.for('@cubicecho/discovery-core/responder')` |
| Responder acquires and releases never interleave | `inTurn` in `src/mdns/responder.ts` |
| A stop withdraws only services its own lease published | `ResponderLease.unpublish` ignores a service the lease did not publish; `release` unpublishes only its own |
| Stopping one service leaves the others resolvable | `restoreShared` re-registers and re-announces the records the stop took (needs bonjour-service's private `server`; without it, does nothing) |
| Every document fetch is bounded in time and size, and an error status fails it | `fetchText` in `src/client/fetch-json.ts`, from `FETCH_DEFAULTS` plus per-call overrides; `fetchJson` goes through it |
| Every document read failure is a `DiscoveryError` naming its source | `fetchText`, `fetchJson`, `parseDocument` |
| A served document answers only GET, HEAD and OPTIONS, with open CORS, a cache lifetime and an ETag | `documentResponse` in `src/serve/document-response.ts` |
| A document with another major spec version is refused | `specVersionSchema` in `src/core/spec-version.ts` |
| The `.` entry works without bonjour-service | `loadBonjour` is the only runtime import of it; every other import is `import type` |
| An advertiser never runs two announcements of one name at once | The `serialQueue` in `createAdvertiser` / `createEndpointsAdvertiser`; first-wins de-duplication of names |
| Two reads of one host never overlap, and a stale one changes nothing | Per-host read chain and the staleness check in `createEntryTracker` |
| A caller's handler that throws cannot cost other entries their reports | `notify` in `createEntryTracker` |
| A socket error is never dropped | `errorReporter` and the responder's listener set: a caller's handler, else a process warning |
| A path read from a TXT record never points at another host | `readTxtPath` / `isLocalPath` in `src/mdns/txt.ts` |

## Glossary

Grouped by area, in the order a newcomer meets them. One entry per concept. An alias is listed under the
concept it means, never as a second entry.

### Documents

- **Discovery document (document, card, catalog):** a small public JSON file a host serves so others can learn
  what it offers. Owner: the packages built on this; here only as `unknown` plus a schema.
- **Spec version:** the `Major.Minor` version a document carries; any minor of the supported major is read,
  and a newer major is refused. Owner: `specVersionSchema`, `src/core/spec-version.ts`.
- **Document response:** the reply to a request for a document: open to any origin, cacheable for a set time,
  tagged so a client holding the current copy gets "not modified". Owner: `documentResponse`,
  `src/serve/document-response.ts`; `SERVE_DEFAULTS.maxAgeSeconds`.
- **Document handler:** serves one kind of document from a source asked once per request, so the document
  follows config changes. Owner: `documentHandler`, `writeDocument`, `DocumentSource` in
  `src/serve/node-handler.ts`.
- **Answering middleware:** middleware that answers the requests it owns and passes the rest on, so several
  can be mounted in any order. Owner: `answeringMiddleware`, `src/serve/node-handler.ts`.
- **Request origin:** the scheme, host and port a request reached this server at, used to write URLs the
  client can follow. Owner: `requestOrigin`, `src/serve/request-origin.ts`.
- **Bounded fetch:** fetching a document from an unvetted host with a time limit and a size cap. Owner:
  `fetchText`, `fetchJson` in `src/client/fetch-json.ts`; `FETCH_DEFAULTS`.
- **Discovery error:** any failure to read a document, naming where it was read from. Owner: `DiscoveryError`,
  `src/core/errors.ts`.
- **Fetch error:** the document could not be fetched: network failure, timeout, error status or too large.
  Owner: `DocumentFetchError`, `src/core/errors.ts`; carries `status` or null.
- **Invalid document:** the document arrived but is not JSON or does not match its schema. Owner:
  `InvalidDocumentError`; raised by `fetchJson`, `parseDocument` (`src/core/parse.ts`).
- **Credentials refusal:** a fetch the host refused until it is given credentials (401 or 403). Owner:
  `isCredentialsRefusal`, `src/core/errors.ts`.
- **Host slug:** a machine's hostname cut down to one lowercase label, to tell hosts apart in a name. Owner:
  `hostSlug`, `src/core/host-slug.ts`.

### LAN discovery

- **Service type:** the kind of service announced on the LAN, such as `mcp` for `_mcp._tcp`. Owner: chosen by
  the packages built on this; passed to `advertiseService` and `watchServices`.
- **Instance name:** the name people see for one announced service; unique on the network for its type, one
  DNS label, no dot. Owner: `assertInstanceName`, `fitInstanceName` in `src/mdns/instance-name.ts`;
  `INSTANCE_NAME_MAX_BYTES` in `src/core/consts.ts`.
- **Fitted name:** an instance name as it goes on the wire: dots made dashes, and a long one shortened with a
  hash so it stays unique. Owner: `fitInstanceName`.
- **TXT record:** the small set of key-value pairs announced with a service; its layout belongs to each
  service type, its conventions (version key, flags, lists, paths) to this package. Owner: `src/mdns/txt.ts`.
- **TXT flag:** a key that is on when set to `1`. Owner: `FLAG_ON`, `readTxtFlag`; `TXT_TLS_KEY`.
- **Local path:** a path from a TXT record that can only point at the announcing host itself. Owner:
  `isLocalPath`, `assertLocalPaths`, `readTxtPath`.
- **Responder:** the one mDNS socket a process uses for every announcement and browse. Owner:
  `src/mdns/responder.ts`; a bonjour-service `Bonjour` instance.
- **Advertisement (announcement):** one service announced on the LAN until stopped; stopping sends a goodbye
  for it alone. Owner: `advertiseService`, `Advertisement`, `AdvertiseError` in
  `src/mdns/advertise-service.ts`; its input is `ServiceAnnouncement`.
- **Goodbye:** the packet telling peers a service has left, so they drop it at once.
  Owner: sent by bonjour-service on `unpublish` / `release`.
- **Advertiser:** keeps an advertisement in step with a setting that can change while the app runs; a failure
  to start or stop is logged and the app carries on. Owner: `createAdvertiser`, `src/mdns/advertiser.ts`.
- **Endpoints advertiser:** an advertiser for several endpoints, one advertisement each under its own name,
  restarting one whose fingerprint changed. Owner: `createEndpointsAdvertiser`,
  `src/mdns/endpoints-advertiser.ts`; returns an `Advertiser`.
- **Fingerprint:** a string equal for two descriptions of the same thing, so only a real change restarts or
  re-reports it. Owner: supplied by the caller to `createEndpointsAdvertiser` and to `EntrySource`.
- **Browse (find):** listening for one service type for a while and listing what answered. Owner:
  `findServices`, `src/mdns/browse.ts`; `MDNS_DEFAULTS.browseMs`.
- **Service watch:** browsing until stopped, reporting each host as it comes, changes and goes. Owner:
  `watchServices`, `ServiceWatch`, `src/mdns/browse.ts`.
- **Found host:** an announced service seen on the LAN: its name, address, port, TXT record and the origin to
  reach it at. Owner: `FoundHost`, `toFoundHost`, `src/mdns/browse.ts`.
- **Own service:** a found host that is this process's own advertisement, recognised by this machine's name
  or address and the advertised port. Owner: `isOwnService`, `thisMachine`, `src/mdns/own-service.ts`.
- **Entry:** one thing a host's document lists, such as a server or an API; what the watcher cares about.
  Owner: the type `E` in `src/mdns/entry-tracker.ts`; keyed by `EntrySource.keyOf`.
- **Entry watch:** a service watch whose hosts' documents are read, and re-read on a timer, to report
  entries as they come, change and go. Owner: `watchEntries`, `src/mdns/watch-entries.ts`;
  `MDNS_DEFAULTS.refreshMs`.
- **Failure limit:** how many reads in a row an entry may fail before it is reported down. Owner:
  `MDNS_DEFAULTS.entryFailureLimit`; applied in `createEntryTracker`.

### Internals

- **Entry tracker:** turns hosts coming and going into entries coming and going, with no knowledge of mDNS.
  Owner: `createEntryTracker`, `EntryTracker`, `src/mdns/entry-tracker.ts`.
- **Host read:** one read of a host's document: the entries read, the failures, and which missing entries
  failed rather than left. Owner: `HostRead`; produced by `EntrySource.readHost`.
- **Responder lease:** one holder's hold on the responder, through which it publishes, withdraws, browses and
  releases. Owner: `ResponderLease`, `acquireResponder`; `responderHolders` counts them.
- **Responder slot:** where the process's responder lives on `globalThis`, so two copies of this package
  share it. Owner: `responderSlot`, `SLOT_KEY` in `src/mdns/responder.ts`.
- **Shared records restore:** putting back the address records a stop took from the services still
  published. Owner: `restoreShared`, `src/mdns/responder.ts`.
- **Error reporter:** sends an error that cannot be thrown to the caller's handler, else to a process
  warning. Owner: `errorReporter` in `src/mdns/report-error.ts`; it
  reports what `toError` (`src/core/errors.ts`) made of a caught value.
- **Serial queue:** runs async steps one after another, each once the one before has settled, so calls
  that switch something on and off never overlap. Owner: `serialQueue` in `src/core/serial-queue.ts`.
- **Bonjour loader:** imports bonjour-service on first use, with a message saying how to install it. Owner:
  `loadBonjour`, `BonjourEvent` in `src/mdns/load-bonjour.ts`.
- **HTTP vocabulary:** the methods, statuses and headers a document is served and fetched with. Owner:
  `HttpMethod`, `HttpStatus`, `HttpHeader`, `PATH_BASE` in `src/http/vocabulary.ts`.
- **Origin:** `scheme://host[:port]` built one way for served and found hosts. Owner: `originOf`,
  `src/core/origin.ts`; `Scheme` in `src/core/consts.ts`.
- **Settings:** the tunables, each overridable per call. Owner: `SERVE_DEFAULTS`, `FETCH_DEFAULTS`,
  `MDNS_DEFAULTS` in `src/core/defaults.ts`.

## Explain test

A host serves a discovery document through a document handler or answering middleware, and the document
response makes it public, cacheable and tagged. Another machine reads it with a bounded fetch, and parses it
against its schema and spec version; anything that goes wrong is a discovery error, a fetch error or an
invalid document, and a credentials refusal is a fetch error the host answered with 401 or 403. On the LAN,
every advertisement and browse in a process shares one responder through a responder lease. An advertiser
keeps an advertisement, under a fitted instance name with a TXT record, in step with a live setting, logging
and carrying on when a start or stop fails; an endpoints advertiser does this per endpoint, restarting one
whose fingerprint changed. Stopping an advertisement sends a goodbye for it alone. A service watch reports
found hosts as they come and go, skipping its own service if the caller asks; an entry watch reads each host's
document and reports its entries, keeping one that fails until it reaches the failure limit.
