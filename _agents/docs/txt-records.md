# TXT records

Write and read the TXT record of an advertised service the way every discovery package here does: a layout version, an explicit TLS flag, and paths that can't point at another host.

```ts
import {
  assertLocalPaths,
  type DecodedTxt,
  FLAG_ON,
  readTxtFlag,
  readTxtPath,
  TXT_TLS_KEY,
  TXT_VERSION_KEY,
} from '@cubicecho/discovery-core/mdns';

const DEFAULT_PATH = '/api';

export function buildTxt(path: string, tls: boolean): Record<string, string> {
  assertLocalPaths([path]);
  return { [TXT_VERSION_KEY]: '1', path, ...(tls ? { [TXT_TLS_KEY]: FLAG_ON } : {}) };
}

export function parseTxt(txt: DecodedTxt | undefined) {
  return { path: readTxtPath(txt, 'path', DEFAULT_PATH), tls: readTxtFlag(txt, TXT_TLS_KEY) };
}
```

- **Version.** Put `txtvers` in every record.
- **Flags.** On is the string `'1'` (`FLAG_ON`); off is a missing key. `readTxtFlag` is false for anything else, including `'true'`.
- **Paths.** `assertLocalPaths` throws unless each path starts with a single `/`. On the reading side the record is untrusted, so `readTxtPath` answers the fallback for a missing or unsafe value (`//evil/x`, `http://…`).
- **Lists.** A list value (header names, say) is comma-separated (`TXT_LIST_SEPARATOR`). `assertTxtNames(names, pattern, what)` throws for a name that doesn't match before it is advertised, and `readTxtList(txt, key, pattern)` reads one back, trimmed, leaving out what doesn't match.
- **Header names.** `assertHeaderNames` checks them against `HEADER_NAME_PATTERN` (an RFC 9110 token). Advertise names only, never values: an announcement is public.

```ts
import { assertHeaderNames, HEADER_NAME_PATTERN, readTxtList, TXT_LIST_SEPARATOR } from '@cubicecho/discovery-core/mdns';

assertHeaderNames(['Authorization']);
const txt = { headers: ['Authorization'].join(TXT_LIST_SEPARATOR) };
const requiredHeaders = readTxtList(txt, 'headers', HEADER_NAME_PATTERN); // ['Authorization']
```
