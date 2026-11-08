// Shared E2E steps: open the dashboard, switch to English, and connect the mock token through
// the onboarding wizard, as a user does. The background then syncs from the mock server.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import { expect, extensionPage } from './fixtures';
import { MOCK_TOKEN } from './mock-github-server';

export async function openInEnglish(page: Page, extensionId: string): Promise<void> {
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  const toggle = `${he['language.toggle.label']} ${he['language.toggle.aria']}`;
  await page.getByRole('button', { name: toggle, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}

/** Connects the mock token and opens the library; the first sync runs in the background. */
export async function connectMockToken(page: Page, extensionId: string): Promise<void> {
  await openInEnglish(page, extensionId);
  await page.getByRole('button', { name: en['onboarding.start'] }).click();
  await page.getByLabel(en['token.label']).fill(MOCK_TOKEN);
  await page.getByRole('button', { name: en['token.check'] }).click();
  await expect(page.getByRole('list', { name: en['token.results'] })).toContainText('example-user');
  await page.getByRole('button', { name: en['onboarding.continue'] }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: en['onboarding.sync.title'] }),
  ).toBeVisible();
  await page.getByRole('button', { name: en['onboarding.sync.open'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['head.all.title'] })).toBeVisible();
}

/** Waits until the library heading counts `count` repositories (the sync wrote them all). */
export async function waitForRepos(page: Page, count: number, timeout = 60_000): Promise<void> {
  const text = count === 1 ? '1 repository' : `${count.toLocaleString('en')} repositories`;
  await expect(page.getByText(text, { exact: true })).toBeAttached({ timeout });
}
