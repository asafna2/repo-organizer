// D64: the line icons of the new look, ported from the design (24px grid, round joins, the current
// colour). Each is decorative: the control it sits in carries the name. Each carries the class
// rn-ic-<name>, so the styles can turn the ones that point along the line with the page's direction:
// undo points to the start of the line and the arrow to its end (round 19).
import type { ReactElement, ReactNode } from 'react';

const PATHS = {
  stack: (
    <>
      <rect x="4" y="4" width="16" height="5" rx="1.6" />
      <rect x="4" y="11" width="16" height="4" rx="1.4" />
      <rect x="4" y="17" width="16" height="3" rx="1.2" />
    </>
  ),
  star: (
    <>
      <path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </>
  ),
  starFill: (
    <>
      <path
        fill="currentColor"
        stroke="none"
        d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"
      />
    </>
  ),
  bookmark: (
    <>
      <path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-3.9 3.8-6 7.5-6s6.7 2.1 7.5 6" />
    </>
  ),
  fork: (
    <>
      <circle cx="6.5" cy="5" r="2.2" />
      <circle cx="17.5" cy="5" r="2.2" />
      <circle cx="12" cy="19" r="2.2" />
      <path d="M6.5 7.2v1.3a3 3 0 0 0 3 3h5a3 3 0 0 0 3-3V7.2M12 11.5v5.3" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  inbox: (
    <>
      <path d="M3.5 13.5h4.8l1.8 2.7h3.8l1.8-2.7h4.8" />
      <path d="M6 5h12l2.5 8.5v5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-5z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  gear: (
    <>
      <path d="M10.29 5.62L10.53 2.72L13.47 2.72L13.71 5.62A6.6 6.6 0 0 1 15.30 6.28L17.53 4.40L19.60 6.47L17.72 8.70A6.6 6.6 0 0 1 18.38 10.29L21.28 10.53L21.28 13.47L18.38 13.71A6.6 6.6 0 0 1 17.72 15.30L19.60 17.53L17.53 19.60L15.30 17.72A6.6 6.6 0 0 1 13.71 18.38L13.47 21.28L10.53 21.28L10.29 18.38A6.6 6.6 0 0 1 8.70 17.72L6.47 19.60L4.40 17.53L6.28 15.30A6.6 6.6 0 0 1 5.62 13.71L2.72 13.47L2.72 10.53L5.62 10.29A6.6 6.6 0 0 1 6.28 8.70L4.40 6.47L6.47 4.40L8.70 6.28A6.6 6.6 0 0 1 10.29 5.62Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  sync: (
    <>
      <path d="M19.5 10.5A7.6 7.6 0 0 0 5.6 7.4M4.5 13.5a7.6 7.6 0 0 0 13.9 3.1" />
      <path d="M5 3.8v3.9h3.9M19 20.2v-3.9h-3.9" />
    </>
  ),
  upload: <path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9M5 19.5h14" />,
  sliders: (
    <>
      <path d="M4 7h9M17.5 7H20M4 17h3.5M12 17h8" />
      <circle cx="15.3" cy="7" r="2.2" />
      <circle cx="9.7" cy="17" r="2.2" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.8" />
      <rect x="13" y="4" width="7" height="7" rx="1.8" />
      <rect x="4" y="13" width="7" height="7" rx="1.8" />
      <rect x="13" y="13" width="7" height="7" rx="1.8" />
    </>
  ),
  list: (
    <>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <circle cx="4.8" cy="6.5" r="1" fill="currentColor" />
      <circle cx="4.8" cy="12" r="1" fill="currentColor" />
      <circle cx="4.8" cy="17.5" r="1" fill="currentColor" />
    </>
  ),
  chevron: (
    <>
      <path d="M7 9.5l5 5 5-5" />
    </>
  ),
  check: (
    <>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </>
  ),
  note: (
    <>
      <path d="M6 3.5h8.5l3.5 3.5v13.5H6z" />
      <path d="M14.5 3.5V7H18M9 12h6M9 15.5h4" />
    </>
  ),
  link: (
    <>
      <path d="M10.2 13.8a3.8 3.8 0 0 0 5.4 0l2.8-2.8a3.8 3.8 0 0 0-5.4-5.4l-1 1M13.8 10.2a3.8 3.8 0 0 0-5.4 0L5.6 13a3.8 3.8 0 0 0 5.4 5.4l1-1" />
    </>
  ),
  folder: (
    <>
      <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.8l2 2h7.2a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </>
  ),
  external: (
    <>
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10" />
    </>
  ),
  x: (
    <>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5M12 3.5C9.6 5.9 8.5 8.7 8.5 12s1.1 6.1 3.5 8.5" />
    </>
  ),
  sort: (
    <>
      <path d="M7.5 4.5v15M4 16l3.5 3.5L11 16M16.5 19.5v-15M13 8l3.5-3.5L20 8" />
    </>
  ),
  filter: (
    <>
      <path d="M4 5.5h16l-6 7.2v5.8l-4-2v-3.8z" />
    </>
  ),
  cloud: (
    <>
      <path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.3 3.9 3.9 0 0 1-.3 7.7z" />
      <path d="M9.5 13.8l1.8 1.8 3.4-3.6" />
    </>
  ),
  undo: (
    <>
      <path d="M9 7.5 4.5 12 9 16.5" />
      <path d="M4.5 12h10a5 5 0 0 1 0 10h-2" />
    </>
  ),
  arrow: (
    <>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3.5 4.5V9H8" />
      <path d="M12 8v4.5l3 1.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 11.6V4.5a1 1 0 0 1 1-1h7.1l8.9 8.9a1.4 1.4 0 0 1 0 2l-6.1 6.1a1.4 1.4 0 0 1-2 0z" />
      <circle cx="8" cy="8" r="1.4" />
    </>
  ),
  dots: (
    <>
      <circle cx="5.5" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.5" fill="currentColor" />
    </>
  ),
} as const satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 18,
}: {
  readonly name: IconName;
  readonly size?: number;
}): ReactElement {
  return (
    <svg
      className={`rn-ic rn-ic-${name}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
