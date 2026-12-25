// D63 (GitHub.dc.html): the tags an own fork shows from its original, on github.com: after its
// own, as the same stickers with a dashed border (`data-origin`, inject-styles.ts), each with a
// title and a hidden prefix that say where it comes from. Read-only wherever they show: a tag of
// the original changes on the original. The closed head, the badges and the panel's details
// share them.
import type { ReactElement } from 'react';
import { tagTone } from '@/features/tags/TagBadge';
import { useT } from '@/shared/i18n/use-t';
import type { InheritedTags } from '@/shared/messaging/protocol-inject';

export function OriginalTagChips({
  inherited,
}: {
  readonly inherited: InheritedTags;
}): ReactElement {
  const { t } = useT();
  const title = t('tags.fromOriginal.title', { parent: inherited.from });
  return (
    <>
      {inherited.tags.map((tag) => (
        <span
          key={tag.id}
          className="ro-tag"
          data-tone={tagTone(tag)}
          data-origin="original"
          title={title}
        >
          <span className="ro-sr">{t('tags.fromOriginal.prefix')} </span>
          <bdi>{tag.name}</bdi>
        </span>
      ))}
    </>
  );
}
