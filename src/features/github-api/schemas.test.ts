import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { loadGitHubFixture, loadGitHubListFixture } from '../../../tests/fixtures/github-api';
import {
  issuePaths,
  parseEach,
  repoFieldsSchema,
  restListSchema,
  restRepoSchema,
  restStarredItemSchema,
  restUserSchema,
  starredRepoSchema,
} from './schemas';

const starredItems = loadGitHubListFixture('starred-page');
const ownedItems = loadGitHubListFixture('user-repos-page');

function objectAt(items: readonly unknown[], index: number): Readonly<Record<string, unknown>> {
  const item = items[index];
  if (typeof item !== 'object' || item === null) {
    throw new TypeError(`Fixture item ${String(index)} is not an object.`);
  }
  return item as Readonly<Record<string, unknown>>;
}

const KEPT_REST_FIELDS = [
  'archived',
  'created_at',
  'description',
  'fork',
  'full_name',
  'html_url',
  'id',
  'language',
  'node_id',
  'owner',
  'private',
  'pushed_at',
  'stargazers_count',
  'topics',
];

describe('restRepoSchema', () => {
  it('keeps only the fields PRD 3.3 stores and strips every unknown key', () => {
    const raw = objectAt(ownedItems, 0);
    const parsed = restRepoSchema.parse(raw);

    expect(raw).toHaveProperty('permissions');
    expect(Object.keys(parsed).toSorted()).toEqual(KEPT_REST_FIELDS);
    expect(parsed.owner).toEqual({ login: 'example-user' });
  });

  it('accepts a repository without has_downloads (removed in API version 2026-03-10)', () => {
    const raw = objectAt(ownedItems, 1);

    expect(raw).not.toHaveProperty('has_downloads');
    expect(restRepoSchema.safeParse(raw).success).toBe(true);
  });

  it('strips has_downloads when a response still sends it', () => {
    const parsed = restRepoSchema.parse({ ...objectAt(ownedItems, 1), has_downloads: true });

    expect(parsed).not.toHaveProperty('has_downloads');
  });

  it('reads a missing node_id as null and missing topics as none (Gate G6 interim default)', () => {
    const parsed = restRepoSchema.parse(objectAt(ownedItems, 2));

    expect(parsed.node_id).toBeNull();
    expect(parsed.topics).toEqual([]);
  });

  it.each([
    ['a string id', { id: '3001' }],
    ['a missing full_name', { full_name: undefined }],
    ['a full_name without an owner', { full_name: 'private-notes' }],
    ['a missing owner login', { owner: {} }],
    ['an html_url with a script scheme', { html_url: 'javascript:alert(1)' }],
    ['a created_at that is not a date-time', { created_at: 'yesterday' }],
    ['a negative star count', { stargazers_count: -1 }],
    ['a private flag that is not a boolean', { private: 'yes' }],
    ['topics that are not strings', { topics: [1, 2] }],
    // Security review L4: sizes GitHub never sends, and links that leave github.com.
    ['a description over 1,000 characters', { description: 'd'.repeat(1001) }],
    ['more than 20 topics', { topics: Array.from({ length: 21 }, (_, i) => `topic-${String(i)}`) }],
    ['a topic over 50 characters', { topics: ['t'.repeat(51)] }],
    ['a full_name over 140 characters', { full_name: `example-user/${'n'.repeat(130)}` }],
    ['an owner login over 100 characters', { owner: { login: 'l'.repeat(101) } }],
    ['a language over 100 characters', { language: 'L'.repeat(101) }],
    ['an html_url over plain http', { html_url: 'http://github.com/example-user/x' }],
    ['an html_url on another host', { html_url: 'https://github.example.test/example-user/x' }],
  ])('rejects a repository with %s', (_label, patch) => {
    expect(restRepoSchema.safeParse({ ...objectAt(ownedItems, 0), ...patch }).success).toBe(false);
  });
});

describe('restStarredItemSchema', () => {
  it('reads starred_at from the star+json wrapper', () => {
    const parsed = restStarredItemSchema.parse(objectAt(starredItems, 0));

    expect(parsed.starred_at).toBe('2026-10-30T12:00:00Z');
    expect(parsed.repo.full_name).toBe('example-user/example-repo');
  });

  it('rejects a bare repository without the wrapper', () => {
    expect(restStarredItemSchema.safeParse(objectAt(ownedItems, 0)).success).toBe(false);
  });
});

describe('starredRepoSchema and repoFieldsSchema', () => {
  it('map a starred item to the starred time and the repository record fields', () => {
    expect(starredRepoSchema.parse(objectAt(starredItems, 1))).toEqual({
      starredAt: '2026-10-29T07:45:10Z',
      repo: {
        id: 1002,
        nodeId: 'R_example_1002',
        fullName: 'example-org/toolkit',
        ownerLogin: 'example-org',
        htmlUrl: 'https://github.com/example-org/toolkit',
        description: null,
        topics: [],
        language: null,
        stargazersCount: 0,
        isFork: false,
        isArchived: true,
        isPrivate: false,
        createdAt: '2024-03-02T11:20:00Z',
        pushedAt: null,
      },
    });
  });

  it('map an owned repository, keeping private and fork flags', () => {
    const [privateRepo, fork] = ownedItems.map((item) => repoFieldsSchema.parse(item));

    expect(privateRepo).toMatchObject({ id: 3001, isPrivate: true, isFork: false });
    expect(fork).toMatchObject({ id: 3002, isPrivate: false, isFork: true, topics: ['fork'] });
  });
});

describe('restUserSchema', () => {
  it('reads the login of the authenticated user', () => {
    expect(restUserSchema.parse(loadGitHubFixture('user'))).toEqual({
      login: 'example-user',
      id: 501,
    });
  });

  it('rejects a user without a login', () => {
    expect(restUserSchema.safeParse({ id: 501 }).success).toBe(false);
  });
});

describe('restListSchema', () => {
  it('accepts a list page and rejects any other payload', () => {
    expect(restListSchema.safeParse(starredItems).success).toBe(true);
    expect(restListSchema.safeParse({ message: 'Not Found' }).success).toBe(false);
    expect(restListSchema.safeParse(null).success).toBe(false);
  });

  it('rejects a page of more than the 100 items asked for (security review L4)', () => {
    expect(restListSchema.safeParse(Array.from({ length: 101 }, () => ({}))).success).toBe(false);
  });
});

describe('parseEach', () => {
  const items = loadGitHubListFixture('starred-page-malformed');

  it('keeps the valid items and reports each invalid one by index and field path', () => {
    const { valid, invalid } = parseEach(starredRepoSchema, items);

    expect(valid.map((item) => item.repo.id)).toEqual([2001]);
    expect(invalid).toEqual([
      { index: 1, paths: ['repo.id'] },
      { index: 2, paths: ['starred_at'] },
    ]);
  });

  it('never copies a rejected value into the report', () => {
    const report = JSON.stringify(parseEach(starredRepoSchema, items).invalid);

    expect(report).not.toContain('secret-project-name');
    expect(report).not.toContain('2002');
  });
});

describe('issuePaths', () => {
  it('names the root when the whole value is wrong and lists each path once', () => {
    const rootError = z.string().safeParse(7).error;
    const fieldError = z.object({ a: z.string().min(2).regex(/x/) }).safeParse({ a: 'y' }).error;

    expect(rootError && issuePaths(rootError)).toEqual(['(root)']);
    expect(fieldError && issuePaths(fieldError)).toEqual(['a']);
  });
});
