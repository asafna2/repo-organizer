// The token's expiry from GitHub's `github-authentication-token-expiration` header (D62). GitHub
// writes a wall time and a zone, "2026-12-31 12:00:00 UTC" or "2026-12-31 12:00:00 -0700"; the
// library warns a week before it, so a value it cannot read is no expiry rather than a guess.

const EXPIRY = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) (UTC|GMT|[+-]\d{2}:?\d{2})$/u;
const OFFSET = /^([+-])(\d{2}):?(\d{2})$/u;
const MINUTE_MS = 60_000;

/**
 * The wall time as if it were UTC, or null when it does not read back unchanged: Date rolls
 * 2026-02-30 over to March, 24:00 to the next day and a year below 100 into the 1900s.
 */
function wallEpoch(fields: readonly number[]): number | null {
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = fields;
  const wall = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const readBack = [
    wall.getUTCFullYear(),
    wall.getUTCMonth() + 1,
    wall.getUTCDate(),
    wall.getUTCHours(),
    wall.getUTCMinutes(),
    wall.getUTCSeconds(),
  ];
  return readBack.every((value, index) => value === fields[index]) ? wall.getTime() : null;
}

/** Minutes east of UTC, or null for an offset no clock has. */
function offsetMinutes(zone: string): number | null {
  if (zone === 'UTC' || zone === 'GMT') {
    return 0;
  }
  const match = OFFSET.exec(zone);
  const hours = Number(match?.[2]);
  const minutes = Number(match?.[3]);
  if (match === null || hours > 23 || minutes > 59) {
    return null;
  }
  return (match[1] === '-' ? -1 : 1) * (hours * 60 + minutes);
}

/** The expiry as an ISO time, or null when the header is absent or unreadable. */
export function parseTokenExpiry(raw: string | null): string | null {
  const match = EXPIRY.exec(raw?.trim() ?? '');
  if (match === null) {
    return null;
  }
  const wall = wallEpoch(match.slice(1, 7).map(Number));
  const offset = offsetMinutes(match[7] ?? '');
  return wall === null || offset === null
    ? null
    : new Date(wall - offset * MINUTE_MS).toISOString();
}
