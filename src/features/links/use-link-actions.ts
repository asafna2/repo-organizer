// The moves and removals of the links section, from the keyboard (T3.18). Review L7: they run one
// after the other, and a move takes the link's place from the list as it is when the move runs,
// so two quick presses move the link twice. Review M3: the focus stays with the user. After a
// move it returns to the same button of the moved link (React moves the item in the DOM, which
// blurs it), or to the other direction's button once the link reached an end; after a removal it
// goes to the next link, else the previous one, else the section heading. It moves once the list
// on screen shows the change.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Link } from '@/shared/db/types';
import type { LinkError, LinkStore } from './link-store';

export type MoveAction = 'up' | 'down';

type FocusTarget =
  | {
      readonly kind: 'move';
      readonly id: string;
      readonly action: MoveAction;
      readonly order: readonly string[];
    }
  | { readonly kind: 'remove'; readonly id: string; readonly index: number };

interface Elements {
  readonly list: RefObject<HTMLElement | null>;
  readonly heading: RefObject<HTMLElement | null>;
}

function shows(target: FocusTarget, links: readonly Link[]): boolean {
  if (target.kind === 'remove') {
    return !links.some((link) => link.id === target.id);
  }
  return links.map((link) => link.id).join('\n') === target.order.join('\n');
}

function items(elements: Elements): readonly HTMLElement[] {
  return Array.from(elements.list.current?.querySelectorAll<HTMLElement>('[data-link-id]') ?? []);
}

function moveFocus(elements: Elements, target: FocusTarget): void {
  const all = items(elements);
  if (target.kind === 'remove') {
    const next = all[target.index] ?? all[target.index - 1];
    (next?.querySelector<HTMLElement>('a') ?? elements.heading.current)?.focus();
    return;
  }
  const item = all.find((each) => each.dataset.linkId === target.id);
  const button = (action: MoveAction) =>
    item?.querySelector<HTMLButtonElement>(`[data-action="${action}"]`) ?? null;
  const same = button(target.action);
  const other = button(target.action === 'up' ? 'down' : 'up');
  (same !== null && !same.disabled ? same : other)?.focus();
}

/** Moves the focus to a target once the list on screen shows the change it waits for. */
function useFocusWhenShown(links: readonly Link[], elements: Elements) {
  const shown = useRef<readonly Link[]>([]);
  const target = useRef<FocusTarget | null>(null);
  useLayoutEffect(() => {
    shown.current = links;
    const waiting = target.current;
    if (waiting !== null && shows(waiting, links)) {
      target.current = null;
      moveFocus(elements, waiting);
    }
  }, [links, elements]);
  return (next: FocusTarget): void => {
    target.current = shows(next, shown.current) ? null : next;
    if (target.current === null) {
      moveFocus(elements, next);
    }
  };
}

const NO_LINKS: readonly Link[] = [];

export function useLinkActions(
  store: LinkStore,
  links: readonly Link[] | null,
  report: (error: LinkError | null) => void,
  elements: Elements,
) {
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef<readonly Link[]>(NO_LINKS);
  const focusWhenShown = useFocusWhenShown(links ?? NO_LINKS, elements);
  useLayoutEffect(() => {
    latest.current = links ?? NO_LINKS;
  }, [links]);

  const enqueue = (work: () => Promise<void>): void => {
    const next = queue.current.then(work);
    queue.current = next.catch(() => undefined);
  };

  const move = (id: string, action: MoveAction): void => {
    enqueue(async () => {
      const from = latest.current.findIndex((link) => link.id === id);
      const to = from + (action === 'up' ? -1 : 1);
      if (from < 0 || to < 0 || to >= latest.current.length) {
        return;
      }
      const result = await store.move(id, to);
      report(result.success ? null : result.error);
      if (result.success) {
        latest.current = result.data;
        focusWhenShown({ kind: 'move', id, action, order: result.data.map((link) => link.id) });
      }
    });
  };

  const remove = (id: string): void => {
    enqueue(async () => {
      const index = latest.current.findIndex((link) => link.id === id);
      const result = await store.remove(id);
      report(result.success ? null : result.error);
      if (result.success) {
        latest.current = latest.current.filter((link) => link.id !== id);
        focusWhenShown({ kind: 'remove', id, index });
      }
    });
  };

  return { move, remove };
}
