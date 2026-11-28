import { describe, expect, it } from 'vitest';
import { createEntryTracker } from '../../src/mdns/entry-tracker.ts';

interface Host {
  name: string;
}

interface Entry {
  key: string;
  version: string;
}

/** A tracker over hosts whose entries the test sets, recording every report. */
function setup() {
  const listed = new Map<string, Entry[] | Error>();
  const events: string[] = [];
  const errors: Error[] = [];
  const tracker = createEntryTracker<Host, Entry>(
    {
      onUp: (entry) => events.push(`up ${entry.key}@${entry.version}`),
      onDown: (entry) => events.push(`down ${entry.key}`),
      onError: (error) => errors.push(error),
    },
    {
      readHost: async (host) => {
        const result = listed.get(host.name) ?? [];
        if (result instanceof Error) {
          throw result;
        }
        return { entries: result, failures: [] };
      },
      keyOf: (entry) => entry.key,
      fingerprint: (entry) => entry.version,
    },
  );
  return { tracker, listed, events, errors };
}

describe('createEntryTracker', () => {
  const nas = { name: 'nas' };

  it('reports new, changed and removed entries, and nothing for an unchanged read', async () => {
    const { tracker, listed, events } = setup();
    listed.set('nas', [{ key: 'nas/a', version: '1' }]);
    await tracker.hostUp(nas);
    await tracker.refresh();
    listed.set('nas', [
      { key: 'nas/a', version: '2' },
      { key: 'nas/b', version: '1' },
    ]);
    await tracker.refresh();
    listed.set('nas', [{ key: 'nas/b', version: '1' }]);
    await tracker.refresh();
    expect(events).toEqual(['up nas/a@1', 'up nas/a@2', 'up nas/b@1', 'down nas/a']);
    expect(tracker.entries()).toEqual([{ key: 'nas/b', version: '1' }]);
  });

  it('reports every entry down when its host leaves', async () => {
    const { tracker, listed, events } = setup();
    listed.set('nas', [{ key: 'nas/a', version: '1' }]);
    await tracker.hostUp(nas);
    tracker.hostDown(nas);
    expect(events).toEqual(['up nas/a@1', 'down nas/a']);
    expect(tracker.entries()).toEqual([]);
  });

  it('reports a host that cannot be read as an error, and keeps what it knew', async () => {
    const { tracker, listed, events, errors } = setup();
    listed.set('nas', [{ key: 'nas/a', version: '1' }]);
    await tracker.hostUp(nas);
    listed.set('nas', new Error('down for maintenance'));
    await tracker.refresh();
    expect(errors.map((error) => error.message)).toEqual(['down for maintenance']);
    expect(events).toEqual(['up nas/a@1']);
  });

  it('reports nothing after close', async () => {
    const { tracker, listed, events } = setup();
    listed.set('nas', [{ key: 'nas/a', version: '1' }]);
    tracker.close();
    await tracker.hostUp(nas);
    expect(events).toEqual([]);
  });
});
