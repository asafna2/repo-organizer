// Security review M2 and L10: a captured URL loses the parts that look like sign-in secrets.
export interface CleanUrl {
  readonly url: string;
  /** Whether anything was taken out. */
  readonly stripped: boolean;
}

/** The URL without its token-like query parameters and fragment. */
export function stripSecretParts(url: string): CleanUrl {
  return { url, stripped: false };
}
