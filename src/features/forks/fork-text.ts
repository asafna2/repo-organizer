// Round 3, the user's item 17: the words for how a fork stands. Not written yet: see the test.
import type { Translate } from '@/shared/i18n/translate';
import type { ForkView } from '@/shared/messaging/protocol-inject';

export function forkStatusText(t: Translate, fork: ForkView): string {
  return fork.state === 'identical' ? '' : t('fork.identical');
}
