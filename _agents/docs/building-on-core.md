# Building a discovery package

The rules a package built on `@cubicecho/discovery-core` follows so that an app can use it beside the other discovery packages without clashes.

- **Its own service type and TXT layout.** Use a DNS-SD type of your own (`mcp`, `graphql`) and a TXT layout versioned by `txtvers`. See [TXT records](txt-records.md).
- **Its own well-known path, and only that path.** Wrap the handler in `answeringMiddleware` and check `requestPath`, so a request you don't own goes to `next()`. See [serving a document](serving-documents.md).
- **Its own export names.** Export `advertiseGraphql`, not `advertise`, so an app can import two discovery packages without aliasing.
- **The shared classes, re-exported.** Re-export `DiscoveryError`, `DocumentFetchError` and `InvalidDocumentError` from here instead of declaring your own, so `instanceof` works across packages.
- **The same peers.** Keep `zod` (`>=4.1`) and `bonjour-service` (`>=1.4`, optional) as peer dependencies. See [install](01-install.md).
- **The shared responder.** Advertise and browse through this package only; never construct `Bonjour`. See [advertising](mdns-advertising.md#one-responder-per-process).
- **The shared helpers.** Use `toError` for a caught value, `serialQueue` for calls that must not overlap (a setting switched on, off and on again), and start each log line with `LOG_PREFIX` (from `./mdns`), rather than copying them.
- **An mDNS entry point of its own.** Keep mDNS behind `./mdns`, so an app that only serves a document doesn't need `bonjour-service`.
