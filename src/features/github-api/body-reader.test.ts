// Security review LOW-3 (round 3): the clients checked only the Content-Length header, but GitHub
// sends gzip and chunked bodies without one, so a compare page with 300 patches was read whole.
// Every body is now read as a stream and refused the moment it passes the cap, for every
// endpoint of both clients, whether or not a Content-Length was sent.
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  failureOf,
  successOf,
  testClient,
  testGraphQLClient,
} from '../../../tests/support/github-client';
import { readCappedText } from './body-reader';
import { GitHubHttpError, GitHubValidationError } from './errors';

const encoder = new TextEncoder();

/** A body of `text` sent in chunks of `size` bytes, with no Content-Length; counts the pulls. */
function chunked(text: string, size: number) {
  const bytes = encoder.encode(text);
  let pulls = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const start = pulls * size;
      pulls += 1;
      if (start >= bytes.length) {
        controller.close();
      } else {
        controller.enqueue(bytes.slice(start, start + size));
      }
    },
  });
  return { stream, pulls: () => pulls, chunks: Math.ceil(bytes.length / size) };
}

const items = JSON.stringify(Array.from({ length: 200 }, (_, n) => ({ n })));
const itemsSchema = z.array(z.object({ n: z.number() }));

describe('readCappedText', () => {
  it('reads a body under the cap, in any number of chunks', async () => {
    const body = chunked('{"name":"שלום"}', 3);

    expect(await readCappedText(new Response(body.stream), 100)).toBe('{"name":"שלום"}');
  });

  it('stops reading once the body passes the cap, without a Content-Length', async () => {
    const body = chunked(items, 100);

    expect(await readCappedText(new Response(body.stream), 1000)).toBeNull();
    expect(body.pulls()).toBeLessThan(body.chunks);
  });

  it('refuses a declared length over the cap before reading, and reads no body as empty', async () => {
    const declared = new Response('[]', { headers: { 'content-length': '5000' } });

    expect(await readCappedText(declared, 1000)).toBeNull();
    expect(await readCappedText(new Response(null), 1000)).toBe('');
  });
});

describe('the REST client reads at most the cap', () => {
  it('refuses a JSON body over the cap that declares no length', async () => {
    const body = chunked(items, 200);
    const fetch = () =>
      Promise.resolve(
        new Response(body.stream, { headers: { 'content-type': 'application/json' } }),
      );

    const error = await failureOf(
      testClient({ fetch, maxBodyBytes: 1000 }).getJson('/items', itemsSchema),
    );

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(body.pulls()).toBeLessThan(body.chunks);
  });

  it('still reads a body under the cap', async () => {
    const fetch = () => Promise.resolve(new Response(chunked(items, 200).stream));

    const answer = await successOf(
      testClient({ fetch, maxBodyBytes: 100_000 }).getJson('/items', itemsSchema),
    );

    expect(answer.data).toHaveLength(200);
  });

  it('reads no error message past the cap', async () => {
    const message = JSON.stringify({
      message: `You have exceeded a secondary rate limit. ${' '.repeat(5000)}`,
    });
    const fetch = () =>
      Promise.resolve(new Response(chunked(message, 500).stream, { status: 403 }));

    const error = await failureOf(
      testClient({ fetch, maxBodyBytes: 1000 }).getJson('/items', itemsSchema),
    );

    expect(error).toBeInstanceOf(GitHubHttpError);
  });
});

describe('the GraphQL client reads at most the cap', () => {
  it('stops reading a body over the cap that declares no length', async () => {
    const body = chunked(JSON.stringify({ data: { viewer: { login: 'x'.repeat(5000) } } }), 200);
    const fetch = () => Promise.resolve(new Response(body.stream));

    const error = await failureOf(
      testGraphQLClient({ fetch, maxBodyChars: 1000 }).query(
        'query { viewer { login } }',
        {},
        z.object({ viewer: z.object({ login: z.string() }) }),
      ),
    );

    expect(error).toBeInstanceOf(GitHubValidationError);
    expect(body.pulls()).toBeLessThan(body.chunks);
  });
});
