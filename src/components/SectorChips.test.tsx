import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SectorChips from './SectorChips';
import { SECTORS, type SectorId } from '../config/sectors';
import { ThemeProvider } from '../theme';

const defaults = new Set<SectorId>(SECTORS.filter((s) => s.defaultOn).map((s) => s.id));

function setup(over: Partial<Parameters<typeof SectorChips>[0]> = {}) {
  const props = {
    active: defaults,
    onSelect: vi.fn(),
    onAll: vi.fn(),
    hiddenLayers: new Set<string>(),
    onToggleLayer: vi.fn(),
    failed: [] as string[],
    counts: {} as Partial<Record<SectorId, number>>,
    updatedDate: '2024-10-14',
    ...over,
  };
  render(
    <ThemeProvider>
      <SectorChips {...props} />
    </ThemeProvider>,
  );
  return props;
}

describe('SectorChips', () => {
  it('starts on All categories, with Mining a category of its own', () => {
    setup();
    expect(screen.getByRole('button', { name: /^all categories/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^mining/i })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: /^beverage retail/i })).toBeNull();
  });

  it('selects a category on click, and adds it with Ctrl-click', async () => {
    const p = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^mining/i }));
    expect(p.onSelect).toHaveBeenLastCalledWith('mining', false);
    await user.keyboard('{Control>}');
    await user.click(screen.getByRole('button', { name: /^health/i }));
    await user.keyboard('{/Control}');
    expect(p.onSelect).toHaveBeenLastCalledWith('health', true);
  });

  it('marks the selected category and goes back to all', async () => {
    const p = setup({ active: new Set<SectorId>(['mining']) });
    expect(screen.getByRole('button', { name: /^mining/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^all categories/i })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', { name: /^all categories/i }));
    expect(p.onAll).toHaveBeenCalled();
  });

  it('lists Bralirwa selling points under Industry & Manufacturing', async () => {
    setup({ hiddenLayers: new Set(['bralirwa']) });
    await userEvent.click(screen.getByRole('button', { name: /show industry & manufacturing layers/i }));
    expect(screen.getByRole('checkbox', { name: /bralirwa selling points/i })).not.toBeChecked();
  });

  it('flags a sector whose layer failed, naming the layer', () => {
    setup({ failed: ['banks'] });
    expect(screen.getByLabelText(/bank branches could not be loaded/i)).toBeInTheDocument();
  });

  it('shows pending sectors as information, not as a button', () => {
    setup();
    const pending = screen.getByText(/data pending/i);
    expect(pending.closest('button')).toBeNull();
  });

  it('lists a sector’s layers, with the food basket dated by its latest update', async () => {
    const p = setup();
    await userEvent.click(screen.getByRole('button', { name: /show agriculture layers/i }));
    const box = screen.getByRole('checkbox', { name: /food basket sites · updated 2024-10-14/i });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(p.onToggleLayer).toHaveBeenCalledWith('food-basket');
  });
});
