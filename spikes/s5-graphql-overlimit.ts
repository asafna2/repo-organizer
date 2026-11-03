// S5 (read only): does GraphQL starredRepositories.isOverLimit turn on, and does
// its totalCount equal the REST count (Link rel="last" with per_page=1)?
// Prints and saves only the two booleans, never the counts.

import type { Access, HttpResult, TokenEnvName } from './lib/gh.ts';
import { createClient, describeFailure, dig, lastPageNumber, linkUrl, out, yesNo } from './lib/gh.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_STARRING';
const GRAPHQL_QUERY = 'query { viewer { starredRepositories(first: 1) { totalCount isOverLimit } } }';
const REST_COUNT = '/user/starred?per_page=1';

function plan(): readonly string[] {
  return [
    `GraphQL with ${TOKEN}: ${GRAPHQL_QUERY}`,
    `REST with ${TOKEN}: GET ${REST_COUNT}; the count is the page number of Link rel="last"`,
    '  (or the body length when there is no next page; unknown when rel="next" comes without rel="last").',
    'Print and save only: isOverLimit, and whether the GraphQL and REST counts are equal. No numbers.',
    'Read only: no mutations.',
  ];
}

function restCount(res: HttpResult): number | null {
  if (!res.ok) return null;
  const last = lastPageNumber(res.headers.link);
  if (last !== null) return last;
  // More pages but no last link: the total is unknown (the body length, 1, would be wrong).
  if (linkUrl(res.headers.link, 'next') !== null) return null;
  return Array.isArray(res.body) ? res.body.length : null;
}

async function execute(_ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const client = createClient(TOKEN, access);
  const gql = await client.graphql(GRAPHQL_QUERY);
  const overLimit = dig(gql.data, 'viewer', 'starredRepositories', 'isOverLimit');
  const graphTotal = dig(gql.data, 'viewer', 'starredRepositories', 'totalCount');
  const rest = await client.rest('GET', REST_COUNT);
  const restTotal = restCount(rest);
  const isOverLimit = typeof overLimit === 'boolean' ? overLimit : null;
  const countsEqual = typeof graphTotal === 'number' && restTotal !== null ? graphTotal === restTotal : null;
  out('S5 results:');
  out(`  isOverLimit: ${yesNo(isOverLimit)}`);
  out(`  GraphQL totalCount equals the REST count: ${yesNo(countsEqual)}`);
  const graphqlError = gql.ok ? null : describeFailure(gql);
  const restError = rest.ok ? null : describeFailure(rest);
  [graphqlError, restError].flatMap((detail) => (detail === null ? [] : [detail])).forEach((detail) => out(`  error: ${detail}`));
  return { isOverLimit, countsEqual, graphqlOk: gql.ok, graphqlError, restOk: rest.ok, restError };
}

await runSpike({
  id: 's5-graphql-overlimit',
  title: 'S5: does isOverLimit turn on, and do the GraphQL and REST star counts match? (read only)',
  env: () => [TOKEN],
  plan,
  execute,
});
