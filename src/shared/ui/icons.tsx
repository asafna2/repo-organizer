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
