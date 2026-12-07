/**
 * Running async steps one after another, so a quick on-off-on never runs two at once.
 */

/**
 * A queue that runs each step once the one before has settled, whether it succeeded or failed.
 *
 * @returns The function that adds a step and resolves when that step has run.
 */
export function serialQueue(): (step: () => Promise<void>) => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  return (step) => {
    queue = queue.then(step, step);
    return queue;
  };
}
