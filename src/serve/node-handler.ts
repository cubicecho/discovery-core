/**
 * Request handlers for Node's `http` server, which Express 5 and most other Node frameworks also accept.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ServeSettings } from '../core/defaults.ts';
import { HttpMethod, PATH_BASE } from '../http/vocabulary.ts';
import { documentResponse } from './document-response.ts';

/**
 * Where a handler gets the document it serves, asked once per request so it can follow config changes.
 *
 * @typeParam T - The document type.
 */
export type DocumentSource<T> = (request: IncomingMessage) => T | Promise<T>;

/** A Node request handler; it rejects when the document source throws. */
export type DocumentHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

/** Express-style middleware: it answers the requests it owns and passes every other request to `next`. */
export type DocumentMiddleware = (
  request: IncomingMessage,
  response: ServerResponse,
  next: (error?: unknown) => void,
) => void;

/**
 * Writes a discovery document as the response to a request.
 *
 * @param request - The request, for its method and `If-None-Match`.
 * @param response - Where to write.
 * @param document - The document.
 * @param mediaType - Its `Content-Type`.
 * @param [overrides] - Serving settings to change.
 */
export function writeDocument(
  request: IncomingMessage,
  response: ServerResponse,
  document: unknown,
  mediaType: string,
  overrides: Partial<ServeSettings> = {},
): void {
  // Node always sets `method` on a server's request; it is optional only for client-side messages.
  const method = request.method ?? HttpMethod.Get;
  const ifNoneMatch = request.headers['if-none-match'];
  const { status, headers, body } = documentResponse(document, mediaType, { method, ifNoneMatch }, overrides);
  response.writeHead(status, headers);
  response.end(body);
}

/**
 * A handler that serves one kind of discovery document.
 *
 * @typeParam T - The document type.
 * @param mediaType - The document's `Content-Type`.
 * @param source - Returns the document for a request.
 * @param [overrides] - Serving settings to change.
 * @returns The handler.
 */
export function documentHandler<T>(
  mediaType: string,
  source: DocumentSource<T>,
  overrides: Partial<ServeSettings> = {},
): DocumentHandler {
  return async (request, response) => {
    writeDocument(request, response, await source(request), mediaType, overrides);
  };
}

/**
 * Turns an "answer if it is mine" function into middleware.
 *
 * @param answer - Writes the response and resolves true for a request it owns; resolves false for any other.
 * @returns The middleware: a request `answer` passes on goes to `next`, and an error goes to `next(error)`.
 *
 * @remarks
 * Several discovery middlewares can be mounted on one app in any order, as long as each answers only its own
 * paths: the first that declines hands the request to the next.
 */
export function answeringMiddleware(
  answer: (request: IncomingMessage, response: ServerResponse) => Promise<boolean>,
): DocumentMiddleware {
  return (request, response, next) => {
    answer(request, response).then(
      (answered) => {
        const wasDeclined = answered === false;
        if (wasDeclined) {
          next();
        }
      },
      (error: unknown) => next(error),
    );
  };
}

/**
 * The path a request asks for, without its query string.
 *
 * @param request - An incoming request.
 * @returns E.g. `/.well-known/ai-catalog.json`.
 */
export function requestPath(request: IncomingMessage): string {
  return new URL(request.url ?? '/', PATH_BASE).pathname;
}
