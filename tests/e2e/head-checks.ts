// D64 (reviews D, AD): the new look's head numbers stay whole: no tile, and no tile's button, is
// cut at the panel's sides or wider than its own box. The library spec checks a small library on
// narrower windows; the 10,000-repository run checks counts of five digits.
import type { Page } from '@playwright/test';

/** The head's numbers cut at the panel's sides, or wider than their tile. */
export function cutNumbers(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const main = document.querySelector('main.rn-main')?.getBoundingClientRect();
    if (main === undefined) {
      return ['no panel'];
    }
    const parts = Array.from(document.querySelectorAll<HTMLElement>('.rn-kpi, .rn-kpi-go'));
    return parts.flatMap((part) => {
      const box = part.getBoundingClientRect();
      const out = box.left < main.left || box.right > main.right;
      const over = part.scrollWidth > part.clientWidth + 1;
      return out || over ? [`${part.className}: ${part.textContent.trim().slice(0, 30)}`] : [];
    });
  });
}
