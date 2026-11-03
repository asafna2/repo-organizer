import { http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';
import { z } from 'zod';
import { TEST_API, rateLimitHeaders } from './github-rest';

// A POST handler for GitHub's GraphQL endpoint on the synthetic test host. `repoGraphHandler`
// answers the two queries of the saved refresh (T3.24) like GitHub does: `nodes(ids:)` and
// `rN: repository(owner: $oN, name: $nN)` aliases, where an unknown item is `null` with an error
// of type NOT_FOUND whose path names that item. Nothing here reaches api.github.com.

export const GRAPHQL_URL = `${TEST_API}/graphql`;

const bodySchema = z.object({
  query: z.string(),
  variables: z.record(z.string(), z.unknown()).default({}),
});

export type GraphQLBody = z.output<typeof bodySchema>;

export interface RepoGraph {
  readonly byNodeId: ReadonlyMap<string, JsonBodyType>;
  readonly byFullName: ReadonlyMap<string, JsonBodyType>;
}

const RATE_LIMIT = { cost: 1, remaining: 4999, resetAt: '2026-11-03T11:00:00Z' };

/** A GraphQL endpoint answered by `answer`, with every parsed body passed to `onRequest`. */
export function graphqlHandler(
  answer: (body: GraphQLBody, request: Request) => Response | Promise<Response>,
  onRequest?: (body: GraphQLBody, request: Request) => void,
): HttpHandler {
  return http.post(GRAPHQL_URL, async ({ request }) => {
    const body = bodySchema.parse(await request.clone().json());
    onRequest?.(body, request);
    return answer(body, request);
  });
}

export function graphqlJson(body: JsonBodyType, status = 200): Response {
  return HttpResponse.json(body, {
    status,
    headers: { ...rateLimitHeaders(), 'x-ratelimit-resource': 'graphql' },
  });
}

function notFound(path: readonly (string | number)[]) {
  return {
    type: 'NOT_FOUND',
    path,
    locations: [{ line: 1, column: 1 }],
    message: 'Could not resolve to a node.',
  };
}

function answerNodes(graph: RepoGraph, ids: readonly unknown[]): Response {
  const nodes = ids.map((id) => (typeof id === 'string' ? (graph.byNodeId.get(id) ?? null) : null));
  const errors = nodes.flatMap((node, index) =>
    node === null ? [notFound(['nodes', index])] : [],
  );
  const data = { rateLimit: RATE_LIMIT, nodes };
  return graphqlJson(errors.length === 0 ? { data } : { data, errors });
}

function answerAliases(graph: RepoGraph, variables: Readonly<Record<string, unknown>>): Response {
  const count = Object.keys(variables).filter((name) => /^o\d+$/.test(name)).length;
  const entries = Array.from({ length: count }, (_, index) => {
    const fullName = `${String(variables[`o${String(index)}`])}/${String(variables[`n${String(index)}`])}`;
    return [`r${String(index)}`, graph.byFullName.get(fullName) ?? null] as const;
  });
  const errors = entries.flatMap(([alias, node]) => (node === null ? [notFound([alias])] : []));
  const data = { rateLimit: RATE_LIMIT, ...Object.fromEntries(entries) };
  return graphqlJson(errors.length === 0 ? { data } : { data, errors });
}

/** GitHub's answer to a `nodes(ids:)` or alias query, from `graph`. */
export function answerFromGraph(graph: RepoGraph, body: GraphQLBody): Response {
  const ids = body.variables.ids;
  return Array.isArray(ids) ? answerNodes(graph, ids) : answerAliases(graph, body.variables);
}

/** Answers `nodes(ids:)` and repository aliases from `graph`, like GitHub. */
export function repoGraphHandler(
  graph: RepoGraph,
  onRequest?: (body: GraphQLBody, request: Request) => void,
): HttpHandler {
  return graphqlHandler((body) => answerFromGraph(graph, body), onRequest);
}

/** Collects the bodies of the GraphQL requests a handler saw. */
export function graphqlLog(): {
  readonly onRequest: (body: GraphQLBody) => void;
  readonly bodies: () => readonly GraphQLBody[];
} {
  let bodies: readonly GraphQLBody[] = [];
  return {
    onRequest: (body) => {
      bodies = [...bodies, body];
    },
    bodies: () => bodies,
  };
}
