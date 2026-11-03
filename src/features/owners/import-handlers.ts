// The background's answers to the owner import messages (T7.23, FR-19, PRD 3.2, 3.10). The
// content script may ask only on the page of that owner (never the viewer's own profile), and an
// extension page may ask too. `owner/import` checks every chosen repository against the owner's
// listing from the API (collectOwnerRepos), so the page never names what gets written, then plans
// it (import-plan.ts) and either answers the preview with nothing written, or confirms the batch
// and kicks its stars (import-scheduler.ts). `owner/importStatus` and `owner/undoImport` act only
// on a batch of the owner named, so one owner's page never reaches another owner's imports.
import { storedCanWriteStars, storedProfileLogin } from '@/features/corpus/sync-account';
import { storedTokenClient } from '@/features/corpus/sync-clients';
import { GitHubHttpError } from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { collectOwnerRepos } from '@/features/github-api/owner-repos-api';
import { isSenderOwnerPage } from '@/features/inject/sender-page';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { ImportBatch } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions, PayloadOf } from '@/shared/messaging/protocol';
import type { ImportPreviewView, ImportStatusView } from '@/shared/messaging/protocol-owners';
import type { HandlerContext, MessageHandlers } from '@/shared/messaging/router';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { planImport, previewOf, type ImportPlan } from './import-plan';
import { createImportScheduler, type ImportScheduler } from './import-scheduler';
import { importStatusOf } from './import-status';
import { startUndo, undoingBatches } from './undo-import';

export interface ImportHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The scheduler the background registers; one of its own by default. */
  readonly imports?: ImportScheduler;
  /** The REST client of the stored token (the listing check), or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars?: () => Promise<boolean>;
}

interface Context {
  readonly db: RepoOrganizerDb;
  readonly imports: ImportScheduler;
  readonly rest: () => Promise<GitHubClient | null>;
  readonly viewerLogin: () => Promise<string | null>;
  readonly canWriteStars: () => Promise<boolean>;
}

type ImportRequest = PayloadOf<MessageDefinitions, 'owner/import'>;

const NOT_OWNER_PAGE: MessageKey = 'errors.ownerImport.notOwnerPage';
const BATCH_NOT_FOUND: MessageKey = 'errors.ownerImport.batchNotFound';

/** A content script must be on the page of `login`; an extension page may ask for any owner. */
async function allowed(ctx: Context, call: HandlerContext, login: string): Promise<boolean> {
  return (
    call.senderKind === 'extension-page' ||
    isSenderOwnerPage(call.sender, login, await ctx.viewerLogin())
  );
}

/** The chosen repositories already in the library: active and starred or owned, or saved. */
async function inLibraryOf(db: RepoOrganizerDb, ids: readonly number[]): Promise<Set<number>> {
  const [rows, saved] = await Promise.all([
    db.repos.bulkGet([...ids]),
    db.savedRepos.bulkGet([...ids]),
  ]);
  return new Set(
    ids.filter((_, index) => {
      const row = rows[index];
      const save = saved[index];
      const sourced = row?.status === 'active' && (row.sources.starred || row.sources.owned);
      return sourced || (save !== undefined && isLive(save));
    }),
  );
}

interface Planned {
  readonly plan: ImportPlan;
  readonly preview: ImportPreviewView;
  readonly listed: Awaited<ReturnType<typeof collectOwnerRepos>>;
}

async function planFor(ctx: Context, request: ImportRequest): Promise<Result<Planned, MessageKey>> {
  const client = await ctx.rest();
  if (client === null) {
    return err('errors.sync.noToken');
  }
  const ids = request.items.map((item) => item.id);
  const listed = await collectOwnerRepos(client, request.login, new Set(ids));
  if (!listed.success) {
    const missing = listed.error instanceof GitHubHttpError && listed.error.status === 404;
    return err(missing ? 'errors.ownerImport.notFound' : listed.error.messageKey);
  }
  const canWriteStars = await ctx.canWriteStars();
  const plan = planImport({
    ownerLogin: listed.data.owner.login,
    choices: request.items,
    listed: listed.data.repos,
    inLibrary: await inLibraryOf(ctx.db, ids),
    folders: await ctx.db.folders.filter(isLive).toArray(),
    canWriteStars,
  });
  if (!plan.success) {
    return err(plan.error.messageKey);
  }
  const preview = previewOf(plan.data);
  const stars = preview.counts.star;
  const last = stars === 0 ? null : await ctx.imports.throttle.estimateDoneAt(stars);
  const estimatedDoneAt = last === null ? null : new Date(last).toISOString();
  return ok({ plan: plan.data, preview: { ...preview, canWriteStars, estimatedDoneAt }, listed });
}

async function statusOf(ctx: Context, batch: ImportBatch): Promise<ImportStatusView> {
  const undoing = (await undoingBatches(ctx.imports.undoDeps.storage)).includes(batch.id);
  return importStatusOf(
    {
      throttle: ctx.imports.throttle,
      clock: ctx.imports.undoDeps.clock,
      deviceId: await ctx.imports.store.deviceId(),
      undoing,
    },
    batch,
  );
}

/** A batch of the owner `login`, or null. */
async function batchOf(
  ctx: Context,
  login: string,
  batchId: string | undefined,
): Promise<ImportBatch | null> {
  const batch =
    batchId === undefined
      ? await ctx.imports.store.latestOf(login)
      : await ctx.imports.store.get(batchId);
  return batch?.ownerLogin.toLowerCase() === login.toLowerCase() ? batch : null;
}

async function importOwner(ctx: Context, request: ImportRequest) {
  const planned = await planFor(ctx, request);
  if (!planned.success) {
    return planned;
  }
  const { plan, preview, listed } = planned.data;
  if (request.mode === 'preview') {
    return ok({ preview, status: null });
  }
  const created = await ctx.imports.store.create(plan);
  if (!created.success) {
    return err(created.error.messageKey);
  }
  const status = await statusOf(ctx, created.data);
  ctx.imports.kick(listed.success ? listed.data.repos : new Map());
  return ok({ preview, status });
}

async function undoOwnerImport(ctx: Context, login: string, batchId: string) {
  if ((await batchOf(ctx, login, batchId)) === null) {
    return err(BATCH_NOT_FOUND);
  }
  const started = await startUndo(ctx.imports.undoDeps, batchId);
  if (!started.success) {
    return started;
  }
  const status = await statusOf(ctx, started.data);
  ctx.imports.kick();
  return ok({ status });
}

function contextOf(deps: ImportHandlerDeps): Context {
  return {
    db: deps.db ?? getDb(),
    imports: deps.imports ?? createImportScheduler(),
    rest: deps.rest ?? storedTokenClient,
    viewerLogin: deps.viewerLogin ?? storedProfileLogin,
    canWriteStars: deps.canWriteStars ?? storedCanWriteStars,
  };
}

export function createImportHandlers(
  deps: ImportHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const ctx = contextOf(deps);
  const notOwnerPage = err(NOT_OWNER_PAGE);
  return {
    'owner/import': async (request, call) =>
      (await allowed(ctx, call, request.login)) ? importOwner(ctx, request) : notOwnerPage,
    'owner/importStatus': async ({ login, batchId }, call) => {
      if (!(await allowed(ctx, call, login))) {
        return notOwnerPage;
      }
      const batch = await batchOf(ctx, login, batchId);
      return ok({ status: batch === null ? null : await statusOf(ctx, batch) });
    },
    'owner/undoImport': async ({ login, batchId }, call) =>
      (await allowed(ctx, call, login)) ? undoOwnerImport(ctx, login, batchId) : notOwnerPage,
  };
}
