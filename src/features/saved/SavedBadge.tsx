// T3.25, FR-19: the bookmark of a repository saved in the extension, beside the star and the
// owner icons on its card, its row and its details. It is named for assistive technology.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { BookmarkIcon } from '@/shared/ui/icons';

export interface SavedBadgeProps {
  readonly className?: string;
}

export function SavedBadge({ className = 'size-4' }: SavedBadgeProps): ReactElement {
  const { t } = useT();
  return <BookmarkIcon label={t('card.saved')} className={className} />;
}
