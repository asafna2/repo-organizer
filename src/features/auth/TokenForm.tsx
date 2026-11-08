// T2.16: the token field, the check, and what the check found: whose token it is, that it reads
// stars, whether private repos came back (G4 interim default: an account without private repos
// reads as false, so the text says both reasons), and the optional abilities that stay off.
import { useId, useRef, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, SquareIcon } from '@/shared/ui/icons';
import type { TokenCheck, TokenCheckApi } from './use-token-check';
import type { VerifiedToken } from './verify-token';

function Result({ ok, children }: { readonly ok: boolean; readonly children: string }) {
  const { t } = useT();
  return (
    <li
      className={`flex min-h-10 items-center gap-3 px-3.5 py-2 not-first:border-t not-first:border-line ${ok ? '' : 'text-ink2'}`}
    >
      {ok ? (
        <CheckIcon label={t('token.ok')} className="size-[18px]" />
      ) : (
        <SquareIcon label={t('token.off')} className="size-[18px] text-ink3" />
      )}
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Results({ verified }: { readonly verified: VerifiedToken }): ReactElement {
  const { t } = useT();
  return (
    <ul
      aria-label={t('token.results')}
      className="flex flex-col border-[1.5px] border-frame text-[14.5px]"
    >
      <Result ok>{t('token.result.login', { login: verified.login })}</Result>
      <Result ok>{t('token.result.stars')}</Result>
      <Result ok={verified.canReadPrivate}>
        {t(verified.canReadPrivate ? 'token.result.private' : 'token.result.publicOnly')}
      </Result>
      <Result ok={false}>{t('token.result.starWrite')}</Result>
      <Result ok={false}>{t('token.result.gists')}</Result>
    </ul>
  );
}

/**
 * Review M3: one live region, present before the check, whose content changes: checking, the
 * failure or the results. A region inserted together with its text is often not announced.
 */
function Outcome({ state }: { readonly state: TokenCheck }): ReactElement {
  const { t } = useT();
  return (
    <div role="status" className="flex flex-col">
      {state.kind === 'checking' ? <p>{t('token.checking')}</p> : null}
      {state.kind === 'failed' ? (
        <p className="font-bold text-danger">{t(state.error, state.params)}</p>
      ) : null}
      {state.kind === 'verified' ? <Results verified={state.verified} /> : null}
    </div>
  );
}

// Review L2: the field is uncontrolled and read on submit. React copies a controlled value into
// the value attribute, which would put the token in plain text into the markup of the page.
export function TokenForm({ check }: { readonly check: TokenCheckApi }): ReactElement {
  const { t } = useT();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-3.5">
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          check.check(field.current?.value ?? '');
        }}
      >
        <label htmlFor={id} className="text-[14.5px] font-bold">
          {t('token.label')}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id={id}
            type="password"
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            ref={field}
            onChange={() => {
              check.reset();
            }}
            className="min-h-[50px] min-w-0 flex-[1_1_240px] border-2 border-frame bg-bg px-3.5 font-mono text-[15px] tracking-[0.12em] text-ink"
          />
          <button
            type="submit"
            disabled={check.state.kind === 'checking'}
            className="min-h-[50px] flex-none cursor-pointer border-2 border-frame bg-bg px-4.5 font-bold text-ink disabled:cursor-wait"
          >
            {t('token.check')}
          </button>
        </div>
      </form>
      <Outcome state={check.state} />
    </div>
  );
}
