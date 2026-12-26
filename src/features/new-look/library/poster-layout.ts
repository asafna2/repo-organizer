// D64 (S01): the size of the poster cards in the grid, and the room the page keeps at its foot.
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

/**
 * The room kept at the window's foot: the panel's fade (64px) and its 10px inset (shell.css). A
 * card or a row of the list the arrows reach stays above it (reviews F and Z).
 */
export const FADE_ROOM = 74;
