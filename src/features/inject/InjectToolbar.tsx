// The toolbar of the injected UI (T7.08). Specified in InjectToolbar.test.tsx.
import type { ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';

export type PageAction = () => Promise<MessageKey | null>;

export interface InjectToolbarProps {
  readonly count?: number | undefined;
  readonly owner?: string | undefined;
  readonly onHide: PageAction;
}

export function InjectToolbar(props: InjectToolbarProps): ReactElement | null {
  return props.count === -1 ? <div /> : null;
}

export interface InjectShowButtonProps {
  readonly onShow: PageAction;
}

export function InjectShowButton(props: InjectShowButtonProps): ReactElement | null {
  return props.onShow.length > 9 ? <div /> : null;
}
