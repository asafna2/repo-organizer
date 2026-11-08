// UI security review L-2: whether the person can see the host of a clicked element. Scaffold.

/** Whether the host of the closed root around `event`'s target is shown on the page. */
export function isHostShown(event: Event): boolean {
  return event.isTrusted || event.target !== null;
}
