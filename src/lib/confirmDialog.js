/** Promise-based confirmation queue that replaces `window.confirm` with the in-app dialog. */

const queue = [];
const listeners = new Set();

/** Subscribe to confirmation queue changes; returns an unsubscribe function. */
export function subscribeToConfirm(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Return the confirmation currently awaiting an answer, if any. */
export function getPendingConfirm() {
  return queue[0] || null;
}

/** Queue a confirmation and resolve with the user's choice. */
export function confirmAction(message) {
  return new Promise((resolve) => {
    queue.push({ message, resolve });
    listeners.forEach((listener) => listener());
  });
}

/** Resolve the given confirmation and move to the next one. */
export function settleConfirm(request, accepted) {
  if (!request || queue[0] !== request) return;
  queue.shift();
  request.resolve(Boolean(accepted));
  listeners.forEach((listener) => listener());
}
