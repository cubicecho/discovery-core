/** The URL schemes a discovery host is reached over. */
export const Scheme = { Http: 'http', Https: 'https' } as const;
/** A URL scheme a discovery host is reached over. */
export type Scheme = (typeof Scheme)[keyof typeof Scheme];
