# Squeal

Squeal shows up to eight recent reviews from each of four metal review sites. Its responsive page is served by an Express app, which scrapes the sites on startup and when **Refresh reviews** is clicked.

## Run locally

Install Node.js, then open a terminal in this folder and run:

```sh
npm install
npm start
```

Open [http://localhost:3000/squeal/](http://localhost:3000/squeal/). The refresh button is limited to one scrape every two minutes.

## Deploy to Vercel

This app is deployed as the `scraper_album_review` service from the repository-root `vercel.json`, under `/squeal/`. Import the repository root as one Vercel project to deploy it alongside the portfolio and restaurant scraper. The app and its API use the same path prefix, so no environment variables or service bindings are required.

The project serves both the homepage and its API from the same Express app, so the review refresh button works on the deployed site without a separate frontend or CORS setup.

Each publisher controls access to its site and may change its page structure or block automated requests. A source that cannot be fetched is reported in its card; the other sources continue to work independently. Review results are held in server memory and may be refreshed after a new Vercel instance starts.
