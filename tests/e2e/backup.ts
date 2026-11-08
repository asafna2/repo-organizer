// Shared E2E steps for the backup panel on the settings page (T3.13): export downloads the JSON
// file, import reads a file back in a mode, with its preview and confirmation.
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { en } from '../../src/shared/i18n/en';
import { expect } from './fixtures';

export interface ExportedFile {
  readonly path: string;
  readonly json: {
    readonly tags: readonly { readonly name: string; readonly deletedAt: string | null }[];
    readonly notes: readonly { readonly body: string; readonly deletedAt: string | null }[];
    readonly links: readonly {
      readonly url: string;
      readonly title: string;
      readonly deletedAt: string | null;
    }[];
  };
  readonly text: string;
}

export async function openSettings(page: Page): Promise<void> {
  await page.getByRole('link', { name: en['header.settings'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['settings.title'] })).toBeVisible();
}

export async function openLibrary(page: Page): Promise<void> {
  await page.getByRole('link', { name: en['header.library'] }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['head.all.title'] })).toBeVisible();
}

/** Clicks "Export JSON" on the settings page and reads the downloaded file. */
export async function exportBackup(page: Page): Promise<ExportedFile> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: en['export.action'] }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^repo-organizer-export-\d{4}-\d{2}-\d{2}\.json$/u);
  const path = await file.path();
  const text = await readFile(path, 'utf8');
  return { path, text, json: JSON.parse(text) as ExportedFile['json'] };
}

/** Imports `path` on the settings page in `mode`, through the preview and the confirmation. */
export async function importBackup(
  page: Page,
  path: string,
  mode: 'merge' | 'replace',
): Promise<void> {
  const label = mode === 'merge' ? en['import.mode.merge'] : en['import.mode.replace'];
  await page.getByRole('radio', { name: label }).check();
  await page.getByLabel(en['import.file']).setInputFiles(path);
  await expect(page.getByRole('heading', { name: en['import.preview'] })).toBeVisible();
  // A file field is a button too (named after its label), so the name must match exactly.
  await page.getByRole('button', { name: en['import.confirm'], exact: true }).click();
  await expect(page.getByText(en['import.done'])).toBeVisible();
}

/** The hosts of every request the page sends from now on. */
export function watchHosts(page: Page): () => readonly string[] {
  let hosts: readonly string[] = [];
  page.on('request', (request) => {
    hosts = [...hosts, new URL(request.url()).hostname];
  });
  return () => hosts;
}
