import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { Stepper } from './Stepper';

// D62: the restore wizard shows its steps with the onboarding stepper, so the stepper takes the
// steps and the name of the list from its caller.

const STEPS = [
  ['token', 'restore.step.token'],
  ['backup', 'restore.step.backup'],
  ['done', 'restore.step.done'],
] as const;

function steps(name: string) {
  return within(screen.getByRole('list', { name })).getAllByRole('listitem');
}

describe('Stepper', () => {
  it('names the list and each step, and marks the current one as the active state', () => {
    renderIn('he', <Stepper steps={STEPS} current="backup" labelKey="restore.steps" />);

    const items = steps(he['restore.steps']);
    expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    expect(items.map((item) => item.getAttribute('data-state'))).toEqual([null, 'active', null]);
    expect(items.every((item) => item.getAttribute('data-hl') === 'active')).toBe(true);
  });

  it('says a step before the current one is done, with a check instead of its number', () => {
    renderIn('he', <Stepper steps={STEPS} current="backup" labelKey="restore.steps" />);

    const [token, backup, done] = steps(he['restore.steps']);
    expect(token?.textContent).toBe(`${he['restore.step.token']}${he['onboarding.step.done']}`);
    expect(token?.querySelector('svg')).not.toBeNull();
    expect(backup?.textContent).toBe(`2${he['restore.step.backup']}`);
    expect(done?.textContent).toBe(`3${he['restore.step.done']}`);
  });

  it('has nothing done on the first step', () => {
    renderIn('en', <Stepper steps={STEPS} current="token" labelKey="restore.steps" />);

    expect(steps(en['restore.steps']).map((item) => item.textContent)).toEqual([
      `1${en['restore.step.token']}`,
      `2${en['restore.step.backup']}`,
      `3${en['restore.step.done']}`,
    ]);
  });
});
