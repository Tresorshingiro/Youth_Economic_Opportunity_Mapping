import { describe, expect, it } from 'vitest';
import { LAYERS, PENDING_SECTORS, SECTORS, districtWhere, layerPath, layerWhere, needsSpatial, popupSpec, valuesWhere } from './sectors';
import type { Area } from '../data/area';

const GASABO: Area = { code: '12', level: 'district', names: { province: 'City of Kigali', district: 'Gasabo' }, districtIds: ['12'] };
const d13: Area = { code: '13', level: 'district', names: { district: 'Kicukiro' }, districtIds: ['13'] };

const NEVER_DISPLAY = [
  // FDA Industries
  'representative', 'contact_email', 'contact_phone', 'tel_no', 'name_of_owner', 'registration_certificate_no', 'position',
  // Food basket / general
  'contact_name', 'contact_information', 'phone', 'respondent_name', 'username', 'creator', 'editor', 'created_user', 'last_edited_user', 'globalid',
  // Mining register (a licence holder can be a person)
  'owner', 'company',
];

describe('LAYERS', () => {
  it('never shows a personal field in a popup or as a name', () => {
    for (const layer of LAYERS) {
      for (const f of layer.popupFields) expect(NEVER_DISPLAY, `${layer.key}.${f.field}`).not.toContain(f.field);
      if (layer.nameField) expect(NEVER_DISPLAY).not.toContain(layer.nameField);
    }
  });

  it('covers every Youth_Opportunities layer id 0–15 exactly once', () => {
    const ids = LAYERS.flatMap((l) => (l.source.kind === 'service' && !l.source.service ? [l.source.id] : [])).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 16 }, (_, i) => i));
  });

  it('includes the food basket sites under agriculture', () => {
    const fb = LAYERS.find((l) => l.source.kind === 'foodBasket');
    expect(fb?.sector).toBe('agriculture');
  });

  it('has unique keys', () => {
    expect(new Set(LAYERS.map((l) => l.key)).size).toBe(LAYERS.length);
  });

  it('adds health centres and posts under Health, and the mining register as its own Mining category', () => {
    expect(LAYERS.filter((l) => l.sector === 'health').map((l) => l.key)).toEqual(['health-centres', 'health-posts', 'hospitals', 'clinics']);
    const mining = LAYERS.find((l) => l.key === 'mining-sites')!;
    expect(mining.sector).toBe('mining');
    expect(layerPath(mining)).toBe('https://gh.space.gov.rw/server/rest/services/Hosted/RW_Mining_Register_Admin/FeatureServer/1');
    expect(mining.popupFields.map((f) => f.field)).not.toContain('company');
  });

  it('keeps the mining base filter when a district is picked', () => {
    const mining = LAYERS.find((l) => l.key === 'mining-sites')!;
    const ctx = { names: new Map([['12', 'Gasabo']]), pointIds: new Map() };
    expect(layerWhere(mining, null, ctx)).toBe(mining.baseWhere);
    expect(layerWhere(mining, GASABO, ctx)).toBe(`(${mining.baseWhere}) AND (UPPER(district) = 'GASABO')`);
  });

  it('puts Bralirwa under Trade & Commerce, hidden by default', () => {
    const b = LAYERS.find((l) => l.source.kind === 'service' && !l.source.service && l.source.id === 2);
    expect(b?.sector).toBe('trade');
    expect(b?.defaultHidden).toBe(true);
  });
});

describe('Skills & Education', () => {
  const tvet = LAYERS.find((l) => l.key === 'tvet-schools')!;
  const unis = LAYERS.find((l) => l.key === 'universities')!;
  const ctx = { names: new Map([['11', 'Nyarugenge']]), pointIds: new Map([['universities', new Map([['11', [4, 9]]])]]) };

  it('takes TVET schools only from the secondary schools layer, and universities from layer 4', () => {
    expect(layerPath(tvet)).toBe('https://gh.space.gov.rw/server/rest/services/Education_Facilities/FeatureServer/2');
    expect(layerPath(unis)).toBe('https://gh.space.gov.rw/server/rest/services/Education_Facilities/FeatureServer/4');
    expect(layerWhere(tvet, null, ctx)).toBe("school_category = 'TVET'");
  });

  it('filters TVET schools by name down to village, universities by location', () => {
    const cell: Area = { code: '110203', level: 'cell', names: { district: 'Nyarugenge', sector: 'Kanyinya', cell: 'Taba' }, districtIds: ['11'] };
    expect(layerWhere(tvet, cell, ctx)).toBe("(school_category = 'TVET') AND (UPPER(district) = 'NYARUGENGE' AND UPPER(sector) = 'KANYINYA' AND UPPER(cell) = 'TABA')");
    expect(layerWhere(unis, { code: '11', level: 'district', names: {}, districtIds: ['11'] }, ctx)).toBe('objectid IN (4,9)');
    expect(needsSpatial(unis, 'sector')).toBe(true);
  });

  it('never shows contact fields for universities', () => {
    expect(unis.popupFields.map((f) => f.field)).not.toEqual(expect.arrayContaining(['phone']));
    expect(popupSpec(unis).outFields).not.toContain('phone');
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
  it('turns every category on by default except Agriculture (rural-weighted), with Mining its own', () => {
    expect(SECTORS.filter((s) => !s.defaultOn).map((s) => s.id)).toEqual(['agriculture']);
    expect(SECTORS.map((s) => s.id)).toContain('mining');
    expect(SECTORS.map((s) => s.id)).not.toContain('beverage');
  });
  it('lists the sectors still waiting for data', () => {
    expect(PENDING_SECTORS).not.toContain('Skills & Education');
    expect(PENDING_SECTORS).toContain('Microfinance institutions (MFIs)');
    expect(PENDING_SECTORS.some((s) => /sacco/i.test(s))).toBe(false);
  });
});

describe('layers without a district_id field (live service schema)', () => {
  const fda = LAYERS.find((l) => l.key === 'fda-industries')!;
  const garages = LAYERS.find((l) => l.key === 'garages')!;
  const names = new Map([['12', 'Gasabo']]);

  it('joins FDA industries by district name and garages by location', () => {
    expect(fda.districtJoin).toBe('name');
    expect(garages.districtJoin).toBe('point');
    expect(LAYERS.find((l) => l.key === 'banks')!.districtJoin ?? 'id').toBe('id');
  });

  it('adds Umurenge SACCOs under Financial Services, joined by district name, located by position below district', () => {
    const sacco = LAYERS.find((l) => l.key === 'saccos')!;
    expect(sacco.sector).toBe('finance');
    expect(layerPath(sacco)).toBe('https://gh.space.gov.rw/server/rest/services/Hosted/Umurenge_SACCO_Location/FeatureServer/0');
    expect(sacco.districtJoin).toBe('name');
    expect(layerWhere(sacco, GASABO, { names, pointIds: new Map() })).toBe("UPPER(district) = 'GASABO'");
    expect(needsSpatial(sacco, 'sector')).toBe(true);
    expect(popupSpec(sacco).outFields).toEqual(expect.arrayContaining(['sacco_name', 'district', 'sector']));
    expect(popupSpec(sacco).outFields).not.toContain('district_id');
  });

  it('never asks a layer for a field it does not have', () => {
    expect(popupSpec(fda).outFields).not.toContain('district_id');
    expect(popupSpec(garages).outFields).not.toEqual(expect.arrayContaining(['district_id']));
    expect(popupSpec(garages).outFields).not.toContain('district');
    expect(popupSpec(garages).outFields).not.toContain('sector');
  });

  it('builds a filter each layer can run', () => {
    const banks = LAYERS.find((l) => l.key === 'banks')!;
    const ctx = { names, pointIds: new Map([['garages', new Map([['12', [3, 7]]])]]) };
    expect(layerWhere(banks, GASABO, ctx)).toBe("district_id = '12'");
    expect(layerWhere(fda, GASABO, ctx)).toBe("UPPER(district) = 'GASABO'");
    expect(layerWhere(garages, GASABO, ctx)).toBe('objectid IN (3,7)');
    expect(layerWhere(garages, d13, ctx)).toBe('1=0');
    for (const l of [banks, fda, garages]) expect(layerWhere(l, null, ctx)).toBe('1=1');
  });

  it('escapes quotes in names and refuses names that could break the SQL', () => {
    expect(layerWhere(fda, GASABO, { names: new Map([['12', "Gas'abo"]]), pointIds: new Map() })).toBe("UPPER(district) = 'GAS''ABO'");
    expect(layerWhere(fda, GASABO, { names: new Map([['12', 'Gasabo; DROP']]), pointIds: new Map() })).toBe('1=0');
  });
});

describe('layerWhere by area level', () => {
  const banks = LAYERS.find((l) => l.key === 'banks')!;
  const fda = LAYERS.find((l) => l.key === 'fda-industries')!;
  const mining = LAYERS.find((l) => l.key === 'mining-sites')!;
  const garages = LAYERS.find((l) => l.key === 'garages')!;
  const names = new Map([['11', 'Nyarugenge'], ['12', 'Gasabo'], ['13', 'Kicukiro']]);
  const kigali: Area = { code: '1', level: 'province', names: { province: 'City of Kigali' }, districtIds: ['11', '12', '13'] };
  const cell: Area = { code: '120501', level: 'cell', names: { district: 'Gasabo', sector: 'Kimironko', cell: 'Bibare' }, districtIds: ['12'] };
  const ctx = {
    names,
    pointIds: new Map([['garages', new Map([['11', [1]], ['12', [3, 7]]])]]),
    spatialIds: new Map([['garages', [7]], ['mining-sites', [42]]]),
  };

  it('uses the admin codes of layers that have them', () => {
    expect(layerWhere(banks, kigali, ctx)).toBe("district_id LIKE '1%'");
    expect(layerWhere(banks, cell, ctx)).toBe("cell_id = '120501'");
    expect(layerWhere(banks, { ...cell, code: '12050103', level: 'village' }, ctx)).toBe("village_id = '12050103'");
  });

  it('names every level the layer has, and the province by its districts', () => {
    expect(layerWhere(fda, kigali, ctx)).toBe("UPPER(district) IN ('NYARUGENGE','GASABO','KICUKIRO')");
    expect(layerWhere(fda, cell, ctx)).toBe("UPPER(district) = 'GASABO' AND UPPER(sector) = 'KIMIRONKO' AND UPPER(cell) = 'BIBARE'");
  });

  it('falls back to location below the deepest level a layer names', () => {
    expect(needsSpatial(fda, 'village')).toBe(false);
    expect(needsSpatial(mining, 'sector')).toBe(false);
    expect(needsSpatial(mining, 'cell')).toBe(true);
    expect(needsSpatial(garages, 'district')).toBe(false);
    expect(needsSpatial(garages, 'sector')).toBe(true);
    expect(needsSpatial(banks, 'village')).toBe(false);
    expect(layerWhere(mining, cell, ctx)).toBe(`(${mining.baseWhere}) AND (objectid IN (42))`);
    expect(layerWhere(garages, cell, ctx)).toBe('objectid IN (7)');
    expect(layerWhere(garages, kigali, ctx)).toBe('objectid IN (1,3,7)');
  });

  it('shows nothing rather than everything while location ids are missing', () => {
    expect(layerWhere(garages, cell, { names, pointIds: new Map() })).toBe('1=0');
  });

  it('rejects an invalid area code', () => {
    expect(() => layerWhere(banks, { ...cell, code: "12' OR 1=1" }, ctx)).toThrow();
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

describe('valuesWhere', () => {
  it('narrows a layer to some values of a field, quoting each', () => {
    expect(valuesWhere('commodity', ['Coltan', "Wolfram's"])).toBe("commodity IN ('Coltan','Wolfram''s')");
  });
  it('treats an empty value as not recorded', () => {
    expect(valuesWhere('commodity', ['Gold', ''])).toBe("commodity IN ('Gold') OR (commodity IS NULL OR commodity = '')");
    expect(valuesWhere('commodity', [])).toBe('1=0');
  });
  it('refuses a field name that is not a plain word', () => {
    expect(() => valuesWhere('x; DROP', ['a'])).toThrow();
  });
});
describe('On-going projects', () => {
  it('holds the youth agriculture flagship sites, out of Agriculture', () => {
    expect(LAYERS.find((l) => l.key === 'flagships')?.sector).toBe('projects');
    expect(SECTORS.find((s) => s.id === 'projects')?.label).toBe('On-going projects');
    expect(LAYERS.filter((l) => l.sector === 'agriculture').map((l) => l.key)).toEqual(['food-basket', 'coffee-washing', 'tea-factories', 'cooperatives']);
  });
});