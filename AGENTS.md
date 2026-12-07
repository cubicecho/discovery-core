# AGENTS.md

## Commands

| | |
| --- | --- |
| `npm run check` | `check:biome`, then `check:types` |
| `npm test` | vitest, one pass |
| `npm run build` | emits `dist/` |
| `npm run llms` | writes `llms.txt` from `_agents/docs/` and the doc comments; gitignored, and `prepack` writes it for each publish |
| `npm run docs:check` | checks the docs against the `agent-docs-standards` skill; run `llms` first |

## What this is

`@cubicecho/discovery-core`: what `@cubicecho/mcp-discovery` and `@cubicecho/graphql-mdns-discovery`
share. That covers serving and fetching public discovery documents, and mDNS on one responder per process.
Node >= 22, ESM, `zod` and the optional `bonjour-service` as peer dependencies.

The generic rules (TypeScript, Biome, doc comments, commits and releases) are in the
`cubicecho_typescript` skill, the code rules are in the `coding-standards` skill, and the docs rules are in
`agent-docs-standards`. This file holds only what is true of this repo. The tooling is the same as
mcp-discovery's.

## Layout

| Folder | The concept |
| --- | --- |
| `src/core` | what every other folder shares |
| `src/http` | the HTTP words that serving and fetching both use |
| `src/serve` | answering HTTP requests for a document |
| `src/client` | fetching a document from an unvetted host |
| `src/mdns` | advertising and finding services on a LAN |
| `_agents/docs` | pages for an agent building on this package; they ship with it |

Two entry points, the only files that re-export: `src/index.ts` (`.`) and `src/mdns.ts` (`./mdns`).

`tests/mdns/network.test.ts` uses real multicast. It runs locally and is skipped when `CI=true`.

## Always

- **Get every mDNS socket from `acquireResponder`.**
- **Withdraw only a stop's own service** (`lease.unpublish`).
- **Bound every fetch** by `FETCH_DEFAULTS`.
- **Treat a change here as a change to both discovery packages.** Run their test suites against it before
  releasing.
- **Update `_agents/docs/` with an API change.**

## Ask first

- Adding a dependency, or changing a peer range.
- Removing or renaming an export, or changing a default.

## Never

- Construct `Bonjour` outside `responder.ts`. A second instance in the process brings back the goodbye
  conflict in `_agents/docs/mdns-advertising.md`.
- Call `unpublishAll`.
- Import `mdns/` from anything reachable from `src/index.ts`, or import bonjour-service at runtime outside
  `load-bonjour.ts`.
- Put MCP or GraphQL knowledge here: service types, TXT layouts, schemas and paths belong to the packages
  built on it.
- Commit `llms.txt`.
