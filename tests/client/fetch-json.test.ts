import { afterEach, describe, expect, it } from 'vitest';
import { fetchJson } from '../../src/client/fetch-json.ts';
import { DocumentFetchError, InvalidDocumentError } from '../../src/core/errors.ts';
import { startServer, type TestServer } from '../helpers.ts';

let server: TestServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('fetchJson', () => {
  it('asks for the media type and parses the body', async () => {
    let accept: string | undefined;
    server = await startServer((request, response) => {
      accept = request.headers.accept;
      response.end('{"ok":true}');
    });
    await expect(fetchJson(`${server.origin}/x`, 'application/vnd.test+json')).resolves.toEqual({ ok: true });
    expect(accept).toBe('application/vnd.test+json');
  });

  it('carries the status of an error response', async () => {
    server = await startServer((_request, response) => {
      response.writeHead(503, 'Service Unavailable');
      response.end();
    });
    await expect(fetchJson(`${server.origin}/x`, 'application/json')).rejects.toMatchObject({ status: 503 });
  });

  it('rejects a body that is not JSON, or too large', async () => {
    server = await startServer((_request, response) => {
      response.end('x'.repeat(64));
    });
    await expect(fetchJson(`${server.origin}/x`, 'application/json')).rejects.toThrow(InvalidDocumentError);
    await expect(fetchJson(`${server.origin}/x`, 'application/json', { maxDocumentBytes: 10 })).rejects.toThrow(
      DocumentFetchError,
    );
  });

  it('gives up after the timeout', async () => {
    server = await startServer(() => undefined);
    await expect(fetchJson(`${server.origin}/x`, 'application/json', { timeoutMs: 100 })).rejects.toThrow(
      /timed out after 100 ms/,
    );
  });
});
