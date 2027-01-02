# FuelUp

Food and training in one log. A mobile web app that works offline and without an account.

- **Food:** search, barcode, photo, recipes, and a portion control you hold to pour
- **Training:** weekly plan and extra routines, sets pre-filled from last time, rest timer, plate loading, automatic records
- **Progress:** a 3D body that lights up the muscles you trained, weight trend, and a calorie target that adapts to your own data
- **Habits:** one-tap daily log with streaks and a 12-week history

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev
```

Then open http://localhost:5555. No keys are required: everything is stored on the
device. Add the two Clerk keys to turn on accounts, `DATABASE_URL` to sync them between
devices, and `AI_API_KEY` for photo and text food logging.

AI use is limited per person and hour, and for everyone together per day
(`AI_REQUESTS_PER_DAY_TOTAL`, 300 by default), counted in the database.

After setting `DATABASE_URL`, or pulling a change to `prisma/schema.prisma`:

```bash
npx prisma db push
```

## Deploy to Cloudflare Workers

Build command `npm run cf:build`, deploy command `npm run cf:deploy`. Settings are in
`wrangler.jsonc`; try it locally with `npm run cf:preview`.

`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is baked in, so set it as a **build** variable. Set the
rest (`CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `DATABASE_URL`, `AI_API_KEY`) as Worker secrets.

## Check it

```bash
npm run lint && npx tsc --noEmit && npm test && npm run build
```

## Where things are

| Path | What |
|---|---|
| `src/app/(main)` | Screens: Today, Food, Train, Progress, Habits, Settings |
| `src/components/motion` | The rolling counter and the liquid tank |
| `src/components/body` | The 3D body |
| `src/stores` → `src/lib/repositories` | State, saved to IndexedDB and queued for sync |
| `src/lib/sync` | Push, pull and conflict rules |
| `docs/DESIGN.md` | Design rules: colour, type, motion |
| `scripts/body` | How the body model was built |

`frontend/`, `api/`, `web/`, `mcp/` and `website/` are a copy of
[openGym](https://github.com/DuarteSantos8/openGym) (AGPL-3.0). FuelUp doesn't use them.

## Credits

3D body from BodyParts3D, © The Database Center for Life Science, licensed under
[CC Attribution 4.0 International](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
via [`@dagno/anatomy-model`](https://www.npmjs.com/package/@dagno/anatomy-model). Changes: muscles
selected, simplified and grouped; head, lats and groin reshaped. Packaged food data from
[Open Food Facts](https://world.openfoodfacts.org) (ODbL).
