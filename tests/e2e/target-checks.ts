// D64 (S4): the controls of the new look's own parts whose target is under 44 by 44 pixels, for
// the specs of the new look (new-look-library.spec.ts, round 26's new-look-tags.spec.ts).
import type { Page } from '@playwright/test';

export interface Miss {
  readonly control: string;
  readonly point: string;
}

/**
 * The controls of the new look's own parts (today's parts in the bridge keep their own sizes)
 * whose target is under 44 by 44 pixels: a press 21 pixels from the centre, each way, must still
 * land on the control. A smaller drawing takes the rest with padding or a pseudo-element. A
 * control under another part (the details over a card) or cut by a scrolling box is not measured.
 */
export function smallTargets(page: Page, scope = '.rn-page'): Promise<readonly Miss[]> {
  return page.evaluate((within) => {
    const selector = 'button, a[href], input:not([type="checkbox"]), select, [role="checkbox"]';
    const controls = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (control) =>
        control.closest(within) !== null &&
        control.closest('.rn-bridge') === null &&
        !control.classList.contains('sr-only'),
    );
    const lands = (control: HTMLElement, x: number, y: number): boolean => {
      const hit = document.elementFromPoint(x, y);
      const owner = hit?.closest(selector) ?? hit?.closest('label')?.querySelector(selector);
      return owner === control || (hit !== null && control.contains(hit));
    };
    // The square of 44 pixels around the centre fits in the window and in every box that clips.
    const fits = (control: HTMLElement, x: number, y: number): boolean => {
      const boxes = [document.documentElement];
      const clips = (node: HTMLElement | null): readonly HTMLElement[] => {
        if (node === null) {
          return boxes;
        }
        const style = getComputedStyle(node);
        const clipping = style.overflowX !== 'visible' || style.overflowY !== 'visible';
        return clipping ? [node, ...clips(node.parentElement)] : clips(node.parentElement);
      };
      return clips(control.parentElement).every((node) => {
        const box = node === document.documentElement ? null : node.getBoundingClientRect();
        const top = box?.top ?? 0;
        const left = box?.left ?? 0;
        const bottom = box?.bottom ?? window.innerHeight;
        const right = box?.right ?? window.innerWidth;
        return x - 22 >= left && x + 22 <= right && y - 22 >= top && y + 22 <= bottom;
      });
    };
    const missesOf = (control: HTMLElement): readonly Miss[] => {
      const box = control.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (box.width === 0 || !fits(control, x, y) || !lands(control, x, y)) {
        return [];
      }
      const points: readonly (readonly [string, number, number])[] = [
        ['start', x - 21, y],
        ['end', x + 21, y],
        ['top', x, y - 21],
        ['bottom', x, y + 21],
      ];
      const label = (control.getAttribute('aria-label') ?? control.textContent).trim();
      return points.flatMap(([point, px, py]) =>
        lands(control, px, py)
          ? []
          : [{ control: `${control.tagName} ${label.slice(0, 40)}`, point }],
      );
    };
    return controls.flatMap(missesOf);
  }, scope);
}
