// T3.25, T3.26 against the local mock server: a repository is saved by its GitHub link through one
// GraphQL alias query, shows in the "saved in extension" view with its bookmark, is not added a
// second time, and is starred from its details (PUT /user/starred) with a token that may star,
// which ends its saved state. A repository GitHub does not have is refused and not saved.
import { en } from '../../src/shared/i18n/en';
import { watchHosts } from './backup';
import { expect, test } from './fixtures';
import { startMockGitHub, type MockGitHub } from './mock-github-server';
import { connectMockToken, waitForRepos } from './onboarding';

const DATASET = { starred: 6, owned: 1, starWrite: true };
const COUNT = DATASET.starred + DATASET.owned;
const KEPT = 'example-org/beacon-kept';

let github: MockGitHub | null = null;

test.beforeAll(async () => {
  github = await startMockGitHub(DATASET);
});

test.afterAll(async () => {
  await github?.close();
});

test('saves a repository by its link, shows it as saved, and stars it on GitHub', async ({
  page,
  extensionId,
}) => {
  test.setTimeout(90_000);
  const hosts = watchHosts(page);
  await connectMockToken(page, extensionId);
  await waitForRepos(page, COUNT);
  const form = page.getByRole('form', { name: en['saved.add.title'] });
  const field = form.getByRole('textbox', { name: en['saved.add.label'] });
  const grid = page.getByRole('list', { name: en['grid.label'] });

  await field.fill('https://gitlab.com/example-org/beacon-kept');
  await field.press('Enter');
  await expect(form.getByRole('alert')).toHaveText(en['errors.saved.notRepoName']);
  await field.fill('example-org/does-not-exist');
  await field.press('Enter');
  await expect(form.getByRole('alert')).toContainText('does-not-exist');

  await field.fill(`https://github.com/${KEPT}/tree/main`);
  await field.press('Enter');
  await expect(form.getByRole('status')).toContainText(KEPT);
  await waitForRepos(page, COUNT + 1);
  await page.getByRole('button', { name: /^Saved in extension/u }).click();
  await expect(page.getByRole('heading', { level: 1, name: en['head.saved.title'] })).toBeVisible();
  await expect(grid.getByRole('article')).toHaveCount(1);
  await expect(grid.getByRole('img', { name: en['card.saved'] })).toBeVisible();

  await field.fill(KEPT);
  await field.press('Enter');
  await expect(form.getByRole('status')).toContainText('already in your library');

  await form.getByRole('button', { name: en['saved.add.show'] }).click();
  const details = page.getByRole('complementary', { name: en['details.label'] });
  await details.getByRole('button', { name: en['saved.star'] }).click();
  await expect(details.getByText(en['saved.starredNow'])).toBeVisible();
  await expect(grid.getByRole('article')).toHaveCount(0);
  expect(github?.requests()).toEqual(
    expect.arrayContaining(['POST /graphql', `PUT /user/starred/${KEPT}`]),
  );
  expect(hosts().filter((host) => host.endsWith('github.com'))).toEqual([]);
});
