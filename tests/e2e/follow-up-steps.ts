// A late follow-up set the way a person sets one: the card opens its details, and the follow-up
// section takes a reason and a day three days ago at noon, so the repository is late at once and
// the new look draws its reminder first (S5). The new look's library spec and its grid scroll
// (review V: the reminder's backdrop blur within the scroll's budget) both start from it.
import type { Locator, Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';

const DAY = 24 * 60 * 60_000;

/** `YYYY-MM-DD` of a local day: the browser reads the date field in the same zone. */
export function localDate(epochMs: number): string {
  const date = new Date(epochMs);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Opens the card at `index` and gives it a follow-up at noon three days ago; the open details. */
export async function setLateFollowUp(page: Page, index: number): Promise<Locator> {
  await page.locator(`[data-nav-index="${String(index)}"]`).click();
  const sheet = page.getByRole('complementary', { name: en['details.label'] });
  const section = sheet.getByRole('region', { name: en['followUps.section.title'] });
  await section.getByLabel(en['followUps.picker.reason']).fill('Check the release notes');
  await section.getByLabel(en['followUps.picker.date']).fill(localDate(Date.now() - 3 * DAY));
  await section.getByLabel(en['followUps.picker.time']).fill('12:00');
  await section.getByRole('button', { name: en['followUps.picker.set'] }).click();
  return sheet;
}
