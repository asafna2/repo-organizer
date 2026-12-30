// Square icons with square or miter strokes (D50). An icon is decorative (hidden from assistive
// technology) unless it gets a `label`, which then names it as an image.
import type { ReactElement, ReactNode } from 'react';

export interface IconProps {
  readonly className?: string;
  /** The accessible name; without it the icon is decorative. */
  readonly label?: string;
}

interface SvgProps extends IconProps {
  readonly children: ReactNode;
  readonly filled?: boolean;
  readonly strokeWidth?: number;
}

function Svg({
  className = 'size-4',
  label,
  children,
  filled = false,
  strokeWidth = 2,
}: SvgProps): ReactElement {
  const naming =
    label === undefined
      ? { 'aria-hidden': true, focusable: 'false' as const }
      : { role: 'img', 'aria-label': label };
  return (
    <svg
      viewBox="0 0 24 24"
      {...naming}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={`flex-none stroke-current ${filled ? 'fill-current' : 'fill-none'} ${className}`}
    >
      {children}
    </svg>
  );
}

const STAR = 'm12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z';

export function StarIcon({ filled = false, ...props }: IconProps & { readonly filled?: boolean }) {
  return (
    <Svg {...props} filled={filled} strokeWidth={filled ? 1.4 : 2.2}>
      <path d={STAR} />
    </Svg>
  );
}

export function PersonIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5" />
    </Svg>
  );
}

export function SearchIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </Svg>
  );
}

export function SortIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" />
    </Svg>
  );
}

export function CardsIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
    </Svg>
  );
}

export function ListIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </Svg>
  );
}

export function SyncIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M20 12a8 8 0 0 1-13.66 5.66M4 12a8 8 0 0 1 13.66-5.66" />
      <path d="M18 3v4h-4M6 21v-4h4" />
    </Svg>
  );
}

export function StopIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M7 7h10v10H7z" />
    </Svg>
  );
}

export function ExternalIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.4}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function CheckIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.6}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function SquareIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M5.5 5.5h13v13h-13z" />
    </Svg>
  );
}

export function SettingsIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M13 5h4v4h-4zM7 15h4v4H7z" />
    </Svg>
  );
}

/** Points back in the reading direction; flip it with `rtl:` or `ltr:` utilities as needed. */
export function ArrowIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </Svg>
  );
}

// Phase 3 (tags, links, saved repositories, export).

/** The saved-in-the-extension mark (FR-19). */
export function BookmarkIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4-6 4v-16a1 1 0 0 1 1-1z" />
    </Svg>
  );
}

/** A paper clip: the links of a repository (FR-17). */
export function LinkIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M20 11.5l-7.6 7.6a5 5 0 0 1-7.1-7.1l8.1-8.1a3.3 3.3 0 0 1 4.7 4.7l-8.1 8.1a1.6 1.6 0 0 1-2.3-2.3l7.4-7.4" />
    </Svg>
  );
}

export function EditIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />
    </Svg>
  );
}

export function TrashIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
    </Svg>
  );
}

export function UpIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Svg>
  );
}

export function DownIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
    </Svg>
  );
}

/** An arrow up out of a tray: a file in (D66, "Import a tag"). */
export function UploadIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9M5 19.5h14" />
    </Svg>
  );
}

// Phase 4 (folders, owners).

/** Points down; turn it with `-rotate-90` (left to right) or `rotate-90` (right to left). */
export function ChevronIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.4}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

/** A folder: a group the user made (FR-06). */
export function FolderIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.5 5.5h6l2 2h9v12h-17z" />
    </Svg>
  );
}

/** A new subfolder: a folder with a plus. */
export function FolderPlusIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.5 5.5h6l2 2h9v12h-17zM12 11v5M9.5 13.5h5" />
    </Svg>
  );
}

/** An owner group: a building, unlike a folder, since the group is made automatically (FR-20). */
export function OwnerIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M4.5 20.5v-15h9v15M13.5 9.5h6v11M3 20.5h18M7.5 9h3M7.5 12.5h3M7.5 16h3M16.5 13h0M16.5 16.5h0" />
    </Svg>
  );
}

/** The inbox of the unsorted queue (Triage.dc.html). */
export function InboxIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props}>
      <path d="M3.5 13h4.5l1.5 3h5l1.5-3h4.5" />
      <path d="M6 5h12l2.5 8v6h-17v-6L6 5Z" />
    </Svg>
  );
}

// Phase 5 (follow-ups).

/** A clock: a follow-up date (FR-08, Main.dc.html). */
export function ClockIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <circle cx="12" cy="12.5" r="8" />
      <path d="M12 8.5v4l2.8 1.8" />
    </Svg>
  );
}

/** A warning triangle: a secret gist is not private (Phase 8, SettingsB.dc.html). */
export function WarningIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.5}>
      <path d="M12 3l9 16H3z" />
      <path d="M12 10v4M12 17h.01" />
    </Svg>
  );
}

/** A padlock: what stays out of the gist (Phase 8). */
export function LockIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.5}>
      <path d="M5 11h14v9H5z" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}

/** Three dots: more actions (Phase 8, SettingsActions.dc.html). */
export function MoreIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} filled>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </Svg>
  );
}

/** A calendar: when the new token expires (D62, A3-Done.dc.html). */
export function CalendarIcon(props: IconProps): ReactElement {
  return (
    <Svg {...props} strokeWidth={2.2}>
      <path d="M3 5h18v16H3z" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </Svg>
  );
}
