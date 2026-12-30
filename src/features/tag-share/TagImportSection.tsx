// D66: "Import a tag" in the settings of the dashboard, in the section of the tags, for both looks
// (the new look also has it on the shelf of tags). After the import the library shows the tag,
// whose head says what the import did, with Undo. The options page of the browser has no library,
// so it does not offer the import (TagManager's onShowTag).
import type { ReactElement } from 'react';
import { writeHash } from '@/features/dashboard-ui/use-hash-state';
import { SECONDARY } from '@/features/folders/folder-ui';
import { DEFAULT_QUERY, DEFAULT_ROUTE, formatHash } from '@/features/search/query-state';
import { useT } from '@/shared/i18n/use-t';
import { UploadIcon } from '@/shared/ui/icons';
import { TagImportButton, TagImportPanel } from './TagImport';
import { useTagImport } from './use-tag-import';

/** Shows the library filtered by the tag `tagId`. */
export function showTagInLibrary(tagId: string): void {
  const filters = { ...DEFAULT_QUERY.filters, tags: [tagId] };
  writeHash(formatHash(DEFAULT_ROUTE, { ...DEFAULT_QUERY, filters }), false);
}

export function TagImportSection(props: {
  readonly onShowTag: (tagId: string) => void;
}): ReactElement {
  const { t } = useT();
  const importer = useTagImport(props.onShowTag);
  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <p className="text-sm text-ink2">{t('tagShare.import.settingsHint')}</p>
      <TagImportButton
        importer={importer}
        className={`${SECONDARY} inline-flex items-center gap-2`}
        icon={<UploadIcon className="size-4" />}
      />
      <TagImportPanel importer={importer} />
    </div>
  );
}
