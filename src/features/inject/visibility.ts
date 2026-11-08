// UI security review L-2, LOW-1 (code review L-A): whether the person can see the host of a clicked
// element. A page can clickjack our buttons with CSS on the host element, which lives in its DOM:
// make it transparent or hidden, and put it under the next click. The stylesheet pins the host's
// own opacity, visibility, filter, transforms, zoom, offset path, blend mode, position, clip and
// mask with important :host rules (inject-styles.ts), which win over the page's rules for the
// host; this check covers the rest of the page. The host must still be in the page, shown
// (`checkVisibility`, with both spellings of its options, where the browser has it, else its
// computed visibility), no larger than the window, and every element up to the root must leave it
// at least 90% opaque, with no filter, mask image, blend mode, transform or zoom. It runs while the
// click is dispatched, when the event's target is still the element inside our root. Not checked:
// a page element painted over ours (occlusion), clipping by an ancestor, recent movement, and a
// host the page shows only while the click is dispatched (a capture listener shows it, a bubble
// listener hides it again before the next paint). That residual is accepted (PRD 3.10).

import type { HostRefusal } from '@/shared/messaging/protocol-inject';

/** The opacity under which the person may not see what they click. */
export const MIN_OPACITY = 0.9;

/**
 * The computed value of each effect that draws an element as it is. A browser without the
 * property answers '', which counts as unchanged. The mask longhands stand for `mask`: the
 * shorthand's computed text differs between browsers, and a mask without an image does nothing.
 */
const AS_IS: readonly (readonly [property: string, unchanged: string])[] = [
  ['filter', 'none'],
  ['mask-image', 'none'],
  ['-webkit-mask-image', 'none'],
  ['mix-blend-mode', 'normal'],
  ['transform', 'none'],
  ['translate', 'none'],
  ['scale', 'none'],
  ['rotate', 'none'],
  ['zoom', '1'],
];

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

function hasEffect(style: CSSStyleDeclaration): boolean {
  return AS_IS.some(([property, unchanged]) => {
    const value = style.getPropertyValue(property);
    return value !== '' && value !== unchanged;
  });
}

/** Whether the element and every ancestor draw it as it is, together at least 90% opaque. */
function isDrawnAsIs(element: Element, view: Window): boolean {
  let opacity = 1;
  for (let node: Element | null = element; node !== null; node = parentOf(node)) {
    const style = view.getComputedStyle(node);
    if (hasEffect(style)) {
      return false;
    }
    const value = Number.parseFloat(style.opacity);
    opacity *= Number.isFinite(value) ? value : 1;
  }
  return opacity >= MIN_OPACITY;
}

function isRendered(host: HTMLElement, view: Window): boolean {
  if (typeof host.checkVisibility === 'function') {
    // The first browsers with checkVisibility (Chrome 105 to 120) know only the older names.
    return host.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  }
  return view.getComputedStyle(host).visibility === 'visible';
}

/** A host the page blew up past the window would put our buttons under any click. */
function fitsWindow(host: HTMLElement, view: Window): boolean {
  const box = host.getBoundingClientRect();
  return box.width <= view.innerWidth && box.height <= view.innerHeight;
}

/** Whether the host of the closed root around `event`'s target is shown on the page. */
export function isHostShown(event: Event): boolean {
  const host = hostOf(event);
  const view = host?.ownerDocument.defaultView ?? null;
  if (host === null || view === null || !host.isConnected) {
    return false;
  }
  return isRendered(host, view) && fitsWindow(host, view) && isDrawnAsIs(host, view);
}

/** Why the host does not count as shown, or null when it does (code review M1). */
export function hostRefusal(event: Event): HostRefusal | null {
  return isHostShown(event) ? null : 'visibility';
}
