// The settings page (T2.15): appearance, language and the GitHub account.
import type { MessageCatalog } from '../types';

export const settingsEn = {
  'errors.settings.invalid': 'That setting is not available.',
  'errors.settings.storage': 'The setting could not be saved in this browser. Try again.',
  'settings.title': 'Settings',
  'settings.appearance': 'Appearance',
  'settings.listMode': 'Dashboard view',
  'settings.language': 'Language',
  'settings.language.he': 'עברית',
  'settings.language.en': 'English',
  'settings.account': 'GitHub account',
  'settings.account.connected': 'Connected as {login}',
  'settings.account.private': 'Private repos: readable',
  'settings.account.publicOnly': 'Private repos: none came back',
  'settings.account.none': 'No token is connected.',
  'settings.account.connect': 'Connect a token',
  'settings.account.replace': 'Replace the token',
  'settings.account.disconnect': 'Disconnect and forget the token',
  'settings.account.disconnected': 'The token was removed from this browser. Your repos stay.',
  'settings.openDashboard': 'Open the dashboard',
  'settings.account.disconnectFailed':
    'The token could not be removed from this browser. Try again.',
} as const satisfies MessageCatalog;
