/**
 * Fetching a discovery document from a host nobody has vetted: bounded in time and size.
 */

import { FETCH_DEFAULTS, type FetchSettings } from '../core/defaults.ts';
import { DocumentFetchError, InvalidDocumentError } from '../core/errors.ts';
import { HttpHeader } from '../http/vocabulary.ts';

/** What every document fetch accepts besides its settings. */
export interface FetchOptions {
  /** Abandons the fetch; combined with the timeout. */
  signal?: AbortSignal;
  /** The fetch to use, for a proxy-aware one or a test double. */
  fetch?: typeof globalThis.fetch;
  /**
   * The HTTP method.
   *
   * @defaultValue `'GET'`
   */
  method?: string;
  /** Headers to send besides `Accept`, such as a protocol version or a key. */
  headers?: Readonly<Record<string, string>>;
  /** The request body, already serialized; send a `Content-Type` in `headers` with it. */
  body?: string;
}

/** A fetched body, still as text, and what the response said about it. */
export interface FetchedText {
  /** The body. */
  text: string;
  /** The response's media type, without its parameters, in lower case; null when it sent none. */
  mediaType: string | null;
  /** The response's headers. */
  headers: Headers;
}

/**
 * Reads a response body, stopping once it passes the size cap.
 *
 * @param response - A response whose body has not been read.
 * @param url - What was fetched, for the error.
 * @param maxBytes - The largest body accepted.
 * @returns The body as text.
 * @throws {@link DocumentFetchError} If the body is larger than `maxBytes`.
 */
async function readBoundedText(response: Response, url: string, maxBytes: number): Promise<string> {
  const tooLarge = () =>
    new DocumentFetchError(
      `${url} is larger than ${maxBytes} bytes; raise maxDocumentBytes to accept it`,
      url,
      response.status,
    );
  const declaredBytes = Number(response.headers.get(HttpHeader.ContentLength) ?? 0);
  const isDeclaredTooLarge = declaredBytes > maxBytes;
  if (isDeclaredTooLarge) {
    await response.body?.cancel();
    throw tooLarge();
  }
  if (!response.body) {
    return '';
  }
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  for await (const chunk of response.body) {
    totalBytes += chunk.byteLength;
    const isTooLarge = totalBytes > maxBytes;
    if (isTooLarge) {
      throw tooLarge();
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Fetches a URL and returns its body as text, bounded in time and size.
 *
 * @param url - What to fetch.
 * @param accept - The media types to ask for, as an `Accept` header.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Abort signal, fetch implementation, and the method, headers and body to send.
 * @returns The body, its media type and the response's headers.
 * @throws {@link DocumentFetchError} On a network failure, timeout, error status or oversized body.
 */
export async function fetchText(
  url: string,
  accept: string,
  overrides: Partial<FetchSettings> = {},
  options: FetchOptions = {},
): Promise<FetchedText> {
  const { timeoutMs, maxDocumentBytes } = { ...FETCH_DEFAULTS, ...overrides };
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const request: RequestInit = {
    method: options.method,
    headers: { ...options.headers, Accept: accept },
    body: options.body,
    signal,
  };

  try {
    const response = await fetchImpl(url, request);
    const requestFailed = response.ok === false;
    if (requestFailed) {
      await response.body?.cancel();
      throw new DocumentFetchError(
        `${url} answered ${response.status} ${response.statusText}`.trim(),
        url,
        response.status,
      );
    }
    const text = await readBoundedText(response, url, maxDocumentBytes);
    return { text, mediaType: mediaTypeOf(response.headers), headers: response.headers };
  } catch (cause) {
    if (cause instanceof DocumentFetchError) {
      throw cause;
    }
    const timedOut = timeout.aborted;
    const reason = timedOut ? `timed out after ${timeoutMs} ms` : 'could not be fetched';
    throw new DocumentFetchError(`${url} ${reason}`, url, null, { cause });
  }
}

/**
 * The media type a response declares, without parameters such as `charset`.
 *
 * @param headers - The response's headers.
 * @returns The type in lower case, or null when there is no `Content-Type`.
 */
function mediaTypeOf(headers: Headers): string | null {
  const contentType = headers.get(HttpHeader.ContentType);
  if (contentType === null) {
    return null;
  }
  const [type = ''] = contentType.split(';');
  return type.trim().toLowerCase();
}

/**
 * Fetches a URL and parses its body as JSON, bounded in time and size.
 *
 * @param url - What to fetch.
 * @param accept - The media type to ask for.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Abort signal, fetch implementation, and the method, headers and body to send.
 * @returns The parsed JSON, not yet validated.
 * @throws {@link DocumentFetchError} On a network failure, timeout, error status or oversized body.
 * @throws {@link InvalidDocumentError} If the body is not JSON.
 */
export async function fetchJson(
  url: string,
  accept: string,
  overrides: Partial<FetchSettings> = {},
  options: FetchOptions = {},
): Promise<unknown> {
  const { text } = await fetchText(url, accept, overrides, options);
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new InvalidDocumentError(`${url} did not return JSON`, url, { cause });
  }
}
