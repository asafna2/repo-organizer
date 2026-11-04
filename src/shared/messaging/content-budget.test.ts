// Security review M3: a compromised github.com renderer can send any content script message, with
// any github.com URL as its page. The background gives each tab a budget per minute: 20 writes
// touching at most 3 repositories, 10 requests that spend the token (30 across all tabs), 10 new
// tabs or dashboard moves, and 10 diagnostic reports. A refused message spends nothing.
import { describe, expect, it } from 'vitest';
import { manualClock } from '@/shared/time/clock';
import { githubSender } from '../../../tests/support/inject';
import {
  CONTENT_BUDGET_WINDOW_MS,
  contentAdmission,
  createContentBudget,
  type ContentSpend,
} from './content-budget';
import { messageDefinitions } from './protocol';

const NOW = Date.parse('2026-11-03T10:00:00Z');

function budgetAt() {
  const clock = manualClock(NOW);
  return { clock, budget: createContentBudget({ clock }) };
}

function spend(tabId: number, costs: ContentSpend['costs'], repo: string | null = null) {
  return { tabId, costs, repo };
}

function admitted(admit: () => boolean, times: number): number {
  return Array.from({ length: times }, admit).filter(Boolean).length;
}

describe('createContentBudget', () => {
  it('admits 20 writes a minute per tab, and more once the minute has passed', () => {
    const { clock, budget } = budgetAt();
    const write = () => budget.admit(spend(1, ['write']));

    expect(admitted(write, 25)).toBe(20);
    clock.advance(CONTENT_BUDGET_WINDOW_MS);
    expect(write()).toBe(true);
  });

  it('keeps the budgets of tabs apart', () => {
    const { budget } = budgetAt();

    expect(admitted(() => budget.admit(spend(1, ['write'])), 20)).toBe(20);
    expect(budget.admit(spend(1, ['write']))).toBe(false);
    expect(budget.admit(spend(2, ['write']))).toBe(true);
  });

  it('lets the writes of a tab touch at most 3 repositories a minute', () => {
    const { clock, budget } = budgetAt();

    expect(budget.admit(spend(1, ['write'], 'o/a'))).toBe(true);
    expect(budget.admit(spend(1, ['write'], 'o/b'))).toBe(true);
    expect(budget.admit(spend(1, ['write'], 'o/c'))).toBe(true);
    expect(budget.admit(spend(1, ['write'], 'o/d'))).toBe(false);
    expect(budget.admit(spend(1, ['write'], 'o/a'))).toBe(true);
    expect(budget.admit(spend(1, ['write']))).toBe(true);
    expect(budget.admit(spend(2, ['write'], 'o/d'))).toBe(true);
    clock.advance(CONTENT_BUDGET_WINDOW_MS);
    expect(budget.admit(spend(1, ['write'], 'o/d'))).toBe(true);
  });

  it('admits 10 token requests a minute per tab and 30 across all tabs', () => {
    const { budget } = budgetAt();
    const token = (tabId: number) => () => budget.admit(spend(tabId, ['token']));

    expect(admitted(token(1), 12)).toBe(10);
    expect(admitted(token(2), 10)).toBe(10);
    expect(admitted(token(3), 10)).toBe(10);
    expect(token(4)()).toBe(false);
  });

  it('counts a message with two costs against both', () => {
    const { budget } = budgetAt();

    expect(admitted(() => budget.admit(spend(1, ['token'])), 9)).toBe(9);
    expect(budget.admit(spend(1, ['write', 'token'], 'o/a'))).toBe(true);
    expect(budget.admit(spend(1, ['write', 'token'], 'o/a'))).toBe(false);
    expect(budget.admit(spend(1, ['write'], 'o/a'))).toBe(true);
  });

  it('admits 10 opens and 10 reports a minute per tab, apart from the writes', () => {
    const { budget } = budgetAt();

    expect(admitted(() => budget.admit(spend(1, ['open'])), 12)).toBe(10);
    expect(admitted(() => budget.admit(spend(1, ['report'])), 12)).toBe(10);
    expect(budget.admit(spend(1, ['write']))).toBe(true);
  });
});

describe('contentAdmission', () => {
  const update = messageDefinitions['annotations/update'];
  const search = messageDefinitions['tags/search'];
  const tab = (id: number) => ({ ...githubSender('/example-org/toolkit'), tab: { id } });

  it('spends the budget of the sender tab, by the repository of the payload', () => {
    const admit = contentAdmission(budgetAt().budget);
    const call = (fullName: string) =>
      admit(update, { fullName, note: 'x' }, { sender: tab(4), senderKind: 'github-content' });

    expect([call('o/a'), call('O/A'), call('o/b'), call('o/c')]).toEqual([null, null, null, null]);
    expect(call('o/d')).toBe('errors.inject.busy');
  });

  it('lets reads and extension pages through without spending anything', () => {
    const budget = createContentBudget({ clock: manualClock(NOW), limits: noBudget() });
    const admit = contentAdmission(budget);

    expect(admit(search, { query: '' }, { sender: tab(4), senderKind: 'github-content' })).toBe(
      null,
    );
    expect(
      admit(
        update,
        { fullName: 'o/a', note: 'x' },
        { sender: tab(4), senderKind: 'extension-page' },
      ),
    ).toBe(null);
  });

  // Security review L-4: the owner import route lists the owner with the token as it opens, so a
  // page that opens it spends a token request as well as an open; other routes spend an open.
  it('charges a token request as well as an open for the owner import route', () => {
    const open = messageDefinitions['dashboard/open'];
    const limits = { ...noBudget(), opens: 10, tokenReads: 1, tokenReadsAllTabs: 30 };
    const admit = contentAdmission(createContentBudget({ clock: manualClock(NOW), limits }));
    const from = { sender: tab(4), senderKind: 'github-content' } as const;

    expect(admit(open, { route: '#/owner-import/example-org' }, from)).toBe(null);
    expect(admit(open, { route: '#/owner-import/example-team' }, from)).toBe('errors.inject.busy');
    expect(admit(open, { route: '#/due' }, from)).toBe(null);
  });

  it('refuses a change from a content script that names no tab', () => {
    const admit = contentAdmission(budgetAt().budget);

    expect(
      admit(
        update,
        { fullName: 'o/a', note: 'x' },
        { sender: githubSender('/o/a'), senderKind: 'github-content' },
      ),
    ).toBe('errors.messaging.forbidden');
  });
});

function noBudget() {
  return { writes: 0, repos: 0, tokenReads: 0, tokenReadsAllTabs: 0, opens: 0, reports: 0 };
}
