# Youth Economic Opportunity Mapping

Ministry of Youth and Arts: a signed-in web app for Ministry staff with two linked map-and-chart pages.

- **Youth Demographics:** tabs, kept in `?tab=`, follow the Ministry's MOYA HUB statistics page:
  - **Youth population:** youth (16–30) by district, age group and sex from `Hosted/youth_district`, plus EICV5/EICV7 totals.
  - **Economic activity, Education, ICT, Labour and NEET:** national (and some provincial) survey figures from the `YOUTH STATISTICAL` tables. Each tab has a district map (Economic activity: mapped opportunities per 1,000 youth); Education, Labour and NEET end with their district charts: education completed (NISR), youth employment or unemployment and employment status (NISR 2025), and the NEET rate. Labour and NEET also show a pie per province. Unemployed youth, NEET youth and each district's employment status are estimates: the district rates applied to each district's youth (16–30). ICT shows EICV7 (2025) figures only.
  - **Youth centres:** centres on a map and their programme attendances from `Youth_Centers`. The map, cards, charts and health figures all follow the province or district picked.
- **Economic Opportunity Mapping:** existing economic activity by category (Mining is its own category; Bralirwa selling points sit under Trade & Commerce, hidden by default), from `Hosted/Youth_Opportunities` (16 layers), food basket sites (`FoodBasketSitesJoined`), health centres and health posts (`HealthCenters`, `HealthPosts`), district hospitals and private clinics (`Detect_Mining` layers 5 and 2), registered mine sites (`RW_Mining_Register_Admin`), Umurenge SACCOs (`Umurenge_SACCO_Location`), industrial parks and special economic zones (`Industrial_parks` layer 10), markets (`markets`), coffee washing stations (`Coffee_Washing_Stations`), youth agriculture flagship sites (`agriculture_flagship_project`), and TVET schools and universities (`Education_Facilities` layers 2 and 4; layer 2 holds every secondary school, so only `school_category = 'TVET'` is used).

Data is read live from the portal's feature services. Design: `docs/superpowers/specs/2026-12-01-youth-economic-opportunity-design.md`.

## How access works

The app is a static site: there is no server of its own. Users sign in with their GeoHub portal account on the app's login page. The browser asks the portal for a token (`/portal/sharing/rest/generateToken`, bound to the site's address, valid 8 hours) and keeps it in `sessionStorage`, so it ends when the tab is closed. Every map and chart request goes straight to `https://gh.space.gov.rw/server/rest/services/...` with that token (`src/lib/portal.ts`, `src/lib/api.ts`, and `src/lib/authInterceptor.ts` for the map's own requests). Nothing has to be registered in the portal for this.

What a user sees is what their portal account may read. The app reads these services, and every user's account needs each item shared with it:

- `/server/rest/info`
- `/server/rest/services/Hosted/youth_district/FeatureServer/...`
- `/server/rest/services/Hosted/Youth_Opportunities/FeatureServer/...`
- `/server/rest/services/Hosted/FoodBasketSitesJoined/FeatureServer/...`, `HealthPosts`, `HealthCenters`, `RW_Mining_Register_Admin` and `Rwanda_Village_to_Province_Administrative_Boundaries` (same form)
- `/server/rest/services/Education_Facilities/FeatureServer/...` (not under `Hosted/`)
- `/server/rest/services/Detect_Mining/FeatureServer/2` and `/5` only (not under `Hosted/`): private clinics and district hospitals under Health. The app reads none of the service's other layers (schools, roads, detected mining areas). Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/District_Labour_Force_Indicators_2025/FeatureServer/...`: district youth NEET rate, unemployment and earnings (LFS 2025) on the Youth page; joined to districts by name. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Rwanda_Districts_Population_From_NISR/FeatureServer/2`: a table (no shapes) of youth unemployment, employment-to-population and participation rates for 2025, and people by highest education completed, per district (`district_code`). It has no youth counts, ages or sexes: those stay from `youth_district`. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Industrial_parks/FeatureServer/10/...`: industrial parks and SEZs (Industry & Manufacturing), 11 outlines joined to districts by name. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/markets/FeatureServer/0/...`: markets (Trade & Commerce), placed by location. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Coffee_Washing_Stations/FeatureServer/0/...`: coffee washing stations (Agriculture), placed by location. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Tea_Factory/FeatureServer/0/...`: tea factories (Agriculture, 19 points), filtered by district to village names. `contact_information` is never requested. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Coffee_trees_per_Sector/FeatureServer/0/...`: coffee trees per administrative sector, 2015, for a chart on the Agriculture tab (not counted as opportunity sites). Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Village_Unemployed_Job_Seekers/FeatureServer/9/...`: unemployed job seekers registered per village by MIFOTRA (14,823 villages), all ages and youth 16–30, by sex and by the sectors they seek work in (a person can name several). Summed per district by the server. Every category tab whose sector the register has (Trade, Industry, Mining, Agriculture, Tourism, Transport, Health, Education; see `SEEKER_SECTORS` in `src/data/jobSeekers.ts`) shows youth job seekers naming that sector in its "at a glance" card and, per district, as mirror bars against the category's sites, with all ages in the tooltip and both in the district table. Everywhere they appear they are labelled as MIFOTRA data. Financial Services, Development partners and On-going projects have no matching sector. Below district level the whole district's figure is shown. Every app user's account must be able to read it.
- `/server/rest/services/Hosted/Government_Project/FeatureServer/20/...`: government projects (477 points: 116 projects × the districts each runs in, with ministry and budget agency), on the On-going projects tab. Only the district is recorded, so a point stands for "this project runs in this district", not a site. Rows with district "Not specified" (national programmes) are left off the map and the counts and listed as "National, no district". Below district level the tab lists the district's projects. Every app user's account must be able to read it.
- `/server/rest/services/Hosted/Umurenge_SACCO_Location/FeatureServer/0/...`: Umurenge SACCOs (404 points) under Financial Services, beside bank branches. The layer has district and sector names only, no codes: it is counted per district by name, and below district level by position (some sector names are misspelt, e.g. "Mageregere"). Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/Agriculture_Cooperatives/FeatureServer/0/...`: agriculture (mostly livestock) cooperatives in the Agriculture category. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/agriculture_flagship_project/FeatureServer/29/...`: youth agriculture flagship sites (a table, no coordinates) on the Economic page, shown as the sector or district each site names. Every app user's account needs this item shared with it.
- `/server/rest/services/Hosted/{population_characteristics,labor_force,economic_activity,education,neet,internet_ict}/FeatureServer/...`: the national youth statistics tables behind MOYA HUB's Statistics page (Youth page tabs). Every app user's account needs these items shared with it.
- `/server/rest/services/Hosted/Youth_Centers/FeatureServer/...`: youth centres (layer 0) and their monthly activity reports (table 1), for the Youth centres tab. Every app user's account needs this item shared with it.


## Run it

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173/youth-mapping/
npm test           # unit tests
npm run build      # type-check + production build into dist/
```

In development, sign-in is relayed through the dev server (`vite.config.ts`), because the portal refuses browser calls from other addresses. The built app runs on the portal's own address and calls it directly.

### Settings (`.env`, read at build time)

All optional. They end up in the browser code, so never put a secret here.

| Variable | Default | Notes |
|---|---|---|
| `VITE_PORTAL_URL` | `https://gh.space.gov.rw/portal` | Where users sign in |
| `VITE_SERVER_URL` | `https://gh.space.gov.rw/server` | Feature services |
| `BASE_PATH` | `youth-mapping` | The folder the app is served from |

## Deploy on gh.space.gov.rw (IIS)

1. `npm install` then `npm run build`.
2. Give DevOps the contents of `dist/`: `index.html`, `assets/` and `web.config`. They copy them into the IIS folder served as `https://gh.space.gov.rw/youth-mapping/`, as for `/crop-health/` and `/environment-mapping/`.
3. IIS needs the **URL Rewrite** module (already used by the other apps there). `web.config` sends any address that is not a file, such as `/youth-mapping/economy`, to `index.html`, so pages can be refreshed and bookmarked.
4. To serve it from another folder, build with `BASE_PATH=<folder>`; `web.config` follows.

The app must be served from `gh.space.gov.rw` itself: sign-in calls the portal on the same address.

`server/data/district-boundaries.json` is a saved copy of the 30 district shapes, read only by `npm run data:rwanda-outline` to rebuild the outline that shades everything outside Rwanda.

## Add a new layer

Add one entry to `LAYERS` in `src/config/sectors.ts`: the layer id, its sector, the name field, and the **allowlisted** popup fields. Never add contact or owner fields: `src/config/sectors.test.ts` fails the build if a known personal field appears in a popup. If the layer belongs to a pending sector, remove that sector from `PENDING_SECTORS`. A layer outside `Youth_Opportunities` names its service (`svc(id, EXTRA_SERVICES.x)`); the signed-in user's portal account must be able to open it. Records that are not opportunities can be left out everywhere with `baseWhere` (the mining register leaves out known illegal, closed and abandoned sites this way).

## Categories and locations

On the Economic page, opportunity groupings (Trade & Commerce, Health, …) are called **categories**; "sector" always means Rwanda's administrative sector (Umurenge). In code the categories are still `SECTORS` / `SectorId`.

The location filter goes Province › District › Sector › Cell › Village and is kept in the address as `?area=<code>` (`?district=` still works). Codes nest: province 1 digit, district 2, sector 4, cell 6, village 8. Sector, cell and village names and outlines come from `Rwanda_Village_to_Province_Administrative_Boundaries` (layer 53), one request per district. Each layer is filtered the deepest way it can be (`layerWhere` in `src/config/sectors.ts`):

- layers with admin codes (most of `Youth_Opportunities`, health): `district_id`, `sector_id`, `cell_id` or `village_id`;
- layers with names only: FDA industries and TVET schools by district/sector/cell/village name, the mining register by district/sector name (`nameDepth`);
- below what a layer names, and for garages and universities (no admin fields) below district level: by location, testing each point against the area's village outlines;
- food basket sites by their `village_id` (sites without one only appear at district level and above).

Province and district totals come from the per-district counts already loaded; smaller areas are counted with one query per layer.

## Food basket sites

Read live from `FoodBasketSitesJoined` (about 13,000 sites). The service stores each site's outline; the app makes a point per site from `x_long`/`y_lat` so sites cluster at national scale, and draws the outlines when zoomed in close. Only the fields in `FOOD_BASKET_FIELDS` (`src/lib/api.ts`) are requested: contact names, phone numbers and usernames never reach the browser. Rows marked `todelete = yes` are left out. The service's `district_id` is empty, so a site's district is the first two digits of its admin sector code, or, without one, the district its location falls in. Kinyarwanda crop names are translated to English.

## Category tabs and rates (Economic page)

The Economic page has an **Overview** tab and one tab per category with data. The open tab is kept in `?tab=` and the area in `?area=`, so a link such as `/economy?tab=agriculture&area=53` opens agriculture for one district. The rate figures are in `src/data/gaps.ts`:

- **Rate:** sites per 10,000 youth (16–30) in a district.
- **No national benchmark:** districts are ranked against each other only. There is no "Rwanda's rate" and no "lacking" threshold, since mapping is too uneven to support one.
- **Overview heatmap:** each category is shaded on its own scale, against the district with the highest rate in that category.
- **Bralirwa selling points** are never counted.
- **Below district level** no rate is shown, because youth is only known per district.

Category details come from one grouped count query each, run only when the tab opens:

- Mining: minerals and type of working.
- Trade & Commerce: trade-centre types.
- Agriculture: coffee washing station status.
- Industry & Manufacturing: the industrial parks list.

## Maps

Both maps open on Esri imagery (keyless tiles), brightened a little, with place labels once zoomed in. Everything outside Rwanda is shaded and the view cannot be panned away from the country. The outline used for the shading is `src/maps/rwanda-outline.json`, the union of the district shapes in `server/data/district-boundaries.json`. If those shapes change, regenerate it:

```bash
npm run data:rwanda-outline
```

## Data issues to report to the data team

- `Trade_centres.longitude/latitude` attributes hold projected values. The geometry itself is fine.
- `Trade_centres.covered/paved/stands` have inconsistent values (`nO`, `?`, blanks).
- Several layers cover only 1–4 districts (shopping centres, coffee shops, international organisations, garages). The "Data coverage" chart (on the Overview, behind "Show data coverage per layer") shows this so gaps aren't read as a lack of opportunity.
- Education, qualification and employment indicators have no source layer yet.
- `Agriculture_Cooperatives` (layer 0, 671 rows) is read once and cleaned in the browser (`src/data/cooperatives.ts`):
  - 23 rows are subtotals (no district, a number for a name, members summed) and are dropped; counting them would put members at 126,591 instead of 39,485 across the 648 real cooperatives.
  - Its point geometry is shifted by up to 9 km (60 of 641 points fall in another district or outside Rwanda); its own `x`/`y` fields fall in the named district every time, so the map is drawn from `x`/`y`. 7 cooperatives have no position and are counted but not mapped.
  - Sectors are matched by name, ignoring spaces and the r/l spelling variants (Ririma = Rilima); COOPABU's district is written "5" and is placed by its sector, Bushekeri.
  - Chairperson names, phone numbers and bank balances are never requested.
- `agriculture_flagship_project` (table 29; it was table 27 before the service was republished) has empty `latitude`/`longitude`, `cell` and `coordinate_source` on all 29 rows. The app shows each place that holds sites as an area: the 6 sectors named (Ndego, Mwiri, Murundi in Kayonza; Mahama in Kirehe; Ngarama in Gatsibo; Rwempasha in Nyagatare), drawn from their villages with a solid fill and edge, and the districts of the 16 sites that name only a district, hatched with a dashed edge. One star per place carries the number of sites; its popup lists them. 7 rows have no district (the six seed hubs, "location to confirm", and `HYDRO-01` "Kibondo (as written in deck)") and are listed but not mapped. A sector for the district-only sites, or GPS points, would place them more exactly with no code change.
- `Rwanda_Districts_Population_From_NISR` (as published, Dec 2026): the values from `population_2022` to the education shares sit one column left of their headings (`population_2022` holds the share of national population, the participation field holds the NEET rate, which equals the LFS table's; the population count is lost and the university share is empty). `src/data/nisr.ts` detects the shift per row and reads the right column, so a corrected table needs no code change. Education shares are computed from the `persons_*` counts, which are not shifted.
- `youth_district_population.female_neet_pop` / `male_neet_pop` are the district NEET rate applied to each sex's population, not survey rates by sex, so women and men always get the same rate. The app shows them as interim figures until the Labour Force Survey's district rates by sex are published.
- Those two fields are small integers (at most 32,767): Gasabo's female count is cut off at 32,767 instead of about 35,037. The app works it out again from the rate; the fields should be Integer.
- `FoodBasketSitesJoined.district_id` is empty for every row, and about a third of rows have no admin sector code either.
- Three health posts have no district.
- Hospitals and clinics only exist inside `Detect_Mining`, a mining-risk analysis service: 40 district hospitals in 27 districts and 36 private clinics in 17 districts. A standalone health-facility service would be a safer source. Pharmacies have no layer yet.
- Not yet published: SACCOs and MFIs, other secondary schools and VTCs, ICT, agricultural cooperatives, wetlands and YAF, infrastructure projects, and the green, creative, professional and construction sectors.
- `Industrial_parks` has 11 sites in 10 districts; `capture` is 'Unknown' for all, and the area's own `objectid` (SmallInteger) is used for filtering, not the service's `objectid_1`.
- `Detect_Mining` layer 10 (`Detected_Mining_Site`, 839 areas) marks 574 sites 'Detected Illegal' and 265 'Legal'. The app keeps the RMB register for mining opportunities; the detection layer suits a risk or enforcement view.
- `markets`: coordinates are rounded to two decimals (about 1 km), so several markets share one point and a market near a district border can fall in the next district. `admin2` has 31 district names for 30 districts (one is spelt differently). The app places markets by location, not by name.
- The `YOUTH STATISTICAL` tables pack several small datasets into one sheet, each row filling only its own columns (`src/data/stats.ts` picks the rows per dataset). Survey rounds are stored as `23-Aug` (a spreadsheet turned "Aug-23" around) and read as "Aug 2023". In `population_characteristics` the province shares add up to 136.7%, so they are not shown. `neet` has poverty periods `2025`, `EICV` and `0` for what is one EICV7 figure. The graduates series in `education` has no 2018/19 year.
- `Youth_Centers` (layer 0) lists Gatsibo, Kimisagara and AGR Gikondo twice, one AGR Gikondo row with a latitude of 198. The app keeps each centre once, with the first valid position. Table 1 spells programmes several ways (`IPC & Peer Education` / `IPC and Peer Education`, `Job desk` / `Job Desk`, `Sports and Entretainment`, `Youth_Friendly_Centers_Visitors`), and 94 rows have no programme. A few reports point to a centre id that is not on the list; they are matched to the centre by name. Some rows have a `total` but no male/female figures, so they show as "sex not recorded". Only 16 of the 32 centres send reports, and Huye and Karongi report zeros throughout. Nearly all reports are for 2023–24; 2024–25 holds 57 rows so far. HIV test results are not shown. The other health figures (VCT, STI screening, condoms, pregnancy tests) follow the province or district picked, like everything else on the tab, and are never shown per centre.
- `Coffee_Washing_Stations`: `x`/`y` hold projected values (the geometry is fine), 8 of 207 rows have no province or district, and `status` is spelt several ways (`Underconstructio`, `Fonctional`, blanks); the popup tidies it. The survey dates are 2006–2011 (OCIR, NAEB, SPREAD), so status may be out of date.

Category tabs: every district table can be saved as CSV ("Download CSV", in the order shown, province included), with a column per sub-category. Every category shows sites per district beside sites per 10,000 youth; a category with several sub-categories opens with their pie and stacks them per district (Industry has its own per-district charts instead), and a one-layer category opens with a figure card. Industry opens with figure tiles (parks and zones, food & beverage industries) that filter the map, then industries and park area per district; Financial Services opens with a bank branch card; Agriculture adds food basket sites per district. The "What is mapped" list is gone from every tab (the pie and the table carry its figures). The youth agriculture flagship sites are their own category, "On-going projects".
