import type { Locale } from '@/shared/i18n/locale';

export function formatRelativeTime(iso: string, now: number, locale: Locale): string | null {
  throw new Error(`not implemented: ${iso} ${String(now)} ${locale}`);
}
