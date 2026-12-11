# Kerstborrel Song Bingo

A simple, static music bingo card using the playlist bundled at `public/kerstborrel-tracks.csv`.

Each browser gets a random seed on its first visit. The seed determines that player's 5 × 5 card; the seed and crossed-off squares are saved in a one-year browser cookie, so refreshing keeps the same card and progress. Cards are separate per browser and are not shared or stored on a server.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Next.js. The app needs to be served over HTTP; it has no backend or Spotify login.

## Static deployment

```bash
npm run build
```

The static site, including the playlist CSV, is generated in `out/`. For a GitHub Pages project site, set `NEXT_PUBLIC_BASE_PATH` to the repository path before building (for example, `/spotify-bingo`). Leave it unset for a user or organization site served from the domain root.

PowerShell:

```powershell
$env:NEXT_PUBLIC_BASE_PATH = "/spotify-bingo"
npm run build
```

To give a player a new card, they can clear the `kerstborrel-bingo-v2` cookie for the site.
