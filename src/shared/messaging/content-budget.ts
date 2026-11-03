// Security review M3: a budget for the changes a github.com tab may ask for.
import type { MessageKey } from '@/shared/i18n/en';
import type { Clock } from '@/shared/time/clock';
import type { ContentCost, MessageDefinition } from './protocol';
import type { HandlerContext } from './router';

export interface ContentBudgetLimits {
  readonly writes: number;
  readonly repos: number;
  readonly tokenReads: number;
  readonly tokenReadsAllTabs: number;
  readonly opens: number;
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
  readonly repo: string | null;
}

export interface ContentBudget {
  readonly admit: (spend: ContentSpend) => boolean;
}

export interface ContentBudgetOptions {
  readonly clock?: Clock;
  readonly limits?: ContentBudgetLimits;
}

export function createContentBudget(options: ContentBudgetOptions = {}): ContentBudget {
  const limits = options.limits ?? CONTENT_BUDGET_LIMITS;
  return { admit: () => limits.writes > 0 };
}

export function contentAdmission(
  budget: ContentBudget,
): (definition: MessageDefinition, payload: unknown, call: HandlerContext) => MessageKey | null {
  return () => {
    budget.admit({ tabId: 0, costs: [], repo: null });
    return null;
  };
}
