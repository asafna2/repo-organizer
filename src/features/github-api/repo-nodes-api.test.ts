import { describe, expect, it } from 'vitest';
import { refreshedFields, repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import {
  graphqlHandler,
  graphqlJson,
  graphqlLog,
  repoGraphHandler,
} from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { TEST_TOKEN, failureOf, successOf } from '../../../tests/support/github-client';
import { REPO_FIELD_CAPS } from '@/shared/db/schema';
import { GitHubGraphQLError, GitHubValidationError } from './errors';
import { createGraphQLClient } from './graphql-client';
import {
  MAX_REPOS_PER_REQUEST,
  lookupReposByFullName,
  lookupReposByNodeId,
} from './repo-nodes-api';

const client = () => createGraphQLClient({ token: TEST_TOKEN, baseUrl: TEST_API });
const IDS = ['R_example_1', 'R_example_2'];

function answerNodes(nodes: readonly unknown[], errors?: readonly unknown[]): void {
  const data = { rateLimit: { cost: 1, remaining: 4990, resetAt: '2026-11-03T11:00:00Z' }, nodes };
  server.use(graphqlHandler(() => graphqlJson(errors === undefined ? { data } : { data, errors })));
}

describe('repo-nodes-api: nodes(ids:) (T3.24)', () => {
  it('asks for the ids in one query and maps each node to the GitHub fields of a repo', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(1), repoNodeJson(2)]), log.onRequest));

    const batch = await successOf(lookupReposByNodeId(client(), IDS));

    expect(batch).toEqual({
      items: [
        { kind: 'found', repo: refreshedFields(1) },
        { kind: 'found', repo: refreshedFields(2) },
      ],
      cost: 1,
    });
    expect(log.bodies()).toHaveLength(1);
    expect(log.bodies()[0]?.variables).toEqual({ ids: IDS });
    expect(log.bodies()[0]?.query).toContain('nodes(ids: $ids)');
    expect(MAX_REPOS_PER_REQUEST).toBe(100);
  });

  it('answers missing for a null node, alone or with a NOT_FOUND or FORBIDDEN error on it', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(1)])));
    expect((await successOf(lookupReposByNodeId(client(), IDS))).items[1]).toEqual({
      kind: 'missing',
    });

    answerNodes([repoNodeJson(1), null]);
    expect((await successOf(lookupReposByNodeId(client(), IDS))).items[1]).toEqual({
      kind: 'missing',
    });

    answerNodes([repoNodeJson(1), null], [{ type: 'FORBIDDEN', path: ['nodes', 1] }]);
    expect((await successOf(lookupReposByNodeId(client(), IDS))).items[1]).toEqual({
      kind: 'missing',
    });
  });

  it('fails the whole request for an error that is not about one requested item', async () => {
    const node = repoNodeJson(1);
    const general = [
      [{ type: 'INTERNAL', path: ['nodes', 1] }],
      [{ type: 'NOT_FOUND' }],
      [{ type: 'NOT_FOUND', path: ['nodes', 0, 'primaryLanguage'] }],
      [{ type: 'NOT_FOUND', path: ['nodes', 0] }],
      [{ type: 'NOT_FOUND', path: ['nodes', 7] }],
    ];

    for (const errors of general) {
      answerNodes([node, null], errors);
      const error = await failureOf(lookupReposByNodeId(client(), IDS));
      expect(error).toBeInstanceOf(GitHubGraphQLError);
    }
  });

  it('marks a node that fails its schema or is no repository as invalid, never missing', async () => {
    answerNodes([repoNodeJson(1, { stargazerCount: -1 }), { __typename: 'User' }]);

    const batch = await successOf(lookupReposByNodeId(client(), IDS));

    expect(batch.items.map((item) => item.kind)).toEqual(['invalid', 'invalid']);
  });

  it('keeps a repository without language, description, topics or pushes', async () => {
    const bare = repoNodeJson(1, {
      description: null,
      primaryLanguage: null,
      pushedAt: null,
      repositoryTopics: { nodes: [null] },
    });
    answerNodes([bare]);

    const [item] = (await successOf(lookupReposByNodeId(client(), ['R_example_1']))).items;

    expect(item).toEqual({
      kind: 'found',
      repo: {
        ...refreshedFields(1),
        description: null,
        language: null,
        pushedAt: null,
        topics: [],
      },
    });
  });

  it('marks a node above the field caps of the REST schema as invalid (security review L4)', async () => {
    const topics = (count: number, length: number) => ({
      nodes: Array.from({ length: count }, (_, index) => ({
        topic: { name: String(index).padEnd(length, 't') },
      })),
    });
    const nodes = [
      repoNodeJson(1, { description: 'd'.repeat(REPO_FIELD_CAPS.description + 1) }),
      repoNodeJson(2, { owner: { login: 'o'.repeat(REPO_FIELD_CAPS.login + 1) } }),
      repoNodeJson(3, { repositoryTopics: topics(REPO_FIELD_CAPS.topics + 1, 5) }),
      repoNodeJson(4, { repositoryTopics: topics(1, REPO_FIELD_CAPS.topic + 1) }),
      repoNodeJson(5, { primaryLanguage: { name: 'l'.repeat(REPO_FIELD_CAPS.language + 1) } }),
      repoNodeJson(6, { url: 'https://example.com/example-org/saved-6' }),
      repoNodeJson(7, { url: 'http://github.com/example-org/saved-7' }),
      repoNodeJson(8, { id: 'R'.repeat(REPO_FIELD_CAPS.nodeId + 1) }),
    ];
    answerNodes(nodes);

    const ids = nodes.map((_, index) => `R_example_${String(index + 1)}`);
    const batch = await successOf(lookupReposByNodeId(client(), ids));

    expect(batch.items.map((item) => item.kind)).toEqual(nodes.map(() => 'invalid'));
  });

  it('refuses an answer with another number of nodes than ids', async () => {
    answerNodes([repoNodeJson(1)]);

    expect(await failureOf(lookupReposByNodeId(client(), IDS))).toBeInstanceOf(
      GitHubValidationError,
    );
  });

  it('sends no request for no ids or no names', async () => {
    const empty = { items: [], cost: null };

    expect(await successOf(lookupReposByNodeId(client(), []))).toEqual(empty);
    expect(await successOf(lookupReposByFullName(client(), []))).toEqual(empty);
  });

  it('refuses more than 100 ids in one request', async () => {
    const ids = Array.from({ length: 101 }, (_, index) => `R_example_${String(index)}`);

    await expect(lookupReposByNodeId(client(), ids)).rejects.toThrow(RangeError);
  });
});

describe('repo-nodes-api: repository aliases (Gate G6 interim default)', () => {
  it('sends owner and name as variables, never inside the query text', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(5), repoNodeJson(6)]), log.onRequest));
    const names = ['example-org/saved-5', 'example-org/saved-6'];

    const batch = await successOf(lookupReposByFullName(client(), names));

    expect(batch.items).toEqual([
      { kind: 'found', repo: refreshedFields(5) },
      { kind: 'found', repo: refreshedFields(6) },
    ]);
    const [body] = log.bodies();
    expect(body?.variables).toEqual({
      o0: 'example-org',
      n0: 'saved-5',
      o1: 'example-org',
      n1: 'saved-6',
    });
    expect(body?.query).toContain('r1: repository(owner: $o1, name: $n1)');
    expect(body?.query).not.toContain('saved-5');
  });

  it('answers missing for a null alias with a NOT_FOUND error on its path', async () => {
    server.use(repoGraphHandler(repoGraph([repoNodeJson(5)])));

    const batch = await successOf(
      lookupReposByFullName(client(), ['example-org/saved-5', 'example-org/deleted']),
    );

    expect(batch.items.map((item) => item.kind)).toEqual(['found', 'missing']);
  });

  it('marks an alias the answer lacks as invalid, and fails on an error about another alias', async () => {
    server.use(graphqlHandler(() => graphqlJson({ data: { r0: repoNodeJson(5) } })));
    const names = ['example-org/saved-5', 'example-org/saved-6'];
    expect((await successOf(lookupReposByFullName(client(), names))).items[1]).toMatchObject({
      kind: 'invalid',
    });

    server.use(
      graphqlHandler(() =>
        graphqlJson({ data: { r0: null }, errors: [{ type: 'NOT_FOUND', path: ['r9'] }] }),
      ),
    );
    expect(
      await failureOf(lookupReposByFullName(client(), ['example-org/saved-5'])),
    ).toBeInstanceOf(GitHubGraphQLError);
  });

  it('refuses a name that is not owner/name before any request', async () => {
    await expect(lookupReposByFullName(client(), ['not a name'])).rejects.toThrow(RangeError);
  });
});
