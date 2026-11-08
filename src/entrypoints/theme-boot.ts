import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { bootTheme } from '@/shared/ui/theme/theme-mirror';

// T2.19: loaded by a classic <script> in the <head> of every extension page, so data-theme is set
// from the mirrored setting before the first paint. MV3 forbids inline scripts.
export default defineUnlistedScript(() => {
  bootTheme(document.documentElement);
});
