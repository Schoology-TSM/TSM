# TSM Search

A real web search page for TSM Games, powered by [SearXNG](https://docs.searxng.org/) (free, open source, no API keys).
Every result is fetched live from SearXNG when someone searches. Nothing is hardcoded.

## How it fits together

```
TSM Search page (search/index.html)  ->  your free Cloudflare Worker (search/worker.js)  ->  healthy public SearXNG instances
```

Public SearXNG instances usually refuse JSON requests and don't send CORS headers to browsers, so a page on
GitHub Pages can't reliably ask them directly. The Worker asks them for you, picks working instances from
the live searx.space directory, and returns the results with the right headers. The Worker is free
(Cloudflare's free plan allows 100,000 requests a day) and needs no API key or credit card.

## Setup (about 5 minutes, one time)

1. Create a free account at <https://dash.cloudflare.com/sign-up> (no card needed).
2. Open **Workers & Pages -> Create -> Create Worker**, name it `tsm-search`, click **Deploy**.
3. Click **Edit code**, delete the sample code, paste the whole of `search/worker.js`, click **Deploy**.
4. Copy your Worker address (looks like `https://tsm-search.yourname.workers.dev`).
5. Open `search/config.js` and set `proxy: "https://tsm-search.yourname.workers.dev"`. Commit the change.

Test it by opening `https://tsm-search.yourname.workers.dev/?q=hello`. You should see JSON with real results.

### Optional Worker settings (Worker -> Settings -> Variables)

| Name | What it does |
| --- | --- |
| `SEARXNG_URL` | Your own SearXNG instance, tried first (best reliability) |
| `SEARXNG_INSTANCES` | Extra instances to try, comma-separated |
| `ALLOWED_ORIGIN` | Only allow your site, e.g. `https://yourname.github.io` |

## Without the Worker

If `proxy` is empty the page tries to find public instances itself through the searx.space directory.
That sometimes works, but most public instances block browser requests, so expect it to fail often.
When nothing answers, the page says search isn't connected. It never shows made-up results.

## Using your own SearXNG instance

Most reliable option. In your instance's `settings.yml` make sure `search.formats` includes `json`, then put its
address in the Worker's `SEARXNG_URL` variable (or in `instances` in `config.js` if it also sends CORS headers).

## Troubleshooting

- **"Search isn't connected yet"**: `proxy` in `config.js` is empty or wrong.
- **"Couldn't reach the search service"**: the Worker couldn't find a working instance right now; try again, or set `SEARXNG_URL`.
- **No results for a normal search**: public instances sometimes rate-limit. Searching again usually works.
- Results open in a new tab. Some sites can't be shown inside other pages, so this is the dependable way to open them.

## Files

- `index.html`, `search.js`: the search page
- `config.js`: your settings
- `worker.js`: the Cloudflare Worker relay
