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

Then open http://localhost:5555. Only the two Clerk keys are required. Everything is
stored on the device first; add `DATABASE_URL` to sync accounts between devices, and
`AI_API_KEY` for photo and text food logging.

After setting `DATABASE_URL`, or pulling a change to `prisma/schema.prisma`:

```bash
npx prisma db push
```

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
