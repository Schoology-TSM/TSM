/* TSM Search – front end. All results come live from SearXNG; nothing here is hardcoded. */
(function () {
  "use strict";
  var CFG = Object.assign({ proxy: "", instances: [], discover: true, timeoutMs: 9000 }, window.TSM_SEARCH || {});
  var $ = function (id) { return document.getElementById(id); };
  var CATS = [["general", "All"], ["images", "Images"], ["news", "News"], ["videos", "Videos"], ["science", "Science"], ["it", "Tech"]];
  var TIMES = [["", "Any time"], ["day", "Past day"], ["week", "Past week"], ["month", "Past month"], ["year", "Past year"]];
  var SAFE = [["0", "Safe: off"], ["1", "Safe: moderate"], ["2", "Safe: strict"]];
  var S = { q: "", cat: "general", time: "", safe: "1", page: 1, ticket: 0 };
  var discovered = null;

  /* ---------- small helpers ---------- */
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function safeUrl(u) { try { var x = new URL(u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } }
  function link(href, text, cls) {
    var a = el("a", cls, text); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; return a;
  }
  function qs(p, extra) {
    var o = new URLSearchParams({ q: p.q, pageno: String(p.page), categories: p.cat, safesearch: p.safe });
    if (p.time) o.set("time_range", p.time);
    if (extra) Object.keys(extra).forEach(function (k) { o.set(k, extra[k]); });
    return o.toString();
  }

  /* ---------- talking to SearXNG ---------- */
  function getJSON(url) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, CFG.timeoutMs);
    return fetch(url, { headers: { Accept: "application/json" }, signal: ctl.signal, credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (d) { if (!d || !Array.isArray(d.results)) throw new Error("bad shape"); return d; })
      .finally(function () { clearTimeout(t); });
  }
  function directCandidates() {
    var base = CFG.instances.slice();
    if (!CFG.discover) return Promise.resolve(base);
    if (discovered) return Promise.resolve(base.concat(discovered));
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 8000);
    return fetch("https://searx.space/data/instances.json", { signal: ctl.signal, credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var all = (d && d.instances) || {};
        discovered = Object.keys(all).filter(function (u) {
          var i = all[u], s = i && i.timing && i.timing.search;
          return u.indexOf("https://") === 0 && !/\.(onion|i2p)\b/.test(u) && i.http && i.http.status_code === 200 && s && s.success_percentage >= 80;
        }).sort(function (a, b) {
          var sa = all[a].timing.search, sb = all[b].timing.search;
          return ((sa.all && sa.all.median) || 9) - ((sb.all && sb.all.median) || 9);
        }).slice(0, 6);
        return base.concat(discovered);
      })
      .catch(function () { discovered = []; return base; })
      .finally(function () { clearTimeout(t); });
  }
  function fetchResults(p) {
    var step = CFG.proxy ? getJSON(CFG.proxy.replace(/\/+$/, "") + "/?" + qs(p)) : Promise.reject(new Error("no proxy"));
    return step.catch(function () {
      return directCandidates().then(function (list) {
        var i = 0;
        function next() {
          if (i >= list.length) return Promise.reject(new Error("unavailable"));
          var base = list[i++].replace(/\/+$/, "");
          return getJSON(base + "/search?" + qs(p, { format: "json" })).then(function (d) {
            try { d.instance = new URL(base).host; } catch (e) {}
            return d;
          }).catch(next);
        }
        return next();
      });
    });
  }

  /* ---------- rendering ---------- */
  var main = $("main");
  function clearMain() { main.textContent = ""; }
  function hero() {
    clearMain();
    var h = el("div", "hero"); var m = el("div", "mark", "T"); h.append(m, el("h1", null, "SEARCH"), el("p", null, "Search the whole web. Results open in a new tab."));
    main.appendChild(h);
  }
  function skeleton() { clearMain(); for (var i = 0; i < 5; i++) main.appendChild(el("div", "skel")); }
  function errorCard(kind) {
    clearMain();
    var c = el("div", "card err");
    if (kind === "setup") {
      c.append(el("h2", null, "Search isn’t connected yet"),
        el("p", null, "No search service answered. If you run this site: deploy the free search worker and put its address in search/config.js (steps are in search/README.md)."));
    } else {
      c.append(el("h2", null, "Couldn’t reach the search service"), el("p", null, "Check your connection and try again."));
    }
    var b = el("button", "btn", "Try again"); b.type = "button"; b.onclick = function () { run(false); }; c.appendChild(b);
    main.appendChild(c);
  }
  function host(u) { return u.hostname.replace(/^www\./, ""); }
  function crumb(u) {
    var d = el("div", "crumb"); var f = el("div", "fav", host(u).charAt(0));
    var path = (u.pathname + u.search).replace(/\/$/, "");
    d.append(f, el("span", null, host(u) + (path && path !== "/" ? " › " + decodeURIComponent(path).slice(0, 70) : "")));
    return d;
  }
  function textResult(r, u) {
    var row = el("article", "res"), body = el("div", "body");
    body.append(crumb(u), (function () { var h = el("h3"); h.appendChild(link(u.href, r.title || u.href)); return h; })());
    if (r.content) body.appendChild(el("p", null, r.content));
    var bits = [];
    if (r.publishedDate) { var dt = new Date(r.publishedDate); if (!isNaN(dt)) bits.push(dt.toLocaleDateString()); }
    if (r.engines && r.engines.length) bits.push(r.engines.join(", "));
    if (bits.length) body.appendChild(el("div", "tag", bits.join(" · ")));
    row.appendChild(body);
    var th = r.thumbnail && safeUrl(r.thumbnail);
    if (th) { var im = el("img", "thumb"); im.src = th.href; im.alt = ""; im.loading = "lazy"; im.referrerPolicy = "no-referrer"; im.onerror = function () { im.remove(); }; row.appendChild(im); }
    return row;
  }
  function imageGrid(list) {
    var g = el("div", "grid");
    list.forEach(function (r) {
      var u = safeUrl(r.url), src = safeUrl(r.thumbnail || r.img_src); if (!u || !src) return;
      var a = link(u.href, "", "gi"); var im = el("img"); im.src = src.href; im.alt = r.title || ""; im.loading = "lazy"; im.referrerPolicy = "no-referrer";
      im.onerror = function () { a.remove(); }; a.append(im, el("span", null, r.title || host(u)));
      g.appendChild(a);
    });
    return g;
  }
  function render(d) {
    clearMain();
    var list = d.results.filter(function (r) { return safeUrl(r.url); });
    var corr = (d.corrections || [])[0];
    if (corr) { var did = el("div", "did", "Did you mean "); var a = el("a", null, corr); a.href = "#"; a.onclick = function (e) { e.preventDefault(); $("q").value = corr; submit(corr); }; did.appendChild(a); main.appendChild(did); }
    (d.answers || []).forEach(function (t) { main.appendChild(el("div", "card answer", t)); });
    var box = (d.infoboxes || [])[0];
    if (box && box.infobox && S.page === 1) {
      var c = el("div", "card info"); c.appendChild(el("h2", null, box.infobox));
      if (box.content) c.appendChild(el("p", null, box.content));
      var ls = el("div", "links"); (box.urls || []).forEach(function (x) { if (safeUrl(x.url)) ls.appendChild(link(x.url, x.title || host(safeUrl(x.url)))); });
      if (ls.children.length) c.appendChild(ls); main.appendChild(c);
    }
    var meta = list.length + " results on page " + S.page + (d.instance ? " · via " + d.instance : "") + " · Powered by SearXNG";
    main.appendChild(el("div", "meta", meta));
    if (!list.length) {
      var n = el("div", "card err"); n.append(el("h2", null, "No results for “" + S.q + "”"), el("p", null, "Try different words, another tab, or a wider time range.")); main.appendChild(n);
    } else if (S.cat === "images") {
      main.appendChild(imageGrid(list));
    } else {
      list.forEach(function (r) { main.appendChild(textResult(r, safeUrl(r.url))); });
    }
    var sg = (d.suggestions || []);
    if (sg.length) {
      var w = el("div", "sugg"); sg.slice(0, 6).forEach(function (s) { var b = el("button", "chip", s); b.type = "button"; b.onclick = function () { $("q").value = s; submit(s); }; w.appendChild(b); });
      main.appendChild(w);
    }
    var pg = el("div", "pager"), prev = el("button", "btn", "← Previous"), next = el("button", "btn", "Next →");
    prev.type = next.type = "button"; prev.disabled = S.page <= 1; next.disabled = !list.length || S.page >= 10;
    prev.onclick = function () { S.page--; run(true); }; next.onclick = function () { S.page++; run(true); };
    pg.append(prev, el("span", null, "Page " + S.page), next); main.appendChild(pg);
    main.appendChild(el("div", "foot", "Results open in a new tab."));
  }

  /* ---------- controls ---------- */
  function buildTabs() {
    var t = $("tabs"); t.textContent = "";
    CATS.forEach(function (c) {
      var b = el("button", "tab", c[1]); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(S.cat === c[0]));
      b.onclick = function () { S.cat = c[0]; S.page = 1; buildTabs(); if (S.q) run(true); }; t.appendChild(b);
    });
    t.appendChild(el("div", "sp"));
    var f = el("div", "filters");
    [[TIMES, "time", "Time range"], [SAFE, "safe", "Safe search"]].forEach(function (x) {
      var s = el("select"); s.setAttribute("aria-label", x[2]);
      x[0].forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; if (S[x[1]] === o[0]) op.selected = true; s.appendChild(op); });
      s.onchange = function () { S[x[1]] = s.value; if (x[1] === "safe") store("tsm_safe", s.value); S.page = 1; if (S.q) run(true); };
      f.appendChild(s);
    });
    t.appendChild(f);
  }
  function syncUrl() {
    try {
      var u = new URL(location.href); if (S.q) u.searchParams.set("q", S.q); else u.searchParams.delete("q");
      history.replaceState(null, "", u.pathname + u.search);
    } catch (e) {}
  }
  function run(keepScroll) {
    if (!S.q) { hero(); document.title = "TSM Search"; return; }
    var my = ++S.ticket; skeleton(); syncUrl(); document.title = S.q + " – TSM Search";
    fetchResults(S).then(function (d) {
      if (my !== S.ticket) return; render(d); if (!keepScroll) window.scrollTo(0, 0); else window.scrollTo({ top: 0 });
    }).catch(function () {
      if (my !== S.ticket) return; errorCard(CFG.proxy ? "net" : "setup");
    });
  }
  function submit(text) {
    var v = (text != null ? text : $("q").value).trim(); if (!v) { $("q").focus(); return; }
    S.q = v; S.page = 1; $("q").value = v; $("clear").hidden = false; $("q").blur(); run(false);
  }
  $("form").addEventListener("submit", function (e) { e.preventDefault(); submit(); });
  $("q").addEventListener("input", function () { $("clear").hidden = !$("q").value; });
  $("clear").onclick = function () { $("q").value = ""; $("clear").hidden = true; $("q").focus(); };
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== $("q") && !e.metaKey && !e.ctrlKey) { e.preventDefault(); $("q").focus(); }
  });

  var saved = store("tsm_safe"); if (saved === "0" || saved === "1" || saved === "2") S.safe = saved;
  buildTabs();
  var start = new URLSearchParams(location.search).get("q");
  if (start && start.trim()) submit(start); else hero();
})();
