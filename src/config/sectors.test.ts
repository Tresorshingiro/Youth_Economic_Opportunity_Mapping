import { describe, expect, it } from 'vitest';
import { LAYERS, PENDING_SECTORS, SECTORS, districtWhere, popupSpec } from './sectors';

const NEVER_DISPLAY = [
  // FDA Industries
  'representative', 'contact_email', 'contact_phone', 'tel_no', 'name_of_owner', 'registration_certificate_no', 'position',
  // Food basket / general
  'contact_name', 'phone', 'respondent_name', 'username', 'creator', 'editor', 'created_user', 'last_edited_user', 'globalid',
];

describe('LAYERS', () => {
  it('never shows a personal field in a popup or as a name', () => {
    for (const layer of LAYERS) {
      for (const f of layer.popupFields) expect(NEVER_DISPLAY, `${layer.key}.${f.field}`).not.toContain(f.field);
      if (layer.nameField) expect(NEVER_DISPLAY).not.toContain(layer.nameField);
    }
  });

  it('covers every Youth_Opportunities layer id 0–15 exactly once', () => {
    const ids = LAYERS.flatMap((l) => (l.source.kind === 'service' ? [l.source.id] : [])).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 16 }, (_, i) => i));
  });

  it('includes the food basket snapshot under agriculture', () => {
    const fb = LAYERS.find((l) => l.source.kind === 'foodBasket');
    expect(fb?.sector).toBe('agriculture');
  });

  it('has unique keys', () => {
    expect(new Set(LAYERS.map((l) => l.key)).size).toBe(LAYERS.length);
  });

  it('puts Bralirwa under beverage retail', () => {
    expect(LAYERS.find((l) => l.source.kind === 'service' && l.source.id === 2)?.sector).toBe('beverage');
  });
});

describe('popupSpec (review #8)', () => {
  it('normalises trade centre yes/no answers instead of showing raw values', () => {
    const spec = popupSpec(LAYERS.find((l) => l.key === 'trade-centres')!);
    for (const f of ['covered', 'paved']) {
      expect(spec.fieldInfos.map((x) => x.fieldName)).toContain(`expression/${f}`);
      expect(spec.fieldInfos.map((x) => x.fieldName)).not.toContain(f);
      expect(spec.expressionInfos.find((e) => e.name === f)?.expression).toMatch(/Lower\(Trim/);
    }
  });

  it('shows the survey status in food basket popups', () => {
    const spec = popupSpec(LAYERS.find((l) => l.key === 'food-basket')!);
    expect(spec.fieldInfos.map((x) => x.fieldName)).toContain('survey_status');
  });

  it('still reads the raw fields it normalises', () => {
    const spec = popupSpec(LAYERS.find((l) => l.key === 'trade-centres')!);
    expect(spec.outFields).toEqual(expect.arrayContaining(['covered', 'paved', 'tradename']));
  });
});

describe('SECTORS', () => {
  it('turns every sector on by default except beverage retail', () => {
    expect(SECTORS.filter((s) => !s.defaultOn).map((s) => s.id)).toEqual(['beverage']);
  });
  it('lists the sectors still waiting for data', () => {
    expect(PENDING_SECTORS).toContain('Skills & Education');
    expect(PENDING_SECTORS).toContain('SACCOs & MFIs');
  });
});

describe('districtWhere', () => {
  it('is 1=1 without a selection', () => expect(districtWhere(null)).toBe('1=1'));
  it('quotes a two-digit district id', () => expect(districtWhere('12')).toBe("district_id = '12'"));
  it('rejects anything else', () => {
    expect(() => districtWhere("12' OR 1=1")).toThrow();
    expect(() => districtWhere('123')).toThrow();
  });
});
