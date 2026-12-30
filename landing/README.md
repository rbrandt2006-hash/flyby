# Landing page

The page people see first at https://flybyai.net/. It tells one trip, New York
to London, as a flight behind the Flyby paper plane: calendar, best price, yes
or no, changes, airline claims, expenses, report (the last two marked Coming
soon, as they are in the app). Visitors scroll it, answer yes or no, and can
drag the meeting to another day. (Before December 2026 this was Julia's landing
page from https://github.com/juliamxyz/flybyAI; it is in this file's history.)

- `index.html` is the content and styles.
- `flight.js` is the motion: the product story, the sky and plane (three.js),
  and the loop that ties both to scroll (Lenis). Both libraries load from a CDN
  at pinned versions with integrity hashes. Without them the page still works,
  with a plain blue sky.
- Raise the number in `flight.js?v=N` whenever `flight.js` changes, so
  returning visitors get the new file.
- **Log in to product** opens the app's sign-in page (`get-started`).
- **Request a demo** opens Julia's Calendly page in a popup. Nothing loads from
  Calendly until someone clicks. To change the link, replace
  `calendly.com/julia-flybyai/30min` everywhere in this folder and in
  `public/llms.txt`. (Until December 2026 these buttons opened a waitlist, the
  Tally form `zxdvlE`.)
- The trip, flights and prices are examples and are marked so on the page.

## How it is served

- **Build** (`npm run build`): the `flyby-landing-page` plugin in
  `vite.config.ts` writes this page to `dist/index.html` and the React app to
  `dist/404.html`. GitHub Pages serves `index.html` for the site root and
  `404.html` for every other address, so `/get-started`, `/dashboard`,
  `/trips` and the rest all open the app. Other files in this folder are
  published next to it.
- **Dev** (`npm run dev`): http://localhost:8080/ is this page; every other
  address is the app, the same as production.
- **Inside the app**, the home page is `/dashboard`. A link to `/` sends
  signed-in people to the dashboard and everyone else to this page.

## Editing

Keep links relative (`href="get-started"`, `src="flybylogo.png"`), never
starting with `/`. The site also runs under `/flyby/` on github.io, and a
leading `/` would point outside it there.

## Guides

`guides.html` and the pages it lists answer questions people ask search engines
and AI assistants about business travel. They are plain HTML that shares
`guides.css`; there is no build step beyond the copy above.

- Say only what Flyby does today. AI assistants repeat these pages, so a
  feature marked Coming soon in the app is described as not open yet here too.
- When you change a page, also change its "Last updated" line, `dateModified`
  in the block at the top, and `lastmod` in `public/sitemap.xml`. The common
  questions appear twice, on the page and in that block; keep them the same.
- When you add a page, link it from `guides.html` and add it to
  `public/sitemap.xml` and `public/llms.txt`.
- Check the prices in `business-travel-software-compared.html` every few
  months, against the vendor pages linked at its end.
- Raise the number in `guides.css?v=1` whenever `guides.css` changes.
