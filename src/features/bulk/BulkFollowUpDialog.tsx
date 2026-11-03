// The follow-up picker of the bulk bar (T6.08, FR-08): an optional reason, the four quick picks
// of the follow-up picker (09:00 local time) or another date with an optional time, in the page's
// time zone, or clearing the follow-up. Each goes to the preview; nothing is written here.
import { useId, useState, type ReactElement } from 'react';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import { customDueAt, quickPickAt } from '@/features/follow-ups/due-calc';
import { FOLLOW_UP_REASON_MAX } from '@/features/follow-ups/follow-up-schema';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { QuickPicks } from '@/features/follow-ups/FollowUpPicker';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { usePickerPlan, type PickerProps } from './BulkTagDialog';

const FIELD = 'min-h-11 min-w-0 border-2 border-frame bg-bg px-3 text-ink';
const LABEL = 'text-[12.5px] font-bold text-ink2';

function Field(props: {
  readonly label: string;
  readonly type: 'text' | 'date' | 'time';
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const id = useId();
  return (
    <span className="flex flex-[1_1_140px] flex-col gap-1">
      <label htmlFor={id} className={LABEL}>
        {props.label}
      </label>
      <input
        id={id}
        type={props.type}
        dir={props.type === 'text' ? 'auto' : undefined}
        maxLength={props.type === 'text' ? FOLLOW_UP_REASON_MAX : undefined}
        value={props.value}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className={FIELD}
      />
    </span>
  );
}

function CustomDate(props: { readonly onDate: (date: string, time: string) => void }) {
  const { t } = useT();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onDate(date, time);
      }}
    >
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className="mb-1.5 font-bold">{t('followUps.picker.custom')}</legend>
        <Field label={t('followUps.picker.date')} type="date" value={date} onChange={setDate} />
        <Field label={t('followUps.picker.time')} type="time" value={time} onChange={setTime} />
        <button type="submit" className={PRIMARY}>
          {t('followUps.picker.set')}
        </button>
      </fieldset>
    </form>
  );
}

export function BulkFollowUpDialog(props: PickerProps & { readonly now: number }): ReactElement {
  const { t } = useT();
  const { timeZone } = useFollowUpServices();
  const [reason, setReason] = useState('');
  const { error, go } = usePickerPlan(props);
  const [dateError, setDateError] = useState<string | null>(null);
  const set = (dueAt: number): void => {
    go({ kind: 'setFollowUp', dueAt, reason });
  };
  const custom = (date: string, time: string): void => {
    const dueAt = customDueAt({ date, ...(time === '' ? {} : { time }) }, timeZone);
    setDateError(dueAt.success ? null : t(dueAt.error.messageKey));
    if (dueAt.success) {
      set(dueAt.data);
    }
  };
  const shown = dateError ?? error;
  return (
    <Dialog
      title={t('bulk.followUp.title', { count: props.targets.length })}
      onClose={props.onClose}
    >
      <Field label={t('followUps.picker.reason')} type="text" value={reason} onChange={setReason} />
      <QuickPicks
        label={t('followUps.picker.quick')}
        onPick={(pick) => {
          set(quickPickAt(pick, props.now, timeZone));
        }}
      />
      <CustomDate onDate={custom} />
      {shown === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {shown}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => go({ kind: 'clearFollowUp' })} className={SECONDARY}>
          {t('bulk.followUp.clear')}
        </button>
        <button type="button" onClick={props.onClose} className={SECONDARY}>
          {t('bulk.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
