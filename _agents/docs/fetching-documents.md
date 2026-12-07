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
- **Credentials.** `isCredentialsRefusal(error)` is true for a `DocumentFetchError` with status 401 or 403: the host is there, but wants a key before it answers.
- **Caught values.** `toError(value)` turns whatever a `catch` caught into an `Error`, wrapping a thrown non-error in one carrying its text.
- **Cancelling.** An aborted `signal` also surfaces as a `DocumentFetchError` with a null status; the abort is its `cause`.
- **`fetch` option.** The fourth argument also takes a `fetch`, for a proxy-aware one or a test double.

## Sending a request, or reading something that isn't JSON

The fourth argument also takes `method`, `headers` and `body`, for a document that has to be asked for, such as a JSON-RPC call. `fetchText` has the same limits and errors, and returns the body as text with the response's `mediaType` and `headers`, for a body that may come as JSON or as a stream of events:

```ts
import { fetchText } from '@cubicecho/discovery-core';

const { text, mediaType, headers } = await fetchText('https://example.com/rpc', 'application/json, text/event-stream', {}, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
});
```

`mediaType` is the `Content-Type` without its parameters, in lower case, or null when the response sent none. The `accept` argument always wins over an `Accept` in `headers`.

Validating says the document is well formed, not that its host is trustworthy. Decide what to connect to by your own policy.
