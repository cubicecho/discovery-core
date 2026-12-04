import { afterEach, describe, expect, it } from 'vitest';
import { fetchJson, fetchText } from '../../src/client/fetch-json.ts';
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

describe('fetchText', () => {
  it('sends the method, headers and body, and keeps the media type and headers', async () => {
    let seen: { method?: string; version?: string; accept?: string; body: string } | undefined;
    server = await startServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        seen = {
          method: request.method,
          version: request.headers['x-version'] as string | undefined,
          accept: request.headers.accept,
          body,
        };
        response.writeHead(200, { 'Content-Type': 'Text/Event-Stream; charset=utf-8', 'X-Session': 'abc' });
        response.end('data: {}\n\n');
      });
    });
    const fetched = await fetchText(
      `${server.origin}/x`,
      'text/event-stream',
      {},
      {
        method: 'POST',
        headers: { 'X-Version': '2', Accept: 'ignored/type' },
        body: '{"a":1}',
      },
    );
    expect(seen).toEqual({ method: 'POST', version: '2', accept: 'text/event-stream', body: '{"a":1}' });
    expect(fetched.text).toBe('data: {}\n\n');
    expect(fetched.mediaType).toBe('text/event-stream');
    expect(fetched.headers.get('x-session')).toBe('abc');
  });

  it('gives a null media type when the response declares none', async () => {
    server = await startServer((_request, response) => {
      response.removeHeader('content-type');
      response.end('x');
    });
    await expect(fetchText(`${server.origin}/x`, 'text/plain')).resolves.toMatchObject({ mediaType: null });
  });
});
