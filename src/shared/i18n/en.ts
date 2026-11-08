// The English catalog is the source of truth for message keys: every other catalog must have
// exactly these keys (see `Messages`). Wording follows the design canvas (Main.dc.html).
import type { CatalogShape, MessageCatalog } from './types';

export const en = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'Stars and repos, in one place',
  'app.version': 'Version {version}',
  'app.privacy': 'No server and no analytics. All tags, notes and dates stay in your browser.',
  'dashboard.placeholder.title': 'Your repositories will appear here',
  'dashboard.placeholder.body':
    'Connecting a GitHub token and the first sync arrive in the next phase.',
  'language.toggle.label': 'עב',
  'language.toggle.aria': 'Switch to Hebrew',
  'repos.count': {
    one: '1 repository',
    other: '{count} repositories',
  },
  // Phase 1, part B: the Catalog theme control and the dashboard demo screen (T1.11, T1.17).
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'Theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
  'demo.title': 'Sample cards',
  'demo.subtitle': 'This is how your repositories will look after the first sync.',
  'demo.folder.research': 'Research',
  'demo.folder.tools': 'Tools',
  'demo.noFolder': 'No folder',
  'demo.repo.organizer': 'Tags, folders, notes and follow-up dates for starred and owned repos.',
  'demo.repo.dotfiles': 'Shell, editor and terminal settings, kept in one place.',
  'demo.repo.tokens': 'Design tokens and type scales for the Catalog style.',
  'demo.tag.extension': 'browser-extension',
  'demo.tag.toTry': 'to-try',
  'demo.tag.selfHosted': 'self-hosted',
  'demo.tag.ui': 'ui-inspiration',
  'demo.due.today': 'Today',
  'demo.starred': {
    one: 'Starred 1 day ago',
    other: 'Starred {count} days ago',
  },
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
