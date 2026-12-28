// Shared E2E steps: open the dashboard in a language, and connect the mock token through the
// onboarding wizard, as a user does (D62: in Hebrew too). A fresh profile opens in English (D8,
// since 2026-12-28); Hebrew is the language toggle away. The background then syncs from the mock
// server.
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { he } from '../../src/shared/i18n/he';
import type { Locale } from '../../src/shared/i18n/locale';
import { expect, extensionPage } from './fixtures';
import { MOCK_TOKEN } from './mock-github-server';

/** Opens the dashboard in `locale`, pressing the language toggle when it opens in the other. */
async function openIn(page: Page, extensionId: string, locale: Locale): Promise<void> {
  await page.goto(extensionPage(extensionId, '/dashboard.html'));
  // The dashboard draws nothing before its settings are read; the HTML's own lang is no answer.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const root = page.locator('html');
  if ((await root.getAttribute('lang')) !== locale) {
    const shown = locale === 'en' ? he : en;
    const toggle = `${shown['language.toggle.label']} ${shown['language.toggle.aria']}`;
    await page.getByRole('button', { name: toggle, exact: true }).click();
  }
  await expect(root).toHaveAttribute('lang', locale);
}

export async function openInEnglish(page: Page, extensionId: string): Promise<void> {
  await openIn(page, extensionId, 'en');
}

export async function openInHebrew(page: Page, extensionId: string): Promise<void> {
  await openIn(page, extensionId, 'he');
}

/** Connects the mock token and opens the library; the first sync runs in the background. */
export async function connectMockToken(
  page: Page,
  extensionId: string,
  locale: Locale = 'en',
): Promise<void> {
  const c = locale === 'en' ? en : he;
  await openIn(page, extensionId, locale);
  await page.getByRole('button', { name: c['onboarding.start'] }).click();
  await page.getByLabel(c['token.label']).fill(MOCK_TOKEN);
  await page.getByRole('button', { name: c['token.check'] }).click();
  await expect(page.getByRole('list', { name: c['token.results'] })).toContainText('example-user');
  await page.getByRole('button', { name: c['onboarding.continue'] }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: c['onboarding.sync.title'] }),
  ).toBeVisible();
  await page.getByRole('button', { name: c['onboarding.sync.open'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: c['head.all.title'] })).toBeVisible();
}

/** Waits until the library heading counts `count` repositories (the sync wrote them all). */
export async function waitForRepos(page: Page, count: number, timeout = 60_000): Promise<void> {
  const text = count === 1 ? '1 repository' : `${count.toLocaleString('en')} repositories`;
  await expect(page.getByText(text, { exact: true })).toBeAttached({ timeout });
}
