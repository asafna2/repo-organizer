// The state of the panel of a repository page (T7.08, PRD 3.10). The whole note and the link list
// are asked for only when the person opens the panel (a trusted event, checked by the caller),
// never on navigation alone; until then the panel shows the summary the page already has.
import { useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { AnnotationDetail } from '@/shared/messaging/protocol-inject';
import type { LinkView } from '@/shared/messaging/protocol-library';
import { useInjectServices } from './inject-services';

export type PanelState =
  | { readonly phase: 'closed' }
  | { readonly phase: 'loading' }
  | {
      readonly phase: 'open';
      readonly detail: AnnotationDetail;
      readonly links: readonly LinkView[];
    }
  | { readonly phase: 'failed'; readonly error: MessageKey };

export interface RepoPanel {
  readonly state: PanelState;
  readonly open: () => Promise<void>;
  readonly close: () => void;
  readonly setDetail: (detail: AnnotationDetail) => void;
  readonly setLinks: (links: readonly LinkView[]) => void;
}

export function useRepoPanel(fullName: string): RepoPanel {
  const { send } = useInjectServices();
  const [state, setState] = useState<PanelState>({ phase: 'closed' });
  const open = async (): Promise<void> => {
    setState({ phase: 'loading' });
    const [annotation, links] = await Promise.all([
      send('annotations/get', { fullName }),
      send('links/listByOwner', { fullName }),
    ]);
    if (!annotation.success || !links.success) {
      const error = annotation.success ? (links.success ? null : links.error) : annotation.error;
      setState({ phase: 'failed', error: error ?? 'errors.messaging.failed' });
      return;
    }
    const detail = annotation.data.annotation;
    setState(
      detail === null
        ? { phase: 'failed', error: 'errors.inject.notInLibrary' }
        : { phase: 'open', detail, links: links.data.links },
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
