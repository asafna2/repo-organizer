// T2.16: the token step of onboarding. The pasted value goes through Zod (parseToken), then
// verifyToken asks GitHub who it belongs to and what it can read (G4 interim default). Only a
// verified token can be connected: it is saved hidden (PRD 3.10) together with its profile.
// The token lives in this hook's state until then and is never logged or shown again.
// Review M6: a check that finishes after the field changed (reset) or after a newer check is
// ignored, so Continue never connects a token other than the one in the field.
import { useCallback, useRef, useState } from 'react';
import {
  GitHubHttpError,
  GitHubRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import type { TranslateParams } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { err, ok, type Result } from '@/shared/result';
import { systemClock } from '@/shared/time/clock';
import { formatClockTime } from '@/shared/time/clock-time';
import { parseToken, type GitHubToken } from './token-schema';
import { createTokenStore } from './token-store';
import { toAuthProfile, verifyToken, type VerifiedToken } from './verify-token';

export type TokenCheck =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed'; readonly error: MessageKey; readonly params: TranslateParams }
  | { readonly kind: 'verified'; readonly token: GitHubToken; readonly verified: VerifiedToken };

export interface TokenCheckApi {
  readonly state: TokenCheck;
  readonly check: (input: string) => void;
  /** Forgets the last result, for example when the pasted value changes. */
  readonly reset: () => void;
  /** Saves the verified token and its profile. */
  readonly connect: () => Promise<Result<VerifiedToken, MessageKey>>;
}

function failure(error: GitHubApiError, locale: Locale): TokenCheck {
  if (error instanceof GitHubHttpError) {
    return { kind: 'failed', error: error.messageKey, params: { status: error.status } };
  }
  if (error instanceof GitHubRateLimitError) {
    const time = formatClockTime(error.resetAt, locale);
    return { kind: 'failed', error: error.messageKey, params: { time } };
  }
  return { kind: 'failed', error: error.messageKey, params: {} };
}

async function save(state: TokenCheck): Promise<Result<VerifiedToken, MessageKey>> {
  if (state.kind !== 'verified') {
    return err('errors.messaging.failed');
  }
  const store = createTokenStore();
  const saved = await store.saveToken(state.token);
  const profile = saved.success
    ? await store.saveProfile(toAuthProfile(state.verified, systemClock))
    : saved;
  return profile.success ? ok(state.verified) : err('errors.auth.storage');
}

export function useTokenCheck(): TokenCheckApi {
  const { locale } = useT();
  const [state, setState] = useState<TokenCheck>({ kind: 'idle' });
  // Counts checks and resets; an answer applies only while its count is the latest.
  const latest = useRef(0);

  const check = useCallback(
    (input: string) => {
      latest.current += 1;
      const request = latest.current;
      const token = parseToken(input);
      if (!token.success) {
        setState({ kind: 'failed', error: token.error.messageKey, params: {} });
        return;
      }
      setState({ kind: 'checking' });
      void verifyToken(token.data).then((result) => {
        if (request === latest.current) {
          setState(
            result.success
              ? { kind: 'verified', token: token.data, verified: result.data }
              : failure(result.error, locale),
          );
        }
      });
    },
    [locale],
  );

  const reset = useCallback(() => {
    latest.current += 1;
    setState({ kind: 'idle' });
  }, []);

  const connect = useCallback(() => save(state), [state]);

  return { state, check, reset, connect };
}
