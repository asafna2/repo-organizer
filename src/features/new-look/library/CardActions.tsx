// D64 (S01, S5): a poster card's quick actions, at its top start corner: "Open on GitHub", the
// tags (the details open on their tag field) and "More actions", a menu with the details and the
// copy of the address. They show while the pointer is over the card and while the focus is in it
// (card.css), and follow the card's button in the tab order (RepoGrid's renderActions): only the
// card in the grid's tab order takes them in it, so Tab never walks every card. Hidden, they take
// no press and no focus. Nothing here is reachable only by hover: the card's button opens the
// details, where every action is. The focus on any action, or a press, puts its card in the tab
// order first, so closing the details brings the focus back to it.
import { useId, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { Icon } from './icons';
import { useMenu } from './use-menu';

export interface CardActionsProps {
  readonly repo: RepoView;
  /** The card's button is the grid's one in the tab order. */
  readonly tabbable: boolean;
  /** Puts the card's button in the tab order. */
  readonly focusItem: () => void;
  /** Opens the details; `tags` puts the focus on their tag field. */
  readonly onOpen: (id: number, tags: boolean) => void;
  /** Says what happened in the page's status (the address was copied, or could not be). */
  readonly onSay: (text: string, failed: boolean) => void;
}

interface MoreItemsProps extends CardActionsProps {
  /** Closes the menu for a pick that moves the focus elsewhere. */
  readonly close: () => void;
  /** Closes the menu and gives the focus back to its button. */
  readonly done: () => void;
}

function MoreItems(props: MoreItemsProps): ReactElement {
  const { repo, onSay } = props;
  const { t } = useT();
  return (
    <>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        onClick={() => {
          props.close();
          props.onOpen(repo.id, false);
        }}
        className="rn-menu-item"
      >
        <Icon name="arrow" />
        <span>{t('look.card.details')}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        onClick={() => {
          props.done();
          void navigator.clipboard.writeText(repo.htmlUrl).then(
            () => {
              onSay(t('look.sheet.copied'), false);
            },
            () => {
              onSay(t('look.card.copyFailed'), true);
            },
          );
        }}
        className="rn-menu-item"
      >
        <Icon name="link" />
        <span>{t('look.sheet.copy')}</span>
      </button>
    </>
  );
}

function MoreMenu(props: CardActionsProps): ReactElement {
  const { t } = useT();
  const menuId = useId();
  const { open, setOpen, close, done, button, menu, onKeyDown } = useMenu();
  return (
    <div className="rn-qa-more">
      <button
        ref={button}
        type="button"
        tabIndex={props.tabbable ? 0 : -1}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          props.focusItem();
          setOpen((was) => !was);
        }}
      >
        <Icon name="dots" />
        <span className="sr-only">{t('look.card.more')}</span>
      </button>
      {open ? (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={t('look.card.more')}
          className="rn-menu rn-qa-menu"
          onKeyDown={onKeyDown}
        >
          <MoreItems {...props} close={close} done={done} />
        </div>
      ) : null}
    </div>
  );
}

export function CardActions(props: CardActionsProps): ReactElement {
  const { repo, tabbable, focusItem, onOpen } = props;
  const { t } = useT();
  const tabIndex = tabbable ? 0 : -1;
  return (
    <div
      role="group"
      aria-label={t('look.card.actions', { name: repo.fullName })}
      className="rn-qa"
      onFocus={focusItem}
    >
      <a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer" tabIndex={tabIndex}>
        <Icon name="external" />
        <span className="sr-only">{t('details.openGitHub')}</span>
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
      <button
        type="button"
        tabIndex={tabIndex}
        onClick={() => {
          focusItem();
          onOpen(repo.id, true);
        }}
      >
        <Icon name="tag" />
        <span className="sr-only">{t('look.card.tags')}</span>
      </button>
      <MoreMenu {...props} />
    </div>
  );
}
