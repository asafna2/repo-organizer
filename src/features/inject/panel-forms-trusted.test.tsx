// @vitest-environment jsdom
// Security review LOW-2: "+ Tag", "+ Link" and a link's title edit open a form whose field takes the
// focus. A page script's synthetic click must not open them: a focused field is where a page's
// capture-phase key listener can rewrite what the person types before the implicit submit. They
// open from a trusted click only, like every write.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeSend, named, renderInFrame, servicesOf } from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import { InjectFrame } from './inject-services';
import { LinkAdder } from './RepoPageLinkAdder';
import { RepoPageLinks } from './RepoPageLinks';
import { RepoPageTags } from './RepoPageTags';

const FULL_NAME = 'example-org/toolkit';
const LINK = { id: 'l-1', host: 'docs.example.test', title: 'Docs', position: 0 };
const ANSWERS = { 'tags/search': { tags: [] } };

function renderForms(trusted: boolean) {
  const send = fakeSend(ANSWERS);
  renderInFrame(
    <>
      <RepoPageTags fullName={FULL_NAME} tags={[]} onDetail={() => undefined} />
      <RepoPageLinks fullName={FULL_NAME} links={[LINK]} onLinks={() => undefined} />
    </>,
    { send, trusted },
  );
}

function openAll(): void {
  fireEvent.click(screen.getByRole('button', { name: en['inject.tags.addLabel'] }));
  fireEvent.click(screen.getByRole('button', { name: en['inject.links.addLabel'] }));
  fireEvent.click(screen.getByRole('button', { name: named('Edit title: Docs') }));
}

describe('the forms of the panel', () => {
  it('stay closed after a click the browser did not make', () => {
    renderForms(false);

    openAll();

    expect(screen.queryByRole('textbox', { name: en['inject.tags.field'] })).toBeNull();
    expect(screen.queryByRole('textbox', { name: en['inject.links.url'] })).toBeNull();
    expect(screen.queryByRole('textbox', { name: en['inject.links.renameField'] })).toBeNull();
  });

  it('open from a trusted click', () => {
    renderForms(true);

    openAll();

    expect(screen.getByRole('textbox', { name: en['inject.tags.field'] })).toBeDefined();
    expect(screen.getByRole('textbox', { name: en['inject.links.url'] })).toBeDefined();
    expect(screen.getByRole('textbox', { name: en['inject.links.renameField'] })).toBeDefined();
  });
});

describe('LinkAdder', () => {
  // A page script can submit an open form without a person, and the browser then fires a trusted
  // submit event: only the trusted click of Add sends the link.
  it('sends nothing for a submit the page made in a form the person opened', async () => {
    let trusting = true;
    const send = fakeSend(ANSWERS);
    const services = { ...servicesOf(send), trust: () => trusting };
    render(
      <InjectFrame services={services} locale="en">
        <LinkAdder fullName={FULL_NAME} onAdded={() => undefined} />
      </InjectFrame>,
    );
    fireEvent.click(screen.getByRole('button', { name: en['inject.links.addLabel'] }));
    trusting = false;

    fireEvent.change(screen.getByRole('textbox', { name: en['inject.links.url'] }), {
      target: { value: 'example.com/docs' },
    });
    fireEvent.click(screen.getByRole('button', { name: en['inject.links.submit'] }));
    await Promise.resolve();

    expect(send).not.toHaveBeenCalled();
  });
});
