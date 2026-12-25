// The popup of the extension icon (T7.17, D12, PRD 3.1, Capture.dc.html): 400px wide, framed,
// with the brand, "Open dashboard" and the capture of the current tab. It follows the language
// and the theme of the settings (D51), as the dashboard does, and syncs nothing. Opening the
// dashboard brings an open dashboard tab to the front or opens one, then closes the popup.
// Perf (2026-11-12, the user's report of a slow popup): it draws as soon as the language is known,
// from its mirror at once (use-settings.ts), so the frame and a quiet "Reading the tab…" show
// while the tab and the library come; only a first start without a mirror waits for the settings,
// with a text-free frame meanwhile (code review P-L1, PopupSkeleton.tsx).
import { useEffect, type ReactElement, type ReactNode } from 'react';
import { useSettings } from '@/features/settings/use-settings';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider, useT } from '@/shared/i18n/use-t';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { BrandMark } from '@/shared/ui/BrandMark';
import { useTheme } from '@/shared/ui/theme/use-theme';
import { CaptureScreen } from './CaptureScreen';
import { PopupSkeleton } from './PopupSkeleton';
import type { PeekCapturedTab, ReadCapturedTab } from './use-captured-tab';

export interface PopupAppProps {
  /** `capture/activeTab` by default. */
  readonly readTab?: ReadCapturedTab;
  /** The tab's answer when it came before the popup drew (popup/mount.tsx). */
  readonly peekTab?: PeekCapturedTab;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  /** Closes the popup; `window.close` by default. */
  readonly close?: () => void;
}

function PopupFrame(props: {
  readonly onOpenDashboard: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useT();
  const name = t('capture.dialog');
  // popup.html's <title> is __MSG_actionTitle__, which WXT makes the toolbar tooltip (_locales
  // translate it there); HTML is not translated, so the page names itself here.
  useEffect(() => {
    document.querySelector('title')?.replaceChildren(name);
  }, [name]);
  return (
    // Try-out 2026-11-12: Chrome cuts a popup at 600px. The frame stops there, and the capture
    // inside scrolls its middle and pins its footer (capture-layout.tsx).
    <div
      role="dialog"
      aria-label={name}
      className="flex max-h-[600px] w-[400px] max-w-full flex-col border-2 border-frame bg-card text-ink"
    >
      <div className="flex flex-none items-center gap-2.5 border-b border-line ps-3.5 pe-1.5">
        <BrandMark size={24} />
        <span className="min-w-0 flex-auto font-display text-[17px] leading-tight">
          {t('app.shortName')}
        </span>
        <button
          type="button"
          onClick={props.onOpenDashboard}
          className="min-h-11 cursor-pointer px-2 text-[13.5px] font-bold underline underline-offset-[3px]"
        >
          {t('capture.openDashboard')}
        </button>
      </div>
      <div className="flex min-h-0 flex-auto flex-col">{props.children}</div>
    </div>
  );
}

export function PopupApp(props: PopupAppProps): ReactElement {
  const { settings, primed, ready } = useSettings();
  useDocumentLocale(settings.locale);
  useTheme(settings.theme);
  if (!primed) {
    return <PopupSkeleton />;
  }
  const open = props.openDashboard ?? openDashboard;
  const close =
    props.close ??
    (() => {
      window.close();
    });
  const openThenClose = (route?: DashboardRoute): void => {
    void open(route).then(close);
  };
  return (
    <I18nProvider locale={settings.locale}>
      <PopupFrame
        onOpenDashboard={() => {
          openThenClose(undefined);
        }}
      >
        <CaptureScreen
          mode="popup"
          // Final code audit LOW-3: off until the stored settings arrive, never on while off.
          forkTags={ready && settings.forkTags}
          onOpenDashboard={openThenClose}
          onClose={close}
          {...(props.readTab === undefined ? {} : { readTab: props.readTab })}
          {...(props.peekTab === undefined ? {} : { peekTab: props.peekTab })}
        />
      </PopupFrame>
    </I18nProvider>
  );
}
