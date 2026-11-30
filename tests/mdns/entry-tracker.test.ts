import { describe, expect, it } from 'vitest';
import type { MdnsSettings } from '../../src/core/defaults.ts';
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

/**
 * A tracker whose handler throws on one report, recording the others.
 *
 * @param failing - The report that throws, e.g. `up nas/a`.
 */
function setupThrowing(failing: string) {
  const listed = new Map<string, Entry[]>();
  const reported: string[] = [];
  const errors: Error[] = [];
  const record = (event: string) => {
    if (event === failing) {
      throw new Error(`handler: ${event}`);
    }
    reported.push(event);
  };
  const tracker = createEntryTracker<Host, Entry>(
    {
      onUp: (entry) => record(`up ${entry.key}`),
      onDown: (entry) => record(`down ${entry.key}`),
      onError: (error) => errors.push(error),
    },
    {
      readHost: async (host) => ({ entries: listed.get(host.name) ?? [], failures: [] }),
      keyOf: (entry) => entry.key,
      fingerprint: (entry) => entry.version,
    },
  );
  return { tracker, listed, reported, errors };
}

/**
 * A tracker over one host whose reads the test scripts, some of whose entries fail.
 *
 * @param [overrides] - mDNS settings to change.
 */
function setupFailing(overrides: Partial<MdnsSettings> = {}) {
  let listed: string[] = [];
  let failing: string[] = [];
  const events: string[] = [];
  const errors: string[] = [];
  const tracker = createEntryTracker<Host, Entry>(
    {
      onUp: (entry) => events.push(`up ${entry.key}`),
      onDown: (entry) => events.push(`down ${entry.key}`),
      onError: (error) => errors.push(error.message),
    },
    {
      readHost: async () => ({
        entries: listed.map((key) => ({ key, version: '1' })),
        failures: failing.map((key) => new Error(`${key} failed`)),
        isFailed: (entry) => failing.includes(entry.key),
      }),
      keyOf: (entry) => entry.key,
      fingerprint: (entry) => entry.version,
    },
    overrides,
  );
  const read = (nextListed: string[], nextFailing: string[]): Promise<void> => {
    listed = nextListed;
    failing = nextFailing;
    return tracker.hostUp({ name: 'nas' });
  };
  return { tracker, read, events, errors };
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

  it('reports an onUp that throws, still reports the other entries, and reads the host again', async () => {
    const { tracker, listed, errors, reported } = setupThrowing('up nas/a');
    listed.set('nas', [
      { key: 'nas/a', version: '1' },
      { key: 'nas/b', version: '1' },
    ]);
    await tracker.hostUp(nas);
    expect(errors.map((error) => error.message)).toEqual(['handler: up nas/a']);
    expect(reported).toEqual(['up nas/b']);

    listed.set('nas', [{ key: 'nas/c', version: '1' }]);
    await tracker.refresh();
    expect(reported).toEqual(['up nas/b', 'down nas/a', 'down nas/b', 'up nas/c']);
  });

  it('reports an onDown that throws on a read, and still reports the other entries', async () => {
    const { tracker, listed, errors, reported } = setupThrowing('down nas/a');
    listed.set('nas', [
      { key: 'nas/a', version: '1' },
      { key: 'nas/b', version: '1' },
    ]);
    await tracker.hostUp(nas);
    listed.set('nas', []);
    await tracker.refresh();
    expect(errors.map((error) => error.message)).toEqual(['handler: down nas/a']);
    expect(reported).toEqual(['up nas/a', 'up nas/b', 'down nas/b']);
  });

  it('reports an onDown that throws when its host leaves, and still reports the other entries', async () => {
    const { tracker, listed, errors, reported } = setupThrowing('down nas/a');
    listed.set('nas', [
      { key: 'nas/a', version: '1' },
      { key: 'nas/b', version: '1' },
    ]);
    await tracker.hostUp(nas);
    tracker.hostDown(nas);
    expect(errors.map((error) => error.message)).toEqual(['handler: down nas/a']);
    expect(reported).toEqual(['up nas/a', 'up nas/b', 'down nas/b']);
  });

  it('reads a host again after a read that rejected, even when onError is what threw', async () => {
    let reads = 0;
    const tracker = createEntryTracker<Host, Entry>(
      {
        onUp: () => undefined,
        onError: (error) => {
          throw error;
        },
      },
      {
        readHost: async () => {
          reads += 1;
          throw new Error('down for maintenance');
        },
        keyOf: (entry) => entry.key,
        fingerprint: (entry) => entry.version,
      },
    );
    await expect(tracker.hostUp(nas)).rejects.toThrow('down for maintenance');
    await expect(tracker.hostUp(nas)).rejects.toThrow('down for maintenance');
    expect(reads).toBe(2);
  });

  it('keeps an entry whose read failed, and reports nothing when it comes back unchanged', async () => {
    const { tracker, read, events, errors } = setupFailing();
    await read(['a', 'b'], []);
    await read(['a'], ['b']);
    expect(tracker.entries().map(({ key }) => key)).toEqual(['a', 'b']);
    await read(['a', 'b'], []);
    expect(events).toEqual(['up a', 'up b']);
    expect(errors).toEqual(['b failed']);
  });

  it('reports an entry down on the read that reaches the failure limit', async () => {
    const { read, events } = setupFailing({ entryFailureLimit: 3 });
    await read(['a', 'b'], []);
    await read(['a'], ['b']);
    await read(['a'], ['b']);
    expect(events).toEqual(['up a', 'up b']);
    await read(['a'], ['b']);
    expect(events).toEqual(['up a', 'up b', 'down b']);
    await read(['a', 'b'], []);
    expect(events).toEqual(['up a', 'up b', 'down b', 'up b']);
  });

  it('counts only failures in a row', async () => {
    const { read, events } = setupFailing({ entryFailureLimit: 2 });
    await read(['a'], []);
    await read([], ['a']);
    await read(['a'], []);
    await read([], ['a']);
    expect(events).toEqual(['up a']);
  });

  it('starts counting again for a host that left and came back', async () => {
    const { tracker, read, events } = setupFailing({ entryFailureLimit: 2 });
    await read(['a'], []);
    await read([], ['a']);
    tracker.hostDown(nas);
    await read(['a'], []);
    await read([], ['a']);
    expect(events).toEqual(['up a', 'down a', 'up a']);
  });

  it('reports an entry the document stopped listing down at once', async () => {
    const { read, events } = setupFailing();
    await read(['a', 'b'], []);
    await read([], ['b']);
    expect(events).toEqual(['up a', 'up b', 'down a']);
  });

  it('reports an entry down on its first failure when the limit is 1', async () => {
    const { read, events } = setupFailing({ entryFailureLimit: 1 });
    await read(['a'], []);
    await read([], ['a']);
    expect(events).toEqual(['up a', 'down a']);
  });

  it('reports nothing after close', async () => {
    const { tracker, listed, events } = setup();
    listed.set('nas', [{ key: 'nas/a', version: '1' }]);
    tracker.close();
    await tracker.hostUp(nas);
    expect(events).toEqual([]);
  });
});
