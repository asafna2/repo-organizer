// UI security review L-2: whether the person can see the host of a clicked element. A page can
// clickjack our buttons with CSS on the host element, which lives in its DOM: make it transparent
// or hidden, and put it under the next click. The stylesheet pins the host's own opacity,
// visibility, filter, transform, position and clip with important :host rules (inject-styles.ts),
// which win over the page's rules for the host; this check covers the rest of the page: the host
// must still be in the page, shown (`checkVisibility` where the browser has it, else its
// computed visibility), and every element up to the root must leave it at least 90% opaque. It
// runs while the click is dispatched, when the event's target is still the element inside our
// root. Occlusion (a page element painted over ours) and recent movement are not checked: the
// residual is accepted (PRD 3.10).

/** The opacity under which the person may not see what they click. */
export const MIN_OPACITY = 0.9;

function hostOf(event: Event): HTMLElement | null {
  const target = event.target;
  if (!(target instanceof Node)) {
    return null;
  }
  const root = target.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;
}

/** The element's parent, across a shadow root the page may have put it in. */
function parentOf(element: Element): Element | null {
  const root = element.getRootNode();
  return element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
}

/** The element's own opacity times every ancestor's. */
function effectiveOpacity(element: Element, view: Window): number {
  let opacity = 1;
  for (let node: Element | null = element; node !== null; node = parentOf(node)) {
    const value = Number.parseFloat(view.getComputedStyle(node).opacity);
    opacity *= Number.isFinite(value) ? value : 1;
  }
  return opacity;
}

function isRendered(host: HTMLElement, view: Window): boolean {
  if (typeof host.checkVisibility === 'function') {
    return host.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  }
  return view.getComputedStyle(host).visibility === 'visible';
}

/** Whether the host of the closed root around `event`'s target is shown on the page. */
export function isHostShown(event: Event): boolean {
  const host = hostOf(event);
  const view = host?.ownerDocument.defaultView ?? null;
  if (host === null || view === null || !host.isConnected) {
    return false;
  }
  return isRendered(host, view) && effectiveOpacity(host, view) >= MIN_OPACITY;
}
