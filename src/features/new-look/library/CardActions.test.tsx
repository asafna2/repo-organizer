import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { plain, renderIn } from '../../../../tests/support/ui';
import { toRepoView } from '@/features/search/repo-view';
import { he } from '@/shared/i18n/he';
import { CardActions, type CardActionsProps } from './CardActions';

// D64 (S01, S5): a poster card's quick actions: "Open on GitHub", the tags and "More actions"
// (the details, the copy of the address). Only the card in the grid's tab order takes them in
// it; each press first puts its card in the tab order, so closing the details returns there.
const REPO = toRepoView(
  sampleRepo({
    id: 7,
    fullName: 'octo-org/atlas',
    ownerLogin: 'octo-org',
    htmlUrl: 'https://github.com/octo-org/atlas',
  }),
);

function renderActions(overrides: Partial<CardActionsProps> = {}) {
  const props: CardActionsProps = {
    repo: REPO,
    tabbable: true,
    focusItem: vi.fn(),
    onOpen: vi.fn(),
    onSay: vi.fn(),
    ...overrides,
  };
  renderIn('he', <CardActions {...props} />);
  return props;
}

function withClipboard(writeText: () => Promise<void>): void {
  // jsdom has no clipboard: the page's navigator, with one.
  const proxy = new Proxy(navigator, {
    get: (target, key): unknown =>
      key === 'clipboard' ? { writeText } : (Reflect.get(target, key, target) as unknown),
  });
  vi.stubGlobal('navigator', proxy);
}

function group(): HTMLElement {
  const named = plain(he['look.card.actions'].replace('{name}', 'octo-org/atlas'));
  return screen.getByRole('group', { name: (name) => plain(name) === named });
}

describe('CardActions', () => {
  it('names its group by the repository and offers three actions', () => {
    renderActions();

    const actions = within(group());
    const open = actions.getByRole('link', { name: new RegExp(he['details.openGitHub'], 'u') });
    expect(open.getAttribute('href')).toBe('https://github.com/octo-org/atlas');
    expect(open.getAttribute('target')).toBe('_blank');
    expect(actions.getByRole('button', { name: he['look.card.tags'] })).toBeTruthy();
    const more = actions.getByRole('button', { name: he['look.card.more'] });
    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    expect(more.getAttribute('aria-expanded')).toBe('false');
  });

  it('takes the tab order only on the card that has it', () => {
    renderActions({ tabbable: false });

    const actions = within(group());
    const controls = [actions.getByRole('link'), ...actions.getAllByRole('button')];
    expect(controls).toHaveLength(3);
    for (const control of controls) {
      expect(control.getAttribute('tabindex')).toBe('-1');
    }
  });

  it('puts its card in the tab order as the focus comes to any action, the link too', () => {
    const props = renderActions({ tabbable: false });

    within(group()).getByRole('link').focus();

    expect(props.focusItem).toHaveBeenCalled();
  });

  it('opens the details on their tag field, the card first in the tab order', () => {
    const props = renderActions({ tabbable: false });

    fireEvent.click(screen.getByRole('button', { name: he['look.card.tags'] }));

    expect(props.focusItem).toHaveBeenCalledOnce();
    expect(props.onOpen).toHaveBeenCalledWith(7, true);
  });

  it('opens the details from its menu, which closes', () => {
    const props = renderActions();

    const more = screen.getByRole('button', { name: he['look.card.more'] });
    fireEvent.click(more);
    // The press, and the focus on the menu's first item, put the card in the tab order.
    expect(props.focusItem).toHaveBeenCalled();
    const menu = screen.getByRole('menu', { name: he['look.card.more'] });
    expect(more.getAttribute('aria-controls')).toBe(menu.id);
    fireEvent.click(within(menu).getByRole('menuitem', { name: he['look.card.details'] }));

    expect(props.onOpen).toHaveBeenCalledWith(7, false);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('copies the address, says so, and gives the focus back to its button', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    withClipboard(writeText);
    const props = renderActions();

    const more = screen.getByRole('button', { name: he['look.card.more'] });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: he['look.sheet.copy'] }));

    expect(writeText).toHaveBeenCalledWith('https://github.com/octo-org/atlas');
    await waitFor(() => {
      expect(props.onSay).toHaveBeenCalledWith(he['look.sheet.copied'], false);
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it('says when the address could not be copied', async () => {
    withClipboard(() => Promise.reject(new Error('Denied.')));
    const props = renderActions();

    fireEvent.click(screen.getByRole('button', { name: he['look.card.more'] }));
    fireEvent.click(screen.getByRole('menuitem', { name: he['look.sheet.copy'] }));

    await waitFor(() => {
      expect(props.onSay).toHaveBeenCalledWith(he['look.card.copyFailed'], true);
    });
  });

  it('moves between its items with the arrows and closes on Escape', () => {
    renderActions();

    const more = screen.getByRole('button', { name: he['look.card.more'] });
    fireEvent.click(more);
    const menu = screen.getByRole('menu', { name: he['look.card.more'] });
    const [details, copy] = within(menu).getAllByRole('menuitem');
    expect(document.activeElement).toBe(details);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(copy);
    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(more);
  });
});
