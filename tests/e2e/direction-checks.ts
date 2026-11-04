// T7.28 (FR-16, R35): the checks of a surface in a language. The document (or the injected frame)
// carries the language and its direction; the English UI shows no Hebrew letter outside user data
// (the synthetic library has none), except where an element says it is Hebrew (`lang="he"`: the
// language switch names Hebrew in Hebrew); nothing scrolls sideways; and a directional icon points
// the way the reading direction asks.
import type { Locator, Page } from '@playwright/test';
import type { Locale } from '../../src/shared/i18n/locale';
import { expect } from './fixtures';

export type Side = 'left' | 'right';

/** Where the reading direction of `locale` ends ("forward") or starts ("back"). */
export function sideOf(locale: Locale, way: 'end' | 'start'): Side {
  const rtl = locale === 'he';
  return (way === 'end') !== rtl ? 'right' : 'left';
}

/**
 * Which way an arrow drawn pointing left (ArrowIcon: `M19 12H5` with its head at the left) points
 * on screen after its CSS: `transform`, then `scale`, then `rotate`, as CSS applies them. It runs
 * in the page, so it uses no names from outside itself.
 */
export function pointing(element: Element): Side {
  const style = getComputedStyle(element);
  const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
  const [scaleX = 1, scaleY = scaleX] =
    style.scale === 'none' ? [] : style.scale.split(' ').map(Number);
  const turn = style.rotate === 'none' ? 0 : (Number.parseFloat(style.rotate) * Math.PI) / 180;
  const x = -matrix.a * scaleX;
  const y = -matrix.b * scaleY;
  return Math.cos(turn) * x - Math.sin(turn) * y < 0 ? 'left' : 'right';
}

/** Which way the arrow icon inside `container` points. */
export function arrowOf(container: Locator): Promise<Side> {
  return container.locator('svg').first().evaluate(pointing);
}

/** The pieces of text with a Hebrew letter in the body, the title and the labels of `page`. */
function hebrewOutsideHebrew(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const letter = /[\u0590-\u05FF\uFB1D-\uFB4F]/u;
    const copy = document.body.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[lang="he"], script, style').forEach((element) => {
      element.remove();
    });
    const labels = Array.from(
      copy.querySelectorAll('[aria-label], [title], [placeholder], [alt]'),
    ).flatMap((element) =>
      ['aria-label', 'title', 'placeholder', 'alt'].map((name) => element.getAttribute(name) ?? ''),
    );
    const texts = [document.title, ...labels, ...copy.textContent.split(/\n|\s{2,}/u)];
    return texts.filter((text) => letter.test(text)).map((text) => text.trim().slice(0, 80));
  });
}

/** How many pixels the page scrolls sideways (0 when it does not). */
export function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** The document of an extension page: its language and direction, its letters and its width. */
export async function expectDocument(page: Page, locale: Locale, surface: string): Promise<void> {
  const root = page.locator('html');
  await expect(root, surface).toHaveAttribute('lang', locale);
  await expect(root, surface).toHaveAttribute('dir', locale === 'he' ? 'rtl' : 'ltr');
  if (locale === 'en') {
    expect(await hebrewOutsideHebrew(page), surface).toEqual([]);
  }
  expect(await sidewaysScroll(page), surface).toBeLessThanOrEqual(0);
}
