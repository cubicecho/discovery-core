<!-- AI agents: read llms.txt and _agents/docs/ for the full, version-matched API. -->
# @cubicecho/discovery-core

The shared core of the cubicecho discovery packages: serving and fetching public discovery documents, and
advertising and browsing over mDNS.

Apps don't install this directly. They use
[`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery) to be found as an MCP server, or
[`@cubicecho/graphql-mdns-discovery`](https://github.com/cubicecho/graphql-mdns-discovery) to be found as a
GraphQL API. Both are built on this package, so an app that uses them together gets one mDNS responder and
middleware that don't overlap.

## Install

```sh
npm install @cubicecho/discovery-core zod
npm install bonjour-service   # only for @cubicecho/discovery-core/mdns
```

Node 22 or later.

## Quick start

Serve one public document on its own path, with CORS, caching and ETags handled:

```ts
import { createServer } from 'node:http';
import { answeringMiddleware, documentHandler, requestOrigin, requestPath } from '@cubicecho/discovery-core';

const serve = documentHandler('application/json', (request) => ({
  specVersion: '1.0',
  url: `${requestOrigin(request)}/api`,
}));

const discovery = answeringMiddleware(async (request, response) => {
  const isMine = requestPath(request) === '/.well-known/example.json';
  if (isMine) {
    await serve(request, response);
  }
  return isMine;
});

createServer((request, response) => {
  discovery(request, response, (error) => {
    response.writeHead(error ? 500 : 404);
    response.end();
  });
}).listen(3000);
```

Then `curl http://localhost:3000/.well-known/example.json`. In Express, it's `app.use(discovery)`.

## Why one responder per process

When bonjour-service stops a service, it also withdraws the address records that every other service on the
host uses, so peers lose the address of a service that is still up. Here, everything in a process shares one
responder, which puts the shared records straight back. [Advertising on the
LAN](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/mdns-advertising.md) has the details.

## Documentation

- [llms.txt](https://cdn.jsdelivr.net/npm/@cubicecho/discovery-core/llms.txt), the index of every page and export
- [Install and entry points](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/01-install.md)
- [Serving a document](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/serving-documents.md)
- [Fetching a document](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/fetching-documents.md)
- [Advertising on the LAN](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/mdns-advertising.md)
- [Browsing the LAN](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/mdns-browsing.md)
- [TXT records](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/txt-records.md)
- [Building a discovery package](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/building-on-core.md)
- [Common mistakes](https://github.com/cubicecho/discovery-core/blob/main/_agents/docs/common-mistakes.md)
- [Changelog](https://github.com/cubicecho/discovery-core/blob/main/CHANGELOG.md)

## License

[MIT](https://github.com/cubicecho/discovery-core/blob/main/LICENSE)
