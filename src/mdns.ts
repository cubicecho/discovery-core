/**
 * LAN advertising and browsing over mDNS / DNS-SD, for any service type, on one responder per process.
 *
 * A separate entry point, `@cubicecho/discovery-core/mdns`, because it needs the optional peer dependency
 * bonjour-service.
 */

export {
  AdvertiseError,
  type Advertisement,
  advertiseService,
  type ServiceAnnouncement,
} from './mdns/advertise-service.ts';
export { type Advertiser, type AdvertiserDeps, type AdvertiserOptions, createAdvertiser } from './mdns/advertiser.ts';
export {
  type FoundHost,
  type FoundService,
  findServices,
  type ServiceBrowse,
  type ServiceWatch,
  type ServiceWatchHandlers,
  toFoundHost,
  watchServices,
} from './mdns/browse.ts';
export {
  createEntryTracker,
  type EntrySource,
  type EntryTracker,
  type EntryWatchHandlers,
  type HostRead,
} from './mdns/entry-tracker.ts';
export { assertInstanceName, fitInstanceName } from './mdns/instance-name.ts';
export { isOwnService, type ThisMachine, thisMachine } from './mdns/own-service.ts';
export { acquireResponder, type ResponderLease, responderHolders } from './mdns/responder.ts';
export {
  assertLocalPaths,
  FLAG_ON,
  isLocalPath,
  readTxtFlag,
  readTxtPath,
  TXT_TLS_KEY,
  TXT_VERSION_KEY,
} from './mdns/txt.ts';
export { type EntryWatch, watchEntries } from './mdns/watch-entries.ts';
