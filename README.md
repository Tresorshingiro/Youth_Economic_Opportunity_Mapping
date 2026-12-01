# Youth Economic Opportunity Mapping

Ministry of Youth and Arts: a signed-in web app for GeoHub staff with two linked map-and-chart pages.

- **Youth Demographics:** youth (16–30) by district, age group and sex, from `Hosted/youth_district`.
- **Economic Opportunity Mapping:** existing economic activity by sector, from `Hosted/Youth_Opportunities` (16 layers), plus a bundled snapshot of food basket sites.

Data is read live from GeoHub (`gh.space.gov.rw`). Design: `docs/superpowers/specs/2026-12-01-youth-economic-opportunity-design.md`.

## How access works

Users sign in with their GeoHub account. The Node server (`server/access.mjs`) exchanges the credentials for a GeoHub token and keeps it in an encrypted, HttpOnly session cookie. The browser never sees the token. Map and chart requests go to `/api/portal/srv/...`, which the server forwards to GeoHub with the token attached. Only these paths are forwarded:

- `/rest/info`
- `/rest/services/Hosted/youth_district/FeatureServer/...`
- `/rest/services/Hosted/Youth_Opportunities/FeatureServer/...`

Everything else returns 403. The food basket snapshot (`/api/data/food-basket`) is served only to signed-in sessions.

## Run it

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173 (the access server runs inside Vite)
npm test           # unit tests
npm run build      # type-check + production build into dist/
npm start          # production server on PORT (default 4180), serves dist/ + the access server
```

### Environment (`.env`, server-side only)

| Variable | Default | Notes |
|---|---|---|
| `PORTAL_URL` | `https://gh.space.gov.rw/portal` | Where tokens are generated |
| `SERVER_URL` | `https://gh.space.gov.rw/server` | Feature services |
| `SESSION_SECRET` | none | **Required in production.** Encrypts the session cookie. `openssl rand -base64 32` |
| `PORT` | `4180` | Production server port |

Behind HTTPS in production, the session cookie is marked `Secure` automatically.

## Add a new GeoHub layer

Add one entry to `LAYERS` in `src/config/sectors.ts`: the layer id, its sector, the name field, and the **allowlisted** popup fields. Never add contact or owner fields: `src/config/sectors.test.ts` fails the build if a known personal field appears in a popup. If the layer belongs to a pending sector, remove that sector from `PENDING_SECTORS`. A layer in a new service also needs that service added to the proxy allowlist in `server/access.mjs`.

## Regenerate the food basket snapshot

```bash
npm run data:food-basket -- "C:\path\to\FoodBasketSitesJoined.csv"
```

This writes `server/data/food-basket.geojson`. Rows marked `todelete = yes` are dropped. Contact names, phone numbers, usernames and GUIDs are never written. Kinyarwanda crop names are translated to English. Sites with no admin codes are assigned a district by location, using `server/data/district-boundaries.json`.

Coded answers (`management`, `irrigation`, `infra`, `terraces`, `post_harvesting`, `site_location`) show as "Code N" until their labels are filled into `scripts/food-basket-codes.json`, for example `{ "irrigation": { "1": "Irrigated" } }`. Rerun the script after editing it.

## Data issues to report to the data team

- `Trade_centres.longitude/latitude` attributes hold projected values. The geometry itself is fine.
- `Trade_centres.covered/paved/stands` have inconsistent values (`nO`, `?`, blanks).
- Several layers cover only 1–4 districts (shopping centres, coffee shops, international organisations, garages). The "Data coverage" chart shows this so gaps aren't read as a lack of opportunity.
- Education, qualification and employment indicators have no source layer yet.
- Not yet published: SACCOs and MFIs, mining and SEZ, TVET and universities, health, ICT, cooperatives, wetlands, infrastructure projects, and the green, creative, professional and construction sectors.
