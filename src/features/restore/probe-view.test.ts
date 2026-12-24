import { describe, expect, it } from 'vitest';
import { BACKUP, backupWith, probeAnswer } from '../../../tests/support/restore-ui';
import { probeView, refusalView } from './probe-view';

// D62, review F1: step 2 shows the found view only for a backup the restore can take whole;
// otherwise the sync that is on, the data of this device, and no backup, in this order.

const EMPTY = { tags: 0, notes: 0, links: 0, savedRepos: 0, folders: 0 };

describe('probeView', () => {
  it('shows the backup a device without data can take', () => {
    expect(probeView(probeAnswer())).toEqual({ kind: 'found', backup: BACKUP });
  });

  it.each([
    ['the sync is on', probeAnswer({ syncOn: true }), 'syncOn'],
    [
      'the sync is on, on a device with data',
      probeAnswer({ syncOn: true, localEmpty: false }),
      'syncOn',
    ],
    ['the device has data', probeAnswer({ localEmpty: false }), 'notEmpty'],
    [
      'the device has data and no backup',
      probeAnswer({ backup: null, localEmpty: false }),
      'notEmpty',
    ],
    ['there is no backup', probeAnswer({ backup: null }), 'none'],
    ['the backup holds nothing', probeAnswer({ backup: backupWith({ counts: EMPTY }) }), 'none'],
  ])('answers %s with its view', (_case, probe, kind) => {
    expect(probeView(probe).kind).toBe(kind);
  });
});

describe('refusalView', () => {
  it('leads each refusal of the background to the view of its reason', () => {
    expect(refusalView('sync-on').kind).toBe('syncOn');
    expect(refusalView('not-empty').kind).toBe('notEmpty');
    expect(refusalView('no-gist').kind).toBe('none');
  });
});
