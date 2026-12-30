// D66: small parts the export form, the import panel and the head's lines share: a list of
// repository names (the first few, then "and N more") and the line of a failure, with the time
// GitHub's limit ends in the page's own locale.
import type { ReactElement } from 'react';
import type { ActionFailure } from '@/features/saved/star-repo';
import { useT } from '@/shared/i18n/use-t';
import { formatClockTime } from '@/shared/time/clock-time';

const SHOWN_NAMES = 8;

/** The names, bold, comma-separated; past the first eight, "and N more". */
export function NameList(props: { readonly names: readonly string[] }): ReactElement {
  const { t } = useT();
  const shown = props.names.slice(0, SHOWN_NAMES);
  const rest = props.names.length - shown.length;
  return (
    <>
      {shown.map((name, index) => (
        <span key={name}>
          <bdi className="font-bold">{name}</bdi>
          {index < shown.length - 1 ? ', ' : null}
        </span>
      ))}
      {rest > 0 ? ` ${t('tagShare.more', { count: rest })}` : null}
    </>
  );
}

/** A failure: an optional lead sentence, then the failure's own message. */
export function FailureLine(props: {
  readonly lead: string | null;
  readonly failure: ActionFailure;
}): ReactElement {
  const { t, locale } = useT();
  const { failure } = props;
  const time =
    failure.retryAt === undefined ? {} : { time: formatClockTime(failure.retryAt, locale) };
  const message = t(failure.messageKey, { ...failure.params, ...time });
  return (
    <p role="alert" className="max-w-[72ch] font-bold text-danger">
      {props.lead === null ? message : `${props.lead} ${message}`}
    </p>
  );
}
