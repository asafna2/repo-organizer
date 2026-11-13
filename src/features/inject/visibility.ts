// UI security review L-2, LOW-1 (code review L-A), code review M1: whether the person can see the
// host of a clicked element. A page can clickjack our buttons with CSS on the host element, which
// lives in its DOM: make it transparent or hidden, and put it under the next click. The stylesheet
// pins the host's own styles with important :host rules (inject-styles.ts), which win over the
// page's rules for the host; this check covers the rest of the page. The host must still be in
// the page, shown (`checkVisibility`, with both spellings of its options, where the browser has
// it, else its computed visibility) and no larger than the window (whole pixels: the window's
// size is a whole number, a host's width often is not). Every element up to the root must leave
// it at least 90% opaque together. Every one but html and body (where dark mode, contrast and
// zoom extensions put a filter or a zoom for the whole page) must add no filter, mask image,
// mask box image or blend mode, and their zoom together must stay at 0.9 or more; html and body
// may filter the page but not fade it out (round 3, LOW-4). Transforms are judged by what they
// do: the host must be drawn at 0.9 to 1.1 times its layout size once the zoom is taken out (an
// identity transform, a sticky position or will-change change nothing), and not flipped away from
// the person under a hidden back face (also by a scale or a move in depth). A pure move passes: the
// accepted residual of movement. The check runs while the click is dispatched, when the event's
// target is still the element inside our root. It names the check that refused, so the piece can
// say why (code review M1). Not checked: a page element painted over ours (occlusion), clipping
// by an ancestor, recent movement, and a host the page shows only while the click is dispatched
// (a capture listener shows it, a bubble listener hides it again before the next paint). That
// residual is accepted (PRD 3.10).
import type { HostRefusal } from '@/shared/messaging/protocol-inject';

/** The opacity under which the person may not see what they click. */
export const MIN_OPACITY = 0.9;
/** The zoom of the ancestors but html and body together, under which the host is too small. */
export const MIN_ZOOM = 0.9;
/** How far the drawn size may stray from the layout size: rounding, never a shrink or a blow-up. */
export const SIZE_TOLERANCE = 0.1;
/** A brightness or contrast filter of html or body under this leaves the page dark or flat. */
export const MIN_PAGE_LIGHT = 0.1;

/**
 * The computed value of each effect that draws an element as it is, and the check it belongs to.
 * A browser without the property answers '', which counts as unchanged. The mask longhands stand
 * for `mask`: the shorthand's computed text differs between browsers, and a mask without an image
 * does nothing. html and body are exempt (code review M1).
 */
const AS_IS: readonly (readonly [property: string, unchanged: string, check: HostRefusal])[] = [
  ['filter', 'none', 'filter'],
  ['mask-image', 'none', 'mask'],
  ['-webkit-mask-image', 'none', 'mask'],
  // Security review LOW-6: a mask box image masks the element whatever mask-image says.
  ['-webkit-mask-box-image-source', 'none', 'mask'],
  ['mix-blend-mode', 'normal', 'mix-blend-mode'],
];

/** A transform that leaves the plane, so it can turn the element's back to the person. */
const SPATIAL = /matrix3d|perspective|rotate[XY]|rotate3d|translate(?:Z|3d)|scale(?:Z|3d)/u;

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

/** The element and every ancestor up to the root, nearest first. */
function chainOf(element: Element): readonly Element[] {
  const parent = parentOf(element);
  return parent === null ? [element] : [element, ...chainOf(parent)];
}

function numberOf(style: CSSStyleDeclaration, property: string): number {
  const value = Number.parseFloat(style.getPropertyValue(property));
  return Number.isFinite(value) && value >= 0 ? value : 1;
}

function isPageRoot(element: Element): boolean {
  const doc = element.ownerDocument;
  return element === doc.documentElement || element === doc.body;
}

function effectOf(style: CSSStyleDeclaration): HostRefusal | null {
  const found = AS_IS.find(([property, unchanged]) => {
    const value = style.getPropertyValue(property);
    return value !== '' && value !== unchanged;
  });
  return found === undefined ? null : found[2];
}

/** The space-separated values of an individual transform property; none for `none`. */
function partsOf(style: CSSStyleDeclaration, property: string): readonly string[] {
  const value = style.getPropertyValue(property).trim();
  return value === '' || value === 'none' ? [] : value.split(/\s+/u);
}

/**
 * Whether the element's own transform, rotation, scale or move leaves the plane. Security review
 * LOW-4 (round 3): a scale whose third value is not 1 (`1 1 -1` flips the host) and a move along
 * Z count, like a 3D transform.
 */
function isSpatial(style: CSSStyleDeclaration): boolean {
  const rotate = style.getPropertyValue('rotate').trim();
  const rotatesOffPlane = rotate !== '' && rotate !== 'none' && /^[xy]\s|\s.*\s/u.test(rotate);
  const [, , scaleZ] = partsOf(style, 'scale');
  const [, , moveZ] = partsOf(style, 'translate');
  const deep =
    (scaleZ !== undefined && Number.parseFloat(scaleZ) !== 1) ||
    (moveZ !== undefined && Number.parseFloat(moveZ) !== 0);
  return SPATIAL.test(style.getPropertyValue('transform')) || rotatesOffPlane || deep;
}

/** The amount of a filter function, `0.5` or `50%`; NaN for none. */
function amountOf(raw: string): number {
  const value = Number.parseFloat(raw);
  return raw.trim().endsWith('%') ? value / 100 : value;
}

const FADING = /(opacity|brightness|contrast|blur)\(([^)]*)\)/gu;

/**
 * Security review LOW-4 (optional) and code review L1 (round 3): html and body may filter the
 * whole page (dark mode, contrast, grayscale), but not fade it out: an opacity under 0.9, a
 * brightness or a contrast near zero, or any blur. An SVG filter (`url(`) stays allowed, as the
 * way of color-blindness extensions; what it draws cannot be read, a residual risk (PRD 3.10).
 */
function fadesPage(style: CSSStyleDeclaration): boolean {
  return [...style.getPropertyValue('filter').matchAll(FADING)].some(([, name, raw = '']) => {
    if (name === 'blur') {
      return Number.parseFloat(raw) > 0;
    }
    return amountOf(raw) < (name === 'opacity' ? MIN_OPACITY : MIN_PAGE_LIGHT);
  });
}

interface Drawn {
  readonly styles: readonly (readonly [Element, CSSStyleDeclaration])[];
  /** The zoom of every element of the chain together. */
  readonly zoom: number;
}

/** The first check the chain fails, nearest element first, or null. */
function chainRefusal({ styles }: Drawn): HostRefusal | null {
  const effects = styles.flatMap(([element, style]) => {
    const pageRoot = isPageRoot(element);
    const effect = pageRoot ? (fadesPage(style) ? 'filter' : null) : effectOf(style);
    return effect === null ? [] : [effect];
  });
  if (effects[0] !== undefined) {
    return effects[0];
  }
  const opacity = styles.reduce((product, [, style]) => product * numberOf(style, 'opacity'), 1);
  if (opacity < MIN_OPACITY) {
    return 'opacity';
  }
  const zoom = styles
    .filter(([element]) => !isPageRoot(element))
    .reduce((product, [, style]) => product * numberOf(style, 'zoom'), 1);
  if (zoom < MIN_ZOOM) {
    return 'zoom';
  }
  const hiddenBack = styles.some(
    ([, style]) => style.getPropertyValue('backface-visibility') === 'hidden',
  );
  return hiddenBack && styles.some(([, style]) => isSpatial(style)) ? 'backface-visibility' : null;
}

function drawnOf(host: HTMLElement, view: Window): Drawn {
  const styles = chainOf(host).map((element) => [element, view.getComputedStyle(element)] as const);
  const zoom = styles.reduce((product, [, style]) => product * numberOf(style, 'zoom'), 1);
  return { styles, zoom };
}

/**
 * Whether a transform somewhere up the chain shrinks, blows up or turns the host: its drawn box
 * against its layout size, with the zoom taken out. Without a layout (jsdom) it says nothing.
 */
function isTransformed(host: HTMLElement, zoom: number): boolean {
  const { offsetWidth, offsetHeight } = host;
  if (offsetWidth === 0 || offsetHeight === 0 || zoom === 0) {
    return false;
  }
  const box = host.getBoundingClientRect();
  const ratios = [box.width / (offsetWidth * zoom), box.height / (offsetHeight * zoom)];
  return ratios.some((ratio) => Math.abs(ratio - 1) > SIZE_TOLERANCE);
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
  return view.getComputedStyle(host).getPropertyValue('visibility') === 'visible';
}

/**
 * A host the page blew up past the window would put our buttons under any click. Code review M1:
 * in whole pixels, since the window's size is whole and a full-width host's often is not.
 */
function fitsWindow(host: HTMLElement, view: Window): boolean {
  const box = host.getBoundingClientRect();
  return Math.floor(box.width) <= view.innerWidth && Math.floor(box.height) <= view.innerHeight;
}

/**
 * Why `host` does not count as shown, or null. D60 (security review M1): the note card's hover
 * asks it when its 250ms end, after its event has lost its target.
 */
export function hostRefusalOf(host: HTMLElement | null): HostRefusal | null {
  const view = host?.ownerDocument.defaultView ?? null;
  if (host === null || view === null || !host.isConnected || !isRendered(host, view)) {
    return 'visibility';
  }
  if (!fitsWindow(host, view)) {
    return 'size';
  }
  const drawn = drawnOf(host, view);
  return chainRefusal(drawn) ?? (isTransformed(host, drawn.zoom) ? 'transform' : null);
}

/** Why the host of the closed root around `event`'s target does not count as shown, or null. */
export function hostRefusal(event: Event): HostRefusal | null {
  return hostRefusalOf(hostOf(event));
}

/** Whether the host of the closed root around `event`'s target is shown on the page. */
export function isHostShown(event: Event): boolean {
  return hostRefusal(event) === null;
}
