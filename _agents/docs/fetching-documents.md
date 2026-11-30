# Fetching a document

Fetch and validate a discovery document from a host nobody has vetted, bounded in time and size, and tell the failures apart.

```ts
import { DocumentFetchError, fetchJson, InvalidDocumentError, parseDocument, specVersionSchema } from '@cubicecho/discovery-core';
import { z } from 'zod';

const exampleSchema = z.object({ specVersion: specVersionSchema(1), url: z.url() });

export async function readExample(url: string, signal?: AbortSignal) {
  try {
    const json = await fetchJson(url, 'application/json', { timeoutMs: 2000 }, { signal });
    return parseDocument(exampleSchema, json, 'example document', url);
  } catch (error) {
    if (error instanceof DocumentFetchError) {
      console.warn(`unreachable (${error.status ?? 'no response'}): ${error.message}`);
      return null;
    }
    if (error instanceof InvalidDocumentError) {
      console.warn(error.message);
      return null;
    }
    throw error;
  }
}
```

- **Limits.** `fetchJson` gives up after `FETCH_DEFAULTS.timeoutMs` (5 seconds, headers and body together) and refuses a body over `maxDocumentBytes` (1 MiB). Change either with the third argument.
- **`fetchJson` doesn't validate.** It returns `unknown`; pass it to `parseDocument`.
- **`specVersionSchema(1)`** accepts any `1.x` and refuses every other major.
- **Errors.** Both classes extend `DiscoveryError`, whose `source` says where the document came from. `DocumentFetchError.status` is the HTTP status, or null when no response arrived. `InvalidDocumentError` covers a body that isn't JSON and one that doesn't match the schema.
- **Cancelling.** An aborted `signal` also surfaces as a `DocumentFetchError` with a null status; the abort is its `cause`.
- **`fetch` option.** The fourth argument also takes a `fetch`, for a proxy-aware one or a test double.

Validating says the document is well formed, not that its host is trustworthy. Decide what to connect to by your own policy.
