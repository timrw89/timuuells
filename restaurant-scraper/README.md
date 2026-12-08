# Digest Rhody

Digest Rhody collects restaurant stories from Rhode Island Monthly and Fork in the Rhode. Its responsive page is served by an Express app, which fetches the sources on startup and when **Refresh reviews** is clicked. Each source can fail independently, and up to eight entries are shown per source.

## Run locally

Install Node.js, then open a terminal in this folder and run:

```sh
npm install
npm start
```

Open [http://localhost:3000/restaurant-scraper/](http://localhost:3000/restaurant-scraper/). The refresh button is limited to one scrape every two minutes.

## Deploy to Vercel

This app is deployed as the `restaurant-scraper` service from the repository-root `vercel.json`, under `/restaurant-scraper/`. Import the repository root as one Vercel project to deploy it alongside the portfolio and Squeal. The app and its API use the same path prefix, so no environment variables or service bindings are required.

The `public/` directory contains the static homepage assets. Express also serves that directory during local `npm start`, while Vercel serves those files through its CDN. The review refresh API remains in the Express app, so no separate frontend or CORS setup is needed.

Each publisher controls access to its site and may change its page structure or block automated requests. A source that cannot be fetched is reported in its card while the other sources continue to work. Results are held in server memory and may be refreshed after a new Vercel instance starts.
