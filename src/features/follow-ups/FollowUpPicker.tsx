// T5.07 (Main.dc.html, PRD Phase 5 step 2): when to come back to a repository. An optional reason,
// the four quick picks (tomorrow, in 3 days, in a week, in a month, each at 09:00 local time) and
// another date with an optional time (09:00 without one), all in the page's time zone. A date in
// the past is kept: the follow-up is then due at once. The date field hints today as its earliest
// day, and a year below 1000 is refused (review L6). A written date refreshes the reminders and
// is handed to `onSet`; a refused one is an alert with the reason.
import { useId, useState, type ReactElement } from 'react';
import type { FollowUp } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { customDueAt, localDateValue, QUICK_PICKS, quickPickAt, type QuickPick } from './due-calc';
import { useFollowUpActions } from './follow-up-actions';
import { FOLLOW_UP_REASON_MAX } from './follow-up-schema';
import { useFollowUpServices } from './follow-up-services';

export interface FollowUpPickerProps {
  readonly repoId: number;
  readonly now: number;
  /** The reason the field starts with: the open follow-up's, if any. */
  readonly reason?: string | null;
  /** After a date was written. */
  readonly onSet?: (followUp: FollowUp) => void;
}

export const PICK_LABELS: Readonly<Record<QuickPick, MessageKey>> = {
  tomorrow: 'followUps.pick.tomorrow',
  in3Days: 'followUps.pick.in3Days',
  inWeek: 'followUps.pick.inWeek',
  inMonth: 'followUps.pick.inMonth',
};

export const PICK_BUTTON =
  'min-h-11 cursor-pointer border-2 border-frame bg-bg px-2.5 font-medium text-ink';
const FIELD = 'min-h-11 min-w-0 border-2 border-frame bg-bg px-3 text-ink';
const LABEL = 'text-[12.5px] font-bold text-ink2';
const SET =
  'min-h-11 flex-none cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv self-end';

/** A labelled date or time field of the custom date. */
function WhenField(props: {
  readonly type: 'date' | 'time';
  readonly label: string;
  readonly value: string;
  readonly min?: string;
  readonly width: string;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const id = useId();
  return (
    <span className={`flex ${props.width} flex-col gap-1`}>
      <label htmlFor={id} className={LABEL}>
        {props.label}
      </label>
      <input
        id={id}
        type={props.type}
        min={props.min}
        value={props.value}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className={FIELD}
      />
    </span>
  );
}

function CustomDate(props: {
  /** Today, `YYYY-MM-DD`: a hint only, since an earlier date is kept (due at once). */
  readonly min: string;
  readonly onDate: (date: string, time: string) => void;
}) {
  const { t } = useT();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  return (
    <form
      // `min` is a hint for the calendar only: the browser must not block an earlier date.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        props.onDate(date, time);
      }}
      className="flex flex-col gap-2"
    >
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className="mb-1.5 font-bold">{t('followUps.picker.custom')}</legend>
        <WhenField
          {...{ type: 'date', min: props.min, value: date, onChange: setDate }}
          label={t('followUps.picker.date')}
          width="flex-[1_1_150px]"
        />
        <WhenField
          {...{ type: 'time', value: time, onChange: setTime }}
          label={t('followUps.picker.time')}
          width="flex-[1_1_120px]"
        />
        <button type="submit" className={SET}>
          {t('followUps.picker.set')}
        </button>
      </fieldset>
    </form>
  );
}

/** The quick picks (all four by default) as buttons, in a labelled group. */
export function QuickPicks(props: {
  readonly label: string;
  readonly picks?: readonly QuickPick[];
  readonly onPick: (pick: QuickPick) => void;
}): ReactElement {
  const { t } = useT();
  return (
    <div role="group" aria-label={props.label} className="grid grid-cols-2 gap-2">
      {(props.picks ?? QUICK_PICKS).map((pick) => (
        <button
          key={pick}
          type="button"
          onClick={() => {
            props.onPick(pick);
          }}
          className={PICK_BUTTON}
        >
          {t(PICK_LABELS[pick])}
        </button>
      ))}
    </div>
  );
}

function ReasonField(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const { t } = useT();
  const id = useId();
  return (
    <span className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>
        {t('followUps.picker.reason')}
      </label>
      <input
        id={id}
        type="text"
        dir="auto"
        maxLength={FOLLOW_UP_REASON_MAX}
        value={props.value}
        placeholder={t('followUps.picker.reasonPlaceholder')}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        className={FIELD}
      />
    </span>
  );
}

/** Writes a date with the reason; a refusal becomes the message of the alert. */
function usePickerWrite(props: FollowUpPickerProps, reason: string) {
  const { repoId, onSet } = props;
  const { t } = useT();
  const { timeZone } = useFollowUpServices();
  const actions = useFollowUpActions();
  const [error, setError] = useState<string | null>(null);
  const write = (dueAt: number): void => {
    void actions.set(repoId, { dueAt, reason }).then((result) => {
      setError(result.success ? null : t(result.error.messageKey, { max: FOLLOW_UP_REASON_MAX }));
      if (result.success) {
        onSet?.(result.data);
      }
    });
  };
  const custom = (date: string, time: string): void => {
    const dueAt = customDueAt({ date, ...(time === '' ? {} : { time }) }, timeZone);
    if (dueAt.success) {
      write(dueAt.data);
    } else {
      setError(t(dueAt.error.messageKey));
    }
  };
  return { error, timeZone, write, custom };
}

export function FollowUpPicker(props: FollowUpPickerProps): ReactElement {
  const { now } = props;
  const { t } = useT();
  const [reason, setReason] = useState(props.reason ?? '');
  const { error, timeZone, write, custom } = usePickerWrite(props, reason);
  return (
    <div className="flex flex-col gap-3">
      <ReasonField value={reason} onChange={setReason} />
      <QuickPicks
        label={t('followUps.picker.quick')}
        onPick={(pick) => {
          write(quickPickAt(pick, now, timeZone));
        }}
      />
      <CustomDate min={localDateValue(now, timeZone)} onDate={custom} />
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
