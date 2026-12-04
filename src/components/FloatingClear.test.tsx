import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import FloatingClear from './FloatingClear';

let fire: (visible: boolean) => void = () => undefined;

class FakeObserver {
  constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
    fire = (visible) => cb([{ isIntersecting: visible }]);
  }
  observe() {}
  disconnect() {}
}

afterEach(() => vi.unstubAllGlobals());

function setup(filters: string[]) {
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  const ref = createRef<HTMLDivElement>();
  const onClear = vi.fn();
  render(<><div ref={ref} /><FloatingClear filters={filters} onClear={onClear} watch={ref} /></>);
  return onClear;
}

describe('FloatingClear', () => {
  it('stays hidden while the page filter controls are on screen', () => {
    setup(['Gicumbi']);
    act(() => fire(true));
    expect(screen.getByRole('status', { hidden: true }).parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('names the filters and clears them once the controls scroll away', async () => {
    const onClear = setup(['Gicumbi', '21–25']);
    act(() => fire(false));
    expect(screen.getByRole('status')).toHaveTextContent('Gicumbi · 21–25');
    await userEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('shows nothing with no filter applied', () => {
    setup([]);
    act(() => fire(false));
    expect(screen.getByRole('status', { hidden: true }).parentElement).toHaveAttribute('aria-hidden', 'true');
  });
});
