// Repository metadata over GraphQL (T3.24; PRD 3.5, A41): `nodes(ids:)` by node id, at most 100
// ids per request, or, for repositories without a known node id (Gate G6 interim default),
// aliases `rN: repository(owner: $oN, name: $nN)`. Names travel as variables; only alias numbers
// are written into the query text. Only the fields of PRD 3.3 are asked for, and each node passes
// Zod on its own, so one odd node is skipped ('invalid') instead of failing the batch. GitHub
// answers an item that is deleted, private or out of reach with `null`, usually with an error of
// type NOT_FOUND or FORBIDDEN whose path is that item (`["nodes", 3]` or `["r3"]`): that is the
// one per-item answer ('missing'). Any other error, or one about an item that is not null, is
// general: the whole request fails with GitHubGraphQLError, so the caller changes nothing.
import { z } from 'zod';
import { REPO_FIELD_CAPS, githubHtmlUrlSchema } from '@/shared/db/schema';
import type { GitHubRepoFields } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { GitHubGraphQLError, GitHubValidationError, type GitHubApiError } from './errors';
import type { GraphQLClient, GraphQLErrorItem, GraphQLRequestOptions } from './graphql-client';
import { issuePaths } from './schemas';

/** GitHub accepts at most 100 ids in `nodes(ids:)`; aliases use the same batch size. */
export const MAX_REPOS_PER_REQUEST = 100;

export type RepoLookup =
  | { readonly kind: 'found'; readonly repo: GitHubRepoFields }
  | { readonly kind: 'missing' }
  | { readonly kind: 'invalid'; readonly paths: readonly string[] };

export interface RepoLookupBatch {
  /** One answer per requested repository, in request order. */
  readonly items: readonly RepoLookup[];
  /** `rateLimit.cost` of the request, when GitHub reported it. */
  readonly cost: number | null;
}

type ErrorPath = readonly (string | number)[];

const ITEM_ERROR_TYPES: ReadonlySet<string> = new Set(['NOT_FOUND', 'FORBIDDEN']);
const FULL_NAME = /^([^/\s]+)\/([^/\s]+)$/u;
const MISSING: RepoLookup = { kind: 'missing' };

const REPO_FIELDS = [
  'fragment RepoFields on Repository {',
  '  id databaseId nameWithOwner owner { login } url description',
  '  repositoryTopics(first: 20) { nodes { topic { name } } }',
  '  primaryLanguage { name } stargazerCount isFork isArchived isPrivate createdAt pushedAt',
  '}',
].join('\n');

const RATE_LIMIT_FIELD = '  rateLimit { cost remaining resetAt }';

export const NODES_QUERY = [
  'query SavedReposByNodeId($ids: [ID!]!) {',
  RATE_LIMIT_FIELD,
  '  nodes(ids: $ids) { __typename ...RepoFields }',
  '}',
  REPO_FIELDS,
].join('\n');

function aliasQuery(count: number): string {
  const indexes = Array.from({ length: count }, (_, index) => String(index));
  const params = indexes.map((i) => `$o${i}: String!, $n${i}: String!`).join(', ');
  const fields = indexes.map(
    (i) => `  r${i}: repository(owner: $o${i}, name: $n${i}) { __typename ...RepoFields }`,
  );
  return [
    `query SavedReposByName(${params}) {`,
    RATE_LIMIT_FIELD,
    ...fields,
    '}',
    REPO_FIELDS,
  ].join('\n');
}

// The caps of security review L4 are the record schema's (as for REST), so a valid node is never
// refused when the refresh writes it, and its page is always on https://github.com.
const topicNodeSchema = z.object({
  topic: z.object({ name: z.string().max(REPO_FIELD_CAPS.topic) }),
});

const repoNodeSchema = z
  .object({
    __typename: z.literal('Repository'),
    id: z.string().min(1).max(REPO_FIELD_CAPS.nodeId),
    databaseId: z.number().int().positive(),
    nameWithOwner: z.string().max(REPO_FIELD_CAPS.fullName).regex(FULL_NAME),
    owner: z.object({ login: z.string().min(1).max(REPO_FIELD_CAPS.login) }),
    url: githubHtmlUrlSchema,
    description: z.string().max(REPO_FIELD_CAPS.description).nullable(),
    repositoryTopics: z.object({
      nodes: z.array(topicNodeSchema.nullable()).max(REPO_FIELD_CAPS.topics),
    }),
    primaryLanguage: z.object({ name: z.string().max(REPO_FIELD_CAPS.language) }).nullable(),
    stargazerCount: z.number().int().nonnegative(),
    isFork: z.boolean(),
    isArchived: z.boolean(),
    isPrivate: z.boolean(),
    createdAt: z.iso.datetime(),
    pushedAt: z.iso.datetime().nullable(),
  })
  .transform((node): GitHubRepoFields => ({
    id: node.databaseId,
    nodeId: node.id,
    fullName: node.nameWithOwner,
    ownerLogin: node.owner.login,
    htmlUrl: node.url,
    description: node.description,
    topics: node.repositoryTopics.nodes.flatMap((entry) =>
      entry === null ? [] : [entry.topic.name],
    ),
    language: node.primaryLanguage?.name ?? null,
    stargazersCount: node.stargazerCount,
    isFork: node.isFork,
    isArchived: node.isArchived,
    isPrivate: node.isPrivate,
    createdAt: node.createdAt,
    pushedAt: node.pushedAt,
  }));

const costSchema = z.object({ cost: z.number().int().nonnegative() }).nullable().optional();
const nodesDataSchema = z.object({ rateLimit: costSchema, nodes: z.array(z.unknown()) });
const aliasDataSchema = z.record(z.string(), z.unknown());

function lookupOf(raw: unknown): RepoLookup {
  if (raw === null) {
    return MISSING;
  }
  const parsed = repoNodeSchema.safeParse(raw);
  return parsed.success
    ? { kind: 'found', repo: parsed.data }
    : { kind: 'invalid', paths: issuePaths(parsed.error) };
}

/** The types of the errors that are not "this one requested item is null". */
function generalErrors(
  errors: readonly GraphQLErrorItem[],
  namesNullItem: (path: ErrorPath) => boolean,
): readonly string[] {
  const general = errors.filter(
    (error) =>
      error.type === null ||
      !ITEM_ERROR_TYPES.has(error.type) ||
      error.path === null ||
      !namesNullItem(error.path),
  );
  return [...new Set(general.map((error) => error.type ?? 'UNKNOWN'))];
}

function checkBatchSize(size: number): void {
  if (size > MAX_REPOS_PER_REQUEST) {
    throw new RangeError(`At most ${MAX_REPOS_PER_REQUEST} repositories go in one request.`);
  }
}

/** The repositories with these node ids, by one `nodes(ids:)` request. */
export async function lookupReposByNodeId(
  client: GraphQLClient,
  nodeIds: readonly string[],
  options: GraphQLRequestOptions = {},
): Promise<Result<RepoLookupBatch, GitHubApiError>> {
  checkBatchSize(nodeIds.length);
  if (nodeIds.length === 0) {
    return ok({ items: [], cost: null });
  }
  const answer = await client.query(NODES_QUERY, { ids: nodeIds }, nodesDataSchema, options);
  if (!answer.success) {
    return answer;
  }
  const { nodes, rateLimit } = answer.data.data;
  const general = generalErrors(answer.data.errors, (path) => {
    const [field, index] = path;
    return (
      path.length === 2 && field === 'nodes' && typeof index === 'number' && nodes[index] === null
    );
  });
  if (general.length > 0) {
    return err(new GitHubGraphQLError(general));
  }
  if (nodes.length !== nodeIds.length) {
    return err(new GitHubValidationError(['nodes']));
  }
  return ok({ items: nodes.map(lookupOf), cost: rateLimit?.cost ?? null });
}

/** Variables `o0, n0, o1, n1, ...` of the alias query; a name that is not owner/name throws. */
function aliasVariables(fullNames: readonly string[]): Readonly<Record<string, string>> {
  const pairs = fullNames.flatMap((fullName, index) => {
    const [, owner, name] = FULL_NAME.exec(fullName) ?? [];
    if (owner === undefined || name === undefined) {
      throw new RangeError('A repository name must be owner/name.');
    }
    return [
      [`o${String(index)}`, owner],
      [`n${String(index)}`, name],
    ] as const;
  });
  return Object.fromEntries(pairs);
}

/** The repositories with these `owner/name` full names, by one request of aliases. */
export async function lookupReposByFullName(
  client: GraphQLClient,
  fullNames: readonly string[],
  options: GraphQLRequestOptions = {},
): Promise<Result<RepoLookupBatch, GitHubApiError>> {
  checkBatchSize(fullNames.length);
  const variables = aliasVariables(fullNames);
  if (fullNames.length === 0) {
    return ok({ items: [], cost: null });
  }
  const query = aliasQuery(fullNames.length);
  const answer = await client.query(query, variables, aliasDataSchema, options);
  if (!answer.success) {
    return answer;
  }
  const data = answer.data.data;
  const aliases = fullNames.map((_, index) => `r${String(index)}`);
  const requested: ReadonlySet<string> = new Set(aliases);
  const general = generalErrors(answer.data.errors, (path) => {
    const [alias] = path;
    return (
      path.length === 1 && typeof alias === 'string' && requested.has(alias) && data[alias] === null
    );
  });
  if (general.length > 0) {
    return err(new GitHubGraphQLError(general));
  }
  const cost = costSchema.safeParse(data.rateLimit);
  return ok({
    items: aliases.map((alias) => lookupOf(data[alias])),
    cost: cost.success ? (cost.data?.cost ?? null) : null,
  });
}
