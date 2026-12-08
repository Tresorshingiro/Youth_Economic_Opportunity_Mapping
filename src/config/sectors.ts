import { LEVELS, isAreaCode, type Area, type AreaLevel } from '../data/area';
import { SERVICES_ROOT } from '../lib/portal';

/**
 * Opportunity categories (called "sectors" in the code: SECTORS, SectorId) and the feature layers that feed them.
 * In the interface they are "categories", so they are not confused with Rwanda's administrative sectors.
 *
 * A new published layer is one entry in LAYERS. Popups show only the fields in
 * `popupFields`: never add contact or owner fields here (sectors.test.ts guards it).
 */

export type SectorId =
  | 'trade'
  | 'industry'
  | 'mining'
  | 'finance'
  | 'agriculture'
  | 'tourism'
  | 'transport'
  | 'health'
  | 'education'
  | 'partners'
  | 'projects';

export interface PopupField {
  field: string;
  label: string;
}

export interface LayerDef {
  key: string;
  sector: SectorId;
  title: string;
  /**
   * A layer of a feature service (`service` defaults to Youth_Opportunities), or the food basket sites,
   * which the page turns into points from the FoodBasketSitesJoined service.
   */
  source: { kind: 'service'; id: number; service?: string } | { kind: 'foodBasket' } | { kind: 'flagship' } | { kind: 'cooperative' };
  nameField: string | null;
  popupFields: PopupField[];
  /** Records left out everywhere (counts, map, charts), e.g. closed mines. Plain SQL over the layer's own fields. */
  baseWhere?: string;
  /** For layers joined by name: the deepest admin level they name (default district). Deeper areas filter by location. */
  nameDepth?: AreaLevel;
  /**
   * How a record is tied to a district: 'id' (district_id field, the default), 'name' (only a
   * district name field), or 'point' (no admin fields at all: placed by its coordinates).
   */
  districtJoin?: 'id' | 'name' | 'point';
  /** For layers placed by location: read the position from longitude/latitude fields (default) or the geometry itself. */
  pointsFrom?: 'fields' | 'geometry';
  /** Areas rather than points: drawn as filled outlines with a marker at their centre, never clustered. */
  shape?: 'polygon';
  /** Starts switched off inside its category (one click shows it). */
  defaultHidden?: boolean;
}

/**
 * defaultOn: counted on the overview from the start. Agriculture is not: its 14,000+ sites (food basket plots
 * above all) are mostly rural and would outweigh every other category, so the overview's totals, rates and
 * rankings would mostly measure farmland. It stays one click away in the map legend, and has its own tab.
 */
export const SECTORS: { id: SectorId; label: string; defaultOn: boolean }[] = [
  { id: 'trade', label: 'Trade & Commerce', defaultOn: true },
  { id: 'industry', label: 'Industry & Manufacturing', defaultOn: true },
  { id: 'mining', label: 'Mining', defaultOn: true },
  { id: 'agriculture', label: 'Agriculture', defaultOn: false },
  { id: 'finance', label: 'Financial Services', defaultOn: true },
  { id: 'tourism', label: 'Tourism & Hospitality', defaultOn: true },
  { id: 'health', label: 'Health', defaultOn: true },
  { id: 'education', label: 'Skills & Education', defaultOn: true },
  { id: 'transport', label: 'Transport & Services', defaultOn: true },
  { id: 'partners', label: 'Development partners', defaultOn: true },
  // Government projects and the youth agriculture flagship sites.
  { id: 'projects', label: 'On-going projects', defaultOn: true },
];

/** Sectors in the Mini Youth Request sheet with no published layer yet. */
export const PENDING_SECTORS = [
  'Agriculture: wetlands, YAF projects',
  'Health: pharmacies, Isange One Stop Centres',
  'Microfinance institutions (MFIs)',
  'Skills & Education: other secondary schools, VTCs',
  'ICT & digital',
  'Infrastructure projects',
  'Green economy',
  'Creative economy',
  'Professional services',
  'Construction',
];

// "Sector" here is Rwanda's administrative sector (Umurenge); opportunity groupings are called categories.
const WHERE: PopupField[] = [
  { field: 'district', label: 'District' },
  { field: 'sector', label: 'Sector' },
];

const svc = (id: number, service?: string) => ({ kind: 'service' as const, id, ...(service ? { service } : {}) });

/** Feature services besides Youth_Opportunities, on the GeoHub server. */
const HOSTED = `${SERVICES_ROOT}/Hosted`;
export const EXTRA_SERVICES = {
  mining: `${HOSTED}/RW_Mining_Register_Admin/FeatureServer`,
  healthCentres: `${HOSTED}/HealthCenters/FeatureServer`,
  healthPosts: `${HOSTED}/HealthPosts/FeatureServer`,
  /** Private clinics (layer 2) and district hospitals (layer 5); the proxy opens no other layer of this service. */
  healthDetect: `${SERVICES_ROOT}/Detect_Mining/FeatureServer`,
  foodBasket: `${HOSTED}/FoodBasketSitesJoined/FeatureServer`,
  /** Youth agriculture flagship sites: table 29, no coordinates (shown as the sector or district each names). */
  flagships: `${HOSTED}/agriculture_flagship_project/FeatureServer`,
  /**
   * Agriculture (mostly livestock) cooperatives, layer 0. Read once and drawn from its x/y fields: its point
   * geometry is shifted (see data/cooperatives.ts). Contact and bank fields are never requested.
   */
  cooperatives: `${HOSTED}/Agriculture_Cooperatives/FeatureServer`,
  /** Coffee washing stations (MINICOM / OCIR surveys); positions in the geometry only, some rows without a district. */
  coffee: `${HOSTED}/Coffee_Washing_Stations/FeatureServer`,
  /** Tea factories (19 points): district to village names; its contact field is never requested. */
  tea: `${HOSTED}/Tea_Factory/FeatureServer`,
  /** Coffee trees per administrative sector, 2015 (416 sector outlines): a context figure, not opportunity sites. */
  coffeeTrees: `${HOSTED}/Coffee_trees_per_Sector/FeatureServer`,
  /** Markets (320 points; coordinates rounded to 0.01°, province/district names only). */
  markets: `${HOSTED}/markets/FeatureServer`,
  /** Industrial parks and special economic zones (MINICOM): 11 outlines, layer 10, district names only. */
  industrialParks: `${HOSTED}/Industrial_parks/FeatureServer`,
  /** Village outlines with their names and codes: the source of every area below district level. */
  boundaries: `${HOSTED}/Rwanda_Village_to_Province_Administrative_Boundaries/FeatureServer`,
  /** TVET schools (layer 2, filtered) and universities (layer 4); published outside Hosted/. */
  education: `${SERVICES_ROOT}/Education_Facilities/FeatureServer`,
  /** Unemployed job seekers per village, all ages and youth, by sector sought (layer 9). */
  jobSeekers: `${HOSTED}/Village_Unemployed_Job_Seekers/FeatureServer`,
  /** Umurenge SACCO locations (layer 0, 404 points): district, sector and province names only. */
  saccos: `${HOSTED}/Umurenge_SACCO_Location/FeatureServer`,
  /** Government projects (layer 20): one point per project and district it runs in; the district is named, the point is not the site. */
  govProjects: `${HOSTED}/Government_Project/FeatureServer`,
} as const;
const OPPORTUNITIES = `${HOSTED}/Youth_Opportunities/FeatureServer`;

/** Proxy path of a service layer. */
export function layerPath(def: LayerDef): string {
  if (def.source.kind !== 'service') throw new Error(`${def.key} is not a service layer`);
  return `${def.source.service ?? OPPORTUNITIES}/${def.source.id}`;
}

export const LAYERS: LayerDef[] = [
  // Trade & Commerce
  { key: 'trade-centres', sector: 'trade', title: 'Trade centres', source: svc(15), nameField: 'tradename',
    popupFields: [...WHERE, { field: 'tradecat', label: 'Type' }, { field: 'covered', label: 'Covered' }, { field: 'paved', label: 'Paved' }] },
  { key: 'shopping-centres', sector: 'trade', title: 'Shopping centres', source: svc(14), nameField: 'bld_name',
    popupFields: [...WHERE, { field: 'public_private', label: 'Ownership' }] },
  // Markets: names only for province and district, so placed by location.
  { key: 'markets', sector: 'trade', title: 'Markets', source: svc(0, EXTRA_SERVICES.markets), nameField: 'market', districtJoin: 'point',
    popupFields: [{ field: 'admin1', label: 'Province' }, { field: 'admin2', label: 'District' }] },
  { key: 'petrol-stations', sector: 'trade', title: 'Petrol stations', source: svc(12), nameField: 'name', popupFields: WHERE },
  // Bralirwa selling points are shops, so they sit under Trade. They start hidden: 6,501 points would swamp the rest.
  { key: 'bralirwa', sector: 'trade', title: 'Bralirwa selling points', source: svc(2), nameField: null, defaultHidden: true,
    popupFields: [...WHERE, { field: 'territory', label: 'Territory' }] },

  // Industry & Manufacturing
  // Industrial parks and special economic zones: areas, tied to districts by name.
  { key: 'industrial-parks', sector: 'industry', title: 'Industrial parks & SEZs', source: svc(10, EXTRA_SERVICES.industrialParks), nameField: 'name',
    districtJoin: 'name', shape: 'polygon',
    popupFields: [
      { field: 'detail_lu2', label: 'Type' },
      { field: 'area_ha', label: 'Area (ha)' },
      { field: 'district', label: 'District' },
      { field: 'source', label: 'Source' },
    ] },
  { key: 'fda-industries', sector: 'industry', title: 'Food & beverage industries (FDA)', source: svc(4), nameField: 'company_name', districtJoin: 'name', nameDepth: 'village',
    popupFields: [
      { field: 'category', label: 'Category' },
      { field: 'productname', label: 'Product' },
      { field: 'employee', label: 'Employees' },
      { field: 'start_year', label: 'Started' },
      ...WHERE,
    ] },
  // Mining: registered mine sites (Rwanda Mining Board register). Known illegal, closed and abandoned sites are left out:
  // they are not opportunities. The company field is left out too (it can be a person's name).
  { key: 'mining-sites', sector: 'mining', title: 'Mining sites', source: svc(1, EXTRA_SERVICES.mining), nameField: 'name',
    districtJoin: 'name', nameDepth: 'sector',
    baseWhere: "kind = 'RMB mine site' AND (status IS NULL OR status NOT IN ('Closed', 'Abandoned'))",
    popupFields: [
      { field: 'commodity', label: 'Mineral' },
      { field: 'mine_type', label: 'Working' },
      { field: 'status', label: 'Status' },
      ...WHERE,
    ] },

  // Finance
  { key: 'banks', sector: 'finance', title: 'Bank branches', source: svc(0), nameField: 'name', popupFields: WHERE },
  // Umurenge SACCOs (404 points): district and sector names only, no codes. Tied to districts by name; below district
  // level by location (some sector names are misspelt, e.g. "Mageregere").
  { key: 'saccos', sector: 'finance', title: 'Umurenge SACCOs', source: svc(0, EXTRA_SERVICES.saccos), nameField: 'sacco_name', districtJoin: 'name',
    popupFields: WHERE },

  // Agriculture
  { key: 'food-basket', sector: 'agriculture', title: 'Food basket sites', source: { kind: 'foodBasket' }, nameField: 'site_name',
    popupFields: [
      { field: 'survey_status', label: 'Survey' },
      { field: 'managed_by', label: 'Managed by' },
      { field: 'sector', label: 'Sector' },
      { field: 'cell', label: 'Cell' },
      { field: 'area_ha', label: 'Area (ha)' },
      { field: 'seasons', label: 'Seasons' },
      { field: 'crops_a', label: 'Season A crops' },
      { field: 'crops_b', label: 'Season B crops' },
      { field: 'crops_c', label: 'Season C crops' },
    ] },
  // Coffee washing stations: placed by location (8 of 207 have no district name; positions are in the geometry only).
  { key: 'coffee-washing', sector: 'agriculture', title: 'Coffee washing stations', source: svc(0, EXTRA_SERVICES.coffee), nameField: 'name',
    districtJoin: 'point', pointsFrom: 'geometry',
    popupFields: [
      { field: 'status', label: 'Status' },
      { field: 'coffee_var', label: 'Coffee variety' },
      { field: 'water_sour', label: 'Water source' },
      { field: 'capture', label: 'Surveyed' },
      ...WHERE,
      { field: 'cell', label: 'Cell' },
    ] },
  // Tea factories: tied to districts by name (district down to village); contact_information is never requested.
  { key: 'tea-factories', sector: 'agriculture', title: 'Tea factories', source: svc(0, EXTRA_SERVICES.tea), nameField: 'factory_name',
    districtJoin: 'name', nameDepth: 'village',
    popupFields: [{ field: 'creation_date', label: 'Founded' }, ...WHERE, { field: 'cell', label: 'Cell' }] },
  // Agriculture cooperatives: read once and cleaned in the browser (subtotal rows dropped, positions from x/y).
  { key: 'cooperatives', sector: 'agriculture', title: 'Agriculture cooperatives', source: { kind: 'cooperative' }, nameField: 'name',
    popupFields: [
      { field: 'activity', label: 'Activity' },
      { field: 'members', label: 'Members' },
      { field: 'women', label: 'Women' },
      { field: 'men', label: 'Men' },
      { field: 'founded', label: 'Founded' },
      { field: 'status', label: 'Status' },
      ...WHERE,
    ] },
  // Youth agriculture flagship sites: a table without coordinates, shown as the sector (or district) each site names.
  // One feature per place; the popup lists the sites in it.
  // Government projects by ministry: a point per project and district. Projects with no district ("Not specified",
  // national programmes) are left off the map and the counts, and listed apart on the tab.
  { key: 'gov-projects', sector: 'projects', title: 'Government projects', source: svc(20, EXTRA_SERVICES.govProjects), nameField: 'project_name',
    districtJoin: 'name', baseWhere: "district <> 'Not specified'",
    popupFields: [{ field: 'ministry', label: 'Ministry' }, { field: 'budget_agency', label: 'Budget agency' }, { field: 'district', label: 'District' }] },
  { key: 'flagships', sector: 'projects', title: 'Youth agri flagship sites', source: { kind: 'flagship' }, nameField: 'title',
    popupFields: [
      { field: 'place', label: 'Where' },
      { field: 'precision', label: 'Location' },
      { field: 'count', label: 'Flagship sites' },
      { field: 'youth_jobs', label: 'Youth members / jobs' },
    ] },

  // Health
  { key: 'health-centres', sector: 'health', title: 'Health centres', source: svc(1, EXTRA_SERVICES.healthCentres), nameField: 'facility_name',
    popupFields: [{ field: 'type', label: 'Type' }, ...WHERE] },
  { key: 'health-posts', sector: 'health', title: 'Health posts', source: svc(1, EXTRA_SERVICES.healthPosts), nameField: 'facility_name',
    popupFields: [{ field: 'type', label: 'Type' }, ...WHERE] },
  // Hospitals and clinics: from the Detect_Mining service, which carries admin codes; its risk fields are not shown.
  { key: 'hospitals', sector: 'health', title: 'District hospitals', source: svc(5, EXTRA_SERVICES.healthDetect), nameField: 'facility_name',
    popupFields: [{ field: 'type', label: 'Type' }, ...WHERE] },
  { key: 'clinics', sector: 'health', title: 'Private clinics', source: svc(2, EXTRA_SERVICES.healthDetect), nameField: 'facility_name',
    popupFields: [{ field: 'type', label: 'Type' }, ...WHERE] },

  // Skills & Education (Education_Facilities). Layer 2 holds every secondary school: TVET schools only.
  // Its code fields come from a faulty spatial join (Kanyinya coded 1101), so it is filtered by names.
  { key: 'tvet-schools', sector: 'education', title: 'TVET schools', source: svc(2, EXTRA_SERVICES.education), nameField: 'school_name',
    districtJoin: 'name', nameDepth: 'village', baseWhere: "school_category = 'TVET'",
    popupFields: [
      { field: 'school_status', label: 'Status' },
      { field: 'tvet_students_total', label: 'TVET students' },
      ...WHERE,
    ] },
  // Universities: no admin fields, placed by location.
  { key: 'universities', sector: 'education', title: 'Universities & higher education', source: svc(4, EXTRA_SERVICES.education), nameField: 'descriptio',
    districtJoin: 'point', popupFields: [{ field: 'category', label: 'Type' }] },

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
  { key: 'garages', sector: 'transport', title: 'Garages & mechanics', source: svc(5), nameField: 'descriptio', districtJoin: 'point',
    popupFields: [{ field: 'category', label: 'Type' }] },

  // Development partners
  { key: 'ngo-offices', sector: 'partners', title: 'NGO offices', source: svc(11), nameField: 'descriptio',
    popupFields: [...WHERE, { field: 'comments', label: 'About' }] },
  { key: 'international-orgs', sector: 'partners', title: 'International organisations', source: svc(8), nameField: 'descriptio',
    popupFields: [...WHERE, { field: 'comments', label: 'About' }] },
];

export const sectorLabel = (id: SectorId) => SECTORS.find((s) => s.id === id)?.label ?? id;

/**
 * Fields whose raw values are inconsistent in the source data (`nO`, `?`, blanks) and are
 * shown through a normalising Arcade expression instead (spec §12).
 */
const yesNoExpression = (field: string) =>
  `var v = Lower(Trim(DefaultValue($feature.${field}, ''))); ` +
  `IIf(v == 'yes', 'Yes', IIf(v == 'no', 'No', 'Not recorded'))`;

/** Coffee washing station status, spelt several ways ("Underconstructio", "Fonctional", blanks). */
const stationStatusExpression = (field: string) =>
  `var v = Lower(Trim(DefaultValue($feature.${field}, ''))); ` +
  `When(Find('constru', v) > -1, 'Under construction', Find('nctional', v) > -1, 'Functional', v == '', 'Not recorded', Proper(v))`;

/** Per layer: field -> Arcade expression that shows it consistently. */
const NORMALISED: Record<string, Record<string, (field: string) => string>> = {
  'trade-centres': { covered: yesNoExpression, paved: yesNoExpression },
  'coffee-washing': { status: stationStatusExpression },
};

export interface PopupSpec {
  title: string;
  fieldInfos: { fieldName: string; label: string }[];
  expressionInfos: { name: string; title: string; expression: string }[];
  outFields: string[];
}

/** Plain description of a layer's popup; the map turns it into a PopupTemplate. */
export function popupSpec(def: LayerDef): PopupSpec {
  const exprs = NORMALISED[def.key] ?? {};
  const normalised = new Set(Object.keys(exprs));
  return {
    title: def.nameField ? `{${def.nameField}}` : def.title,
    fieldInfos: def.popupFields.map((f) => ({ fieldName: normalised.has(f.field) ? `expression/${f.field}` : f.field, label: f.label })),
    expressionInfos: [...normalised].map((f) => ({
      name: f,
      title: def.popupFields.find((p) => p.field === f)?.label ?? f,
      expression: exprs[f](f),
    })),
    outFields: [...def.popupFields.map((f) => f.field), ...(def.nameField ? [def.nameField] : []), ...((def.districtJoin ?? 'id') === 'id' ? ['district_id'] : [])],
  };
}

/** SQL filter for one district. Only a two-digit id is accepted, so a tampered URL cannot inject SQL. */
export function districtWhere(id: string | null): string {
  if (id === null) return '1=1';
  if (!/^\d{2}$/.test(id)) throw new Error(`Invalid district id: ${id}`);
  return `district_id = '${id}'`;
}

export interface WhereContext {
  /** District id -> name. */
  names: Map<string, string>;
  /** Layer key -> district id -> object ids, for layers placed by location. */
  pointIds: Map<string, Map<string, number[]>>;
  /** Layer key -> object ids inside the picked area, for layers that can only be filtered by location there. */
  spatialIds?: Map<string, number[]>;
}

/** Field that holds each level's code, for layers with admin codes. */
const CODE_FIELD: Record<Exclude<AreaLevel, 'province'>, string> = {
  district: 'district_id', sector: 'sector_id', cell: 'cell_id', village: 'village_id',
};

/** Whether this layer can only be filtered to the area by location (it has no codes or names that deep). */
export function needsSpatial(def: LayerDef, level: AreaLevel): boolean {
  const depth = LEVELS.indexOf(level);
  const join = def.districtJoin ?? 'id';
  // Cooperatives carry district and sector codes; a cell or village goes by the points inside its outline.
  if (def.source.kind === 'cooperative') return depth > LEVELS.indexOf('sector');
  if (def.source.kind !== 'service' || join === 'id') return false;
  if (join === 'point') return depth > LEVELS.indexOf('district');
  return depth > LEVELS.indexOf(def.nameDepth ?? 'district');
}

/** A name as an SQL string literal; null when it holds characters no place name has. */
function sqlName(name: string | undefined): string | null {
  if (!name || !/^[\p{L}\d .,'()/-]+$/u.test(name)) return null;
  return `'${name.toUpperCase().replace(/'/g, "''")}'`;
}

const idList = (ids: number[]) => (ids.length ? `objectid IN (${ids.map((n) => Math.trunc(Number(n))).join(',')})` : '1=0');

/** SQL filter for one area (or all of Rwanda) that this particular layer can run. */
/** Records whose `field` is one of `values` ('' for not recorded); field names are checked, values quoted. */
export function valuesWhere(field: string, values: string[]): string {
  if (!/^\w+$/.test(field)) throw new Error(`Invalid field: ${field}`);
  const named = values.filter((v) => v !== '').map((v) => `'${v.replace(/'/g, "''")}'`);
  const parts = [...(named.length ? [`${field} IN (${named.join(',')})`] : []), ...(values.includes('') ? [`(${field} IS NULL OR ${field} = '')`] : [])];
  return parts.length ? parts.join(' OR ') : '1=0';
}

export function layerWhere(def: LayerDef, area: Area | null, ctx: WhereContext): string {
  const part = areaPart(def, area, ctx);
  if (!def.baseWhere) return part;
  return part === '1=1' ? def.baseWhere : `(${def.baseWhere}) AND (${part})`;
}

function areaPart(def: LayerDef, area: Area | null, ctx: WhereContext): string {
  if (area === null) return '1=1';
  if (!isAreaCode(area.code)) throw new Error(`Invalid area code: ${area.code}`);
  const { code, level } = area;
  if (needsSpatial(def, level)) return idList(ctx.spatialIds?.get(def.key) ?? []);
  const join = def.districtJoin ?? 'id';
  if (join === 'id') return level === 'province' ? `district_id LIKE '${code}%'` : `${CODE_FIELD[level]} = '${code}'`;
  if (join === 'point') return idList(area.districtIds.flatMap((d) => ctx.pointIds.get(def.key)?.get(d) ?? []));
  // By name: the district, then each level below it that the layer names (names repeat across districts).
  if (level === 'province') {
    const names = area.districtIds.map((d) => sqlName(ctx.names.get(d))).filter((n): n is string => !!n);
    return names.length ? `UPPER(district) IN (${names.join(',')})` : '1=0';
  }
  const clauses: string[] = [];
  for (const l of ['district', 'sector', 'cell', 'village'] as const) {
    if (LEVELS.indexOf(l) > LEVELS.indexOf(level)) break;
    const name = sqlName(l === 'district' ? ctx.names.get(code.slice(0, 2)) ?? area.names.district : area.names[l]);
    if (!name) return '1=0';
    clauses.push(`UPPER(${l}) = ${name}`);
  }
  return clauses.join(' AND ');
}