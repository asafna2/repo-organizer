// The reminder notices of one page learn about a grant made in another one (Phase 5 review L5):
// the follow-up section of the details and the head of the follow-up view can both show at once,
// and only the one clicked hears the answer of the browser.

type Listener = () => void;

let listeners: ReadonlySet<Listener> = new Set();

/** Calls `listener` after a grant of the notifications permission on this page; returns the stop. */
export function onNotificationsGranted(listener: Listener): () => void {
  listeners = new Set([...listeners, listener]);
  return () => {
    listeners = new Set([...listeners].filter((each) => each !== listener));
  };
}

/** Tells every notice of the page that the notifications permission was granted. */
export function announceNotificationsGranted(): void {
  listeners.forEach((listener) => {
    listener();
  });
}
