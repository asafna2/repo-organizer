// Phase 6 UI (T6.08, T6.10, T6.11, T6.13): the messages of the bulk selection, the bulk bar, the
// preview, the unstar run, the undo status and history, and the auto-tag review. English is the
// source of truth for these keys; en.ts spreads them in, and bulk-messages.he.ts must have the same
// keys (CatalogShape), so the parity of the two catalogs still holds. Wording follows Main.dc.html.
import type { MessageCatalog } from './types';

export const bulkMessages = {
  // Selection (FR-10): a select box on each card and row, "select all shown" and the count.
  'bulk.select.repo': 'Select {name}',
  'bulk.selectAll': 'Select all shown',
  'bulk.selected': {
    one: '1 selected',
    other: '{count} selected',
  },
  'bulk.clear': 'Clear selection',
  'bulk.bar.label': 'Bulk actions',
  'bulk.hint': 'Every action shows a preview first, and you can undo it afterwards.',
  'bulk.keys': 'Space selects the focused repository, Shift+Space a range, Escape clears.',
} as const satisfies MessageCatalog;
