import { describe, expect, it } from 'vitest';
import { answeringMiddleware, documentHandler, requestPath } from '../../src/serve/node-handler.ts';
import { startServer } from '../helpers.ts';

const MEDIA_TYPE = 'application/vnd.test+json';

describe('answeringMiddleware', () => {
  it('lets two middlewares share an app, each answering only its own path, in either order', async () => {
    const serveA = documentHandler(MEDIA_TYPE, () => ({ doc: 'a' }));
    const serveB = documentHandler(MEDIA_TYPE, () => ({ doc: 'b' }));
    const a = answeringMiddleware(async (request, response) => {
      const isMine = requestPath(request) === '/a.json';
      if (isMine) {
        await serveA(request, response);
      }
      return isMine;
    });
    const b = answeringMiddleware(async (request, response) => {
      const isMine = requestPath(request) === '/b.json';
      if (isMine) {
        await serveB(request, response);
      }
      return isMine;
    });
    for (const chain of [
      [a, b],
      [b, a],
    ]) {
      const server = await startServer((request, response) => {
        const [first, second] = chain;
        first?.(request, response, () =>
          second?.(request, response, () => {
            response.writeHead(404);
            response.end();
          }),
        );
      });
      try {
        await expect((await fetch(`${server.origin}/a.json?x=1`)).json()).resolves.toEqual({ doc: 'a' });
        await expect((await fetch(`${server.origin}/b.json`)).json()).resolves.toEqual({ doc: 'b' });
        expect((await fetch(`${server.origin}/c.json`)).status).toBe(404);
      } finally {
        await server.close();
      }
    }
  });

  it('passes an error from the answer to next', async () => {
    const failure = new Error('config unreadable');
    const middleware = answeringMiddleware(async () => {
      throw failure;
    });
    const received = await new Promise<unknown>((resolve) => {
      // biome-ignore lint/suspicious/noExplicitAny: the request and response are never read when the answer throws
      middleware({} as any, {} as any, resolve);
    });
    expect(received).toBe(failure);
  });
});
