// S7: Gist limits. For 0.5, 1, 2 and 5 MB: create a secret zz-spike gist, read it
// back (truncated? complete?), fetch raw_url, read it without authentication, and
// delete it. finally deletes any gist of this run that is still present.
// Large test content is generated only when executing, never in a dry run.

import type { Access, Client, IdSet, TokenEnvName } from './lib/gh.ts';
import {
  createClient, createIdSet, createRecorder, describeFailure, dig, formatTable, messageOf, out, sequential, yesNo,
} from './lib/gh.ts';
import { gistDescription as description, gistFileName as fileName, gistPath } from './lib/gists.ts';
import type { SpikeContext } from './lib/runner.ts';
import { runSpike } from './lib/runner.ts';

const TOKEN: TokenEnvName = 'SPIKE_TOKEN_FG_GISTS';
const MB = 1024 * 1024;
const SIZES: readonly { readonly label: string; readonly bytes: number }[] = [
  { label: '0.5mb', bytes: MB / 2 },
  { label: '1mb', bytes: MB },
  { label: '2mb', bytes: 2 * MB },
  { label: '5mb', bytes: 5 * MB },
];
const LINE = 'zz-spike S7 filler line: the quick brown fox jumps over the lazy dog\n';
const LONG_TIMEOUT_MS = 120_000;

type SizeFinding = Readonly<Record<string, unknown>>;

const filler = (bytes: number): string => LINE.repeat(Math.ceil(bytes / LINE.length)).slice(0, bytes);

function plan(ctx: SpikeContext): readonly string[] {
  const sizes = SIZES.map((size) => `${size.label} (${size.bytes} bytes)`).join(', ');
  return [
    `Create: for each of 4 sizes, ${sizes}, POST /gists with public: false (a secret gist),`,
    `  description "${description(ctx.runId, '<size>')}" and one file "${fileName('<size>')}", with ${TOKEN}.`,
    '  A 401/403 here means the fine-grained "Gists: Read and write" permission is not enough.',
    'Read back: GET /gists/{id}; record files[].truncated, files[].size and whether the content is complete.',
    'raw_url: fetch files[].raw_url without authentication; check that the full content came back.',
    'Read without authentication: GET /gists/{id} with no token (is a secret gist readable by URL alone?).',
    'Delete: DELETE /gists/{id} right after the checks of each size.',
    'finally: delete any zz-spike gist of this run that is still present.',
    'Mutations: 4 creates and 4 deletes.',
  ];
}

async function inspect(client: Client, anonymous: Client, gistId: string, size: { readonly label: string; readonly bytes: number }): Promise<SizeFinding> {
  const read = await client.rest('GET', gistPath(gistId), { timeoutMs: LONG_TIMEOUT_MS });
  const file = dig(read.body, 'files', fileName(size.label));
  const content = dig(file, 'content');
  const rawUrl = dig(file, 'raw_url');
  const raw = typeof rawUrl === 'string'
    ? await anonymous.rest('GET', rawUrl, { responseType: 'text', timeoutMs: LONG_TIMEOUT_MS })
    : null;
  const unauthenticated = await anonymous.rest('GET', gistPath(gistId), { timeoutMs: LONG_TIMEOUT_MS });
  return {
    readStatus: read.status,
    truncated: dig(file, 'truncated') === true,
    sizeReported: dig(file, 'size') === size.bytes,
    contentComplete: typeof content === 'string' && content.length === size.bytes,
    rawUrlStatus: raw?.status ?? null,
    rawUrlComplete: raw !== null && raw.ok && typeof raw.body === 'string' && raw.body.length === size.bytes,
    unauthenticatedStatus: unauthenticated.status,
    unauthenticatedReadable: unauthenticated.ok,
  };
}

// gistPath refuses an id that is not plain hex; such an id stays tracked and is reported as left.
async function deleteGist(client: Client, gistId: string, created: IdSet): Promise<boolean> {
  const res = await client.rest('DELETE', gistPath(gistId));
  if (res.ok) created.remove(gistId);
  return res.ok;
}

async function probeSize(client: Client, anonymous: Client, size: { readonly label: string; readonly bytes: number }, runId: string, created: IdSet): Promise<SizeFinding> {
  const files = { [fileName(size.label)]: { content: filler(size.bytes) } };
  const body = { description: description(runId, size.label), public: false, files };
  const res = await client.rest('POST', '/gists', { body, timeoutMs: LONG_TIMEOUT_MS });
  const gistId = dig(res.body, 'id');
  if (typeof gistId === 'string') created.add(gistId);
  if (!res.ok || typeof gistId !== 'string') {
    return { size: size.label, created: false, createStatus: res.status, error: describeFailure(res) };
  }
  const checks = await inspect(client, anonymous, gistId, size).catch((error: unknown) => ({ inspectError: messageOf(error) }));
  const deleted = await deleteGist(client, gistId, created).catch(() => false);
  return { size: size.label, created: true, createStatus: res.status, ...checks, deleted };
}

function print(findings: readonly SizeFinding[]): void {
  const flag = (value: unknown): string => (typeof value === 'boolean' ? yesNo(value) : '-');
  const rows = findings.map((f) => [
    String(f.size),
    f.created === true ? 'yes' : `no (${String(f.createStatus)})`,
    flag(f.truncated),
    flag(f.contentComplete),
    flag(f.rawUrlComplete),
    flag(f.unauthenticatedReadable),
    flag(f.deleted),
  ]);
  out('S7 results:');
  const headers = ['size', 'created', 'truncated', 'content complete', 'raw_url complete', 'readable without auth', 'deleted'];
  formatTable(headers, rows).forEach((line) => out(`  ${line}`));
  findings.flatMap((f) => (typeof f.error === 'string' ? [`  ${String(f.size)}: ${f.error}`] : [])).forEach((line) => out(line));
}

async function execute(ctx: SpikeContext, access: Access): Promise<Readonly<Record<string, unknown>>> {
  const client = createClient(TOKEN, access);
  const anonymous = createClient(null, access);
  const created = createIdSet();
  const rec = createRecorder();
  try {
    const findings = await sequential(SIZES, (size) => probeSize(client, anonymous, size, ctx.runId, created));
    rec.set('sizes', findings);
    print(findings);
  } catch (error) {
    rec.set('aborted', messageOf(error));
  } finally {
    await sequential(created.values(), (gistId) => deleteGist(client, gistId, created).catch(() => false));
    rec.set('cleanup', { gistsRemaining: created.values().length });
    out(`Cleanup: zz-spike gists left from this run: ${created.values().length}`);
    if (created.values().length > 0) out('  Run: node --env-file=.env spikes/cleanup.ts --preview, then --confirm.');
  }
  return rec.snapshot();
}

await runSpike({
  id: 's7-gist-limits',
  title: 'S7: Gist size limits (truncated, raw_url), fine-grained Gists permission, unauthenticated read',
  env: () => [TOKEN],
  plan,
  execute,
});
