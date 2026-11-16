// D60: a link of the page's repository as the note row and the note card show and open it. Its
// label is its title, or its host when it has none. It opens from the background (links/open
// opens the stored URL in a new tab; the page never holds it), on a trusted click on a host in
// sight only (security review R5-L1, like every action of the closed panel); a refusal or a
// failure goes to `onError`, which the row points at the panel's status line and the card at its
// own (code review M1). The links of the details keep their own gate (RepoPageLinks.tsx).
import type { SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useInjectServices, useSeen } from './inject-services';

/** What a link shows: its title, or its host when it has none. */
export function linkLabel(link: { readonly title: string; readonly host: string }): string {
  return link.title === '' ? link.host : link.title;
}

/** Opens a link of the page's repository from the background, behind the visibility gate. */
export type OpenLink = (event: SyntheticEvent, link: { readonly id: string }) => Promise<void>;

/** The opener of the closed panel's links: a trusted click on a host in sight (R5-L1). */
export function useSeenLinkOpen(
  fullName: string,
  onError: (error: MessageKey | null) => void,
): OpenLink {
  const { send } = useInjectServices();
  const seen = useSeen('repo-page', onError);
  return async (event, link) => {
    if (seen(event)) {
      const answer = await send('links/open', { fullName, id: link.id });
      onError(answer.success ? null : answer.error);
    }
  };
}
