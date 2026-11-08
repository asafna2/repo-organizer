// Class names the folder forms and dialogs share (Catalog style, D50): square fields with a frame,
// an inverted primary button and a framed secondary one, all at least 44px high.

export const FIELD = 'min-h-11 min-w-0 flex-[1_1_160px] border-2 bg-bg px-3 text-ink';
export const PRIMARY =
  'min-h-11 flex-none cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv';
export const SECONDARY =
  'min-h-11 flex-none cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink';
/** The heading of a sidebar section (Main.dc.html). */
export const SIDEBAR_HEADING = 'px-5 pt-[18px] pb-2 font-display text-[15px] font-normal';
/** A row of the sidebar that selects a view; pressed when it is the current one. */
export const SIDEBAR_BUTTON =
  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 border-t border-line px-5 text-start font-medium text-ink aria-pressed:bg-inv aria-pressed:font-bold aria-pressed:text-inv';
