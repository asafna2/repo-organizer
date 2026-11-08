// The direction of a note in the interface's language (try-out 2026-11-08, round 2, #14): the
// letters of the text decide, and the interface's direction stands in when there is none. It is
// computed on every render, so a field follows what is typed.
import { direction, type Direction } from '@/shared/i18n/direction';
import { useT } from '@/shared/i18n/use-t';
import { textDirection } from './text-direction';

export function useTextDirection(text: string): Direction {
  const { locale } = useT();
  return textDirection(text, direction(locale));
}
