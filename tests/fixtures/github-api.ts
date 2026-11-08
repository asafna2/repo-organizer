import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export type GitHubFixtureName =
  'starred-page' | 'starred-page-malformed' | 'user' | 'user-repos-page';

/**
 * Reads a synthetic GitHub API fixture from tests/fixtures/github-api as untyped JSON, so tests
 * exercise the Zod schemas the same way real responses do. Fixtures use `example-user` and
 * `example-org` only.
 */
export function loadGitHubFixture(name: GitHubFixtureName): unknown {
  const path = fileURLToPath(new URL(`./github-api/${name}.json`, import.meta.url));
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return parsed;
}

/** The fixture as a list of untyped items (for list endpoints). */
export function loadGitHubListFixture(name: GitHubFixtureName): readonly unknown[] {
  const parsed = loadGitHubFixture(name);
  if (!Array.isArray(parsed)) {
    throw new TypeError(`Fixture ${name} is not a list.`);
  }
  return parsed;
}
