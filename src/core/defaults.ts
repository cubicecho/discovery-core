/** How discovery documents are served. */
export interface ServeSettings {
  /** How long a client may reuse a document before asking again, in seconds. */
  maxAgeSeconds: number;
}

/** The serving defaults; the max age is the one the MCP Server Card spec recommends. */
export const SERVE_DEFAULTS: Readonly<ServeSettings> = Object.freeze({
  maxAgeSeconds: 3600,
});

/** How discovery documents are fetched. */
export interface FetchSettings {
  /** How long one document fetch may take, headers and body together, in ms. */
  timeoutMs: number;
  /** The largest document accepted, in bytes. */
  maxDocumentBytes: number;
}

/** The fetching defaults. */
export const FETCH_DEFAULTS: Readonly<FetchSettings> = Object.freeze({
  timeoutMs: 5000,
  maxDocumentBytes: 1_048_576,
});

/** How mDNS advertising and browsing behave. */
export interface MdnsSettings {
  /** How long a timed browse listens before answering, in ms. */
  browseMs: number;
  /** How long an advertisement waits for its announcement to go out before giving up, in ms. */
  announceTimeoutMs: number;
  /** How often an entry watch re-reads every known host's document, to catch entries added or removed, in ms. */
  refreshMs: number;
  /** How many reads in a row an entry may fail before it is reported down; 1 reports it on the first. */
  entryFailureLimit: number;
}

/** The mDNS defaults; probing alone takes about 750 ms. */
export const MDNS_DEFAULTS: Readonly<MdnsSettings> = Object.freeze({
  browseMs: 3000,
  announceTimeoutMs: 5000,
  refreshMs: 300_000,
  entryFailureLimit: 3,
});
