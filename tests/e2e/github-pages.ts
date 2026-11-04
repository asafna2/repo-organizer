// The github.com pages of the E2E specs: the captures in tests/fixtures/github-dom, served for
// https://github.com by `context.route`, so nothing reaches the real site. The captures name other
// repositories and owners, so a spec renames them to the ones of the mock library.
import type { BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The capture `name` (without `.html`) from tests/fixtures/github-dom. */
export function fixture(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../fixtures/github-dom/${name}.html`, import.meta.url)),
    'utf8',
  );
}

/** `html` with every `from` text replaced by its `to`. */
export function renamed(html: string, names: Readonly<Record<string, string>>): string {
  return Object.entries(names).reduce((text, [from, to]) => text.replaceAll(from, to), html);
}

/** Serves `pageFor(url)` for every github.com request, or a 404 when it answers null. */
export async function serveGitHub(
  context: BrowserContext,
  pageFor: (url: URL) => string | null,
): Promise<void> {
  await context.route('https://github.com/**', async (route) => {
    const body = pageFor(new URL(route.request().url()));
    await (body === null
      ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' })
      : route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body }));
  });
}
