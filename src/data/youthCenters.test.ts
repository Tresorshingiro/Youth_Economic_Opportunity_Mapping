import { describe, expect, it } from 'vitest';
import { parseActivities, parseCentres, programmeKey, reportingYears, summarizeCentres, themeOf, yearLabel } from './youthCenters';

// Centres as published, duplicates and a mistyped latitude included.
const CENTRE_ROWS = [
  { globalid: '{A}', name: 'Kimisagara', province: 'City of Kigali', district: 'Nyarugenge', sector: 'Kimisagara', lonitude: 30.05, latitude: -1.947 },
  { globalid: '{B}', name: 'AGR Gikondo', province: 'City of Kigali', district: 'Kicukiro', sector: 'Gikondo' },
  { globalid: '{C}', name: 'Gatsibo', province: 'Estern Province', district: 'Gatsibo', sector: 'Rwimbogo', lonitude: 30.63, latitude: -1.55 },
  { globalid: '{D}', name: 'Kimisagara', province: 'Kigali', district: 'Nyarugenge', sector: 'Kimisagara', lonitude: 30.05, latitude: -1.9475 },
  { globalid: '{E}', name: 'AGR Gikondo', province: 'Kigali', district: 'Kicukiro', sector: 'Gikondo', lonitude: 30.08, latitude: 198 },
  { globalid: '{F}', name: 'Gatsibo', province: 'East', district: 'Gatsibo', sector: 'Kiramuruzi' },
];

describe('parseCentres', () => {
  it('keeps each centre once, drops impossible positions and maps every id to the centre kept', () => {
    const { centres, alias } = parseCentres(CENTRE_ROWS);
    expect(centres.map((c) => c.name)).toEqual(['AGR Gikondo', 'Gatsibo', 'Kimisagara']);
    expect(centres.find((c) => c.name === 'AGR Gikondo')).toMatchObject({ lat: null, lon: null, province: 'Kigali' });
    expect(centres.find((c) => c.name === 'Gatsibo')!.province).toBe('Eastern');
    expect(alias.get('{D}')).toBe('{A}');
    expect(alias.get('{F}')).toBe('{C}');
  });
});

describe('programmes', () => {
  it('merges spelling variants', () => {
    expect(programmeKey('IPC & Peer Education')).toBe(programmeKey('IPC and Peer Education'));
    expect(programmeKey('HIV Positive(VCT)')).toBe(programmeKey('HIV Positive (VCT)'));
    expect(programmeKey('Trainings on entrepreneurship and job creation')).toBe(programmeKey('Training on Entrepreneurship and Job Creation'));
    expect(programmeKey('Job desk beneficiaries')).toBe(programmeKey('Job Desk Beneficiaries'));
    expect(programmeKey('Sports and Entretainment Attendances')).toBe(programmeKey('Sports and Entertainment Attendances'));
    expect(programmeKey('Youth_Friendly_Centers_Visitors')).toBe(programmeKey('Youth Friendly Centres Visitors'));
  });
  it('gives the programmes found in the live reports a theme', () => {
    const t = (n: string) => themeOf(programmeKey(n));
    expect(['Hepatitis B&C', 'Blood Type Test', 'Family Planning', 'VCT Services'].map(t)).toEqual(['health', 'health', 'health', 'health']);
    expect(['Hospitality', 'shoes Making School', 'Business Competition and Innovation', 'Vocational_Trainings'].map(t)).toEqual(['skills', 'skills', 'skills', 'skills']);
    expect(['Behavior Change Communication/Anti-Drugs Abuse', 'Outreach_Communications'].map(t)).toEqual(['learning', 'learning']);
    expect(t('Contemporary Dance Class')).toBe('culture');
    expect(t('Talent Competition and Innovation')).toBe('culture');
    expect(t('Other Activities')).toBe('other');
  });
  it('matches a report to its centre by name when its parent id is not on the list', () => {
    const { centres, alias } = parseCentres(CENTRE_ROWS);
    const [a] = parseActivities([{ parentglobalid: '{ZZZ}', youth_center: 'Kimisagara', activity: 'Video Shows', male: 1, female: 1 }], alias, centres);
    expect(a.centreId).toBe('{A}');
  });
  it('groups programmes into themes', () => {
    const t = (n: string) => themeOf(programmeKey(n));
    expect(t('Youth Friendly Centres Visitors')).toBe('visits');
    expect(t('ICT and Computer Skills Training')).toBe('skills');
    expect(t('Job Desk Beneficiaries')).toBe('skills');
    expect(t('Sewing/Tailoring/Knitting')).toBe('skills');
    expect(t('Arts and Handcrafts')).toBe('skills');
    expect(t('Counseled and Tested (VCT)')).toBe('health');
    expect(t('Pregnancy Test')).toBe('health');
    expect(t('Sports and Entertainment Attendances')).toBe('culture');
    expect(t('Modern Music Troups')).toBe('culture');
    expect(t('Youth Mobilization and Civic Education')).toBe('learning');
    expect(t('Library Services')).toBe('learning');
  });
  it('labels fiscal years', () => {
    expect(yearLabel('2023-2024')).toBe('2023–24');
  });
});

describe('summarizeCentres', () => {
  const { centres, alias } = parseCentres(CENTRE_ROWS);
  const acts = parseActivities([
    { parentglobalid: '{A}', youth_center: 'Kimisagara', activity: 'Youth Friendly Centres Visitors', male: 100, female: 80, total: 175, month_inte: 1, quarter: 'Quarter 1', year: '2023-2024' },
    { parentglobalid: '{D}', youth_center: 'Kimisagara', activity: 'IPC & Peer Education', male: 10, female: 20, month_inte: 2, quarter: 'Quarter 1', year: '2023-2024' },
    { parentglobalid: '{A}', youth_center: 'Kimisagara', activity: 'IPC and Peer Education', male: 5, female: 5, month_inte: 7, quarter: 'Quarter 3', year: '2023-2024' },
    { parentglobalid: '{C}', youth_center: 'Gatsibo', activity: 'Handcraft Showroom', total: 40, month_inte: 1, quarter: 'Quarter 1', year: '2023-2024' },
    { parentglobalid: '{C}', youth_center: 'Gatsibo', activity: 'HIV Positive (VCT)', male: 1, female: 2, total: 3, month_inte: 1, quarter: 'Quarter 1', year: '2023-2024' },
    { parentglobalid: '{C}', youth_center: 'Gatsibo', activity: 'Counseled and Tested (VCT)', male: 30, female: 20, month_inte: 1, quarter: 'Quarter 1', year: '2023-2024' },
    { parentglobalid: '{A}', youth_center: 'Kimisagara', activity: 'Video Shows', male: 9, female: 9, month_inte: 1, quarter: 'Quarter 1', year: '2024-2025' },
    { parentglobalid: '{A}', youth_center: 'Kimisagara', activity: null, male: 9, year: '2023-2024' },
  ], alias);

  it('counts attendances (not health results), with male + female first and the total when sex is missing', () => {
    const s = summarizeCentres(acts, centres, '2023-2024', null);
    expect(s.total).toBe(180 + 30 + 10 + 40 + 50);
    expect(s.male).toBe(100 + 10 + 5 + 30);
    expect(s.health.counselledTested).toBe(50);
    expect(s.health).not.toHaveProperty('positive');
    expect(s.byProgramme.find((p) => /peer/i.test(p.name))!.total).toBe(40);
    expect(s.byMonth[0]).toEqual({ month: 'Jul', male: 130, female: 100, other: 40 });
    expect(s.centresReporting).toBe(2);
  });

  it('keeps to the centres given, through duplicate ids', () => {
    const s = summarizeCentres(acts, centres, '2023-2024', new Set(['{A}']));
    expect(s.total).toBe(220);
    expect(s.byCentre).toEqual([{ id: '{A}', name: 'Kimisagara', total: 220, male: 115, female: 105 }]);
    expect(s.health.counselledTested).toBe(0);
  });

  it('counts health services for the centres given only', () => {
    expect(summarizeCentres(acts, centres, '2023-2024', new Set(['{C}'])).health.counselledTested).toBe(50);
  });

  it('lists reporting years with the quarters each covers (rows without a programme are dropped)', () => {
    expect(reportingYears(acts)).toEqual([
      { year: '2023-2024', label: '2023–24', rows: 6, quarters: ['Q1', 'Q3'] },
      { year: '2024-2025', label: '2024–25', rows: 1, quarters: ['Q1'] },
    ]);
  });
});
