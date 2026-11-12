import { describe, expect, it } from 'vitest';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import { quickSaveFailureOf, quickSaveRepo, savedRouteOf } from './quick-save';

// Try-out 2026-11-12 (D58): the popup's quick save turns its outcome into the route of the
// repository's details with the "just saved" mark, and its failures into typed ones: a missing
// or refused token goes to the token settings, anything else is a message.

describe('savedRouteOf', () => {
  it('opens the saved repository, marked new or already there', () => {
    expect(savedRouteOf({ kind: 'saved', repoId: 7, fullName: 'example-org/atlas' })).toBe(
      '#/repo/example-org/atlas?saved=new',
    );
    expect(savedRouteOf({ kind: 'exists', repoId: 7, fullName: 'example-org/atlas' })).toBe(
      '#/repo/example-org/atlas?saved=exists',
    );
  });
});

describe('quickSaveFailureOf', () => {
  it('sends a missing or refused token to the token settings, and the rest to a message', () => {
    expect(quickSaveFailureOf({ messageKey: 'errors.saved.noToken' }).kind).toBe('token');
    expect(quickSaveFailureOf({ messageKey: 'errors.github.auth' }).kind).toBe('token');
    // Code review M3: flat, as the answer of `saved/quickSave` carries it.
    expect(
      quickSaveFailureOf({ messageKey: 'errors.saved.notFound', params: { name: 'a/b' } }),
    ).toEqual({ kind: 'other', messageKey: 'errors.saved.notFound', params: { name: 'a/b' } });
  });
});

describe('quickSaveRepo', () => {
  it('turns a library that cannot be read into a storage failure', async () => {
    const closed = (): never => {
      throw new Error('DatabaseClosedError');
    };
    const db = { repos: { where: closed, get: closed }, savedRepos: { get: closed } };
    const stores = { db, saved: {} } as unknown as Pick<UserStores, 'db' | 'saved'>;

    const result = await quickSaveRepo({ stores, graphql: () => Promise.resolve(null) }, 'a/b');

    expect(result).toEqual({
      success: false,
      error: { kind: 'other', messageKey: 'errors.userData.storage' },
    });
  });

  it('turns a lookup that throws into a storage failure', async () => {
    const db = {
      repos: { where: () => ({ equalsIgnoreCase: () => ({ first: () => Promise.resolve() }) }) },
    };
    const stores = { db, saved: {} } as unknown as Pick<UserStores, 'db' | 'saved'>;

    const result = await quickSaveRepo(
      { stores, graphql: () => Promise.reject(new Error('closed')) },
      'example-org/atlas',
    );

    expect(result.success ? null : result.error.messageKey).toBe('errors.userData.storage');
  });
});
