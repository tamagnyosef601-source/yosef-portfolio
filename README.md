# Yosef's portfolio

Portfolio website with a private admin. Next.js, Supabase, Bunny Stream.

- Put it online: [docs/SETUP.md](docs/SETUP.md)
- Plan and database: [docs/PLAN.md](docs/PLAN.md)

## Run it on a computer

Needs Node 20.9 or newer, Docker and ffmpeg. Videos go to a local stand-in for Bunny, so no accounts are needed.

```bash
npm install
npx supabase start
cp .env.example .env.local
npm run mock:bunny
npm run dev
```

In `.env.local`, use the address and keys printed by `supabase start`, and set
`BUNNY_LIBRARY_ID=4242`, `BUNNY_API_KEY=local-test-key`, `BUNNY_READONLY_API_KEY=local-readonly-key`,
`BUNNY_CDN_HOSTNAME=localhost:4100`, `BUNNY_API_BASE=http://localhost:4100`,
`BUNNY_CDN_BASE=http://localhost:4100/cdn`, `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

## Tests

`npm test` (shapes, layout, file reading), `npm run test:db` (what visitors can and cannot touch), `npm run test:e2e` (the whole site in a browser). The last two erase the local database and refuse to run against a live one.
