import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { COLLAPSED_FOLDERS_KEY } from './collapsed-folders';
import { useCollapsedFolders } from './use-collapsed-folders';

// T4.15: a folder closed in the sidebar stays closed after the page reloads (storage.local).

describe('useCollapsedFolders', () => {
  it('collapses and expands folders, and the state survives a reload', async () => {
    const first = renderHook(() => useCollapsedFolders());
    await waitFor(() => {
      expect(first.result.current.ready).toBe(true);
    });

    act(() => {
      first.result.current.setExpanded('research', false);
      first.result.current.setExpanded('tools', false);
    });
    expect([...first.result.current.collapsed]).toEqual(['research', 'tools']);
    act(() => {
      first.result.current.setExpanded('research', true);
    });
    expect([...first.result.current.collapsed]).toEqual(['tools']);
    await waitFor(async () => {
      expect(await fakeBrowser.storage.local.get(COLLAPSED_FOLDERS_KEY)).toEqual({
        [COLLAPSED_FOLDERS_KEY]: ['tools'],
      });
    });
    first.unmount();

    const reloaded = renderHook(() => useCollapsedFolders());
    await waitFor(() => {
      expect([...reloaded.result.current.collapsed]).toEqual(['tools']);
    });
  });

  it('follows a change made on another page', async () => {
    const { result } = renderHook(() => useCollapsedFolders());
    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    await act(async () => {
      await fakeBrowser.storage.local.set({ [COLLAPSED_FOLDERS_KEY]: ['elsewhere'] });
    });
    await waitFor(() => {
      expect([...result.current.collapsed]).toEqual(['elsewhere']);
    });
  });
});
