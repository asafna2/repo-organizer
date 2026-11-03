// The owners section (FR-20, T4.20).
import type { MessageCatalog } from '../types';

export const ownersEn = {
  'owners.title': 'Owners',
  'owners.auto': 'automatic, by owner',
  'owners.more': {
    one: '1 more owner',
    other: '{count} more owners',
  },
  'owners.less': 'Show fewer',
  'owners.kicker': 'Owner',
  'owners.sub':
    'An automatic group: everything you have from this owner, starred, your own or saved in the extension.',
  'owners.link': '{login} on GitHub',
} as const satisfies MessageCatalog;
