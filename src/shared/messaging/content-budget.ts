// Security review M3: a compromised github.com renderer can send any content script message, with
// any github.com URL as its page (pushState), so the per-repo checks bind nothing and only a
// budget bounds what it can do. Each tab (`sender.tab.id`) may, in any sliding minute, make 20
// writes that touch at most 3 repositories, 10 requests that spend the token (and all tabs
// together 30, since the token's rate budget is shared), 10 new tabs or dashboard moves, and 10
// diagnostic reports. Reads cost nothing. A refused message spends nothing, so a flood cannot
// lock a tab out for longer than a minute. The budget lives in the memory of the worker: a worker
// that stopped (after 30 seconds without events) starts with a fresh minute, which at most doubles
// the bound, and never needs a storage area that content scripts might reach.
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
}

export const CONTENT_BUDGET_LIMITS: ContentBudgetLimits = {
  writes: 20,
  repos: 3,
  tokenReads: 10,
  tokenReadsAllTabs: 30,
  opens: 10,
  reports: 10,
};

export const CONTENT_BUDGET_WINDOW_MS = 60_000;

export interface ContentSpend {
  readonly tabId: number;
  readonly costs: readonly ContentCost[];
  /** The repository a write touches (lower case), or null. */
  readonly repo: string | null;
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

const LIMIT_OF: Readonly<Record<ContentCost, keyof ContentBudgetLimits>> = {
  write: 'writes',
  token: 'tokenReads',
  open: 'opens',
  report: 'reports',
};

function countOf(spent: readonly Spent[], cost: ContentCost): number {
  return spent.filter((entry) => entry.costs.includes(cost)).length;
}

/** Whether `spend` would leave a write touching one repository more than the limit allows. */
function tooManyRepos(ofTab: readonly Spent[], spend: ContentSpend, limit: number): boolean {
  if (!spend.costs.includes('write') || spend.repo === null) {
    return false;
  }
  const touched = new Set(
    ofTab.flatMap((entry) =>
      entry.costs.includes('write') && entry.repo !== null ? [entry.repo] : [],
    ),
  );
  return !touched.has(spend.repo) && touched.size >= limit;
}

function fits(recent: readonly Spent[], spend: ContentSpend, limits: ContentBudgetLimits): boolean {
  const ofTab = recent.filter((entry) => entry.tabId === spend.tabId);
  const overTab = spend.costs.some((cost) => countOf(ofTab, cost) >= limits[LIMIT_OF[cost]]);
  const overAll =
    spend.costs.includes('token') && countOf(recent, 'token') >= limits.tokenReadsAllTabs;
  return !overTab && !overAll && !tooManyRepos(ofTab, spend, limits.repos);
}

export function createContentBudget(options: ContentBudgetOptions = {}): ContentBudget {
  const clock = options.clock ?? systemClock;
  const limits = options.limits ?? CONTENT_BUDGET_LIMITS;
  let spent: readonly Spent[] = [];
  return {
    admit: (spend) => {
      const now = clock.now();
      spent = spent.filter((entry) => now - entry.at < CONTENT_BUDGET_WINDOW_MS);
      if (!fits(spent, spend, limits)) {
        return false;
      }
      spent = [...spent, { ...spend, at: now }];
      return true;
    },
  };
}

/** The repository a parsed payload names (`fullName`), in lower case, or null. */
function repoOf(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('fullName' in payload)) {
    return null;
  }
  return typeof payload.fullName === 'string' ? payload.fullName.toLowerCase() : null;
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
    return budget.admit({ tabId, costs, repo: repoOf(payload) }) ? null : 'errors.inject.busy';
  };
}
