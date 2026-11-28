# AGENTS.md

`@cubicecho/discovery-core`: what `@cubicecho/mcp-discovery` and `@cubicecho/graphql-mdns-discovery`
share. That covers serving and fetching public discovery documents, and mDNS on one responder per process.
Node >= 22, ESM, `zod` and the optional `bonjour-service` as peer dependencies.

The generic rules (TypeScript, Biome, doc comments, commits and releases) are in the
`cubicecho_typescript` skill, and the code rules are in the `coding-standards` skill. This file
holds only what is true of this repo. The tooling is the same as mcp-discovery's.

## Commands

| | |
| --- | --- |
| `npm run check` | `check:biome`, then `check:types` |
| `npm test` | vitest, one pass |
| `npm run build` | emits `dist/`, then regenerates `llms.txt` |

CI checks `llms.txt` with `git diff --exit-code -- llms.txt` after building, so commit it whenever an
export or its first doc sentence changes.

## Layout

| Folder | The concept | Modules |
| --- | --- | --- |
| `core` | what every other folder shares | `defaults` `errors` `parse` `spec-version` `host-slug` |
| `serve` | answering HTTP requests for a document | `document-response` `node-handler` `request-origin` |
| `client` | fetching a document from an unvetted host | `fetch-json` |
| `mdns` | advertising and finding services on a LAN | `responder` `advertise-service` `advertiser` `browse` `entry-tracker` `watch-entries` `txt` `load-bonjour` `report-error` |

Two entry points, the only files that re-export: `src/index.ts` (`.`) and `src/mdns.ts` (`./mdns`).
Nothing reachable from `src/index.ts` may import `mdns/`. Only `load-bonjour.ts` imports bonjour-service at
runtime. Nothing here knows about MCP or GraphQL: service types, TXT layouts, schemas and paths belong to
the packages built on it.

`tests/mdns/network.test.ts` uses real multicast. It runs locally and is skipped when `CI=true`.

## Invariants

- **Every mDNS socket comes from `acquireResponder`.** Never construct `Bonjour` anywhere else. A
  second instance in the process brings back the goodbye conflict described in the README.
- **A stop withdraws only its own service** (`lease.unpublish`), never `unpublishAll`.
- **Every fetch is bounded** by `FETCH_DEFAULTS`.
- **A change here is a change to both discovery packages.** Run their test suites against it before
  releasing.
