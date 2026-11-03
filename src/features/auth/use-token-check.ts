// T2.16: the token step of onboarding. The pasted value goes through Zod (parseToken), then
// verifyToken asks GitHub who it belongs to and what it can read (G4 interim default). Only a
// verified token can be connected: it is saved hidden (PRD 3.10) together with its profile.
// The token lives in this hook's state until then and is never logged or shown again.
import { useCallback, useState } from 'react';
import {
  GitHubHttpError,
  GitHubRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { MessageKey } from '@/shared/i18n/en';
import type { TranslateParams } from '@/shared/i18n/translate';
import { err, ok, type Result } from '@/shared/result';
import { systemClock } from '@/shared/time/clock';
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

function failure(error: GitHubApiError): TokenCheck {
  if (error instanceof GitHubHttpError) {
    return { kind: 'failed', error: error.messageKey, params: { status: error.status } };
  }
  if (error instanceof GitHubRateLimitError) {
    const time = new Date(error.resetAt).toLocaleTimeString();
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
  const [state, setState] = useState<TokenCheck>({ kind: 'idle' });

  const check = useCallback((input: string) => {
    const token = parseToken(input);
    if (!token.success) {
      setState({ kind: 'failed', error: token.error.messageKey, params: {} });
      return;
    }
    setState({ kind: 'checking' });
    void verifyToken(token.data).then((result) => {
      setState(
        result.success
          ? { kind: 'verified', token: token.data, verified: result.data }
          : failure(result.error),
      );
    });
  }, []);

  const reset = useCallback(() => {
    setState({ kind: 'idle' });
  }, []);

  const connect = useCallback(() => save(state), [state]);

  return { state, check, reset, connect };
}
