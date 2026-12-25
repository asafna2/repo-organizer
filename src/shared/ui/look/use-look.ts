import { useLayoutEffect } from 'react';
import { applyLook, type Look } from './look';

/**
 * D64: keeps data-look on `root` (the document element by default) in step with the setting.
 * theme-boot.js wrote it from the mirror before the first paint; this applies later changes, made
 * on this page or another one. A layout effect writes it before the browser paints the new tree.
 */
export function useLook(look: Look, root: Element = document.documentElement): void {
  useLayoutEffect(() => {
    applyLook(look, root);
  }, [look, root]);
}
