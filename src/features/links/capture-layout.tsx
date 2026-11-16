// The layout of a capture in the popup and on the dashboard route `#/capture` (T7.17, T7.18).
// Try-out 2026-11-12: Chrome cuts a popup at 600px, and a long list of destinations pushed the
// save button out of reach. In the popup the frame stops at 600px (PopupApp.tsx), the middle
// scrolls, and a pinned footer below it keeps the main action in view. The `#/capture` page
// scrolls the window instead, so there the parts simply stack.
import type { ReactElement, ReactNode } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';

export type CaptureMode = 'popup' | 'page';

/**
 * A line in place of the form: why there is nothing to save yet, quietly, as a polite status
 * (code review P-L7: a read that is announced) or as an alert.
 */
export function CaptureNotice(props: {
  readonly messageKey: MessageKey;
  readonly alert?: boolean;
  readonly status?: boolean;
}): ReactElement {
  const { t } = useT();
  const role = props.alert === true ? 'alert' : props.status === true ? 'status' : undefined;
  return (
    <p
      role={role}
      className={props.alert === true ? 'text-sm font-bold text-danger' : 'text-sm text-ink2'}
    >
      {t(props.messageKey)}
    </p>
  );
}

/** The line while a capture's data is read: an alert when the read failed, else "Reading…". */
export function readNotice(read: {
  readonly failed: boolean;
  readonly loading: boolean;
}): ReactElement | null {
  if (read.failed) {
    return <CaptureNotice messageKey="errors.capture.readFailed" alert />;
  }
  return read.loading ? <CaptureNotice messageKey="capture.loading" status /> : null;
}

const BODY: Readonly<Record<CaptureMode, string>> = {
  popup:
    'flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-3.5 pb-4',
  page: 'flex flex-col gap-4',
};

const COLUMN: Readonly<Record<CaptureMode, string>> = {
  popup: 'flex min-h-0 flex-auto flex-col',
  page: 'flex flex-col gap-4',
};

const FOOTER: Readonly<Record<CaptureMode, string>> = {
  popup: 'flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3',
  page: 'flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3',
};

/** The middle of a capture: in the popup, the part that scrolls. */
export function CaptureBody(props: {
  readonly mode: CaptureMode;
  readonly children: ReactNode;
}): ReactElement {
  return <div className={BODY[props.mode]}>{props.children}</div>;
}

/** A capture with a footer: the body, then the footer, which the popup pins below it. */
export function CaptureColumn(props: {
  readonly mode: CaptureMode;
  readonly children: ReactNode;
}): ReactElement {
  return <div className={COLUMN[props.mode]}>{props.children}</div>;
}

/** The footer of a capture, with its main action. */
export function CaptureFooter(props: {
  readonly mode: CaptureMode;
  readonly children: ReactNode;
}): ReactElement {
  return <div className={FOOTER[props.mode]}>{props.children}</div>;
}
