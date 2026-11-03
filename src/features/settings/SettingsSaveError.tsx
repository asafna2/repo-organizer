// Review M7: a setting that could not be saved (storage.local refused) is said on the page, next
// to the header controls, instead of silently flipping back. The dashboard and the options page
// both show it below their header.
import type { ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';

export function SettingsSaveError({
  error,
}: {
  readonly error: MessageKey | null;
}): ReactElement | null {
  const { t } = useT();
  if (error === null) {
    return null;
  }
  return (
    <p role="alert" className="border-b-2 border-frame bg-soft px-7 py-3 font-bold text-danger">
      {t(error)}
    </p>
  );
}
