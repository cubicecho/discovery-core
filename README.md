# @cubicecho/discovery-core

The shared core of the cubicecho discovery packages. Apps don't install this directly: they use
[`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery) to be found as an MCP server, or
[`@cubicecho/graphql-mdns-discovery`](https://github.com/cubicecho/graphql-mdns-discovery) to be found as a
GraphQL API. Both libraries are built on this one, so an app that uses them together gets one mDNS
responder and middleware that don't overlap.

```bash
npm install @cubicecho/discovery-core zod
npm install bonjour-service   # only for ./mdns
```

## What is here

| Export | Parts |
| --- | --- |
| `.` | `documentResponse` / `writeDocument` / `documentHandler` (open CORS, `Cache-Control`, ETag, `304`, `HEAD`, `OPTIONS`, `405`), `answeringMiddleware`, `requestOrigin`, `fetchJson` (timeout and size cap), `DiscoveryError` and its subclasses, `parseDocument`, `specVersionSchema`, `hostSlug`, the defaults |
| `./mdns` | `advertiseService`, `createAdvertiser`, `watchServices` / `findServices`, `toFoundHost`, `createEntryTracker`, `watchEntries`, TXT helpers, `acquireResponder` |

## One responder per process

Every advertisement and browse goes through `acquireResponder()`, a reference-counted bonjour-service
instance kept on `globalThis`. Two copies of this package in one `node_modules` still share it. The last
release closes the socket.

That fixes a real conflict. bonjour-service unregisters a stopped service's records by name, so stopping
one service removes the host's `A`/`AAAA` records and the `_services._dns-sd._udp` pointer that every other
service on the host also uses. It also sends goodbyes for them, so peers drop the address of a service
that is still up. After a stop, the shared responder registers the remaining services' records again and
announces the ones the stopped service shared with them. RFC 6762 §10.1 has a cache keep a goodbye'd
record for one second, so the announcement arrives before any peer drops the address.
`tests/mdns/network.test.ts` shows the failure without the fix.

## Rules for a package built on this

- Use your own DNS-SD service type (`mcp`, `graphql`) and your own TXT layout, versioned by `txtvers`.
- Serve your own well-known path, and answer only that path: wrap the handler in `answeringMiddleware`
  so a request you don't own goes to `next()`.
- Give your exports names of their own (`advertiseGraphql`, not `advertise`), so an app can import two
  discovery packages without aliasing. Re-export the shared classes from here, so `instanceof` works
  across packages.
- Keep `zod` and `bonjour-service` as peer dependencies with the ranges used here (`>=4.1`, `>=1.4`), so
  an app installs one copy of each.
