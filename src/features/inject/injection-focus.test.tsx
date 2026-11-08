// Code review M4 on the live test page: "Hide" takes the focused button away, so the focus moves to
// the "Show" button that stays; "Show" gives it to the "Hide" button that comes back. Only those two
// clicks move the focus: a page rendered by a navigation, hidden or not, never takes it from GitHub.
import { act, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeSend, servicesOf, summaryOf, type SendMock } from '../../../tests/support/inject-ui';
import { hostsOf, recordingMounter, swapBody } from '../../../tests/support/inject-page';
import { en } from '@/shared/i18n/en';
import { createInjectionApp, type InjectionApp } from './injection-app';
import type { MountedPiece } from './mount';
import type { GitHubPage } from './page-detect';

const CONTEXT = {
  viewerLogin: 'example-user',
  locale: 'en',
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenHere: false,
};
const STARS = { kind: 'stars-tab', owner: 'example-user' } as const satisfies GitHubPage;
const ANSWERS = {
  'inject/context': CONTEXT,
  'inject/hidePage': { hiddenHere: true },
  'annotations/byFullNames': { items: [summaryOf({ fullName: 'violet-org/boysenberry-repo' })] },
};

interface Started {
  readonly app: InjectionApp;
  readonly send: SendMock;
  readonly piece: (key: string) => MountedPiece | undefined;
}

async function start(
  answers: Readonly<Record<string, unknown>> = ANSWERS,
  prepare: () => void = () => undefined,
): Promise<Started> {
  swapBody('stars-tab');
  prepare();
  const send = fakeSend(answers);
  const { mounter, piece } = recordingMounter();
  const app = await createInjectionApp({
    services: servicesOf(send),
    mounter,
    watchColorMode: () => () => undefined,
  });
  if (app === null) {
    throw new Error('The injection did not start.');
  }
  await act(async () => {
    app.handlers['stars-tab']?.(STARS, 'navigation');
    await app.settled();
  });
  return { app, send, piece };
}

function hideButton(piece: MountedPiece | undefined): HTMLElement | null {
  return (
    piece?.shadow.querySelector<HTMLElement>(`button[aria-label="${en['inject.hide']}"]`) ?? null
  );
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('the focus around Hide and Show', () => {
  it('moves to Show after a trusted Hide, and back to Hide after Show', async () => {
    const started = await start();
    const hide = hideButton(started.piece('toolbar'));
    hide?.focus();

    await act(async () => {
      fireEvent.click(hide ?? document.body);
      await vi.waitFor(() => {
        expect(hostsOf('show')).toHaveLength(1);
      });
    });
    const show = started.piece('show')?.shadow.querySelector('button') ?? null;
    expect(started.piece('show')?.shadow.activeElement).toBe(show);

    await act(async () => {
      fireEvent.click(show ?? document.body);
      await vi.waitFor(() => {
        expect(hostsOf('toolbar')).toHaveLength(1);
      });
      await started.app.settled();
    });
    const toolbar = started.piece('toolbar');
    expect(toolbar?.shadow.activeElement).toBe(hideButton(toolbar));
  });

  // Code review L-B: the buttons take only a lost focus, so the test starts with the focus lost
  // (on the body), where a render that took it would show.
  it('takes no focus when a navigation renders a page, hidden or shown', async () => {
    const loseFocus = () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    };
    const hidden = await start(
      { ...ANSWERS, 'inject/context': { ...CONTEXT, hiddenHere: true } },
      loseFocus,
    );
    expect(hostsOf('show')).toHaveLength(1);
    expect(document.activeElement).toBe(document.body);
    expect(hidden.piece('show')?.shadow.activeElement ?? null).toBeNull();

    const shown = await start(ANSWERS, loseFocus);
    expect(hostsOf('toolbar')).toHaveLength(1);
    expect(document.activeElement).toBe(document.body);
    expect(shown.piece('toolbar')?.shadow.activeElement ?? null).toBeNull();
  });
});
