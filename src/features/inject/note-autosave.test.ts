// The autosave of the panel note: about a second after typing stops, never a blank note, never an
// unchanged one, only what a person typed, paced under the content-script write budget, and a late
// answer never overwrites newer typing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTENT_BUDGET_LIMITS, CONTENT_BUDGET_WINDOW_MS } from '@/shared/messaging/content-budget';
import {
  AUTOSAVES_PER_WINDOW,
  createAutosavePacer,
  createNoteAutosave,
  NOTE_AUTOSAVE_DELAY_MS,
  type AutosaveAnswer,
} from './note-autosave';

const OK: AutosaveAnswer<string> = { success: true, data: 'detail' };
const BUSY: AutosaveAnswer<string> = { success: false, error: 'errors.inject.busy' };

function deferred() {
  let resolve: (answer: AutosaveAnswer<string>) => void = () => undefined;
  const promise = new Promise<AutosaveAnswer<string>>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

type Write = (body: string) => Promise<AutosaveAnswer<string>>;

function setup(saved = 'stored', write = vi.fn<Write>(() => Promise.resolve(OK))) {
  const onSaved = vi.fn();
  const onFailed = vi.fn();
  const pacer = createAutosavePacer(() => Date.now());
  const autosave = createNoteAutosave<string>({ saved, write, pacer, onSaved, onFailed });
  return { autosave, write, onSaved, onFailed, pacer };
}

async function pass(ms = NOTE_AUTOSAVE_DELAY_MS): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse('2026-11-21T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createNoteAutosave', () => {
  it('saves once, about a second after the typing stops', async () => {
    const { autosave, write, onSaved } = setup();

    autosave.typed('a', true);
    await pass(NOTE_AUTOSAVE_DELAY_MS - 1);
    autosave.typed('ab', true);
    await pass(NOTE_AUTOSAVE_DELAY_MS - 1);
    expect(write).not.toHaveBeenCalled();
    await pass(1);

    expect(write.mock.calls).toEqual([['ab']]);
    expect(onSaved).toHaveBeenCalledWith('detail', 'ab', true);
  });

  it.each(['', '   ', '\n\t '])('never autosaves the blank draft %j', async (blank) => {
    const { autosave, write } = setup();

    autosave.typed(blank, true);
    await pass();
    autosave.flush();
    await pass();

    expect(write).not.toHaveBeenCalled();
  });

  it('drops a pending save when the text becomes blank', async () => {
    const { autosave, write } = setup();

    autosave.typed('text', true);
    autosave.typed('  ', true);
    await pass();

    expect(write).not.toHaveBeenCalled();
  });

  it('sends nothing when the text is back to what is saved', async () => {
    const { autosave, write } = setup();

    autosave.typed('changed', true);
    autosave.typed('stored', true);
    await pass();
    autosave.flush();

    expect(write).not.toHaveBeenCalled();
  });

  it('does not write the same text twice', async () => {
    const { autosave, write } = setup();

    autosave.typed('once', true);
    await pass();
    autosave.typed('once', true);
    await pass();
    autosave.flush();

    expect(write).toHaveBeenCalledTimes(1);
  });

  it('never saves a change a page script made, on the timer or on a flush', async () => {
    const { autosave, write } = setup();

    autosave.typed('from the page', false);
    await pass();
    autosave.flush();
    await pass();

    expect(write).not.toHaveBeenCalled();
  });

  it('drops the pending save of typed text once a page script changes it', async () => {
    const { autosave, write } = setup();

    autosave.typed('typed', true);
    autosave.typed('typed and changed by the page', false);
    await pass();
    autosave.flush();

    expect(write).not.toHaveBeenCalled();
  });

  it('flushes a pending change at once, and only once', async () => {
    const { autosave, write } = setup();

    autosave.typed('leaving', true);
    autosave.flush();
    await pass();

    expect(write.mock.calls).toEqual([['leaving']]);
  });

  it('keeps one write in flight, then sends the newest text', async () => {
    const first = deferred();
    const write = vi.fn<Write>(() => first.promise);
    const { autosave, onSaved } = setup('stored', write);
    autosave.typed('one', true);
    await pass();
    write.mockImplementation(() => Promise.resolve(OK));

    autosave.typed('one two', true);
    await pass();
    expect(write).toHaveBeenCalledTimes(1);
    first.resolve(OK);
    await pass();

    expect(write.mock.calls).toEqual([['one'], ['one two']]);
    expect(onSaved).toHaveBeenNthCalledWith(1, 'detail', 'one', false);
    expect(onSaved).toHaveBeenLastCalledWith('detail', 'one two', true);
  });

  it('sends the newest text after a flush that came during a write', async () => {
    const first = deferred();
    const write = vi.fn<Write>(() => first.promise);
    const { autosave } = setup('stored', write);
    autosave.typed('one', true);
    autosave.flush();
    write.mockImplementation(() => Promise.resolve(OK));

    autosave.typed('one two', true);
    autosave.flush();
    first.resolve(OK);
    await vi.advanceTimersByTimeAsync(0);

    expect(write.mock.calls).toEqual([['one'], ['one two']]);
  });

  it('does not report a late failure over newer typing', async () => {
    const first = deferred();
    const write = vi.fn<Write>(() => first.promise);
    const { autosave, onFailed } = setup('stored', write);
    autosave.typed('one', true);
    autosave.flush();

    autosave.typed('one two', true);
    first.resolve(BUSY);
    await vi.advanceTimersByTimeAsync(0);

    expect(onFailed).not.toHaveBeenCalled();
  });

  it('reports a failure of the current text and does not retry on its own', async () => {
    const write = vi.fn<Write>(() => Promise.resolve(BUSY));
    const { autosave, onFailed } = setup('stored', write);

    autosave.typed('text', true);
    await pass();
    await pass(CONTENT_BUDGET_WINDOW_MS);

    expect(onFailed).toHaveBeenCalledWith('errors.inject.busy');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('reports a write that rejects as a failure', async () => {
    const write = vi.fn<Write>(() => Promise.reject(new Error('gone')));
    const { autosave, onFailed } = setup('stored', write);

    autosave.typed('text', true);
    await pass();

    expect(onFailed).toHaveBeenCalledWith('errors.messaging.failed');
  });

  it('can save the same text again after a failure, on request', async () => {
    const write = vi.fn<Write>(() => Promise.resolve(BUSY));
    const { autosave, onSaved } = setup('stored', write);
    autosave.typed('text', true);
    await pass();
    write.mockImplementation(() => Promise.resolve(OK));

    autosave.saveNow('text');
    await vi.advanceTimersByTimeAsync(0);

    expect(write).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalledWith('detail', 'text', true);
  });

  it('saves a restored draft on the explicit button', async () => {
    const { autosave, write } = setup();

    autosave.saveNow('restored draft');
    await vi.advanceTimersByTimeAsync(0);

    expect(write.mock.calls).toEqual([['restored draft']]);
  });

  it('cancels the timer when the button saves', async () => {
    const { autosave, write } = setup();

    autosave.typed('typed', true);
    autosave.saveNow('typed');
    await pass();

    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe('the write budget', () => {
  it('leaves at least half of the budget of a tab to everything else', () => {
    expect(AUTOSAVES_PER_WINDOW * 2).toBeLessThanOrEqual(CONTENT_BUDGET_LIMITS.writes);
  });

  it('never autosaves more than its share in any minute of steady typing', async () => {
    const { autosave, write } = setup();
    const rounds = 50;

    for (let round = 0; round < rounds; round += 1) {
      autosave.typed(`text ${String(round)}`, true);
      await pass(NOTE_AUTOSAVE_DELAY_MS + 100);
    }

    expect(rounds * (NOTE_AUTOSAVE_DELAY_MS + 100)).toBeLessThanOrEqual(CONTENT_BUDGET_WINDOW_MS);
    expect(write).toHaveBeenCalledTimes(AUTOSAVES_PER_WINDOW);
  });

  it('saves the waiting text when the window has room again', async () => {
    const { autosave, write, pacer } = setup();
    Array.from({ length: AUTOSAVES_PER_WINDOW }).forEach(() => {
      pacer.spend();
    });

    autosave.typed('waits for room', true);
    await pass();
    expect(write).not.toHaveBeenCalled();
    await pass(CONTENT_BUDGET_WINDOW_MS);

    expect(write.mock.calls).toEqual([['waits for room']]);
  });

  it('still flushes on leaving when the share is spent', () => {
    const { autosave, write, pacer } = setup();
    Array.from({ length: AUTOSAVES_PER_WINDOW }).forEach(() => {
      pacer.spend();
    });

    autosave.typed('last words', true);
    autosave.flush();

    expect(write.mock.calls).toEqual([['last words']]);
  });

  it('shares the pacer between the notes of a tab', async () => {
    const pacer = createAutosavePacer(() => Date.now());
    const write = vi.fn<Write>(() => Promise.resolve(OK));
    const notes = Array.from({ length: AUTOSAVES_PER_WINDOW + 3 }, () =>
      createNoteAutosave<string>({
        saved: '',
        write,
        pacer,
        onSaved: vi.fn(),
        onFailed: vi.fn(),
      }),
    );

    notes.forEach((note, index) => {
      note.typed(`note ${String(index)}`, true);
    });
    await pass();

    expect(write).toHaveBeenCalledTimes(AUTOSAVES_PER_WINDOW);
  });
});
