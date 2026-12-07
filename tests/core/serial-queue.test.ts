import { describe, expect, it } from 'vitest';
import { serialQueue } from '../../src/core/serial-queue.ts';

describe('serialQueue', () => {
  it('runs each step after the one before has finished', async () => {
    const enqueue = serialQueue();
    const order: string[] = [];
    let release = (): void => {};
    const first = enqueue(async () => {
      order.push('first started');
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      order.push('first done');
    });
    const second = enqueue(async () => {
      order.push('second');
    });
    await Promise.resolve();
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['first started', 'first done', 'second']);
  });

  it('runs the next step when one fails, and rejects only the failed step', async () => {
    const enqueue = serialQueue();
    const failed = enqueue(() => Promise.reject(new Error('boom')));
    let ran = false;
    const next = enqueue(async () => {
      ran = true;
    });
    await expect(failed).rejects.toThrow('boom');
    await next;
    expect(ran).toBe(true);
  });
});
