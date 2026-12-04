/** The URL schemes a discovery host is reached over. */
export const Scheme = { Http: 'http', Https: 'https' } as const;
/** A URL scheme a discovery host is reached over. */
export type Scheme = (typeof Scheme)[keyof typeof Scheme];

/** The longest DNS-SD instance name, in UTF-8 bytes: one DNS label (RFC 6763, section 4.1.1). */
export const INSTANCE_NAME_MAX_BYTES = 63;
