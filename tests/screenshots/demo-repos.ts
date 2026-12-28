// The repositories of the README screenshots' demo library, in the shape the mock serves: the
// stars of demo-stars.ts, and the own repositories of the mock's made-up account (example-user).
// demo-library.ts adds what a user would have added to them.
import {
  repoJson,
  type DemoRepos,
  type MockDataset,
  type RepoJson,
  type StarredJson,
} from '../e2e/mock-data';
import { PUBLIC, type PublicRepo } from './demo-stars';

interface OwnRepo {
  readonly name: string;
  readonly description: string;
  readonly language: string;
  readonly isPrivate: boolean;
  readonly stars: number;
  /** Days before DAY that it was last pushed. */
  readonly pushedDaysAgo: number;
}

const OWN: readonly OwnRepo[] = [
  {
    name: 'dotfiles',
    description: 'My shell, editor and terminal setup.',
    language: 'Shell',
    isPrivate: false,
    stars: 12,
    pushedDaysAgo: 2,
  },
  {
    name: 'blog',
    description: 'Personal site and blog, built with Astro.',
    language: 'TypeScript',
    isPrivate: false,
    stars: 3,
    pushedDaysAgo: 5,
  },
  {
    name: 'homelab',
    description: 'Terraform and Compose files for the home server.',
    language: 'HCL',
    isPrivate: true,
    stars: 0,
    pushedDaysAgo: 1,
  },
  {
    name: 'notes-cli',
    description: 'A tiny command-line tool for plain-text notes.',
    language: 'Go',
    isPrivate: false,
    stars: 41,
    pushedDaysAgo: 9,
  },
  {
    name: 'advent-of-code',
    description: 'Advent of Code solutions, one crate per day.',
    language: 'Rust',
    isPrivate: false,
    stars: 2,
    pushedDaysAgo: 3,
  },
  {
    name: 'recipes',
    description: 'Our family recipe app.',
    language: 'TypeScript',
    isPrivate: true,
    stars: 0,
    pushedDaysAgo: 14,
  },
];

const HOUR = 3_600_000;
/**
 * When the public metadata was fetched. Every date moves on by the time since then, so a later run
 * shows the same "2 days ago" and "this week" as the first one did.
 */
const FETCHED = Date.parse('2026-12-28T12:00:00Z');
const SHIFT = Date.now() - FETCHED;
/** The newest star; the others are about four days apart, and the own pushes count back from it. */
const DAY = Date.parse('2026-12-26T18:00:00Z') + SHIFT;

function publicJson(repo: PublicRepo): RepoJson {
  const [owner = '', name = ''] = repo.fullName.split('/');
  return repoJson({
    id: repo.id,
    owner,
    name,
    description: repo.description,
    language: repo.language,
    fork: false,
    archived: false,
    isPrivate: false,
    stars: repo.stars,
    pushed: Date.parse(repo.pushed) + SHIFT,
    topics: repo.topics,
    created: repo.created,
  });
}

function ownJson(repo: OwnRepo, index: number): RepoJson {
  return repoJson({
    id: 900_001 + index,
    owner: 'example-user',
    name: repo.name,
    description: repo.description,
    language: repo.language,
    fork: false,
    archived: false,
    isPrivate: repo.isPrivate,
    stars: repo.stars,
    pushed: DAY - repo.pushedDaysAgo * 24 * HOUR,
    created: '2024-03-02T10:00:00Z',
  });
}

const STARRED: readonly StarredJson[] = PUBLIC.map((repo, index) => ({
  starred_at: new Date(DAY - index * 97 * HOUR).toISOString(),
  repo: publicJson(repo),
}));

/** The repositories the mock serves for the screenshots (MockDataset.demo). */
export const DEMO_REPOS: DemoRepos = { starred: STARRED, owned: OWN.map(ownJson) };

export const DEMO_COUNT = PUBLIC.length + OWN.length;

/** The dataset of the mock server: it serves the demo repositories in place of synthetic ones. */
export const DEMO_DATASET: MockDataset = {
  starred: STARRED.length,
  owned: OWN.length,
  privateOwned: 0,
  demo: DEMO_REPOS,
};
