import { describe, expect, it, vi } from 'vitest';
import { GitHubHttpError } from '@/features/github-api/errors';
import type { RepoLookup } from '@/features/github-api/repo-nodes-api';
import { err, ok } from '@/shared/result';
import { repoFields } from '../../../tests/fixtures/corpus';
import { checkNames, checkRepos, type NameLookup } from './github-check';

function found(fullName: string, isPrivate = false): RepoLookup {
  return { kind: 'found', repo: repoFields({ fullName, isPrivate }) };
}

/** A lookup that knows the repositories `known`, by name in any case. */
function lookupOf(known: Readonly<Record<string, RepoLookup>>) {
  return vi.fn<NameLookup>((names) =>
    Promise.resolve(
      ok({
        items: names.map((name) => known[name.toLowerCase()] ?? { kind: 'missing' as const }),
        cost: 1,
      }),
    ),
  );
}

describe('checkNames', () => {
  it('says of each name what GitHub found, by its name in lower case', async () => {
    const lookup = lookupOf({
      'octo/public': found('octo/public'),
      'me/secret': found('me/secret', true),
    });

    const checked = await checkNames(lookup, ['Octo/Public', 'me/secret', 'gone/away']);

    expect(checked.success).toBe(true);
    const map = checked.success ? checked.data : new Map();
    expect(map.get('octo/public')).toEqual(found('octo/public'));
    expect(map.get('me/secret')).toEqual(found('me/secret', true));
    expect(map.get('gone/away')).toEqual({ kind: 'missing' });
  });

  it('asks about each name once, at most 100 a request', async () => {
    const lookup = lookupOf({});
    const names = Array.from({ length: 230 }, (_, index) => `o/r${String(index)}`);

    await checkNames(lookup, [...names, 'O/R0']);

    expect(lookup.mock.calls.map(([batch]) => batch.length)).toEqual([100, 100, 30]);
  });

  it('never asks about a name that is not owner/name, and counts it missing', async () => {
    const lookup = lookupOf({});

    const checked = await checkNames(lookup, ['not a name', 'a/b/c']);

    expect(lookup).not.toHaveBeenCalled();
    expect(checked.success && [...checked.data.values()]).toEqual([
      { kind: 'missing' },
      { kind: 'missing' },
    ]);
  });

  it('counts an answer GitHub sent with broken fields as missing', async () => {
    const lookup = lookupOf({ 'a/b': { kind: 'invalid', paths: ['stargazerCount'] } });

    const checked = await checkNames(lookup, ['a/b']);

    expect(checked.success && checked.data.get('a/b')).toEqual({ kind: 'missing' });
  });

  it('fails as a whole when one request fails', async () => {
    const failure = new GitHubHttpError(502);
    const lookup = vi.fn<NameLookup>(() => Promise.resolve(err(failure)));

    expect(await checkNames(lookup, ['a/b'])).toEqual({ success: false, error: failure });
  });
});

describe('checkRepos', () => {
  it('says so when there is no token to ask with', async () => {
    const checked = await checkRepos(() => Promise.resolve(null), ['a/b']);

    expect(checked).toEqual({ success: false, error: { kind: 'no-token' } });
  });
});
