import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CategoryTabs from './CategoryTabs';
import { parseTabParam } from '../hooks/useCategoryTab';
import { ThemeProvider } from '../theme';

describe('parseTabParam', () => {
  it('accepts a category with data and nothing else', () => {
    expect(parseTabParam('?tab=mining')).toBe('mining');
    expect(parseTabParam('tab=health&area=11')).toBe('health');
    expect(parseTabParam('?tab=foo')).toBeNull();
    expect(parseTabParam('?tab=')).toBeNull();
    expect(parseTabParam('')).toBeNull();
  });
});

function setup(tab: Parameters<typeof CategoryTabs>[0]['tab'] = null) {
  const onTab = vi.fn();
  render(
    <ThemeProvider>
      <CategoryTabs tab={tab} counts={{ mining: 120 }} failed={['banks']} onTab={onTab} />
    </ThemeProvider>,
  );
  return onTab;
}

describe('CategoryTabs', () => {
  it('starts on the Overview and opens a category', async () => {
    const onTab = setup();
    expect(screen.getByRole('tab', { name: /overview/i })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: /^mining/i }));
    expect(onTab).toHaveBeenCalledWith('mining');
  });

  it('marks the open category and goes back to the Overview', async () => {
    const onTab = setup('mining');
    expect(screen.getByRole('tab', { name: /^mining/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /overview/i })).toHaveAttribute('aria-selected', 'false');
    await userEvent.click(screen.getByRole('tab', { name: /overview/i }));
    expect(onTab).toHaveBeenCalledWith(null);
  });

  it('flags a category whose layer failed, and shows pending categories as information', () => {
    setup();
    expect(screen.getByLabelText(/bank branches could not be loaded/i)).toBeInTheDocument();
    expect(screen.getByText(/data pending/i).closest('[role="tab"]')).toBeNull();
  });
});
