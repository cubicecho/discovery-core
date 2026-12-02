# Coding standards ledger

Findings from the `coding-standards` review of this package. IDs are stable: don't renumber when items are
removed. Nothing here changes the public API or behaviour.

## Summary

| ID | Kind | What it does | Buys | Needs | Status |
|---|---|---|---|---|---|
| R1 | Refactor [readability] | Each branch that tests a negative tests a positively named const instead of `x === false` | P20 across 12 checks | — | approved |
| R2 | Refactor [readability] | Combined or inline conditions get a name before they are tested | P1 | — | approved |
| R3 | Refactor [reuse] | One `toError` helper turns a caught value into an `Error` | Three copies become one | — | approved |
| R4 | Refactor [consistency] | The HTTP method and status words move to one serve module, and the handler uses them | No repeated `'GET'` | — | approved |
| R5 | Refactor [reuse] | Serving and mDNS share one scheme vocabulary and one way to build an origin | Two copies become one | — | approved |
| R6 | Refactor [consistency] | bonjour-service event names and the advertiser's log prefix are named once | P16 | — | approved |
| R7 | Refactor [consistency] | Every error class sets its `name` from `new.target` | One way to name errors | — | approved |
| R8 | Refactor [readability] | A timed browse waits with `node:timers/promises` | A delay reads as a delay | — | approved |
| D1 | Docs | One wrapped `@param` tag fits on a line, and a thrown message says how to fix it | Tag syntax and P3 | — | approved |
| T1 | Test [consistency] | Tests use the HTTP vocabulary rather than its words | P16 in tests | R4 | approved |

## Conventions

- Failures throw with a teaching message (P3). Error classes set `name` from `new.target.name`.
- Tunables live in `src/core/defaults.ts`, facts several modules share in `src/core/consts.ts`.
- A vocabulary one concept uses lives in that concept's folder (`src/serve/http.ts`, `src/mdns/load-bonjour.ts`).

## Refactoring

### R1 [readability] — P20: a negative branch tests a positively named const

`src/client/fetch-json.ts`, `src/serve/document-response.ts`, `src/serve/node-handler.ts`,
`src/mdns/advertiser.ts`, `src/mdns/advertise-service.ts`, `src/mdns/entry-tracker.ts` (2),
`src/mdns/own-service.ts`, `src/mdns/responder.ts` (3), `src/mdns/txt.ts`.

### R2 [readability] — P1: name combined or inline conditions

`src/mdns/entry-tracker.ts` (keep through failure), `src/serve/document-response.ts` (ETag match, HEAD
body), `src/mdns/responder.ts` (primitive check, no listeners).

### R3 [reuse] — one `toError` helper

`error instanceof Error ? error : new Error(String(error))` twice in `src/mdns/entry-tracker.ts`, and its
message form in `src/mdns/advertiser.ts`. The helper goes in `src/mdns/report-error.ts`.

### R4 [consistency] — HTTP words in `src/serve/http.ts`

`HttpMethod`, `HttpStatus` and the path-parsing base URL, used by `document-response.ts` and
`node-handler.ts`. Not exported from the package.

### R5 [reuse] — `Scheme` in `src/core/consts.ts`, `originOf` in `src/core/origin.ts`

`src/serve/request-origin.ts` and `src/mdns/browse.ts` each pick `https`/`http` from a flag and build an
origin.

### R6 [consistency] — bonjour-service event names, and the log prefix

`BonjourEvent` in `src/mdns/load-bonjour.ts`, used by `advertise-service.ts` and `browse.ts`. The
`LAN discovery: ` prefix is written four times in `advertiser.ts`.

### R7 [consistency] — `AdvertiseError` sets `name` like `DiscoveryError`

### R8 [readability] — `findServices` waits with `setTimeout` from `node:timers/promises`

## Tests

### T1 [consistency] — `tests/serve/document-response.test.ts` uses `HttpMethod` and `HttpStatus`

## Docs

### D1 — doc-comment format and a teaching message

`src/mdns/watch-entries.ts`: the `@param [overrides]` tag wraps onto an indented line.
`src/serve/request-origin.ts`: the missing-`Host` error says what is wrong but not what to do.

## Not taken

- `_agents/domain-model.md` does not exist yet; building it is a separate modeling task.
- `FETCH_DEFAULTS.maxDocumentBytes` would read better in KiB, but renaming a public settings key is an API
  change nobody asked for (P27).
