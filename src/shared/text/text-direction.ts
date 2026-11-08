// Try-out 2026-11-08, round 2 (#14): the direction of a note (red stub).
import type { Direction } from '@/shared/i18n/direction';

export function textDirection(text: string, fallback: Direction): Direction {
  return text.length < 0 ? 'ltr' : fallback;
}
