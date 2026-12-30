// The state of the details of a repository page's panel (T7.08, PRD 3.10). The whole note and the
// link list are asked for only when the person opens them (a trusted event on a host in sight,
// checked by the caller), never on navigation alone. The head knows the library state at once
// (D56) and draws a summary (D59: at most four folders and tags and a count; D60: the note row
// with the start of the note and the first three links), but never the whole note or every link;
// opened details of a repository outside the library are `missing` (they offer "Save in
// extension"). D65: details opened after "Save in extension" open the tag field with them.
import { useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageResponse, ResponseData } from '@/shared/messaging/protocol';
import type { AnnotationDetail } from '@/shared/messaging/protocol-inject';
import type { LinkView } from '@/shared/messaging/protocol-library';
import { useInjectServices } from './inject-services';

export type PanelState =
  | { readonly phase: 'closed' }
  | {
      readonly phase: 'loading';
      /**
       * D65: whether the details open with the tag field. It is the latest open's: details closed
       * and opened again while those of a save loaded open plain (the review of D65).
       */
      readonly addTag: boolean;
    }
  | {
      readonly phase: 'open';
      readonly detail: AnnotationDetail;
      readonly links: readonly LinkView[];
      /** D65: the tag field opens with the details (after "Save in extension"). */
      readonly addTag: boolean;
    }
  | { readonly phase: 'missing' }
  | { readonly phase: 'failed'; readonly error: MessageKey };

export interface OpenOptions {
  /** D65: open the tag field with the details, after "Save in extension". */
  readonly addTag?: boolean;
}

export interface RepoPanel {
  readonly state: PanelState;
  /** Asks for the details; also after "Save in extension", to show what was saved. */
  readonly open: (options?: OpenOptions) => Promise<void>;
  readonly close: () => void;
  readonly setDetail: (detail: AnnotationDetail) => void;
  readonly setLinks: (links: readonly LinkView[]) => void;
}

/**
 * Whether the panel shows more than its head: what "Show details" opened, also when it could not
 * be read (code review L8: the toggle then closes it, and opening it again asks once more).
 */
export function isExpanded(state: PanelState): boolean {
  return state.phase !== 'closed';
}

type Answer<T extends 'annotations/get' | 'links/listByOwner'> = MessageResponse<ResponseData<T>>;

function stateOf(
  annotation: Answer<'annotations/get'>,
  links: Answer<'links/listByOwner'>,
  addTag: boolean,
): PanelState {
  if (!annotation.success) {
    return { phase: 'failed', error: annotation.error };
  }
  const detail = annotation.data.annotation;
  if (detail === null) {
    return { phase: 'missing' };
  }
  return links.success
    ? { phase: 'open', detail, links: links.data.links, addTag }
    : { phase: 'failed', error: links.error };
}

export function useRepoPanel(fullName: string): RepoPanel {
  const { send } = useInjectServices();
  const [state, setState] = useState<PanelState>({ phase: 'closed' });
  const open = async ({ addTag = false }: OpenOptions = {}): Promise<void> => {
    setState({ phase: 'loading', addTag });
    const [annotation, links] = await Promise.all([
      send('annotations/get', { fullName }),
      send('links/listByOwner', { fullName }),
    ]);
    // Code review L8: a panel closed while it loaded stays closed.
    setState((current) =>
      current.phase === 'loading' ? stateOf(annotation, links, current.addTag) : current,
    );
  };
  return {
    state,
    open,
    close: () => {
      setState({ phase: 'closed' });
    },
    setDetail: (detail) => {
      setState((current) => (current.phase === 'open' ? { ...current, detail } : current));
    },
    setLinks: (links) => {
      setState((current) => (current.phase === 'open' ? { ...current, links } : current));
    },
  };
}
