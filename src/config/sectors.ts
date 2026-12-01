/**
 * Economic sectors and the GeoHub layers that feed them.
 *
 * A new published layer is one entry in LAYERS. Popups show only the fields in
 * `popupFields`: never add contact or owner fields here (sectors.test.ts guards it).
 */

export type SectorId =
  | 'trade'
  | 'beverage'
  | 'industry'
  | 'finance'
  | 'agriculture'
  | 'tourism'
  | 'transport'
  | 'partners';

export interface PopupField {
  field: string;
  label: string;
}

export interface LayerDef {
  key: string;
  sector: SectorId;
  title: string;
  source: { kind: 'service'; id: number } | { kind: 'foodBasket' };
  nameField: string | null;
  popupFields: PopupField[];
}

export const SECTORS: { id: SectorId; label: string; defaultOn: boolean }[] = [
  { id: 'trade', label: 'Trade & Commerce', defaultOn: true },
  { id: 'industry', label: 'Industry & Manufacturing', defaultOn: true },
  { id: 'agriculture', label: 'Agriculture', defaultOn: true },
  { id: 'finance', label: 'Financial Services', defaultOn: true },
  { id: 'tourism', label: 'Tourism & Hospitality', defaultOn: true },
  { id: 'transport', label: 'Transport & Services', defaultOn: true },
  { id: 'partners', label: 'Development partners', defaultOn: true },
  { id: 'beverage', label: 'Beverage retail', defaultOn: false },
];

/** Sectors in the Mini Youth Request sheet with no published layer yet. */
export const PENDING_SECTORS = [
  'Agriculture: cooperatives, wetlands, flagship projects, YAF',
  'Mining & SEZ',
  'SACCOs & MFIs',
  'Skills & Education',
  'ICT & digital',
  'Health',
  'Infrastructure projects',
  'Green economy',
  'Creative economy',
  'Professional services',
  'Construction',
];

// Admin "sector" is Rwanda's Umurenge, labelled so it is not confused with economic sectors.
const WHERE: PopupField[] = [
  { field: 'district', label: 'District' },
  { field: 'sector', label: 'Admin sector' },
];

const svc = (id: number) => ({ kind: 'service' as const, id });

export const LAYERS: LayerDef[] = [
  // Trade & Commerce
  { key: 'trade-centres', sector: 'trade', title: 'Trade centres', source: svc(15), nameField: 'tradename',
    popupFields: [...WHERE, { field: 'tradecat', label: 'Type' }, { field: 'covered', label: 'Covered' }, { field: 'paved', label: 'Paved' }] },
  { key: 'shopping-centres', sector: 'trade', title: 'Shopping centres & markets', source: svc(14), nameField: 'bld_name',
    popupFields: [...WHERE, { field: 'public_private', label: 'Ownership' }] },
  { key: 'petrol-stations', sector: 'trade', title: 'Petrol stations', source: svc(12), nameField: 'name', popupFields: WHERE },

  // Beverage retail (own chip, off by default: 6,501 points would swamp Trade)
  { key: 'bralirwa', sector: 'beverage', title: 'Bralirwa selling points', source: svc(2), nameField: null,
    popupFields: [...WHERE, { field: 'territory', label: 'Territory' }] },

  // Industry
  { key: 'fda-industries', sector: 'industry', title: 'Food & beverage industries (FDA)', source: svc(4), nameField: 'company_name',
    popupFields: [
      { field: 'category', label: 'Category' },
      { field: 'productname', label: 'Product' },
      { field: 'employee', label: 'Employees' },
      { field: 'start_year', label: 'Started' },
      ...WHERE,
    ] },

  // Finance
  { key: 'banks', sector: 'finance', title: 'Bank branches', source: svc(0), nameField: 'name', popupFields: WHERE },

  // Agriculture
  { key: 'food-basket', sector: 'agriculture', title: 'Food basket sites', source: { kind: 'foodBasket' }, nameField: 'site_name',
    popupFields: [
      { field: 'survey_status', label: 'Survey' },
      { field: 'sector', label: 'Admin sector' },
      { field: 'cell', label: 'Cell' },
      { field: 'area_ha', label: 'Area (ha)' },
      { field: 'seasons', label: 'Seasons' },
      { field: 'crops_a', label: 'Season A crops' },
      { field: 'crops_b', label: 'Season B crops' },
      { field: 'crops_c', label: 'Season C crops' },
      { field: 'irrigation', label: 'Irrigation' },
      { field: 'terraces', label: 'Terraces' },
    ] },

  // Tourism & Hospitality
  { key: 'hotels', sector: 'tourism', title: 'Hotels', source: svc(7), nameField: 'name', popupFields: WHERE },
  { key: 'motels', sector: 'tourism', title: 'Motels', source: svc(9), nameField: 'name', popupFields: WHERE },
  { key: 'restaurants', sector: 'tourism', title: 'Restaurants', source: svc(13), nameField: 'name', popupFields: WHERE },
  { key: 'bars', sector: 'tourism', title: 'Bars', source: svc(1), nameField: 'name', popupFields: WHERE },
  { key: 'coffee-shops', sector: 'tourism', title: 'Coffee shops', source: svc(3), nameField: 'descriptio', popupFields: WHERE },
  { key: 'museums', sector: 'tourism', title: 'Museums', source: svc(10), nameField: 'name', popupFields: WHERE },
  { key: 'historical-sites', sector: 'tourism', title: 'Historical sites', source: svc(6), nameField: 'descriptio',
    popupFields: [...WHERE, { field: 'comments', label: 'About' }] },

  // Transport & Services
  { key: 'garages', sector: 'transport', title: 'Garages & mechanics', source: svc(5), nameField: 'descriptio', popupFields: WHERE },

  // Development partners
  { key: 'ngo-offices', sector: 'partners', title: 'NGO offices', source: svc(11), nameField: 'descriptio',
    popupFields: [...WHERE, { field: 'comments', label: 'About' }] },
  { key: 'international-orgs', sector: 'partners', title: 'International organisations', source: svc(8), nameField: 'descriptio',
    popupFields: [...WHERE, { field: 'comments', label: 'About' }] },
];

export const sectorLabel = (id: SectorId) => SECTORS.find((s) => s.id === id)?.label ?? id;

/**
 * Fields whose raw values are inconsistent in GeoHub (`nO`, `?`, blanks) and are
 * shown through a normalising Arcade expression instead (spec §12).
 */
const NORMALISED_YES_NO: Record<string, string[]> = { 'trade-centres': ['covered', 'paved'] };

const yesNoExpression = (field: string) =>
  `var v = Lower(Trim(DefaultValue($feature.${field}, ''))); ` +
  `IIf(v == 'yes', 'Yes', IIf(v == 'no', 'No', 'Not recorded'))`;

export interface PopupSpec {
  title: string;
  fieldInfos: { fieldName: string; label: string }[];
  expressionInfos: { name: string; title: string; expression: string }[];
  outFields: string[];
}

/** Plain description of a layer's popup; the map turns it into a PopupTemplate. */
export function popupSpec(def: LayerDef): PopupSpec {
  const normalised = new Set(NORMALISED_YES_NO[def.key] ?? []);
  return {
    title: def.nameField ? `{${def.nameField}}` : def.title,
    fieldInfos: def.popupFields.map((f) => ({ fieldName: normalised.has(f.field) ? `expression/${f.field}` : f.field, label: f.label })),
    expressionInfos: [...normalised].map((f) => ({
      name: f,
      title: def.popupFields.find((p) => p.field === f)?.label ?? f,
      expression: yesNoExpression(f),
    })),
    outFields: [...def.popupFields.map((f) => f.field), ...(def.nameField ? [def.nameField] : []), 'district_id'],
  };
}

/** SQL filter for one district. Only a two-digit id is accepted, so a tampered URL cannot inject SQL. */
export function districtWhere(id: string | null): string {
  if (id === null) return '1=1';
  if (!/^\d{2}$/.test(id)) throw new Error(`Invalid district id: ${id}`);
  return `district_id = '${id}'`;
}
