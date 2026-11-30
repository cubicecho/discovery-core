# Common mistakes

Mistakes that compile and mostly fail silently when building on `@cubicecho/discovery-core`, each with what happens and the fix.

## Returning nothing from an answeringMiddleware function

Only a literal `false` calls `next()`. A function that resolves `undefined` for a request it doesn't own (possible from JavaScript or through a cast) leaves that request hanging with no error. Return a boolean on every path:

```ts
import { answeringMiddleware, documentHandler, requestPath } from '@cubicecho/discovery-core';

const serve = documentHandler('application/json', () => ({ specVersion: '1.0' }));

export const middleware = answeringMiddleware(async (request, response) => {
  const isMine = requestPath(request) === '/.well-known/example.json';
  if (isMine) {
    await serve(request, response);
  }
  return isMine;
});
```

## Mounting documentHandler with app.use

It checks no path, so it answers every URL in the app with the document. Wrap it in `answeringMiddleware` with a `requestPath` check, as above, or mount it on an exact route.

## Passing documentHandler to http.createServer

It returns a promise that rejects when the document source throws, and `http.createServer` ignores that promise, so the rejection is unhandled and ends the process. Use `answeringMiddleware`, which sends errors to `next`, or catch it:

```ts
import { createServer } from 'node:http';
import { documentHandler } from '@cubicecho/discovery-core';

const handler = documentHandler('application/json', () => ({ specVersion: '1.0' }));

createServer((request, response) => {
  handler(request, response).catch(() => {
    response.writeHead(500);
    response.end();
  });
});
```

## Opening a second Bonjour instance, or calling unpublishAll

Stopping one service then sends goodbyes for the host's shared address records, and peers drop the address of services that are still up. Go through `advertiseService`, or `acquireResponder` with `lease.unpublish(service)`.

## Writing a TXT flag as true or as a bare key

`readTxtFlag` is true only for the string `'1'`. A `tls` flag written any other way reads as off, and clients build `http://` URLs for an HTTPS host.

```ts
import { FLAG_ON, TXT_TLS_KEY } from '@cubicecho/discovery-core/mdns';

export const txt = { txtvers: '1', [TXT_TLS_KEY]: FLAG_ON };
```

## Using requestOrigin behind a TLS-terminating proxy

It reads the scheme from the socket, which is plain HTTP there, so the document names `http://` URLs. Build the URLs from the configured public URL instead:

```ts
import { documentHandler, requestOrigin } from '@cubicecho/discovery-core';

const publicUrl: string | undefined = process.env.PUBLIC_URL;

export const handler = documentHandler('application/json', (request) => ({
  url: `${publicUrl ?? requestOrigin(request)}/api`,
}));
```

## Returning a failed entry only in failures

`readHost` results replace what was known about a host. An entry left out of `entries` is reported down even when its failure is temporary. Reject from `readHost` when the whole document couldn't be read, which keeps the known entries.

## Expecting sync to apply a new port

`Advertiser.sync()` leaves a running announcement alone, so a port or name that changed is not announced. Sync with `isWanted` false, then true.

## Throwing from a watchEntries handler

An error thrown by `onUp` or `onDown` does not reach `onError`. From a read, it is an unhandled rejection, and if the process survives it, that host is never read again. Catch inside the handler.
