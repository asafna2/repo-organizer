// S4 (read only): which fine-grained setup makes GET /user/repos return private
// repositories, and does GET /user work? Prints booleans only; never a login,
// a repository name or a count.

import type { Access, Client, TokenEnvName } from './lib/gh.ts';
import {
  collectPages, createClient, formatTable, isRecord, out, pageItems, pagesTruncated, requireSameAccount, sequential, yesNo,
} from './lib/gh.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const TOKENS: readonly { readonly env: TokenEnvName; readonly setup: string }[] = [
  { env: 'SPIKE_TOKEN_FG_REPOS_PUBLIC', setup: 'Public repositories' },
  { env: 'SPIKE_TOKEN_FG_REPOS_META', setup: 'All repositories + Metadata: Read' },
  { env: 'SPIKE_TOKEN_FG_REPOS_CONTENTS', setup: 'All repositories + Metadata + Contents: Read' },
];
const OWNED_REPOS = '/user/repos?affiliation=owner&visibility=all&sort=pushed&direction=desc&per_page=100';
const MAX_PAGES = 30;

type Finding = {
  readonly token: TokenEnvName;
  readonly reposStatus: number;
  readonly reposOk: boolean;
  // null (printed "unknown") when a /user/repos page failed: "no" would wrongly blame the permission.
  readonly privateReturned: boolean | null;
  readonly forkReturned: boolean | null;
  readonly pageCapHit: boolean;
  readonly userStatus: number;
  readonly userOk: boolean;
  readonly acceptedPermissions: string | null;
};

function plan(): readonly string[] {
  return [
    'Read only: check that the tokens belong to one account (viewer ids are compared, never printed; different',
    '  accounts stop the run, an account that cannot be read is only reported).',
    ...TOKENS.map((token) => `${token.env} (${token.setup}): GET ${OWNED_REPOS}, all pages (at most ${MAX_PAGES}).`),
    '  Record only whether any item has private: true and whether any item has fork: true ("unknown" if a page',
    '  failed). If no token returns a private repo, a caveat is printed: the account may own none.',
    'With each token: GET /user. Record only whether it succeeded (the body is never printed or saved).',
    'Read only: no mutations.',
  ];
}

async function probe(client: Client, env: TokenEnvName): Promise<Finding> {
  const pages = await collectPages(client, OWNED_REPOS, {}, MAX_PAGES);
  const items = pageItems(pages);
  const reposOk = pages.every((page) => page.ok);
  const user = await client.rest('GET', '/user');
  return {
    token: env,
    reposStatus: pages[0]?.status ?? 0,
    reposOk,
    privateReturned: reposOk ? items.some((item) => isRecord(item) && item.private === true) : null,
    forkReturned: reposOk ? items.some((item) => isRecord(item) && item.fork === true) : null,
    pageCapHit: pagesTruncated(pages),
    userStatus: user.status,
    userOk: user.ok,
    acceptedPermissions: pages[0]?.headers['x-accepted-github-permissions'] ?? null,
  };
}

function print(findings: readonly Finding[]): void {
  const rows = findings.map((f) => [
    f.token,
    `${f.reposStatus}`,
    yesNo(f.privateReturned),
    yesNo(f.forkReturned),
    f.userOk ? 'ok' : `failed (${f.userStatus})`,
  ]);
  out('S4 results:');
  formatTable(['token', '/user/repos', 'private: true', 'fork: true', 'GET /user'], rows).forEach((line) => out(`  ${line}`));
  if (findings.some((f) => f.pageCapHit)) {
    out(`  Note: the page cap (${MAX_PAGES}) was hit, so "no" may be incomplete.`);
  }
  if (!findings.some((f) => f.privateReturned === true)) {
    out('  Caveat: no token returned a private repository. If the account owns none, "no" says nothing about the');
    out('  permission; S4 needs at least one private repository that you own.');
  }
}

async function execute(_ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const clients = TOKENS.map((token) => createClient(token.env, access));
  await requireSameAccount(clients, false);
  const findings = await sequential(TOKENS, (token, index) => probe(clients[index] ?? createClient(token.env, access), token.env));
  print(findings);
  return { findings };
}

await runSpike({
  id: 's4-user-repos-private-permission',
  title: 'S4: permission needed for private repos in GET /user/repos; does GET /user work? (read only)',
  env: () => TOKENS.map((token) => token.env),
  plan,
  execute,
});
