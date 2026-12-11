# DocTrack

Paper document hand-off tracker for MCC Premium Label Solutions. Every paper (purchase order or spare-part request) gets a tracking ID and a printed QR cover sheet. Each hand-off is recorded as "sent" by the sender and "received" by the receiver, so anyone can see who holds a paper, for how long, and its full history.

- **Web app:** React + TypeScript + Tailwind, built with Vite. Works on a phone (about 410 px) and on a desktop.
- **Data and rules:** Supabase (Postgres). All hand-off rules run in the database functions `dt_*`, so they cannot be skipped from a browser. The hand-off log cannot be edited or deleted (database triggers).
- **Publishing:** GitHub Pages (see `.github/workflows/pages.yml`).

## Important: sample sign-in

Sign-in is a **sample sign-in screen**. Anyone with the link can act as any sample person. The acting person is **not verified** until Microsoft work sign-in is added. Do not put real purchase orders in it until then. The ten people and eight papers are made up.

## Run it

```bash
npm install
npm run dev      # local
npm test         # rule helper tests
npm run build    # production build into dist/
```

Settings (optional, with safe defaults for this project): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_APP_URL` (the address printed in cover-sheet QR codes).

## Database

`supabase/migrations/` holds the schema and hand-off rules and the sample data. The tables have row-level security on with no policies; the browser key can only call the `dt_*` functions.

## Not in this version

Microsoft work sign-in, Teams and email reminders, photo of the signed page, offline queue and install-to-phone, dark mode switch, Swahili translation, the official logo file and exact colours from marketing, working-hours calendar for time limits, marking a missing paper as found, Windows desktop app.

Time limits count real hours, including nights and weekends. Times are shown in Africa/Dar_es_Salaam.
