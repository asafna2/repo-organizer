// T3.19, FR-17: how many live links a repository has, on its card ("2 links") and, compact, on
// its row (the number, with the full text for assistive technology). Nothing without links.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { LinkIcon } from '@/shared/ui/icons';

export interface LinkCountChipProps {
  readonly count: number;
  /** The number only, for the compact row. */
  readonly compact?: boolean;
}

export function LinkCountChip({ count, compact = false }: LinkCountChipProps): ReactElement | null {
  const { t } = useT();
  if (count <= 0) {
    return null;
  }
  const text = t('links.count', { count });
  return (
    <span className="inline-flex flex-none items-center gap-1 font-medium whitespace-nowrap">
      <LinkIcon className="size-3.5" />
      {compact ? (
        <>
          <span aria-hidden="true" className="font-mono text-[13px]">
            {count}
          </span>
          <span className="sr-only">{text}</span>
        </>
      ) : (
        <span>{text}</span>
      )}
    </span>
  );
}
