/**
 * The HTTP words a discovery document is served and fetched with.
 */

/** The methods a discovery document answers. */
export const HttpMethod = { Get: 'GET', Head: 'HEAD', Options: 'OPTIONS' } as const;
/** One of the methods a discovery document answers. */
export type HttpMethod = (typeof HttpMethod)[keyof typeof HttpMethod];

/** The statuses a discovery document is answered with, or refused with. */
export const HttpStatus = {
  Ok: 200,
  NoContent: 204,
  NotModified: 304,
  Unauthorized: 401,
  Forbidden: 403,
  MethodNotAllowed: 405,
} as const;
/** One of the statuses a discovery document is answered or refused with. */
export type HttpStatus = (typeof HttpStatus)[keyof typeof HttpStatus];

/** The response headers a fetch reads, as `Headers.get` takes them. */
export const HttpHeader = { ContentLength: 'content-length', ContentType: 'content-type' } as const;

/** The base a request target is resolved against to read its path; only the path is used. */
export const PATH_BASE = 'http://localhost';
