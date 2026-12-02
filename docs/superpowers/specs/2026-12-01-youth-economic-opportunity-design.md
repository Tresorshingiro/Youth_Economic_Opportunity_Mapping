# Youth Economic Opportunity Mapping — Web App Design

Date: 2026-12-01 · Status: draft for approval

## 1. Intent

A web app that shows Ministry staff two things on a map, read **live** from the portal's feature layers:

1. **Youth Demographics**: where Rwanda's youth (16–30) live, by district, age group and sex (methodology phase 1).
2. **Economic Opportunity Mapping**: where existing economic activity is, by sector (methodology phase 2).

Our job is the UI/UX layer. The data, its collection and its analysis stay in the portal / ArcGIS Pro. The app has to look **premium and professional**, a step above the Ministry's current Experience Builder statistics page, and match the chart quality of `School_report`.

## 2. Goals, non-goals, anti-goals

**Goals**
- Two map pages with linked charts. Clicking a district on the map or in a chart filters the whole page.
- Live data from the portal, so republishing a layer updates the app with no code change for existing layers.
- Room for the sectors and layers that aren't published yet ("data pending" rather than missing).
- Light theme by default with a dark toggle.

**Non-goals (this version)**
- Gap analysis or ranking (opportunities per 1,000 youth), the YEOI index, accessibility, and the other methodology phases 3–8. Deferred until data coverage is less Kigali-heavy. The design must not block adding them later.
- Editing data, field collection, or uploading the food basket CSV.
- Public or anonymous access.

**Anti-goals (a failure even if it works)**
- The portal token ends up in the browser, URL or localStorage.
- Personal data (owner names, phones, emails) shown in popups.
- One layer's volume (Bralirwa, 6,501 points) silently dominates every chart and map.
- A chart that suggests a district has "no opportunities" when the truth is that it simply wasn't surveyed.

## 3. Users and access

- **Users:** signed-in Ministry staff only.
- **Sign-in:** reuse the access-server pattern from `Projects/Agriculture-and-Livestock/server/access-server.js`. The user posts their portal username and password to our server, which calls `generateToken` (referer-bound to the request origin), keeps the token in a signed HttpOnly cookie, and proxies `/api/portal/srv/*` → the portal's `/server/*` with the token injected. The browser only ever talks to our origin. The portal is not framed, so the HTML rewriting and frame-header stripping in that file aren't needed. Keep only auth plus a JSON/binary pass-through proxy for `/server/rest/services/Hosted/{youth_district,Youth_Opportunities}/...` (an allowlist, not an open proxy).
- Session expiry gets a clean sign-in prompt, not a broken map.

## 4. Stack (follows `School_report/dashboard`)

React 18 + TypeScript + Vite, Tailwind, `@arcgis/core` (MapView, FeatureLayer, clustering), ECharts (SVG renderer, thin `EChart` wrapper like School_report's), `lucide-react` icons, `react-router-dom` (`/login`, `/youth`, `/economy`). The Node server serves `dist/`, and in dev it runs as Vite middleware. Vitest covers the data shaping functions.

## 5. Visual design (approved in mockups)

- **Layout B** on both pages: top bar (product name, page tabs, theme toggle, user menu), a **KPI strip**, then **map on the left (~55%)** and a **scrolling chart column on the right**. It stacks vertically below about 1024px.
- **Light theme, electric cobalt accent:** primary `#2563eb`, scale `#eef2ff / #93b4fd / #3b82f6 / #2563eb / #1e40af`, surfaces white cards on `#f7f8fa`, slate text. Dark theme uses separately chosen steps, not inverted colours (the School_report `theme.tsx` approach).
- Sector colours are a fixed categorical palette, the same on the map, chips, legends and charts (see §7).
- Font: Inter (self-hosted) with a system fallback. Numbers use tabular figures.
- Basemap: a neutral light/dark basemap that needs no API key (builder's call: CARTO Positron / Dark Matter via `WebTileLayer`, or a portal basemap through the proxy). It switches with the theme.
- Premium details: skeleton loaders, smooth filter transitions, a clear "Filtered: Gasabo ✕" pill, hover tooltips on everything, and empty and error states that explain themselves.

## 6. Page 1: Youth Demographics

**Source:** `Hosted/youth_district/FeatureServer/5` (polygons, 30 districts, WGS84). It's small, so fetch everything once and compute in the client.

Fields used: `province`, `district`, `district_id`, `total_youth_number`, `f16_20_pop`, `f21_25_pop`, `f26_30_pop`, `male_16_20` … `female_26_30`, `male`, `female`, `youth_percentage`.

**KPI strip:** total youth · female (count and %) · male (count and %) · largest district (or, when filtered, the district's share of the national total).

**Map:** a choropleth of districts. The metric switches between *total youth* and *youth % of population*, using a sequential cobalt ramp of 5 classes with a legend. Hovering shows a tooltip and clicking selects the district.

**Charts (right column):**
1. Youth per district: a horizontal ranked bar of all 30. Clicking a bar selects that district.
2. Youth by province: shares.
3. Youth by age group (16–20 / 21–25 / 26–30).
4. Age group × sex: grouped bars.
5. Age-group mix per district: a stacked bar, collapsed to the top 10 with "show all".
6. Education / qualification and employment status: **"Data pending" cards** that name the indicator the sheet asks for.

**Filtering:** province dropdown and district selection. Selecting a district highlights it on the map, recomputes the KPIs and charts 2–4 for that district, and marks it in charts 1 and 5.

## 7. Page 2: Economic Opportunity Mapping

**Source:** `Hosted/Youth_Opportunities/FeatureServer` layers 0–15 (points, WGS84). Every layer carries `province`, `district`, `district_id`, `sector`, `cell`, `village` from a spatial join. Join and filter on `district_id`.

**Sector configuration** lives in one config file (`src/config/sectors.ts`), so new layers are added as data, not code:

| Sector (colour) | Layers (id) | Name field | Popup fields (allowlist) |
|---|---|---|---|
| Trade & Commerce | Trade centres (15), Shopping centres (14), Petrol stations (12) | `tradename` / `bld_name` / `name` | district, sector, type/`tradecat`, covered, paved |
| Beverage retail (own chip, **off by default**) | Bralirwa selling points (2) | none (use "Selling point") | district, sector, territory |
| Industry & Manufacturing | FDA Industries (4) | `company_name` | `category`, `productname`, `employee`, `start_year`, district. **Never** `representative`, `contact_*`, `tel_no`, `name_of_owner`, `registration_certificate_no` |
| Financial Services | Banks (0) | `name` | district, sector |
| Tourism & Hospitality | Hotels (7), Motels (9), Restaurants (13), Bars (1), Coffee shops (3), Museums (10), Historical sites (6) | `name` / `descriptio` | district, sector, `comments` (historical sites) |
| Transport & Services | Garages (5) | `descriptio` | district |
| Development partners | NGO offices (11), International orgs (8) | `descriptio` | district, `comments` |
| Agriculture | **Food basket sites** (bundled from CSV, see §7a) | `site_name` | district, sector, cell, `area_ha`, seasons, crops A/B/C (translated), irrigation, terraces |
| *Pending:* Agriculture (cooperatives, wetlands, flagship projects, YAF), Mining & SEZ, SACCOs & MFIs, Skills & Education (TVET, VTC, universities), ICT (Hanga Hub, GBS), Health, Infrastructure projects, Green, Creative, Professional, Construction | none yet | | Shown as dashed "data pending" chips |

Popups use a field **allowlist**, never `*`.

**KPI strip:** mapped opportunities (excluding beverage retail unless its chip is on) · active sectors with data · industries (FDA) and their total employees · banks.

**Map:** one FeatureLayer per source layer, each with a sector-coloured marker and **clustering** (`featureReduction: cluster`, with counts). A mode switch toggles **Points** and **Density** (a district choropleth of point counts for the active chips). Sector chips above the map turn layers on and off. Each chip can expand to list its layers, which can be toggled one by one.

**Charts (right column), all filtered by the active chips and selected district:**
1. Opportunities by sector: a horizontal bar.
2. Opportunities by layer within the sectors: a horizontal bar.
3. Top districts, stacked by sector. Clicking selects the district.
4. Industries: FDA `category` breakdown and employees by category.
5. **Data coverage:** for each sector, how many districts have at least one record (e.g. "Shopping centres: 4 of 30 districts"). This directly addresses the Kigali bias.

**Counts** come from `outStatistics` with `groupByFieldsForStatistics=district_id` per layer (16 small queries, cached for the session), not by downloading all the points.

### 7a. Food basket sites (bundled, not live)

The user chose to **bundle** the CSV (`Downloads/FoodBasketSites 1/FoodBasketSites/FoodBasketSitesJoined.csv`, 13,379 rows) instead of publishing it to the portal.

- **Conversion script** `scripts/build-food-basket.mjs` (run by hand when the CSV changes; its output is committed): CSV → GeoJSON points from `x_long`/`y_lat`.
  - Drop rows with `todelete = yes` (160).
  - **Keep only an allowlist of fields:** `siteid`, `site_name`, `province`, `district`, `sectors`, `cells`, `villages`, `sector_id`, `cell_id`, `village_id`, `area_ha`, `seasons`, `crops_season_a/b/c`, `other_crops`, `management`, `irrigation`, `infra`, `terraces`, `post_harvesting`, `site_location`. Contact names, phones, respondent and editor usernames, GUIDs and edit dates are **never** written out.
  - Derive `district_id` from the first 2 digits of `sector_id` (the CSV's own `district_id` is empty). Check it against the youth layer's 30 districts. The CSV has 31 distinct `district` spellings, so the script reports any mismatch.
  - Normalise `seasons` (`B,A` → `A,B`) and split the crop lists.
  - Translate crops to English: Ibishyimbo → Beans, Ibigori → Maize, Ibirayi → Irish potato, Imyumbati → Cassava, Urutoki → Banana, Imboga → Vegetables, Ingano → Wheat, Umuceri → Rice, Imyembe → Mango, Avoca → Avocado, Soya → Soybean. Unknown names pass through unchanged.
  - Map coded fields through a lookup table in `scripts/food-basket-codes.json`. Until the user supplies the codes (see §11), labels show as "Code 6". About 3,870 sites have no survey attributes at all, and these show as "Not surveyed".
  - Output a compact GeoJSON file (expected 2–3 MB; gzip about 400 KB).
- **Serving:** the file is **not** placed in `public/`. The server serves it at `/api/data/food-basket` **only to a signed-in session**, so it gets the same protection as the live layers.
- **Map:** a client-side `GeoJSONLayer` with the same clustering and sector colour as the other Agriculture layers. District filtering uses a client-side `definitionExpression` on `district_id`.
- **Charts** (shown when the Agriculture chip is on): sites and hectares by district, top crops by season (A/B/C), and the share of sites with irrigation or terraces once the codes are known.
- Its counts are computed on the client and merged with the server-side statistics from the live layers.
- The UI labels it "Food basket sites · snapshot" with the CSV date, so staff know it isn't live.

**Selecting a district** sets `definitionExpression = "district_id = 'X'"` on every layer, zooms to the district (geometry from the youth layer), and recomputes the KPIs and charts.

## 8. Shared behaviour

- A district dictionary built from the youth layer (`district_id` → name, province, geometry) is shared by both pages. Selection survives switching pages (kept in the URL: `?district=12`).
- Errors from a single layer degrade that layer only: its chip gets a warning icon with a tooltip and the rest of the page still works.
- Accessibility: keyboard-reachable chips and tabs, chart `aria-label`s, colours that don't rely on hue alone (labels and values on bars), and WCAG AA contrast in both themes.

## 9. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Custom React app reading the feature layers directly through an auth proxy | Full control of UI/UX; we build the charts ourselves | **Chosen.** UI/UX is our role. |
| B | Frame Experience Builder / Dashboards (MiningSites pattern) | Fastest, but the design lives in Esri's builder | Rejected |
| C | Hybrid | Two auth paths and an inconsistent look | Rejected |

Within A, the layouts considered were map-first with floating panels, a sidebar with a card grid, and **KPI strip + map + chart column (chosen)**. Themes considered: light teal, dark navy, navy/gold, then accents indigo, Rwanda blue, forest, navy, plum, garnet, amber, graphite, and **electric cobalt (chosen)**.

## 10. Decided by the user
- Custom React app (A), with charts in the style of School_report.
- Signed-in Ministry staff only.
- Layout B; light theme; electric cobalt.
- Economic page lists existing opportunities. Per-youth ranking is deferred.
- Food basket CSV is bundled with the app (option 2), not published to the portal.
- Branding: **Ministry of Youth and Arts** name with the Rwanda coat of arms (`Downloads/Coat.png`, copied to `src/assets/coat-of-arms.png`) in the header and on the sign-in page. Product subtitle: "Youth Economic Opportunity Mapping".

## 11. Builder's calls (made in this doc; open to correction)
- Bralirwa selling points get their own chip, off by default.
- Garages go under "Transport & Services". NGOs and international organisations go under "Development partners".
- PII fields are excluded from popups via the allowlist.
- Basemap provider (§5).
- Food basket data is served only to signed-in users (not from `public/`), with a fixed field allowlist and Kinyarwanda crop names translated to English.
- **Open:** code lists for the food basket `management`, `irrigation`, `infra`, `terraces`, `post_harvesting` and `site_location` fields. Until they arrive these show as "Code N".
- Project layout, component breakdown, test scope, server port.

## 12. Known data issues (to report to the data team, not fix in the app)
- `Trade_centres.longitude/latitude` attributes hold projected values; the geometry itself is fine.
- `Trade_centres.covered/paved/stands` have inconsistent values (`nO`, `?`, blanks). Normalise for display only.
- Several layers cover only 1–4 districts.
- The education and employment indicators have no source layer yet.
