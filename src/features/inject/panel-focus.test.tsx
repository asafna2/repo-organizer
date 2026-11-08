// Code review M4: a control of the panel that swaps itself for a form gives the form's first field
// the focus, and the form gives it back to that control when it closes, by Escape, Cancel or once
// it is done: "+ Tag", "+ Link" and the rename of a link. Every focus move follows the person's
// own click or key, so nothing in the panel takes the focus on its own.
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeSend, named, renderInFrame, summaryOf } from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import { LinkAdder } from './RepoPageLinkAdder';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const SUMMARY = summaryOf({ linkCount: 1 });
const TO_TRY = { id: 't2', name: 'to-try', color: null };
const LINK = { id: 'l1', host: 'claude.ai', title: 'Research chat', position: 1 };
const ANSWERS = {
  'annotations/get': { annotation: { ...SUMMARY, note: null } },
  'links/listByOwner': { links: [LINK] },
  'annotations/update': { annotation: { ...SUMMARY, tags: [TO_TRY], note: null } },
  'tags/search': { tags: [TO_TRY] },
  'links/add': { link: { id: 'l2', host: 'example.com', title: 'Docs', position: 2 } },
  'links/update': { link: { ...LINK, title: 'Renamed chat' } },
};

async function openPanel(): Promise<void> {
  renderInFrame(
    <RepoPagePanel
      fullName={FULL_NAME}
      summary={SUMMARY}
      onHide={vi.fn(() => Promise.resolve(null))}
      onChanged={vi.fn()}
    />,
    { send: fakeSend(ANSWERS) },
  );
  fireEvent.click(screen.getByRole('button', { name: en['inject.panel.open'] }));
  await screen.findByRole('textbox', { name: 'Note on this repo' });
}

function button(name: string | ((name: string) => boolean)): HTMLElement {
  return screen.getByRole('button', { name });
}

describe('focus in the forms of the panel', () => {
  it('focuses the tag field of "+ Tag", and gives the focus back on Escape', async () => {
    await openPanel();
    fireEvent.click(button(en['inject.tags.addLabel']));

    const field = screen.getByRole('textbox', { name: en['inject.tags.field'] });
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Escape' });

    expect(screen.queryByRole('textbox', { name: en['inject.tags.field'] })).toBeNull();
    expect(document.activeElement).toBe(button(en['inject.tags.addLabel']));
  });

  it('gives the focus back to "+ Tag" once a tag was added', async () => {
    await openPanel();
    fireEvent.click(button(en['inject.tags.addLabel']));
    fireEvent.click(await screen.findByRole('button', { name: 'to-try' }));

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(button(en['inject.tags.addLabel']));
    });
  });

  it('focuses the title of a rename, and gives the focus back on Escape and on Save', async () => {
    await openPanel();
    const rename = named('Edit title: Research chat');
    fireEvent.click(button(rename));

    const field = screen.getByRole('textbox', { name: en['inject.links.renameField'] });
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(document.activeElement).toBe(button(rename));

    fireEvent.click(button(rename));
    fireEvent.click(button(en['inject.links.renameSave']));

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(button(named('Edit title: Renamed chat')));
    });
  });
});

describe('focus in "+ Link"', () => {
  it('focuses the address, and gives the focus back on Escape, Cancel and Add', async () => {
    const onAdded = vi.fn();
    renderInFrame(<LinkAdder fullName={FULL_NAME} onAdded={onAdded} />, {
      send: fakeSend(ANSWERS),
    });
    const plus = () => button(en['inject.links.addLabel']);
    const address = () => screen.getByRole('textbox', { name: en['inject.links.url'] });

    fireEvent.click(plus());
    expect(document.activeElement).toBe(address());
    fireEvent.keyDown(address(), { key: 'Escape' });
    expect(document.activeElement).toBe(plus());

    fireEvent.click(plus());
    fireEvent.click(button(en['inject.links.cancel']));
    expect(document.activeElement).toBe(plus());

    fireEvent.click(plus());
    fireEvent.change(address(), { target: { value: 'https://example.com/docs' } });
    fireEvent.click(button(en['inject.links.submit']));
    await vi.waitFor(() => {
      expect(onAdded).toHaveBeenCalledTimes(1);
    });
    expect(document.activeElement).toBe(plus());
  });
});
