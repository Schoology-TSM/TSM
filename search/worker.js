/**
 * TSM Search – SearXNG relay (Cloudflare Workers, free plan, no API keys)
 *
 * Why this exists: public SearXNG instances usually refuse JSON requests and don't send
 * CORS headers to browsers. This tiny relay asks the instances for you (server-side),
 * picks healthy ones automatically, and hands the real results back to the TSM Search page.
 *
 * Optional settings (Worker -> Settings -> Variables):
 *   SEARXNG_URL        your own SearXNG instance, tried first (e.g. https://search.example.com)
 *   SEARXNG_INSTANCES  comma-separated extra instances to try
 *   ALLOWED_ORIGIN     lock CORS to your site, e.g. https://yourname.github.io  (default: *)
 */

const CATEGORIES = new Set(["general", "images", "news", "videos", "science", "it", "music", "files", "map", "social media"]);
const TIME_RANGES = new Set(["day", "week", "month", "year"]);
const DIRECTORY_URL = "https://searx.space/data/instances.json";
// Last-resort list, only used if the live directory can't be loaded. Instances come and go.
const FALLBACK_SEEDS = [
  "https://searx.be", "https://search.sapti.me", "https://searx.tiekoetter.com",
  "https://priv.au", "https://search.ononoki.org", "https://searxng.world"
];
const PER_ROUND = 4;      // instances asked at the same time
const MAX_ROUNDS = 3;     // so at most 12 instances per search
const TIMEOUT_MS = 6500;

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, cors);

    const input = cleanParams(new URL(request.url).searchParams);
    if (!input) return json({ error: "bad_request", message: "Missing or invalid search text." }, 400, cors);

    const cache = caches.default;
    const cacheKey = new Request("https://tsm-search.cache/?" + input.toString());
    const hit = await cache.match(cacheKey);
    if (hit) return withCors(hit, cors);

    const candidates = await listInstances(env, ctx);
    let emptyButValid = null;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const batch = candidates.slice(round * PER_ROUND, (round + 1) * PER_ROUND);
      if (!batch.length) break;
      const attempts = batch.map(base => askInstance(base, input).then(r => {
        if (r.results.length) return r;
        emptyButValid = emptyButValid || r;
        throw new Error("empty");
      }));
      try {
        const winner = await Promise.any(attempts);
        const res = json(winner, 200, { ...cors, "Cache-Control": "public, max-age=300" });
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
        return res;
      } catch (_) { /* whole batch failed: next round */ }
    }
    if (emptyButValid) return json(emptyButValid, 200, cors);
    return json({ error: "no_instance", message: "No SearXNG instance answered. Try again in a moment." }, 502, cors);
  }
};

function cleanParams(sp) {
  const q = (sp.get("q") || "").trim().slice(0, 300);
  if (!q) return null;
  const out = new URLSearchParams({ q });
  const page = parseInt(sp.get("pageno") || "1", 10);
  out.set("pageno", String(Number.isFinite(page) ? Math.min(Math.max(page, 1), 10) : 1));
  const cat = sp.get("categories");
  out.set("categories", CATEGORIES.has(cat) ? cat : "general");
  const tr = sp.get("time_range");
  if (TIME_RANGES.has(tr)) out.set("time_range", tr);
  const safe = sp.get("safesearch");
  if (["0", "1", "2"].includes(safe)) out.set("safesearch", safe);
  const lang = sp.get("language");
  if (lang && /^[a-zA-Z]{2,3}([-_][a-zA-Z]{2,4})?$|^auto$/.test(lang)) out.set("language", lang);
  return out;
}

async function listInstances(env, ctx) {
  const own = [env.SEARXNG_URL, ...(env.SEARXNG_INSTANCES || "").split(",")].map(s => (s || "").trim()).filter(Boolean);
  let found = [];
  try {
    const res = await fetch(DIRECTORY_URL, { cf: { cacheTtl: 21600, cacheEverything: true }, signal: AbortSignal.timeout(5000) });
    if (res.ok) found = rankDirectory(await res.json());
  } catch (_) { /* fall back below */ }
  const merged = [...own, ...found, ...FALLBACK_SEEDS].map(u => u.replace(/\/+$/, ""));
  return [...new Set(merged)];
}

/** Turns searx.space's directory into a best-first list of https instances. */
export function rankDirectory(data) {
  const all = (data && data.instances) || {};
  return Object.entries(all)
    .filter(([url, i]) => url.startsWith("https://") && !/\.(onion|i2p)\b/.test(url) && i && i.http && i.http.status_code === 200)
    .map(([url, i]) => {
      const s = (i.timing && i.timing.search) || {};
      return { url, ok: Number(s.success_percentage) || 0, speed: Number(s.all && s.all.median) || 9 };
    })
    .filter(x => x.ok >= 70)
    .sort((a, b) => b.ok - a.ok || a.speed - b.speed)
    .slice(0, 24)
    .map(x => x.url);
}

async function askInstance(base, input) {
  const url = base + "/search?" + input.toString() + "&format=json";
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "TSM-Search/1.0 (+SearXNG relay)" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "follow"
  });
  if (!res.ok) throw new Error("http " + res.status);
  if (!(res.headers.get("content-type") || "").includes("json")) throw new Error("not json");
  return slim(await res.json(), base);
}

/** Keep only what the page needs. */
export function slim(d, base) {
  if (!d || !Array.isArray(d.results)) throw new Error("bad shape");
  const str = v => (typeof v === "string" ? v : "");
  return {
    query: str(d.query),
    number_of_results: Number(d.number_of_results) || 0,
    instance: new URL(base).host,
    results: d.results.filter(r => r && typeof r.url === "string").map(r => ({
      title: str(r.title), url: r.url, content: str(r.content),
      engine: str(r.engine), engines: Array.isArray(r.engines) ? r.engines.filter(e => typeof e === "string").slice(0, 4) : [],
      publishedDate: str(r.publishedDate), thumbnail: str(r.thumbnail || r.thumbnail_src),
      img_src: str(r.img_src), category: str(r.category)
    })),
    suggestions: (d.suggestions || []).filter(s => typeof s === "string").slice(0, 8),
    corrections: (d.corrections || []).filter(s => typeof s === "string").slice(0, 3),
    answers: (d.answers || []).map(a => (typeof a === "string" ? a : str(a && a.answer))).filter(Boolean).slice(0, 3),
    infoboxes: (d.infoboxes || []).slice(0, 1).map(b => ({
      infobox: str(b.infobox), content: str(b.content).slice(0, 600), img_src: str(b.img_src),
      urls: Array.isArray(b.urls) ? b.urls.filter(u => u && typeof u.url === "string").slice(0, 3).map(u => ({ title: str(u.title), url: u.url })) : []
    }))
  };
}

function corsHeaders(request, env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}
function withCors(res, cors) {
  const r = new Response(res.body, res);
  Object.entries(cors).forEach(([k, v]) => r.headers.set(k, v));
  return r;
}
function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}
