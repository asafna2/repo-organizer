// The text of a link error: its message with the limit it names (URL length, title length or the
// number of links of an owner).
import type { Translate } from '@/shared/i18n/translate';
import { LINK_URL_MAX } from './link-schema';
import type { LinkError } from './link-store';

export function linkErrorText(error: LinkError, t: Translate): string {
  return t(error.messageKey, { max: 'max' in error ? error.max : LINK_URL_MAX });
}
