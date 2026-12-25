// D64 (S01): the size of the poster cards in the grid.
import { INDEX_CARD_LAYOUT, type CardLayout } from '@/features/dashboard-ui/grid-layout';

/**
 * The poster cards: a fixed height for the virtual rows (NFR-04), the design's 348px (card.css),
 * three across at 1280px and two beside the open details.
 */
export const POSTER_LAYOUT: CardLayout = {
  ...INDEX_CARD_LAYOUT,
  height: 348,
  gap: 20,
  minWidth: 280,
};
