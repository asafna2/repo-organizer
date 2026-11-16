// The app shell: its name, the language toggle, the theme control (T1.17), the header and the
// sidebar, and the errors every feature shares: messaging (an error value carries a key, never
// raw text or a token) and the user data stores (Phase 3).
import type { MessageCatalog } from '../types';

export const appEn = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'Stars and repos, in one place',
  'app.version': 'Version {version}',
  'app.privacy': 'No server and no analytics. All tags, notes and dates stay in your browser.',
  'language.toggle.label': 'עב',
  'language.toggle.aria': 'Switch to Hebrew',
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'Theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
  'errors.messaging.invalid': 'The request was not understood.',
  'errors.messaging.forbidden': 'This page is not allowed to make that request.',
  'errors.messaging.unsupported': 'This action is not available yet.',
  'errors.messaging.unavailable': 'The extension’s background worker did not answer. Try again.',
  'errors.messaging.failed': 'Something went wrong. Try again.',
  'errors.messaging.outdated':
    'The extension was updated, but its old version still runs. Reload it on the extensions page, then refresh this page.',
  'common.newTab': '(opens in a new tab)',
  'common.none': '—',
  'header.settings': 'Settings',
  'header.library': 'Back to the library',
  'sidebar.label': 'Sidebar',
  'errors.userData.storage': 'The change could not be saved in this browser. Try again.',
  'errors.userData.invalid': 'The change could not be saved: its data has an unexpected format.',
  'errors.userData.read':
    'Your tags, notes, links and folders could not be read in this browser, so the library does not show them. Reload the page to try again.',
} as const satisfies MessageCatalog;
