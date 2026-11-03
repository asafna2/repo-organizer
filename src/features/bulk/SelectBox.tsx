// The select box of one repository on its card strip or compact row (FR-10, Main.dc.html): a
// square box on a 44px target. It stays out of the tab order, so the list keeps its one tab stop
// (the roving focus, review H2); from the keyboard, Space on the focused item selects it. A click
// toggles, and a Shift click selects the range (use-bulk-selection.ts). On the highlight the box
// takes the highlight's ink from the part it sits in.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';

export interface SelectBoxProps {
  /** `owner/name`, for the accessible name. */
  readonly name: string;
  readonly selected: boolean;
  /** `range` when Shift was held. */
  readonly onSelect: (range: boolean) => void;
  readonly className?: string;
}

export function SelectBox({
  name,
  selected,
  onSelect,
  className = '',
}: SelectBoxProps): ReactElement {
  const { t } = useT();
  return (
    <span
      className={`relative z-10 flex size-11 flex-none items-center justify-center ${className}`}
    >
      <input
        type="checkbox"
        tabIndex={-1}
        checked={selected}
        readOnly
        aria-label={t('bulk.select.repo', { name })}
        onMouseDown={(event) => {
          // A Shift click selects a range, not the text between the two clicks.
          if (event.shiftKey) {
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          onSelect(event.shiftKey);
        }}
        className="peer absolute inset-0 size-full cursor-pointer appearance-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none flex size-[18px] items-center justify-center border-2 border-current peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
      >
        {selected ? <CheckIcon className="size-3.5" /> : null}
      </span>
    </span>
  );
}
