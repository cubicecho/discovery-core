# Serving a document

Serve a public JSON discovery document over HTTP with open CORS, a cache lifetime, an ETag and `304`. Pick the function by what you already have: a Node or Express app, a handler that chose to answer, or no Node server at all.

## In an app, beside other routes

`answeringMiddleware` answers the requests it owns and passes the rest to `next`. Check the path yourself with `requestPath`, which drops the query string.

```ts
import { answeringMiddleware, documentHandler, requestOrigin, requestPath } from '@cubicecho/discovery-core';

const PATH = '/.well-known/example.json';

const serve = documentHandler('application/json', (request) => ({
  specVersion: '1.0',
  url: `${requestOrigin(request)}/api`,
}));

export const exampleDiscovery = answeringMiddleware(async (request, response) => {
  const isMine = requestPath(request) === PATH;
  if (isMine) {
    await serve(request, response);
  }
  return isMine;
});
```

Mount it with `app.use(exampleDiscovery)`. Several of these can share an app in any order, as long as each answers only its own path. An error thrown by the document source goes to `next(error)`.

The source runs on every request, so it can follow configuration that changes while the process runs.

## Without a path check

`documentHandler` checks no path and answers every request it is given. Use it bare only on a route that already matched:

```ts
import { documentHandler } from '@cubicecho/discovery-core';

const handler = documentHandler('application/json', () => ({ specVersion: '1.0' }), { maxAgeSeconds: 60 });
// Express 5: app.all('/.well-known/example.json', handler);
```

Use `app.all`, not `app.get`, so the handler also answers `OPTIONS` and `405`. `writeDocument(request, response, document, mediaType)` does the same for a document you already hold.

## Without a Node server

`documentResponse` works out the status, headers and body for any framework:

```ts
import { documentResponse } from '@cubicecho/discovery-core';

export function fetchHandler(request: Request): Response {
  const { status, headers, body } = documentResponse({ specVersion: '1.0' }, 'application/json', {
    method: request.method,
    ifNoneMatch: request.headers.get('if-none-match') ?? undefined,
  });
  return new Response(body === '' ? null : body, { status, headers });
}
```

It answers `GET` and `HEAD` with the document, `OPTIONS` with `204`, and any other method with `405`. The body is empty for `HEAD`, `OPTIONS`, `304` and `405`.

## URLs inside the document

`requestOrigin(request)` is the `scheme://host[:port]` the client used, from its `Host` header. It throws when there is no `Host` header, and it reads the scheme from the socket, so it says `http` behind a TLS-terminating proxy. See [common mistakes](common-mistakes.md#using-requestorigin-behind-a-tls-terminating-proxy).
