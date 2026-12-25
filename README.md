This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Screening Room Discover

`/screening-room` is the current-year Discover homepage. `/screening-room/library` provides URL-based title, year, genre, festival, edition and category filters and renders 30 results per page. Explore More includes the homepage edition year, which visitors can remove. The older `#discover` and `#festival-radar` entry points remain available.

Discover reads the existing homepage and discovery payloads. `public/awards-intelligence/discover-editorial.mjs` builds the edition against the discovery snapshot date and uses the canonical public `profile_id` for selection and links. Essential Viewing requires both a recent listed theatrical date (90 days) and a source-linked official festival selection. Its library category accepts matching past releases across all catalog years. Festival Circuit on the homepage uses official lineup links for the current year. The library retains the broader existing festival catalog. Dates are shown as catalog listings and do not imply availability in a particular region. Oscar Watchlist displays the existing Awards Intelligence status separately from editorial selection.

To pin a spotlight, set `editorialPolicy.spotlightProfileId` to an eligible current-year public profile ID. Clear the setting to resume selection by the configured category order. The default starts with Essential Viewing, followed by recent releases, upcoming major releases, and festival selections. Ranked forecast position and TMDb popularity do not enter spotlight or Essential Viewing selection.

The snapshot lacks enough verified critics’ recognition, reliable and recent audience reception, and evidence for an Under the Radar category. These categories display an empty state. Coming Soon fills the third collage tile until Critical Acclaim has coverage. Festival selection is shown as selection, with the source link in the carousel. An archive feature and editorial collections can be added when older canonical records and curated collections are available. Discover consumes the public data contracts independently of the forecast model and publication workflow.

On desktop and tablet the collage follows the Floating Gallery motion study. Narrow phones use a static grid. The homepage also supports the OS reduced-motion preference and an in-page pause control.

### Library and profile integration

The catalog joins the current search index, public profiles, existing festival observations and a read-only registry projection. Phase 2 provided 536 works, including an awards pilot of 19 Best Picture nominees with 70 Academy results and five corroborated NYFF selections. Phase 3A adds exactly six films for the first editorial collection. The library remains available as a secondary discovery tool, and there is no broad historical acquisition target.

`/screening-room/films/<work-id>` serves Overview, Recognition and, where present, the Oscar forecast. It preserves `film.html?id=<profile_id>` and `/screening-room/awards?film=<forecast-id>` compatibility. Existing registry work IDs and reviewed replay IDs take precedence over exact provider IDs. Unmatched Discover and forecast source IDs remain separate. The approved forecast payload is read through its existing gate. Reviewed aliases are pinned to the matching forecast record, and its ranking history and model explanations retain their original IDs and ranks. The profile merges linked recognition at presentation time, retaining official sources and known recipient credits.

`scripts/export-screening-room-catalog.py --registry <registry.sqlite> --cache <awards data/cache> --replay <identity replay outputs> --festival-ledger <eight-season ledger.json>` regenerates the Site projection without modifying its inputs. The exporter reads the editorial acquisition manifest too. It stops on a conflicting provider or registry match so one can be reviewed before the projection changes.

### Editorial collections

Edit `data/screening-room/editorial-collections.json` to set the title, description, cover work and crop position, ordered work IDs, and optional notes. The collection ID is its public slug under `/screening-room/collections`. Keep it stable when changing copy or order. Switch the `featured` pointer to replace the Discover feature. Keep the previous entry in the manifest with `status: archived` so its link and archive listing remain available. A `null` featured pointer leaves the archive link visible on Discover.

For a title outside the catalog, add a reviewed record to `data/screening-room/editorial-film-sources.json` with independent identity corroboration and exact provider identifiers. Reuse a confirmed registry work when available, otherwise use the canonical provider anchor. The projection retains the source links, registry state, and artwork path. Film selection and notes are authored separately from generated recommendations and neither change Essentials nor introduce a reception score. Collections can contain any number of works without turning those editorial choices into ranking inputs.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
