// The look of the fork sections of the details pane (Details.dc.html): a section under a line,
// and its outlined buttons, 44px high. D63 shares them with the original's "Your fork" section.
export const FORK_SECTION = 'flex flex-col gap-1.5 border-t border-line pt-5';

export const FORK_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center self-start border-2 border-frame bg-bg px-4 ' +
  'font-bold text-ink disabled:cursor-default disabled:opacity-60';

/** The row of a section's buttons. */
export const FORK_BUTTONS = 'flex flex-wrap gap-2.5 pt-1';
