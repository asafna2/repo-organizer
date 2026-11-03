// The select box of one repository on its card strip or compact row (FR-10, Main.dc.html): a
// square box on a 44px target. It stays out of the tab order, so the list keeps its one tab stop
// (the roving focus, review H2); from the keyboard, Space on the focused item selects it. A click
// toggles, and a Shift click selects the range (use-bulk-selection.ts). On the highlight the box
// takes the highlight's ink from the part it sits in. It is a role="checkbox" element and not a
// form control (NFR-04): the virtual list mounts and drops dozens of them a frame while it
// scrolls, and the browser tracks every form control it adds; when it has the focus (a click
// gives it), Space toggles it as a checkbox does.
import type { KeyboardEvent, ReactElement } from 'react';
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
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>): void => {
    if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      event.stopPropagation();
      // Review L10: a held Space toggles once.
      if (!event.repeat) {
        onSelect(event.shiftKey);
      }
    }
  };
  return (
    <span
      role="checkbox"
      tabIndex={-1}
      aria-checked={selected}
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
      onKeyDown={onKeyDown}
      className={`group relative z-10 flex size-11 flex-none cursor-pointer items-center justify-center outline-none ${className}`}
    >
      <span
        aria-hidden="true"
        className="flex size-[18px] items-center justify-center border-2 border-current group-focus-visible:outline-2 group-focus-visible:outline-offset-2"
      >
        {selected ? <CheckIcon className="size-3.5" /> : null}
      </span>
    </span>
  );
}
