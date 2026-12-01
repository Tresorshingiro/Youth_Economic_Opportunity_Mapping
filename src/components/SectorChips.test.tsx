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
    onToggle: vi.fn(),
    hiddenLayers: new Set<string>(),
    onToggleLayer: vi.fn(),
    failed: [] as string[],
    counts: {} as Partial<Record<SectorId, number>>,
    snapshotDate: '2024-10-14',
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
  it('starts with beverage retail off', () => {
    setup();
    expect(screen.getByRole('button', { name: /^beverage retail/i })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /^trade & commerce/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles a sector on click', async () => {
    const p = setup();
    await userEvent.click(screen.getByRole('button', { name: /^beverage retail/i }));
    expect(p.onToggle).toHaveBeenCalledWith('beverage');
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

  it('lists a sector’s layers, with the food basket marked as a dated snapshot', async () => {
    const p = setup();
    await userEvent.click(screen.getByRole('button', { name: /show agriculture layers/i }));
    const box = screen.getByRole('checkbox', { name: /food basket sites · snapshot 2024-10-14/i });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(p.onToggleLayer).toHaveBeenCalledWith('food-basket');
  });
});
