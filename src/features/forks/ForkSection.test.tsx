// Round 3, the user's item 17: on the dashboard, an own fork's card and row carry how it stands
// against its upstream, and its details name the upstream, the status, when it was checked, and
// "Check now" (forks/refresh for that fork). A repository that is not an own fork shows nothing.
// D63: the section is "Original", and "Open the original" opens the original's details.
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { playBackground } from '../../../tests/support/background';
import { plain, renderIn } from '../../../tests/support/ui';
import { buildRepoViews, toRepoView, indexUserData } from '@/features/search/repo-view';
import type { ForkStatus } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { ForkSection } from './ForkSection';
import { ForkStatusChip } from './ForkStatusChip';

const NOW = Date.parse('2026-11-08T12:00:00.000Z');

const STATUS: ForkStatus = {
  repoId: 7,
  fullName: 'example-user/tool',
  parentFullName: 'example-org/tool',
  parentKey: 'example-org/tool',
  state: 'diverged',
  aheadBy: 2,
  behindBy: 5,
  checkedAt: '2026-11-08T09:00:00.000Z',
};

function forkRepo() {
  return sampleRepo({
    id: 7,
    fullName: 'example-user/tool',
    isFork: true,
    sources: { starred: false, owned: true },
  });
}

function forkView(status: ForkStatus | null = STATUS) {
  return toRepoView(forkRepo(), indexUserData({ forkStatus: status === null ? [] : [status] }));
}

beforeEach(() => {
  fakeBrowser.reset();
});

describe('ForkStatusChip', () => {
  it('says how an own fork stands', () => {
    renderIn('he', <ForkStatusChip repo={forkView()} />);

    expect(plain(document.body.textContent)).toBe('התפצל: 2 לפני, 5 מאחור');
  });

  it('shows nothing without a compared status', () => {
    renderIn('en', <ForkStatusChip repo={forkView({ ...STATUS, state: null })} />);

    expect(document.body.textContent).toBe('');
  });
});

describe('ForkSection', () => {
  it('names the upstream, the status and when it was checked, and checks now', async () => {
    const seen = playBackground((message) =>
      message.type === 'forks/refresh'
        ? { checked: 1, failed: 0, stopped: false }
        : 'errors.messaging.unsupported',
    );
    renderIn('en', <ForkSection repo={forkView()} now={NOW} />);

    const section = screen.getByRole('region', { name: en['fork.title'] });
    const text = plain(section.textContent);
    expect(text).toContain('Fork of example-org/tool');
    expect(text).toContain('Diverged: 2 ahead, 5 behind');
    expect(text).toContain('Checked 3 hours ago');

    fireEvent.click(screen.getByRole('button', { name: 'Check now' }));

    await screen.findByRole('button', { name: 'Check now' });
    expect(seen).toHaveBeenCalledWith({ type: 'forks/refresh', payload: { repoId: 7 } });
  });

  it('says a fork was not checked yet, and shows nothing for a repository that is no own fork', () => {
    playBackground(() => 'errors.messaging.unsupported');
    const { unmount } = renderIn('en', <ForkSection repo={forkView(null)} now={NOW} />);
    expect(plain(screen.getByRole('region', { name: en['fork.title'] }).textContent)).toContain(
      'Not checked yet',
    );
    unmount();

    renderIn('en', <ForkSection repo={toRepoView(sampleRepo({ id: 8 }))} now={NOW} />);
    expect(screen.queryByRole('region', { name: en['fork.title'] })).toBeNull();
  });

  // D63: the section names the original; with the original among the views, its details are a
  // click away, after "Check now".
  it.each([
    ['en', en],
    ['he', he],
  ] as const)('opens the original from the section (%s)', (locale, catalog) => {
    playBackground(() => 'errors.messaging.unsupported');
    const upstream = sampleRepo({ id: 3, nodeId: 'R_3', fullName: 'example-org/tool' });
    const [, fork] = buildRepoViews(
      [upstream, forkRepo()],
      indexUserData({ forkStatus: [STATUS] }),
    );
    const onOpenRepo = vi.fn();
    renderIn(locale, <ForkSection repo={fork ?? forkView()} now={NOW} onOpenRepo={onOpenRepo} />);

    const section = screen.getByRole('region', { name: catalog['fork.title'] });
    const buttons = [...section.querySelectorAll('button')].map((button) => button.textContent);
    expect(buttons).toEqual([catalog['fork.checkNow'], catalog['fork.openOriginal']]);
    expect(screen.getByText('example-org/tool').tagName).toBe('BDI');
    fireEvent.click(screen.getByRole('button', { name: catalog['fork.openOriginal'] }));
    expect(onOpenRepo).toHaveBeenCalledWith(3);
  });

  it('offers no opening without the original among the views', () => {
    playBackground(() => 'errors.messaging.unsupported');
    renderIn('en', <ForkSection repo={forkView()} now={NOW} onOpenRepo={vi.fn()} />);

    expect(screen.queryByRole('button', { name: en['fork.openOriginal'] })).toBeNull();
  });

  it('calls the section Original in English and המקור in Hebrew (D63)', () => {
    expect(en['fork.title']).toBe('Original');
    expect(he['fork.title']).toBe('המקור');
    expect(en['fork.openOriginal']).toBe('Open the original');
    expect(he['fork.openOriginal']).toBe('פתיחת המקור');
  });

  // Code review L4 (round 3): "Check now" said nothing when GitHub could not be asked about a fork,
  // or when the run stopped early; it says so now, in English and in Hebrew.
  it.each([
    ['en', { checked: 0, failed: 1, stopped: false }, 'One fork could not be checked'],
    ['he', { checked: 0, failed: 2, stopped: false }, 'שני forks לא נבדקו'],
    ['en', { checked: 3, failed: 0, stopped: true }, 'The check stopped early'],
    ['he', { checked: 3, failed: 0, stopped: true }, 'הבדיקה נעצרה מוקדם'],
  ] as const)('says in %s what a check could not do (%j)', async (locale, answer, said) => {
    playBackground((message) =>
      message.type === 'forks/refresh' ? answer : 'errors.messaging.unsupported',
    );
    renderIn(locale, <ForkSection repo={forkView()} now={NOW} />);

    fireEvent.click(
      screen.getByRole('button', { name: locale === 'en' ? 'Check now' : 'בדיקה עכשיו' }),
    );

    expect(plain((await screen.findByRole('status')).textContent)).toContain(said);
  });
});
