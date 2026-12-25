// The words of a bulk plan and of an undo entry (T6.08): what each step does, why a repository is
// left as it is, and what an action did (its undo label), for the preview, the status after an
// apply and the undo history.
import type { UndoAction, UndoLabel } from '@/shared/db/undo-types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import type { NoOpReason, PlanStep, StepAction } from './bulk-types';

export const NO_OP_KEYS: Readonly<Record<NoOpReason, MessageKey>> = {
  'has-tag': 'bulk.noOp.hasTag',
  'lacks-tag': 'bulk.noOp.lacksTag',
  'inherited-tag': 'bulk.noOp.inheritedTag',
  'in-folder': 'bulk.noOp.inFolder',
  'not-in-folder': 'bulk.noOp.notInFolder',
  'same-follow-up': 'bulk.noOp.sameFollowUp',
  'no-follow-up': 'bulk.noOp.noFollowUp',
  'already-saved': 'bulk.noOp.alreadySaved',
  'already-sourced': 'bulk.noOp.alreadySourced',
  'not-saved': 'bulk.noOp.notSaved',
  'not-starred': 'bulk.noOp.notStarred',
};

const LABEL_KEYS: Readonly<Record<UndoAction, MessageKey>> = {
  addTag: 'undo.label.addTag',
  removeTag: 'undo.label.removeTag',
  addFolder: 'undo.label.addFolder',
  removeFolder: 'undo.label.removeFolder',
  setFollowUp: 'undo.label.setFollowUp',
  clearFollowUp: 'undo.label.clearFollowUp',
  save: 'undo.label.save',
  unsave: 'undo.label.unsave',
  unstar: 'undo.label.unstar',
  autoTag: 'undo.label.autoTag',
  deleteTag: 'undo.label.deleteTag',
  mergeTag: 'undo.label.mergeTag',
};

/** What an action did: "Added the tag research to 3 repositories". */
export function undoLabelText(label: UndoLabel, t: Translate): string {
  return t(LABEL_KEYS[label.action], {
    count: label.count,
    name: label.name ?? '',
    target: label.target ?? '',
  });
}

export interface StepTextOptions {
  readonly t: Translate;
  readonly locale: Locale;
  readonly timeZone: string;
}

/** What a step of a plan does: "Add the tag research". */
export function stepText(action: StepAction, { t, locale, timeZone }: StepTextOptions): string {
  switch (action.kind) {
    case 'addTag':
      return t('bulk.step.addTag', { name: action.tag.name });
    case 'removeTag':
    case 'addFolder':
    case 'removeFolder':
      return t(`bulk.step.${action.kind}`, { name: action.name });
    case 'setFollowUp': {
      const format = new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      });
      return t('bulk.step.setFollowUp', { when: format.format(Date.parse(action.dueAt)) });
    }
    default:
      return t(`bulk.step.${action.kind}`);
  }
}

/** The no-ops of a step by reason, in the order they first come. */
export function noOpGroups(
  step: PlanStep,
): readonly { readonly reason: NoOpReason; readonly count: number }[] {
  const groups = Map.groupBy(step.noOps, (noOp) => noOp.reason);
  return [...groups.entries()].map(([reason, items]) => ({ reason, count: items.length }));
}
