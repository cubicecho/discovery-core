# Install and entry points

How to depend on `@cubicecho/discovery-core` from a discovery package, which of its two entry points to import, and when `bonjour-service` is needed. An app that only wants to be found installs `@cubicecho/mcp-discovery` or `@cubicecho/graphql-mdns-discovery` instead.

```sh
npm install @cubicecho/discovery-core
```

Keep `zod` and `bonjour-service` as peer dependencies of the package you build, so an app installs one copy of each:

```json
{
  "peerDependencies": { "zod": ">=4.1", "bonjour-service": ">=1.4" },
  "peerDependenciesMeta": { "bonjour-service": { "optional": true } }
}
```

| Import | Holds | Needs |
| --- | --- | --- |
| `@cubicecho/discovery-core` | serving and fetching documents, errors, `hostSlug` | `zod` |
| `@cubicecho/discovery-core/mdns` | advertising and browsing on the LAN | `bonjour-service` |

Give your own package the same split: nothing reachable from its root entry point imports `@cubicecho/discovery-core/mdns`. `bonjour-service` is loaded on first use, so a missing install surfaces as a rejected promise from the first mDNS call (`mDNS needs the optional peer dependency bonjour-service: npm install bonjour-service`).

The package is ESM only and runs on Node 22 or later.
