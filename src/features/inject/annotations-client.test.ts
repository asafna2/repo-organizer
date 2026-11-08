// T7.07: the cards of a page ask for their annotations one by one; the client sends them to the
// background together (at most 200 names per message) and keeps the answers for the page.
import { describe, expect, it, vi } from 'vitest';
import { err, ok } from '@/shared/result';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { createAnnotationsClient, type SendNames } from './annotations-client';

function summary(fullName: string, repoId: number): AnnotationSummary {
  return {
    fullName,
    repoId,
    sources: { starred: true, owned: false, saved: false },
    starredAt: null,
    tags: [],
    notePreview: null,
    dueAt: null,
    linkCount: 0,
  };
}

/** A background that knows every name ending in an even number. */
function background() {
  return vi.fn<SendNames>((names) =>
    Promise.resolve(
      ok({
        items: names.flatMap((name, index) =>
          Number(name.split('-').at(-1)) % 2 === 0 ? [summary(name, index + 1)] : [],
        ),
      }),
    ),
  );
}

const names = (count: number) =>
  Array.from({ length: count }, (_, index) => `example-user/repo-${String(index)}`);

describe('createAnnotationsClient', () => {
  it('sends the 30 cards of a page in one request', async () => {
    const send = background();
    const client = createAnnotationsClient({ send });

    const answers = await Promise.all(names(30).map((name) => client.get(name)));

    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[0]).toHaveLength(30);
    expect(answers[0]?.fullName).toBe('example-user/repo-0');
    expect(answers[1]).toBeNull();
  });

  it('splits more than 200 names into requests of at most 200', async () => {
    const send = background();
    const client = createAnnotationsClient({ send });

    await Promise.all(names(250).map((name) => client.get(name)));

    expect(send.mock.calls.map(([sent]) => sent.length)).toEqual([200, 50]);
  });

  it('answers again from the cache, also for names outside the library, without case', async () => {
    const send = background();
    const client = createAnnotationsClient({ send });
    await Promise.all([client.get('example-user/repo-2'), client.get('example-user/repo-3')]);

    const again = await Promise.all([
      client.get('Example-User/Repo-2'),
      client.get('example-user/repo-3'),
    ]);

    expect(send).toHaveBeenCalledOnce();
    expect(again[0]?.repoId).toBeDefined();
    expect(again[1]).toBeNull();
  });

  it('asks once for a name that several cards ask for at once', async () => {
    const send = background();
    const client = createAnnotationsClient({ send });

    await Promise.all([client.get('example-user/repo-2'), client.get('EXAMPLE-USER/REPO-2')]);

    expect(send.mock.calls[0]?.[0]).toEqual(['example-user/repo-2']);
  });

  it('gives null when the background fails, and asks again next time', async () => {
    const send = vi
      .fn<SendNames>()
      .mockResolvedValueOnce(err('errors.messaging.unavailable'))
      .mockRejectedValueOnce(new Error('closed'));
    const client = createAnnotationsClient({ send });

    expect(await client.get('example-user/repo-2')).toBeNull();
    expect(await client.get('example-user/repo-2')).toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('asks again after an invalidation, for some names or all', async () => {
    const send = background();
    const client = createAnnotationsClient({ send });
    await Promise.all([client.get('example-user/repo-2'), client.get('example-user/repo-4')]);

    client.invalidate(['EXAMPLE-USER/repo-2']);
    await Promise.all([client.get('example-user/repo-2'), client.get('example-user/repo-4')]);
    client.invalidate();
    await client.get('example-user/repo-4');

    expect(send.mock.calls.map(([sent]) => sent)).toEqual([
      ['example-user/repo-2', 'example-user/repo-4'],
      ['example-user/repo-2'],
      ['example-user/repo-4'],
    ]);
  });
});
