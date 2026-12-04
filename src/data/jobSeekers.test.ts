import { describe, expect, it } from 'vitest';
import { parseSeekers } from './jobSeekers';

describe('parseSeekers', () => {
  it('reads all and youth job seekers, and the sectors they seek, per district', () => {
    const m = parseSeekers([
      { attributes: { district_id: '41', female: 600, male: 400, youth_f16_30: 300, youth_female: 180, mining_and_quarrying: 50, youth_mining_and_quarrying: 20, trade__commerce_: 90, youth_trade__commerce_: 40 } },
    ]);
    const r = m.get('41')!;
    expect(r.all).toBe(1000);
    expect(r.youth).toBe(300);
    expect(r.sector.mining).toEqual({ all: 50, youth: 20 });
    expect(r.sector.trade).toEqual({ all: 90, youth: 40 });
    expect(r.sector.agriculture).toEqual({ all: 0, youth: 0 });
  });

  it('adds up a district that comes twice and skips rows without a district id', () => {
    const m = parseSeekers([
      { attributes: { district_id: '11', female: 1, male: 1, youth_f16_30: 1, youth_mining_and_quarrying: 1 } },
      { attributes: { district_id: '11', female: 2, male: 2, youth_f16_30: 2, youth_mining_and_quarrying: 2 } },
      { attributes: { district_id: null, female: 9, male: 9 } },
    ]);
    expect([...m.keys()]).toEqual(['11']);
    expect(m.get('11')!.all).toBe(6);
    expect(m.get('11')!.sector.mining.youth).toBe(3);
  });
});
