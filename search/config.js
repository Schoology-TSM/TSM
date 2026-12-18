/* TSM Search settings – edit this file, nothing else needs touching. */
window.TSM_SEARCH = {
  // RECOMMENDED: the address of your free Cloudflare Worker (see search/README.md).
  // Example: "https://tsm-search.yourname.workers.dev"
  proxy: "tsm-search.tsmgamesinc.workers.dev/",

  // Optional: SearXNG instances the browser may ask directly. They must allow JSON and CORS,
  // which most public ones don't. Your own instance is the best choice here.
  instances: [],

  // With no proxy, try to find working public instances from the searx.space directory.
  discover: true,

  timeoutMs: 9000
};
