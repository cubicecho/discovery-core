/**
 * The parts every cubicecho discovery package shares.
 *
 * Serving a public discovery document (open CORS, a cache lifetime, an ETag and `304`), fetching one from a
 * host nobody vetted (bounded in time and size), the errors both report, and the reading rules for a
 * document's `specVersion`. mDNS advertising and browsing, on one responder per process, is the separate
 * `@cubicecho/discovery-core/mdns` export. Apps use `@cubicecho/mcp-discovery` or
 * `@cubicecho/graphql-mdns-discovery`; this package is what they are built on.
 */

export { type FetchedText, type FetchOptions, fetchJson, fetchText } from './client/fetch-json.ts';
export {
  FETCH_DEFAULTS,
  type FetchSettings,
  MDNS_DEFAULTS,
  type MdnsSettings,
  SERVE_DEFAULTS,
  type ServeSettings,
} from './core/defaults.ts';
export {
  DiscoveryError,
  DocumentFetchError,
  InvalidDocumentError,
  isCredentialsRefusal,
  toError,
} from './core/errors.ts';
export { hostSlug } from './core/host-slug.ts';
export { parseDocument } from './core/parse.ts';
export { serialQueue } from './core/serial-queue.ts';
export { specVersionSchema } from './core/spec-version.ts';
export { type DocumentRequest, type DocumentResponse, documentResponse } from './serve/document-response.ts';
export {
  answeringMiddleware,
  type DocumentHandler,
  type DocumentMiddleware,
  type DocumentSource,
  documentHandler,
  requestPath,
  writeDocument,
} from './serve/node-handler.ts';
export { requestOrigin } from './serve/request-origin.ts';
