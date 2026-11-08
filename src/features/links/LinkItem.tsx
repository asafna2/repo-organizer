// One link in the links section (T3.18): an external link that opens in a new tab without an
// opener, with its kind icon, its title in its own direction and its host; then buttons to edit
// the title, move it up or down and remove it. Editing swaps the link for a labelled field:
// Enter saves, Escape cancels and stays inside the pane. Try-out 2026-11-08: in the details pane
// the buttons beside the link left one word of the title and one letter of the host, so the
// title takes up to two lines, the host its full width (it wraps when longer), and the buttons a
// labelled row of their own under the link. The same item serves the folder links. Deviation:
// Main.dc.html has one remove button beside the link; edit, up and down came with T3.18.
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { Link } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { CloseIcon, DownIcon, EditIcon, UpIcon } from '@/shared/ui/icons';
import { linkKind } from './link-kind';
import { LinkKindIcon, linkKindLabel } from './LinkKindIcon';
import { linkHost } from './link-schema';
import type { LinkError, LinkStore } from './link-store';
import type { MoveAction } from './use-link-actions';

export interface LinkItemProps {
  readonly link: Link;
  readonly index: number;
  readonly total: number;
  readonly store: LinkStore;
  /** Reports a failed change, or null after a successful one. */
  readonly onResult: (error: LinkError | null) => void;
  /** Moves the link one place (use-link-actions.ts runs the moves one after the other). */
  readonly onMove: (action: MoveAction) => void;
  readonly onRemove: () => void;
}

const ICON_BUTTON =
  'inline-flex min-h-11 w-11 flex-none cursor-pointer items-center justify-center border-s border-line text-ink disabled:cursor-default disabled:text-ink3';
const TEXT_BUTTON = 'min-h-11 cursor-pointer border-2 border-frame bg-bg px-3 font-bold text-ink';

function ItemButton(props: {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly action?: MoveAction | 'remove';
  readonly children: ReactNode;
}): ReactElement {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      data-action={props.action}
      className={ICON_BUTTON}
    >
      {props.children}
      <span className="sr-only">{props.label}</span>
    </button>
  );
}

function LinkView({ link }: { readonly link: Link }): ReactElement {
  const { t } = useT();
  const kind = linkKind(link.url);
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-[58px] min-w-0 flex-auto items-center gap-3 py-1.5 ps-3 pe-2 text-ink"
    >
      <LinkKindIcon kind={kind} />
      <span className="flex min-w-0 flex-col">
        <span
          dir="auto"
          className="line-clamp-2 text-[14.5px] leading-[1.4] font-medium [overflow-wrap:anywhere]"
        >
          {link.title}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-ink2">
          <span className="flex-none">{t(linkKindLabel(kind))}</span>
          <span aria-hidden="true" className="h-3 flex-none border-s border-line" />
          <bdi dir="ltr" className="min-w-0 [overflow-wrap:anywhere]">
            {linkHost(link.url)}
          </bdi>
        </span>
      </span>
      <span className="sr-only">{t('common.newTab')}</span>
    </a>
  );
}

function TitleEditor(props: {
  readonly link: Link;
  readonly onSave: (title: string) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useT();
  const [title, setTitle] = useState(props.link.title);
  return (
    <div className="flex min-w-0 flex-auto flex-wrap items-center gap-2 p-2">
      <input
        dir="auto"
        autoFocus
        aria-label={t('links.newTitle', { title: props.link.title })}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            props.onSave(title);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            props.onCancel();
          }
        }}
        className="min-h-11 min-w-0 flex-[1_1_160px] border-2 border-frame bg-bg px-3 text-ink"
      />
      <button
        type="button"
        onClick={() => {
          props.onSave(title);
        }}
        className={TEXT_BUTTON}
      >
        {t('links.save')}
      </button>
      <button type="button" onClick={props.onCancel} className={TEXT_BUTTON}>
        {t('links.cancel')}
      </button>
    </div>
  );
}

function MoveAndRemove(props: LinkItemProps) {
  const { t } = useT();
  const { link, index, total } = props;
  const name = { title: link.title };
  return (
    <>
      <ItemButton
        label={t('links.moveUp', name)}
        action="up"
        disabled={index === 0}
        onClick={() => {
          props.onMove('up');
        }}
      >
        <UpIcon className="size-4" />
      </ItemButton>
      <ItemButton
        label={t('links.moveDown', name)}
        action="down"
        disabled={index === total - 1}
        onClick={() => {
          props.onMove('down');
        }}
      >
        <DownIcon className="size-4" />
      </ItemButton>
      <ItemButton label={t('links.remove', name)} action="remove" onClick={props.onRemove}>
        <CloseIcon className="size-4" />
      </ItemButton>
    </>
  );
}

export function LinkItem(props: LinkItemProps): ReactElement {
  const { link, store, onResult } = props;
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLSpanElement>(null);
  const stopEditing = () => {
    setEditing(false);
    editButton.current?.querySelector('button')?.focus();
  };
  const save = (title: string) => {
    void store.updateTitle(link.id, title).then((result) => {
      onResult(result.success ? null : result.error);
      if (result.success) {
        stopEditing();
      }
    });
  };
  return (
    <li data-link-id={link.id} className="flex flex-col border-b border-line last:border-b-0">
      {editing ? (
        <TitleEditor link={link} onSave={save} onCancel={stopEditing} />
      ) : (
        <LinkView link={link} />
      )}
      <div
        role="group"
        aria-label={t('links.actions', { title: link.title })}
        className="flex justify-end border-t border-line"
      >
        <span ref={editButton} className="contents">
          <ItemButton
            label={t('links.edit', { title: link.title })}
            onClick={() => {
              setEditing(true);
            }}
          >
            <EditIcon className="size-4" />
          </ItemButton>
        </span>
        <MoveAndRemove {...props} />
      </div>
    </li>
  );
}
