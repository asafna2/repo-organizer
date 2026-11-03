// `backup.lastExportAt`, live: undefined while it is read, then the time of the last export or
// null. It follows storage.onChanged, so an export on any page shows at once.
import { useEffect, useState } from 'react';
import type { IsoDateTime } from '@/shared/db/types';
import { loadLastExport, watchLastExport } from './last-export';

export function useLastExport(): IsoDateTime | null | undefined {
  const [value, setValue] = useState<IsoDateTime | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void loadLastExport().then((at) => {
      if (live) {
        setValue(at);
      }
    });
    const stop = watchLastExport(setValue);
    return () => {
      live = false;
      stop();
    };
  }, []);
  return value;
}
