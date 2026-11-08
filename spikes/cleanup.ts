// Standalone cleanup for the Phase 0 spikes: deletes your GitHub Lists whose name
// starts with "zz-spike-" and the secret gists S7 makes (description "zz-spike S7 ...",
// every file named "zz-spike-*").
// Dry run (default): prints the selection rules, sends nothing.
// --preview: read-only; lists what --confirm would delete. --confirm: deletes.

import type { Access, CliArgs, Client } from './lib/gh.ts';
import {
  collectPages, createClient, createIdSet, describeFailure, messageOf, out, pageItems, pagesTruncated,
  requireSameAccount, sequential, tokenFlag, UsageError,
} from './lib/gh.ts';
import type { SpikeGist } from './lib/gists.ts';
import { GIST_DESCRIPTION_PREFIX, GIST_FILE_PREFIX, gistPath, toSpikeGist } from './lib/gists.ts';
import type { ListInfo } from './lib/lists.ts';
import { deleteList, fetchLists, LIST_PREFIX } from './lib/lists.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const GISTS_PAGE = '/gists?per_page=100';
const MAX_PAGES = 30;
const listsEnv = (args: CliArgs) => tokenFlag(args, 'lists-token', 'SPIKE_TOKEN_CLASSIC_USER');
const gistsEnv = (args: CliArgs) => tokenFlag(args, 'gists-token', 'SPIKE_TOKEN_FG_GISTS');

type Part = { readonly found: readonly string[]; readonly deleted: number; readonly error: string | null };

function plan(ctx: SpikeContext): readonly string[] {
  return [
    'Read only: check that both tokens belong to one account (viewer ids are compared, never printed; a token',
    '  whose account cannot be read is reported, different accounts stop the run).',
    `Read only: list your GitHub Lists (GraphQL viewer.lists, all pages) with ${listsEnv(ctx.args)};`,
    `  select the lists whose name starts with "${LIST_PREFIX}".`,
    `Read only: list your gists (GET ${GISTS_PAGE}, all pages) with ${gistsEnv(ctx.args)}; select only the gists`,
    `  whose description starts with "${GIST_DESCRIPTION_PREFIX}", that are secret (public: false), and whose every`,
    `  file name starts with "${GIST_FILE_PREFIX}". Gist ids must be plain hex before any request uses them.`,
    'Print every selected list name and gist description.',
    'With --confirm only: deleteUserList for each selected list, DELETE /gists/{id} for each selected gist.',
    'Use --preview to run the read-only steps without deleting anything.',
  ];
}

const toGists = (items: readonly unknown[]): readonly SpikeGist[] => items.flatMap((item) => toSpikeGist(item) ?? []);

async function cleanLists(client: Client, confirm: boolean): Promise<Part> {
  try {
    const selected: readonly ListInfo[] = (await fetchLists(client)).filter((list) => list.name.startsWith(LIST_PREFIX));
    selected.forEach((list) => out(`  list: ${list.name}`));
    if (!confirm) return { found: selected.map((list) => list.name), deleted: 0, error: null };
    const tracker = createIdSet();
    const results = await sequential(selected, async (list) => (await deleteList(client, list.id, tracker)).status === 'ok');
    return { found: selected.map((list) => list.name), deleted: results.filter(Boolean).length, error: null };
  } catch (error) {
    return { found: [], deleted: 0, error: messageOf(error) };
  }
}

async function cleanGists(client: Client, confirm: boolean): Promise<Part> {
  try {
    const pages = await collectPages(client, GISTS_PAGE, {}, MAX_PAGES);
    const failedPage = pages.find((page) => !page.ok);
    if (failedPage !== undefined) return { found: [], deleted: 0, error: describeFailure(failedPage) };
    const selected = toGists(pageItems(pages));
    selected.forEach((gist) => out(`  gist: ${gist.description}`));
    const note = pagesTruncated(pages) ? `page cap (${MAX_PAGES}) hit; run again` : null;
    if (!confirm) return { found: selected.map((gist) => gist.description), deleted: 0, error: note };
    const results = await sequential(selected, async (gist) => (await client.rest('DELETE', gistPath(gist.id))).ok);
    return { found: selected.map((gist) => gist.description), deleted: results.filter(Boolean).length, error: note };
  } catch (error) {
    return { found: [], deleted: 0, error: messageOf(error) };
  }
}

function report(label: string, part: Part, confirm: boolean): void {
  const action = confirm ? `deleted ${part.deleted}` : 'nothing deleted (preview)';
  out(`${label}: found ${part.found.length}, ${action}${part.error === null ? '' : `; problem: ${part.error}`}`);
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const confirm = access.mode === 'confirm';
  const listsClient = createClient(listsEnv(ctx.args), access);
  const gistsClient = createClient(gistsEnv(ctx.args), access);
  // Not strict: cleanup must still work when a token cannot answer the viewer query.
  await requireSameAccount([listsClient, gistsClient], false);
  out(confirm ? 'Deleting the selected zz-spike items:' : 'Preview (read only) of what --confirm would delete:');
  const lists = await cleanLists(listsClient, confirm);
  const gists = await cleanGists(gistsClient, confirm);
  report('Lists', lists, confirm);
  report('Gists', gists, confirm);
  return { confirm, lists, gists };
}

function validate(args: CliArgs): void {
  if (args.flags.preview === true && args.mode === 'confirm') {
    throw new UsageError('--preview is read-only; do not combine it with --confirm.');
  }
}

await runSpike({
  id: 'cleanup',
  title: 'Cleanup: delete zz-spike-* Lists and the S7 zz-spike gists left by the spikes',
  flags: { preview: { type: 'boolean' }, 'lists-token': { type: 'string' }, 'gists-token': { type: 'string' } },
  flagHelp: [
    '--preview             Read only: list what --confirm would delete, delete nothing.',
    '--lists-token <NAME>  Token variable for Lists (default SPIKE_TOKEN_CLASSIC_USER; use what S1 found).',
    '--gists-token <NAME>  Token variable for gists (default SPIKE_TOKEN_FG_GISTS).',
  ],
  readOnlyFlag: 'preview',
  env: (args) => [listsEnv(args), gistsEnv(args)],
  validate,
  plan,
  execute,
});
