import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AreaPicker from './AreaPicker';
import { unitsFromVillages } from '../data/area';

const districts = [{ id: '11', name: 'Nyarugenge' }, { id: '12', name: 'Gasabo' }, { id: '21', name: 'Nyanza' }];
const units = unitsFromVillages([
  { village_id: '11010101', sector: 'Gitega', cell: 'Akabahizi', village: 'Gihanga' },
  { village_id: '11020301', sector: 'Kanyinya', cell: 'Nyamweru', village: 'Bweramvura' },
]);

describe('AreaPicker', () => {
  it('starts with only the province list open', () => {
    render(<AreaPicker code={null} onChange={() => {}} districts={districts} units={null} />);
    expect(screen.getByLabelText('Province')).toBeEnabled();
    expect(screen.getByLabelText('District')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /clear/i })).toBeNull();
  });

  it('lists the districts of the picked province', () => {
    render(<AreaPicker code="1" onChange={() => {}} districts={districts} units={null} />);
    const options = [...(screen.getByLabelText('District') as HTMLSelectElement).options].map((o) => o.text);
    expect(options).toEqual(['All districts', 'Nyarugenge', 'Gasabo']);
  });

  it('picks a cell, and "All cells" goes back up to the sector', async () => {
    const onChange = vi.fn();
    render(<AreaPicker code="1101" onChange={onChange} districts={districts} units={units} />);
    await userEvent.selectOptions(screen.getByLabelText('Cell'), '110101');
    expect(onChange).toHaveBeenLastCalledWith('110101');
    await userEvent.selectOptions(screen.getByLabelText('Sector'), '');
    expect(onChange).toHaveBeenLastCalledWith('11');
  });

  it('clears back to all of Rwanda', async () => {
    const onChange = vi.fn();
    render(<AreaPicker code="11010101" onChange={onChange} districts={districts} units={units} />);
    await userEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
