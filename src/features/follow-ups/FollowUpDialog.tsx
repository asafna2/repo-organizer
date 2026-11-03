// T5.07 (Triage.dc.html): the follow-up picker of the triage queue's `d` key, in the shared dialog
// (focus moves in and back, Tab stays inside, Escape closes). Picking a date writes it, closes the
// dialog and hands the queue what to announce.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { describeDue } from './due-label';
import { useFollowUpServices } from './follow-up-services';
import { FollowUpPicker, PICK_BUTTON } from './FollowUpPicker';

export interface FollowUpDialogProps {
  readonly repo: RepoView;
  readonly now: number;
  readonly onClose: () => void;
  /** After a date was written, with how it reads ("Follow-up set: ..."). */
  readonly onSet: (announcement: string) => void;
}

export function FollowUpDialog({ repo, now, onClose, onSet }: FollowUpDialogProps): ReactElement {
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  return (
    <Dialog title={t('followUps.dialog.title', { name: repo.fullName })} onClose={onClose}>
      <FollowUpPicker
        repoId={repo.id}
        now={now}
        reason={repo.followUp?.reason ?? null}
        onSet={(followUp) => {
          const fireAt = Date.parse(followUp.nextFireAt ?? followUp.dueAt);
          const { text } = describeDue(fireAt, { now, timeZone, t, locale });
          onSet(t('followUps.announce.set', { when: text }));
          onClose();
        }}
      />
      <button type="button" onClick={onClose} className={`${PICK_BUTTON} self-end px-4 font-bold`}>
        {t('followUps.dialog.close')}
      </button>
    </Dialog>
  );
}
