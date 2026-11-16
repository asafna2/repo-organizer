// Security review M3: a compromised github.com renderer can send any content script message, with
// any github.com URL as its page (pushState), so the per-repo checks bind nothing and only a
// budget bounds what it can do. Each tab (`sender.tab.id`) may, in any sliding minute, make 20
// writes that touch at most 3 repositories, 10 requests that spend the token (and all tabs
// together 30, since the token's rate budget is shared), 10 new tabs or dashboard moves, and 10
// diagnostic reports. Round 3: the owner bar's automatic lookups (`lookup`, security review
// LOW-1) name at most 5 distinct owners per tab and 15 across all tabs, apart from the token's
// budget, and `annotations/state` (`state`, LOW-2) names at most 20 distinct repositories per tab;
// D59 (R5-M1): of those, at most 5 a minute get the folders and tags, and since D60 the start of
// the note and the first links (`names`, spent by the handler, which answers membership only past
// it); a repeat of a name already counted is free and is not kept. Reads cost nothing. A refused
// message spends nothing, so a flood cannot lock a tab out for longer than a minute. The budget
// lives in the memory of the worker: a worker that stopped (after 30 seconds without events)
// starts with a fresh minute, which at most doubles the bound, and never needs a storage area that
// content scripts might reach.
import type { MessageKey } from '@/shared/i18n/en';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { ContentCost, MessageDefinition } from './protocol';
import type { HandlerContext } from './router';

export interface ContentBudgetLimits {
  /** Writes per tab and minute. */
  readonly writes: number;
  /** Distinct repositories the writes of a tab touch per minute. */
  readonly repos: number;
  /** Requests with the token per tab and minute. */
  readonly tokenReads: number;
  /** Requests with the token per minute, all tabs together. */
  readonly tokenReadsAllTabs: number;
  /** New tabs or dashboard moves per tab and minute. */
  readonly opens: number;
  /** Diagnostic reports per tab and minute. */
  readonly reports: number;
  /** LOW-1: distinct owners the automatic lookups of a tab name per minute. */
  readonly lookupOwners: number;
  /** LOW-1: distinct owners the automatic lookups name per minute, all tabs together. */
  readonly lookupOwnersAllTabs: number;
  /** LOW-2: distinct repositories `annotations/state` names per tab and minute. */
  readonly stateRepos: number;
  /** R5-M1: distinct repositories whose state carries their names, per tab and minute. */
  readonly nameRepos: number;
}

export const CONTENT_BUDGET_LIMITS: ContentBudgetLimits = {
  writes: 20,
  repos: 3,
  tokenReads: 10,
  tokenReadsAllTabs: 30,
  opens: 10,
  reports: 10,
  lookupOwners: 5,
  lookupOwnersAllTabs: 15,
  stateRepos: 20,
  nameRepos: 5,
};

export const CONTENT_BUDGET_WINDOW_MS = 60_000;

export interface ContentSpend {
  readonly tabId: number;
  readonly costs: readonly ContentCost[];
  /** The repository (`fullName`) or owner (`login`) the payload names, in lower case, or null. */
  readonly key: string | null;
}

export interface ContentBudget {
  /** Whether the spend fits the tab's budget now; it is counted when it does. */
  readonly admit: (spend: ContentSpend) => boolean;
}

export interface ContentBudgetOptions {
  readonly clock?: Clock;
  readonly limits?: ContentBudgetLimits;
}

interface Spent extends ContentSpend {
  readonly at: number;
}

/** The costs counted one by one; `lookup`, `state` and `names` count distinct names only. */
const COUNT_LIMIT_OF: Readonly<Partial<Record<ContentCost, keyof ContentBudgetLimits>>> = {
  write: 'writes',
  token: 'tokenReads',
  open: 'opens',
  report: 'reports',
};

const NAMED_ONLY: readonly ContentCost[] = ['lookup', 'state', 'names'];

function countOf(spent: readonly Spent[], cost: ContentCost): number {
  return spent.filter((entry) => entry.costs.includes(cost)).length;
}

function keysOf(spent: readonly Spent[], cost: ContentCost): ReadonlySet<string> {
  return new Set(
    spent.flatMap((entry) => (entry.costs.includes(cost) && entry.key !== null ? [entry.key] : [])),
  );
}

/** Whether `spend` would name one more distinct key of `cost` than `limit` allows. */
function tooManyKeys(
  spent: readonly Spent[],
  spend: ContentSpend,
  cost: ContentCost,
  limit: number,
): boolean {
  if (!spend.costs.includes(cost) || spend.key === null) {
    return false;
  }
  const seen = keysOf(spent, cost);
  return !seen.has(spend.key) && seen.size >= limit;
}

function fits(recent: readonly Spent[], spend: ContentSpend, limits: ContentBudgetLimits): boolean {
  const ofTab = recent.filter((entry) => entry.tabId === spend.tabId);
  const overTab = spend.costs.some((cost) => {
    const limit = COUNT_LIMIT_OF[cost];
    return limit !== undefined && countOf(ofTab, cost) >= limits[limit];
  });
  const overAll =
    spend.costs.includes('token') && countOf(recent, 'token') >= limits.tokenReadsAllTabs;
  return (
    !overTab &&
    !overAll &&
    !tooManyKeys(ofTab, spend, 'write', limits.repos) &&
    !tooManyKeys(ofTab, spend, 'lookup', limits.lookupOwners) &&
    !tooManyKeys(recent, spend, 'lookup', limits.lookupOwnersAllTabs) &&
    !tooManyKeys(ofTab, spend, 'state', limits.stateRepos) &&
    !tooManyKeys(ofTab, spend, 'names', limits.nameRepos)
  );
}

/** A spend of distinct names only whose name the tab already named: free, and not kept. */
function isRepeat(recent: readonly Spent[], spend: ContentSpend): boolean {
  const ofTab = recent.filter((entry) => entry.tabId === spend.tabId);
  return (
    spend.key !== null &&
    spend.costs.length > 0 &&
    spend.costs.every(
      (cost) => NAMED_ONLY.includes(cost) && keysOf(ofTab, cost).has(spend.key ?? ''),
    )
  );
}

export function createContentBudget(options: ContentBudgetOptions = {}): ContentBudget {
  const clock = options.clock ?? systemClock;
  const limits = options.limits ?? CONTENT_BUDGET_LIMITS;
  let spent: readonly Spent[] = [];
  return {
    admit: (spend) => {
      const now = clock.now();
      spent = spent.filter((entry) => now - entry.at < CONTENT_BUDGET_WINDOW_MS);
      if (isRepeat(spent, spend)) {
        return true;
      }
      if (!fits(spent, spend, limits)) {
        return false;
      }
      spent = [...spent, { ...spend, at: now }];
      return true;
    },
  };
}

/** The repository (`fullName`) or owner (`login`) a parsed payload names, in lower case, or null. */
function keyOf(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const named =
    'fullName' in payload ? payload.fullName : 'login' in payload ? payload.login : null;
  return typeof named === 'string' ? named.toLowerCase() : null;
}

/**
 * The router's admission for the app protocol: a content script message with a cost spends its
 * tab's budget; reads and extension pages pass. Browsers always name the tab of a content script,
 * so a change without one is refused.
 */
export function contentAdmission(
  budget: ContentBudget,
): (definition: MessageDefinition, payload: unknown, call: HandlerContext) => MessageKey | null {
  return (definition, payload, { sender, senderKind }) => {
    const costs = [...(definition.cost ?? []), ...(definition.payloadCost?.(payload) ?? [])];
    if (senderKind !== 'github-content' || costs.length === 0) {
      return null;
    }
    const tabId = sender.tab?.id;
    if (tabId === undefined) {
      return 'errors.messaging.forbidden';
    }
    return budget.admit({ tabId, costs, key: keyOf(payload) }) ? null : 'errors.inject.busy';
  };
}
