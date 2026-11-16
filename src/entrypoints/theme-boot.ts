import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { bootLocale } from '@/shared/i18n/locale-mirror';
import { bootTheme } from '@/shared/ui/theme/theme-mirror';

// T2.19: loaded by a classic <script> in the <head> of every extension page, so data-theme is set
// from the mirrored setting before the first paint. MV3 forbids inline scripts. Perf (2026-11-12):
// `lang` and `dir` come from the mirrored language too, so a page (the popup's frame skeleton
// first) is laid out in its direction from the start.
export default defineUnlistedScript(() => {
  bootTheme(document.documentElement);
  bootLocale(document.documentElement);
});
