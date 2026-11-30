# TXT records

Write and read the TXT record of an advertised service the way every discovery package here does: a layout version, an explicit TLS flag, and paths that can't point at another host.

```ts
import { assertLocalPaths, FLAG_ON, readTxtFlag, readTxtPath, TXT_TLS_KEY, TXT_VERSION_KEY } from '@cubicecho/discovery-core/mdns';

const DEFAULT_PATH = '/api';

export function buildTxt(path: string, tls: boolean): Record<string, string> {
  assertLocalPaths([path]);
  return { [TXT_VERSION_KEY]: '1', path, ...(tls ? { [TXT_TLS_KEY]: FLAG_ON } : {}) };
}

export function parseTxt(txt: Readonly<Record<string, unknown>> | undefined) {
  return { path: readTxtPath(txt, 'path', DEFAULT_PATH), tls: readTxtFlag(txt, TXT_TLS_KEY) };
}
```

- **Version.** Put `txtvers` in every record.
- **Flags.** On is the string `'1'` (`FLAG_ON`); off is a missing key. `readTxtFlag` is false for anything else, including `'true'`.
- **Paths.** `assertLocalPaths` throws unless each path starts with a single `/`. On the reading side the record is untrusted, so `readTxtPath` answers the fallback for a missing or unsafe value (`//evil/x`, `http://…`).
