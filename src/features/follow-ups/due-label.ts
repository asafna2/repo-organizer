// T5.07: how a follow-up date reads (stub until the implementation).
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';

export type DueState = 'overdue' | 'today' | 'upcoming';

export interface DueText {
  readonly state: DueState;
  readonly text: string;
}

export interface DueTextOptions {
  readonly now: number;
  readonly timeZone: string;
  readonly t: Translate;
  readonly locale: Locale;
}

export function describeDue(fireAt: number, options: DueTextOptions): DueText {
  throw new Error(`not implemented: ${String(fireAt)} ${options.timeZone}`);
}
