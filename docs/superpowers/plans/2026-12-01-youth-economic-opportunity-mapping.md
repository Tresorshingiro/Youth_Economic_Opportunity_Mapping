# Youth Economic Opportunity Mapping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in web app for GeoHub staff with two linked map and chart pages: Youth Demographics and Economic Opportunity Mapping. Data is read live from GeoHub, plus a bundled food basket snapshot.

**Architecture:** React + TS SPA (Vite) talking only to its own origin. A Node access server holds the GeoHub token in a signed HttpOnly cookie and proxies an allowlist of feature-service paths. It also serves the bundled food basket GeoJSON to signed-in sessions. Data shaping lives in pure, unit-tested modules (`src/data/*`). Pages compose `@arcgis/core` maps and ECharts charts around a shared district selection kept in the URL.

**Tech Stack:** React 18, TypeScript 5, Vite 5, Tailwind 3, `@arcgis/core` 4.31+, ECharts 5 (SVG renderer), `lucide-react`, `react-router-dom` 7, Vitest + Testing Library, Node 20+ (`node:http`, no framework).

**Spec:** `docs/superpowers/specs/2026-12-01-youth-economic-opportunity-design.md`

## Global Constraints

- The GeoHub token never reaches the browser: not in JSON bodies, URLs, localStorage or JS-readable cookies.
- Proxy upstream: `https://gh.space.gov.rw/server`. The only allowed paths are `/rest/info` and `/rest/services/Hosted/(youth_district|Youth_Opportunities)/FeatureServer(/…)`. Everything else returns 403.
- Popups use field allowlists only, never `outFields: ['*']` in a popup.
- FDA fields never displayed: `representative`, `contact_email`, `contact_phone`, `tel_no`, `name_of_owner`, `registration_certificate_no`, `position`.
- Food basket fields never written to the GeoJSON: `contact_name`, `phone`, `respondent_name`, `username`, `creator`, `editor`, `created_user`, `last_edited_user`, all GUIDs and dates.
- Join everything on `district_id` (2-digit string, e.g. `"12"`), never on district names.
- Accent `#2563eb`. Scale `#eef2ff #93b4fd #3b82f6 #2563eb #1e40af`. Light surface `#f7f8fa`, cards white. Light is the default theme and there's a dark toggle.
- Header copy: "Ministry of Youth and Arts" / "Youth Economic Opportunity Mapping". Logo: `src/assets/coat-of-arms.png` (copied from `C:\Users\Tresor\Downloads\Coat.png`).
- Dev URL `http://localhost:5173`. Production server port `4180`.
- ArcGIS returns errors as **HTTP 200 with `{error:{code}}`**. Codes 498/499 mean the session has expired.

## Review Focus

1. **Session expires mid-use:** the upstream returns 200 + `{error:{code:498}}` or 401. The user should land on `/login?next=…` with "Your session expired", not on a blank map. Pinned in Task 4 (`arcgisJson` throws `AuthExpiredError`) and Task 7 (redirect).
2. **Tampered URL `?district=12' OR 1=1`:** the selection is ignored, with no query injection. Pinned in Task 7 (`parseDistrictParam`) and Task 6 (`districtWhere`).
3. **One layer fails or times out:** only that layer's chip shows a warning, and the totals and the other charts still render. Pinned in Task 6 (`aggregate` with a `failed` status).
4. **Selected district has no records for a sector:** show "No records mapped in Nyamasheke" in the coverage chart, not just a zero bar. Pinned in Task 6 (`coverage`).
5. **CSV district spellings don't match the youth layer (31 vs 30):** the script reports it, and joins never depend on names. Pinned in Task 3 (`deriveDistrictId` + mismatch report).

---

### Task 1: Scaffold, theme tokens, formatting

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `src/main.tsx`, `src/index.css`, `src/theme.tsx`, `src/lib/format.ts`, `src/assets/coat-of-arms.png`, `src/assets/fonts/Inter-*.woff2`, `.env.example`, `vitest.config.ts`, `src/test/setup.ts`
- Test: `src/lib/format.test.ts`

**Interfaces:**
- Produces: `fmt(n: number): string` (en-US grouping, `312340 → "312,340"`). `compact(n: number): string` (`312340 → "312.3k"`, `3638531 → "3.64M"`). `pct(part: number, whole: number, digits = 1): string` (`whole 0 → "–"`). `ThemeProvider`, `useTheme(): {mode:'light'|'dark', toggle()}`, `ThemeToggle`. `COLORS[mode]` with keys `surface, card, ink, ink2, muted, grid, axis, accent, accentScale: string[5]`. `SECTOR_COLORS: Record<SectorId,{light:string,dark:string}>` (ids defined in Task 6; values: trade `#2563eb`, beverage `#64748b`, industry `#f59e0b`, finance `#7c3aed`, agriculture `#16a34a`, tourism `#e11d48`, transport `#0891b2`, partners `#db2777`).

- [ ] **Step 1:** `git init`. Commit `.gitignore` (already present) and the docs.
- [ ] **Step 2:** Scaffold Vite React-TS. Add the deps from Tech Stack. Configure Vitest (jsdom, `src/test/setup.ts` imports jest-dom). In `vite.config.ts`, set dev `server.port = 5173` and `strictPort: true`. Copy the logo. Self-host Inter 400/500/600/700.
- [ ] **Step 3: Write failing tests** `format.test.ts`: `fmt(312340) === "312,340"`, `compact(312340) === "312.3k"`, `compact(3638531) === "3.64M"`, `compact(950) === "950"`, `pct(1909676, 3638531) === "52.5%"`, `pct(1, 0) === "–"`.
- [ ] **Step 4:** `npx vitest run src/lib/format.test.ts` → FAIL (module missing).
- [ ] **Step 5:** Implement `format.ts`. Implement `theme.tsx` modelled on `School_report/dashboard/src/theme.tsx` (stored choice → `<html data-theme>`, but the default is **light**, not system). CSS variables in `index.css` for both themes. Tailwind reads them (`colors: { accent: 'var(--accent)' … }`).
- [ ] **Step 6:** `npx vitest run` → PASS. `npx tsc -b` → no errors.
- [ ] **Step 7:** Commit `feat: scaffold app, theme tokens and number formatting`.

### Task 2: Access server (auth, allowlisted proxy, protected data)

**Files:**
- Create: `server/access.mjs`, `server/index.mjs`, `server/data/.gitkeep`
- Modify: `vite.config.ts` (dev middleware plugin that mounts `createAccessMiddleware()`)
- Test: `server/access.test.mjs`

**Interfaces:**
- Produces: `createAccessMiddleware({ fetchImpl = fetch, dataDir = 'server/data' } = {}) => (req,res,next)`. Routes:
  - `POST /api/auth/login {username,password}` → 200 `{authenticated:true,user:{username,fullName}}` or 400/401 `{error}`
  - `GET /api/auth/session` → `{authenticated:boolean,user?}`
  - `POST /api/auth/logout` → `{authenticated:false}`
  - `ANY /api/portal/srv/<path>` → proxied to `SERVER_URL/<path>` with `token` and `Referer` attached when `<path>` matches the allowlist. 403 otherwise. 401 `{error:'Not signed in'}` without a session.
  - `GET /api/data/food-basket` → streams `dataDir/food-basket.geojson` (`application/geo+json`) or 401 without a session.
- Port from `Projects/Agriculture-and-Livestock/server/access-server.js`: `generatePortalToken`, `hydrateUser`, cookie sign/unsign, `requestOrigin`, `wantSecureCookie`. Cookie name `yeom_session`. **Drop** body rewriting, frame-header stripping and portal-asset routes. Bodies pass through unchanged, except that `set-cookie`, `strict-transport-security`, `content-encoding`, `content-length` and `transfer-encoding` are not forwarded.

- [ ] **Step 1: Write failing tests** (call the middleware with a fake req/res and stubbed `fetchImpl`):
  - `login without password → 400 "Enter your GeoHub username and password."`
  - `login success sets HttpOnly cookie yeom_session and the response body has no "token" key`
  - `proxy without session → 401`
  - `proxy /api/portal/srv/rest/services/Hosted/Other/FeatureServer → 403` (even when signed in)
  - `proxy allowed path forwards token as query param and Referer = request origin`, and the caller-supplied `token` query param is replaced
  - `food-basket without session → 401`. With a session it returns 200 with content-type `application/geo+json`.
  - `tampered cookie signature → treated as signed out`
- [ ] **Step 2:** `npx vitest run server/access.test.mjs` → FAIL.
- [ ] **Step 3:** Implement `server/access.mjs`. Allowlist regex: `^/rest/info$|^/rest/services/Hosted/(youth_district|Youth_Opportunities)/FeatureServer(/.*)?$`. Implement `server/index.mjs`: `node:http` on `PORT||4180`, serves `dist/` with an SPA fallback, mounts the middleware first. Add `"start": "node server/index.mjs"`. Add the dev plugin to `vite.config.ts`.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Manual check: `npm run dev`, then `curl -X POST localhost:5173/api/auth/login` with real credentials. Then `curl -b cookie localhost:5173/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5?f=json` → returns the layer JSON with `"name":"youth_district_population"`.
- [ ] **Step 6:** Commit `feat: access server with allowlisted GeoHub proxy`.

### Task 3: Food basket conversion script

**Files:**
- Create: `scripts/food-basket-lib.mjs`, `scripts/build-food-basket.mjs`, `scripts/food-basket-codes.json` (`{}` per field for now), `server/data/food-basket.geojson` (generated, committed)
- Test: `scripts/food-basket-lib.test.mjs`

**Interfaces:**
- Produces (lib): `deriveDistrictId(row): string|null` (first 2 digits of `sector_id`, else null). `normaliseSeasons(s): string[]` (`"B,A,C" → ["A","B","C"]`, `"" → []`). `translateCrops(list: string): string[]`. `labelCode(field, value, codes): string|null` (`"" → null`, unknown → `"Code 6"`, `"1,3"` → joined labels). `toFeature(row, codes): GeoJSON.Feature|null` (null when `todelete === 'yes'`). `buildCollection(rows, codes, knownDistrictIds: Set<string>) → { collection, report: { kept, dropped, unknownDistricts: string[] } }`.
- Feature properties (exact): `siteid, site_name, province, district, district_id, sector, cell, village, area_ha (number|null), seasons (string[]), crops_a, crops_b, crops_c (string[]), management, irrigation, infra, terraces, post_harvesting, site_location (label|null), surveyed (boolean: any of seasons/management/crops present)`.
- CLI: `node scripts/build-food-basket.mjs <csvPath>`. It writes the collection with a top-level `generatedFrom: "<CSV mtime, YYYY-MM-DD>"`. It reads the known district ids from `server/data/districts.json` (written by hand from the 30-row youth layer: `{id,name,province}[]`, created in this task) and prints the report.

- [ ] **Step 1: Write failing tests:**
  - `toFeature` with `todelete:'yes'` → null
  - output properties contain none of `contact_name, phone, respondent_name, username, globalid`
  - `deriveDistrictId({sector_id:'1102'}) === '11'`; `({sector_id:''}) === null`
  - `normaliseSeasons('B,A') → ['A','B']`
  - `translateCrops('Ibigori,Ibishyimbo,Foo') → ['Maize','Beans','Foo']` (full map in spec §7a)
  - `labelCode('irrigation','6',{}) === 'Code 6'`; `labelCode('infra','1,2',{infra:{'1':'Store','2':'Shed'}}) === 'Store, Shed'`
  - `buildCollection` with a row whose derived id `'99'` is not in known ids → `report.unknownDistricts` includes the row's `district` name
  - geometry is `[x_long, y_lat]` as numbers
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the lib and CLI (CSV parsing via the `csv-parse` dev dependency; the file is Windows-1252/UTF-8 mixed, so read it as `latin1` if UTF-8 decode yields `\uFFFD`). Round coordinates to 6 decimals.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** `node scripts/build-food-basket.mjs "C:\Users\Tresor\Downloads\FoodBasketSites 1\FoodBasketSites\FoodBasketSitesJoined.csv"` → the report shows `kept 13219, dropped 160`. Note `unknownDistricts` in the commit message. The file is under 4 MB.
- [ ] **Step 6:** Commit `feat: food basket snapshot (PII-free GeoJSON)`.

### Task 4: Client data access and auth

**Files:**
- Create: `src/lib/arcgis.ts`, `src/lib/api.ts`, `src/auth.tsx`, `src/pages/LoginPage.tsx`
- Test: `src/lib/api.test.ts`, `src/pages/LoginPage.test.tsx`

**Interfaces:**
- Produces:
  - `SERVICES = { youth: '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5', opportunities: '/api/portal/srv/rest/services/Hosted/Youth_Opportunities/FeatureServer' }`, made absolute with `location.origin` in `layerUrl(path)`.
  - `class AuthExpiredError extends Error`.
  - `arcgisJson<T>(url: string, params: Record<string,string>): Promise<T>`: adds `f=json`, `credentials:'same-origin'`. Throws `AuthExpiredError` on HTTP 401 or a body with `error.code` in {498, 499}. Throws `Error(error.message)` on other body errors.
  - `queryAll(layerUrl, where='1=1', outFields='*'): Promise<Record<string,unknown>[]>` (attributes only, pages on `exceededTransferLimit`).
  - `countByDistrict(layerUrl, where='1=1'): Promise<Map<string, number>>` via `outStatistics` count on `objectid` grouped by `district_id`. Null ids are skipped.
  - `fetchFoodBasket(): Promise<GeoJSON.FeatureCollection>`.
  - `AuthProvider`, `useAuth(): {status:'loading'|'in'|'out', user, login(u,p), logout()}`, `RequireAuth` (redirects to `/login?next=`). A global `AuthExpiredError` handler calls `logout()` and navigates with `?expired=1`.
  - `arcgis.ts`: `esriConfig.assetsPath = 'https://js.arcgis.com/4.31/@arcgis/core/assets'`. No API key. No IdentityManager registration (the proxy supplies the token).
- [ ] **Step 1: Write failing tests:** `arcgisJson` with a 200 body `{error:{code:498}}` → rejects `AuthExpiredError`. With 401 → `AuthExpiredError`. With `{error:{code:400,message:'Invalid query'}}` → `Error('Invalid query')`. `countByDistrict` parses `{features:[{attributes:{district_id:'12',n:5}},{attributes:{district_id:null,n:2}}]}` → `Map{'12'→5}`. `queryAll` follows two pages. LoginPage: shows the server's `error` text on 401, and shows "Your session expired" when `?expired=1`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Login page: centred card, coat of arms, both header lines, cobalt primary button, a note that credentials go only to GeoHub. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: client data access, auth context, sign-in page`.

### Task 5: Youth data model

**Files:**
- Create: `src/data/youth.ts`
- Test: `src/data/youth.test.ts` (fixture: the Nyarugenge and Gasabo samples from the spec's schema dump, plus one Southern district)

**Interfaces:**
- Produces: `type District = { id, name, province, total, age: {a16_20,a21_25,a26_30}, male, female, sexByAge: {male:[n,n,n], female:[n,n,n]}, youthPct }`. `parseDistricts(rows): District[]` (from fields `district_id, district, province, total_youth_number, f16_20_pop, f21_25_pop, f26_30_pop, male_16_20…female_26_30, male, female, youth_percentage`). `summarize(districts, selectedId: string|null): { total, female, male, largest: District, byProvince: {name,total}[], byAge: [n,n,n], sexByAge }`. `classBreaks(values: number[], k = 5): number[]` (quantile, ascending, k-1 inner breaks). `classify(value, breaks): 0..4`.
- [ ] **Step 1: Write failing tests:** Gasabo `total 312340`, `age.a16_20 111550`, `female 164492`. `summarize(all, null).total` = the sum of the fixture totals. `summarize(all,'12').total === 312340`. `byProvince` sums are correct and sorted descending. `classBreaks([1..10])` has length 4 and is ascending. `classify` puts the max in class 4 and the min in class 0.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: youth district model and summaries`.

### Task 6: Sector config and economic aggregation

**Files:**
- Create: `src/config/sectors.ts`, `src/data/economy.ts`
- Test: `src/config/sectors.test.ts`, `src/data/economy.test.ts`

**Interfaces:**
- Produces:
  - `type SectorId = 'trade'|'beverage'|'industry'|'finance'|'agriculture'|'tourism'|'transport'|'partners'`.
  - `type LayerDef = { key: string; sector: SectorId; title: string; source: {kind:'service', id:number} | {kind:'foodBasket'}; nameField: string|null; popupFields: {field:string,label:string}[] }`.
  - `LAYERS: LayerDef[]`: the 16 service layers plus food basket, exactly as in spec §7's table (ids: Banks 0, Bars 1, Bralirwa 2, Coffee 3, FDA 4, Gara 5, Historical 6, Hotels 7, Intl orgs 8, Motels 9, Museums 10, NGO 11, Petrol 12, Restaurants 13, Shopping 14, Trade centres 15).
  - `SECTORS: {id:SectorId, label:string, defaultOn:boolean}[]`. Only `beverage` is `defaultOn:false`.
  - `PENDING_SECTORS: string[]`, copied from the spec's "Pending" row.
  - `districtWhere(id: string|null): string`: `null → '1=1'`; `/^\d{2}$/` → `district_id = '12'`; anything else throws.
  - `type LayerStats = { key: string; status: 'ok'|'failed'; byDistrict: Map<string,number> }`.
  - `aggregate(stats: LayerStats[], active: Set<SectorId>, district: string|null, districts: District[]) → { total, bySector: {id,count}[], byLayer: {key,title,sector,count}[], topDistricts: {id,name,bySector: Record<SectorId,number>,total}[], coverage: {key,title,districtsWithData:number,of:30, hasDataInSelected:boolean|null}[], failed: string[] }`.
- [ ] **Step 1: Write failing tests:**
  - **PII guard:** no `popupFields[].field` in any layer is in the Global Constraints never-display lists.
  - `LAYERS` covers service ids 0–15 exactly once.
  - `districtWhere("12' OR 1=1")` throws. `districtWhere('12') === "district_id = '12'"`.
  - `aggregate` excludes `beverage` from `total` when it isn't active. A `failed` layer is listed in `failed` and contributes 0 without throwing.
  - With district `'36'` and a layer that has no `'36'` key, coverage `hasDataInSelected === false`.
  - `topDistricts` is sorted by total descending and limited to 10.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: sector configuration and economic aggregation`.

### Task 7: App shell and shared selection

**Files:**
- Create: `src/App.tsx`, `src/components/TopBar.tsx`, `src/components/KpiCard.tsx`, `src/components/ChartCard.tsx`, `src/components/EChart.tsx`, `src/components/PendingCard.tsx`, `src/components/FilterPill.tsx`, `src/hooks/useDistrictSelection.ts`, `src/charts/base.ts`
- Test: `src/hooks/useDistrictSelection.test.ts`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `RequireAuth`, `ThemeToggle`, `fmt/compact`.
- Produces: routes `/login`, `/youth` (default), `/economy`, all behind `RequireAuth` except login. `parseDistrictParam(search: string): string|null` (accepts only `/^\d{2}$/`). `useDistrictSelection(): [string|null, (id:string|null)=>void]` (reads and writes `?district=` and keeps it across tab switches). `EChart` ported from `School_report/dashboard/src/components/EChart.tsx` (register Bar, Pie, Grid, Tooltip, Legend, Dataset). `chartTheme(mode)` in `charts/base.ts` returns the tooltip, axis and grid style (School_report's `tooltipBase`/`axisStyle`, recoloured to the cobalt tokens). `KpiCard {label, value, sub?, accent?}`. `ChartCard {title, subtitle?, children, loading?}` with a skeleton. `PendingCard {title, indicator}`. `FilterPill {label, onClear}`.
- TopBar: coat of arms (32px) · "Ministry of Youth and Arts" / "Youth Economic Opportunity Mapping" · pill tabs (active = accent bg) · ThemeToggle · user menu (fullName, Sign out).
- [ ] **Step 1: Write failing tests:** `parseDistrictParam('?district=12') === '12'`, `('?district=12%27') === null`, `('') === null`. App: an unauthenticated visit to `/economy` redirects to `/login?next=%2Feconomy`. An authenticated visit renders both tabs, and switching tabs keeps `?district=12`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: app shell, top bar, shared district selection`.

### Task 8: Youth Demographics page

**Files:**
- Create: `src/pages/YouthPage.tsx`, `src/maps/YouthMap.tsx`, `src/charts/youthCharts.ts`
- Test: `src/charts/youthCharts.test.ts`

**Interfaces:**
- Consumes: `queryAll(SERVICES.youth)`, `parseDistricts`, `summarize`, `classBreaks/classify`, `useDistrictSelection`, `EChart`, `chartTheme`.
- Produces: `YouthMap {districts, metric:'total'|'youthPct', selected, onSelect, mode}`, a FeatureLayer on `SERVICES.youth` with a class-breaks renderer (5 cobalt steps from `COLORS[mode].accentScale`), a highlight on the selected district, `goTo` its extent, and a hover tooltip (name, total, % female). The basemap is a `WebTileLayer` using CARTO `light_all` / `dark_all` (`https://{subDomain}.basemaps.cartocdn.com/{style}/{level}/{col}/{row}.png`, attribution "© OpenStreetMap © CARTO"), switched with the theme. Chart option builders (pure): `districtRankOption(districts, selected, mode)`, `provinceOption(byProvince, mode)`, `ageOption(byAge, mode)`, `ageSexOption(sexByAge, mode)`, `ageMixOption(districts, selected, mode, showAll:boolean)`.
- Layout per spec §6: KPI strip (4 cards), province dropdown, map/metric switch, right column charts 1–5, then two `PendingCard`s ("Education & qualifications", "Employment status").
- [ ] **Step 1: Write failing tests:** `districtRankOption` has 30 categories sorted descending, and the selected bar has full opacity while the others are at 0.45. `ageMixOption(..., showAll=false)` has 10 categories. `ageSexOption` has two series named "Male" and "Female".
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Manual verification** (`npm run dev`, sign in): total ≈ 3.64M; Gasabo is the largest at 312,340; clicking Gasabo on the map selects it in the rank chart and the URL becomes `?district=12`; the dark toggle recolours the map and charts; at 900px wide the layout stacks.
- [ ] **Step 6:** Commit `feat: youth demographics page`.

### Task 9: Economic Opportunity page

**Files:**
- Create: `src/pages/EconomyPage.tsx`, `src/maps/EconomyMap.tsx`, `src/components/SectorChips.tsx`, `src/charts/economyCharts.ts`, `src/hooks/useLayerStats.ts`
- Test: `src/charts/economyCharts.test.ts`, `src/components/SectorChips.test.tsx`

**Interfaces:**
- Consumes: `LAYERS`, `SECTORS`, `PENDING_SECTORS`, `aggregate`, `districtWhere`, `countByDistrict`, `fetchFoodBasket`, `parseDistricts` (district geometry and names come from the youth layer), `SECTOR_COLORS`.
- Produces:
  - `useLayerStats(): { stats: LayerStats[], loading }`. It runs `countByDistrict` for each service layer in parallel (`Promise.allSettled`, so a rejection becomes `status:'failed'`) and computes food basket counts on the client. Results are cached in module memory for the session.
  - `SectorChips {active, onToggle, hiddenLayers: Set<string>, onToggleLayer(key), failed: string[], counts}`. One chip per `SECTORS` entry: colour dot, label, count, and a warning icon with a tooltip when any of its layers failed. A chevron opens a popover listing that sector's layers with checkboxes (spec §7, "each chip can expand"). Then a dashed `PENDING_SECTORS` chip (not clickable). The Agriculture layer row reads "Food basket sites · snapshot {CSV date}", with the date taken from the GeoJSON's top-level `generatedFrom` property, which Task 3's CLI sets to the CSV file's modified date.
  - `EconomyMap {active, selected, onSelect, mode, view:'points'|'density'}`. Points view: one `FeatureLayer` per service `LayerDef` (simple marker in the sector colour, `featureReduction: {type:'cluster', clusterRadius:'60px', labelingInfo: count}`, `popupTemplate` from `popupFields` + `nameField`, `outFields` = those fields only) plus a `GeoJSONLayer` from a blob URL of the food basket data (blob URL created after `fetchFoodBasket`). Visibility comes from `active`. `definitionExpression = districtWhere(selected)`. Density view: youth-layer polygons with class breaks on `aggregate(...).topDistricts`-style counts for all districts.
  - Option builders: `sectorOption`, `layerOption`, `topDistrictsOption` (stacked by sector, clickable), `industryOption(rows)` (FDA `category` counts and `sum(employee)`, from `queryAll(FDA, districtWhere(sel), 'category,employee')`), `coverageOption(coverage)` (bars = districts with data out of 30, with a "No records mapped in {name}" annotation when `hasDataInSelected === false`), and `cropsOption(features, selected)` (top 8 crops per season A/B/C, only when agriculture is active).
- KPI strip per spec §7: mapped opportunities · active sectors with data · FDA industries + total employees · banks.
- [ ] **Step 1: Write failing tests:** `SectorChips` renders beverage as unpressed by default (`aria-pressed="false"`), and clicking it calls `onToggle('beverage')`. A failed layer shows its warning with the layer title in the tooltip. The pending chip isn't a button. `coverageOption` includes "No records mapped in Nyamasheke" when the selected district lacks data. `topDistrictsOption` has one series per active sector, each in its `SECTOR_COLORS` colour.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Manual verification:** Beverage is off at load, and the total excludes 6,501 Bralirwa points. Turning it on adds them. Clusters split as you zoom in. Food basket points appear under Agriculture with no phone or contact fields in the popup. An FDA popup shows the category and product but no owner or phone. Selecting Gasabo filters both the points and the charts. Blocking one layer (temporarily change its id to 99) leaves the page working with a warning on that chip.
- [ ] **Step 6:** Commit `feat: economic opportunity page`.

### Task 10: Production build and handover

**Files:**
- Create: `README.md`
- Modify: `package.json` scripts (`build: tsc -b && vite build`, `start`, `data:food-basket`)

- [ ] **Step 1:** `npm run build` → succeeds. `npm test` → all pass.
- [ ] **Step 2:** `SESSION_SECRET=... NODE_ENV=production npm start` (PowerShell: `$env:SESSION_SECRET='...'; $env:NODE_ENV='production'; npm start`). Open `http://localhost:4180`, sign in, and both pages work. Then check that no request URL or response body in DevTools contains the token: search Network for the first 12 characters of the token and expect 0 results.
- [ ] **Step 3:** README: what it is, env vars (`PORTAL_URL`, `SERVER_URL`, `SESSION_SECRET`, `PORT`), dev and production commands, how to regenerate the food basket snapshot, how to add a new GeoHub layer (one `LayerDef` entry), and the spec §12 data issues to report.
- [ ] **Step 4:** Commit `docs: README and production run`.
