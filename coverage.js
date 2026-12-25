// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright the Karst contributors.
//
// Cross-cloud estavelle reach model for coverage.html. Every US location in
// Karst's cloud catalog (server/management/internals/karst/cloudcatalog in
// the karst repository) is grouped into one node per metro, and each 2020
// Census population cell is assigned to its nearest node on the same
// landmass. Round trip = access delay + 2 x distance x route factor / 200
// km per ms (light in fibre). No build step: d3-geo and topojson-client are
// vendored under vendor/.
(() => {
  "use strict";

  // Metros: [name, state, lat, lon].
  const M = {
    sea: ["Seattle", "WA", 47.61, -122.33], pdx: ["Portland", "OR", 45.52, -122.68], tdl: ["The Dalles", "OR", 45.59, -121.18],
    bdm: ["Boardman", "OR", 45.84, -119.70], qcy: ["Quincy", "WA", 47.23, -119.85], sf: ["San Francisco Bay Area", "CA", 37.55, -122.05],
    lax: ["Los Angeles", "CA", 34.05, -118.24], las: ["Las Vegas", "NV", 36.17, -115.14], phx: ["Phoenix", "AZ", 33.45, -112.07],
    slc: ["Salt Lake City", "UT", 40.76, -111.89], den: ["Denver", "CO", 39.74, -104.99], cys: ["Cheyenne", "WY", 41.14, -104.82],
    sat: ["San Antonio", "TX", 29.42, -98.49], dfw: ["Dallas", "TX", 32.78, -96.80], hou: ["Houston", "TX", 29.76, -95.37],
    cbf: ["Council Bluffs", "IA", 41.26, -95.86], mci: ["Kansas City", "MO", 39.10, -94.58], dsm: ["Des Moines", "IA", 41.59, -93.62],
    msp: ["Minneapolis", "MN", 44.98, -93.27], chi: ["Chicago", "IL", 41.88, -87.63], atl: ["Atlanta", "GA", 33.75, -84.39],
    oh: ["Columbus", "OH", 39.96, -83.00], mia: ["Miami", "FL", 25.76, -80.19], mck: ["Moncks Corner", "SC", 33.20, -80.01],
    boy: ["Boydton", "VA", 36.67, -78.39], nva: ["Northern Virginia", "VA", 39.04, -77.49], phl: ["Philadelphia", "PA", 39.95, -75.17],
    nyc: ["New York", "NY", 40.71, -74.01], bos: ["Boston", "MA", 42.36, -71.06], hnl: ["Honolulu", "HI", 21.31, -157.86]
  };

  // Locations: [provider, code, kind, metro]. kind: r region, z AWS Local Zone, g government cloud.
  const lz = (parent, pairs) => pairs.map(([m, c]) => ["aws", `${parent}-${c}`, "z", m]);
  const S = [
    ["aws", "us-east-1", "r", "nva"], ["aws", "us-east-2", "r", "oh"], ["aws", "us-west-1", "r", "sf"], ["aws", "us-west-2", "r", "bdm"],
    ...lz("us-east-1", [["bos", "bos-1"], ["mia", "mia-1"], ["mia", "mia-2"], ["atl", "atl-1"], ["atl", "atl-2"], ["chi", "chi-1"], ["chi", "chi-2"],
      ["nyc", "nyc-1"], ["nyc", "nyc-2"], ["phl", "phl-1"], ["dfw", "dfw-1"], ["dfw", "dfw-2"], ["mci", "mci-1"], ["msp", "msp-1"],
      ["hou", "iah-1"], ["hou", "iah-2"]]),
    ...lz("us-west-2", [["sea", "sea-1"], ["pdx", "pdx-1"], ["lax", "lax-1"], ["las", "las-1"], ["las", "las-2"], ["phx", "phx-1"],
      ["phx", "phx-2"], ["den", "den-1"], ["hnl", "hnl-1"]]),
    ["azure", "eastus", "r", "boy"], ["azure", "eastus2", "r", "boy"], ["azure", "centralus", "r", "dsm"], ["azure", "northcentralus", "r", "chi"],
    ["azure", "southcentralus", "r", "sat"], ["azure", "westcentralus", "r", "cys"], ["azure", "westus", "r", "sf"], ["azure", "westus2", "r", "qcy"],
    ["azure", "westus3", "r", "phx"],
    ["gcp", "us-east1", "r", "mck"], ["gcp", "us-east4", "r", "nva"], ["gcp", "us-east5", "r", "oh"], ["gcp", "us-central1", "r", "cbf"],
    ["gcp", "us-west1", "r", "tdl"], ["gcp", "us-west2", "r", "lax"], ["gcp", "us-west3", "r", "slc"], ["gcp", "us-west4", "r", "las"],
    ["gcp", "us-south1", "r", "dfw"],
    ["aws", "us-gov-west-1", "g", "pdx"], ["aws", "us-gov-east-1", "g", "oh"],
    ["azure", "usgovvirginia", "g", "boy"], ["azure", "usgovtexas", "g", "sat"], ["azure", "usgovarizona", "g", "phx"],
    ["azure", "usdodeast", "g", "boy"], ["azure", "usdodcentral", "g", "dsm"]
  ].map(([p, code, k, m]) => ({ p, code, k, m }));

  const P = { aws: "AWS", azure: "Azure", gcp: "GCP" };
  const on = { aws: true, azure: true, gcp: true, r: true, z: true, g: false, reach: true, miss: true };
  const metroOn = Object.fromEntries(Object.keys(M).map(m => [m, true]));
  let sel = null, geo = null, grid = null, stats = null;

  const $ = id => document.getElementById(id);
  const col = p => `var(--cov-${p})`;
  const area = (la, lo) => la < 30 && lo < -150 ? "hi" : la > 50 && (lo < -129 || lo > 170) ? "ak" : "us";
  const AREA = { us: "the contiguous states", ak: "Alaska", hi: "Hawaii" };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const shape = (k, c, x, y) => k === "r"
    ? `<circle class="mk" cx="${x}" cy="${y}" r="5.5" fill="${c}" stroke="var(--paper)" stroke-width="1.5" style="transform-origin:${x}px ${y}px"/>`
    : k === "g"
      ? `<rect class="mk" x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" fill="var(--paper)" stroke="${c}" stroke-width="2.2"/>`
      : `<rect class="mk" x="${x - 4.2}" y="${y - 4.2}" width="8.4" height="8.4" transform="rotate(45 ${x} ${y})" fill="${c}" stroke="var(--paper)" stroke-width="1.5"/>`;

  // Controls.
  $("cov-provs").insertAdjacentHTML("beforeend", Object.keys(P).map(p =>
    `<button class="cov-chip" type="button" data-f="${p}" aria-pressed="true"><span class="cov-sw" style="background:${col(p)}"></span>${P[p]}</button>`).join(""));
  $("cov-layers").insertAdjacentHTML("beforeend", [["r", "Regions"], ["z", "Local Zones"], ["g", "Government"], ["reach", "Reach"], ["miss", "People outside"]]
    .map(([f, l]) => `<button class="cov-chip" type="button" data-f="${f}" aria-pressed="${on[f]}">${l}</button>`).join(""));
  document.querySelectorAll(".cov-chip[data-f]").forEach(b => b.addEventListener("click", () => {
    on[b.dataset.f] = !on[b.dataset.f]; b.setAttribute("aria-pressed", on[b.dataset.f]); update();
  }));
  $("cov-route").addEventListener("change", update);

  const connName = v => v <= 1.5 ? "home fibre" : v <= 3.5 ? "good cable" : v <= 5.5 ? "typical cable or VDSL" : v <= 8 ? "weak cable or busy Wi-Fi" : v <= 15 ? "5G" : "LTE";
  const label = { "cov-budget": v => `${v} ms`, "cov-acc": v => `${v} ms, ${connName(v)}` };
  const out = { "cov-budget": "cov-bval", "cov-acc": "cov-aval" };
  const sliderLabel = id => {
    const b = $(id), v = +b.value;
    $(out[id]).textContent = label[id](v);
    b.setAttribute("aria-valuetext", label[id](v).replace(" ms", " milliseconds"));
    b.style.setProperty("--fill", ((v - b.min) / (b.max - b.min) * 100) + "%");
  };
  let raf = 0;
  for (const id of ["cov-budget", "cov-acc"]) {
    $(id).addEventListener("input", () => { sliderLabel(id); cancelAnimationFrame(raf); raf = requestAnimationFrame(update); });
    sliderLabel(id);
  }

  const params = () => ({ budget: +$("cov-budget").value, acc: +$("cov-acc").value, route: +$("cov-route").value });
  const radius = ({ budget, acc, route }) => Math.max(0, (budget - acc) * 200 / (2 * route));
  const offered = s => on[s.p] && on[s.k];
  const vis = () => S.filter(s => offered(s) && metroOn[s.m]);

  const mids = Object.keys(M).sort((a, b) => M[a][0].localeCompare(M[b][0]));
  $("cov-metros").innerHTML = mids.map(m => `<button class="cov-chip sm" type="button" data-m="${m}" aria-pressed="true">${esc(M[m][0])}</button>`).join("");
  $("cov-metros").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { metroOn[b.dataset.m] = !metroOn[b.dataset.m]; update(); }));
  $("cov-mall").addEventListener("click", () => { for (const m of mids) metroOn[m] = true; update(); });
  $("cov-mnone").addEventListener("click", () => { for (const m of mids) metroOn[m] = false; update(); });

  function chips() {
    $("cov-metros").querySelectorAll("button").forEach(b => {
      const m = b.dataset.m, avail = S.some(s => s.m === m && offered(s));
      b.disabled = !avail; b.setAttribute("aria-pressed", metroOn[m] && avail);
      b.title = avail ? "" : "No locations here from the providers shown";
    });
  }

  const byMetro = list => { const g = {}; for (const s of list) (g[s.m] || (g[s.m] = [])).push(s); return g; };
  const R = Math.PI / 180;
  const hav = (la1, lo1, la2, lo2) => {
    const a = Math.sin((la2 - la1) * R / 2) ** 2 + Math.cos(la1 * R) * Math.cos(la2 * R) * Math.sin((lo2 - lo1) * R / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
  };
  const fmtPop = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " m" : n >= 1e3 ? Math.round(n / 1e3) + " k" : String(n);

  function compute() {
    const pr = params(), metros = Object.keys(byMetro(vis())), rad = radius(pr);
    if (!grid || !metros.length) { stats = { metros, rad, pr, none: !metros.length }; return; }
    const per = {}, cells = [], byArea = { us: [], ak: [], hi: [] }, orphan = { us: 0, ak: 0, hi: 0 };
    let tot = 0, cov = 0;
    for (const m of metros) { per[m] = { pop: 0, sum: 0, cov: 0 }; byArea[area(M[m][2], M[m][3])].push(m); }
    for (const [la, lo, pop] of grid) {
      const a = area(la, lo);
      let best = Infinity, bm = null;
      for (const m of byArea[a]) { const d = hav(la, lo, M[m][2], M[m][3]); if (d < best) { best = d; bm = m; } }
      const rtt = pr.acc + 2 * best * pr.route / 200, inb = rtt <= pr.budget;
      cells.push([la, lo, pop, rtt, inb]); tot += pop; if (inb) cov += pop;
      if (bm) { const q = per[bm]; q.pop += pop; q.sum += pop * rtt; if (inb) q.cov += pop; } else orphan[a] += pop;
    }
    const sorted = cells.slice().sort((a, b) => a[3] - b[3]);
    const pct = q => { let c = 0; for (const x of sorted) { c += x[2]; if (c >= q * tot) return x[3]; } return sorted.at(-1)[3]; };
    let c = 0, s = 0;
    for (const x of sorted) { if (c >= .95 * tot) break; const t = Math.min(x[2], .95 * tot - c); s += t * x[3]; c += t; }
    stats = { metros, rad, pr, cells, per, tot, cov, orphan, mean95: s / (.95 * tot), median: pct(.5), p95: pct(.95) };
  }

  function figures() {
    const st = stats, pr = st.pr, conn = connName(pr.acc);
    if (st.none) { $("cov-title").textContent = "Turn a metro or provider back on to see coverage."; $("cov-lede").textContent = "No metros are selected."; $("cov-figs").innerHTML = ""; return; }
    if (!st.cells) { $("cov-figs").innerHTML = `<div><b>${st.metros.length}</b><span>metros</span></div>`; return; }
    const share = st.cov / st.tot * 100, sh = share >= 99.95 ? "over 99.9" : share.toFixed(share >= 99 ? 1 : 0);
    $("cov-title").textContent = `With ${conn}, ${sh}% of Americans are within ${pr.budget} ms of the nearest metro.`;
    const orphans = Object.keys(st.orphan).filter(a => st.orphan[a] > 0).map(a => `${AREA[a]} (${fmtPop(st.orphan[a])})`);
    $("cov-lede").textContent = `${st.metros.length} metro${st.metros.length === 1 ? "" : "s"}, each reaching ${Math.round(st.rad)} km on ${pr.route}× fibre routes. The other ${fmtPop(st.tot - st.cov)} people are shown as dots${orphans.length ? `, including everyone in ${orphans.join(" and ")}, with no selected metro there` : ""}.`;
    const ms = x => isFinite(x) ? x.toFixed(1) + "<small> ms</small>" : "–";
    $("cov-figs").innerHTML = [[sh + "<small>%</small>", `within ${pr.budget} ms`], [ms(st.mean95), "mean ping, best-served 95%"], [ms(st.median), "median ping"], [ms(st.p95), "95th percentile"]]
      .map(([b, l]) => `<div><b>${b}</b><span>${l}</span></div>`).join("");
  }

  function table() {
    const st = stats, g = byMetro(vis());
    if (!st.per) { $("cov-rows").innerHTML = ""; return; }
    const ids = st.metros.slice().sort((a, b) => st.per[b].pop - st.per[a].pop);
    $("cov-rows").innerHTML = ids.map(m => {
      const q = st.per[m];
      return `<tr data-m="${m}" tabindex="0" class="${m === sel ? "on" : ""}"><th scope="row" data-l="Metro">${esc(M[m][0])} <small>${M[m][1]}</small></th>`
        + `<td data-l="Locations">${g[m].map(s => `<code><span class="cov-sw" style="background:${col(s.p)}"></span>${s.code}</code>`).join("")}</td>`
        + `<td class="n" data-l="Nearest for">${fmtPop(q.pop)}</td><td class="n" data-l="Mean ping">${q.pop ? (q.sum / q.pop).toFixed(1) + " ms" : "–"}</td>`
        + `<td class="n" data-l="Within budget">${q.pop ? Math.round(q.cov / q.pop * 100) + "%" : "–"}</td></tr>`;
    }).join("");
    $("cov-rows").querySelectorAll("tr[data-m]").forEach(r => {
      const go = () => { sel = r.dataset.m === sel ? null : r.dataset.m; table(); draw(); if (sel) $("cov-fig").scrollIntoView({ block: "nearest", behavior: "smooth" }); };
      r.addEventListener("click", go);
      r.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  function tipFor(m, x, y) {
    const t = $("cov-tip");
    if (!m || !stats.per || !stats.per[m]) { t.hidden = true; return; }
    const list = vis().filter(s => s.m === m), q = stats.per[m];
    t.innerHTML = `<h3>${esc(M[m][0])}, ${M[m][1]}</h3>` + list.map(s => `<div><span class="cov-sw" style="background:${col(s.p)}"></span><code>${s.code}</code>${s.k === "z" ? "<small>Local Zone</small>" : s.k === "g" ? "<small>government</small>" : ""}</div>`).join("")
      + `<p>Nearest metro for ${fmtPop(q.pop)} people, mean ping ${(q.sum / q.pop || 0).toFixed(1)} ms.</p>`;
    t.hidden = false;
    const W = $("cov-fig").clientWidth, w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(4, Math.min(W - w - 4, x + 14)) + "px";
    t.style.top = Math.max(4, y - h - 12) + "px";
  }

  function draw() {
    if (!geo) return;
    const svg = $("cov-map"), W = svg.clientWidth, H = svg.clientHeight, g = byMetro(vis()), st = stats;
    if (!W || !H) return;
    const proj = d3.geoAlbersUsa().fitExtent([[8, 8], [W - 8, H - 8]], geo.nation), path = d3.geoPath(proj);
    let html = `<defs>${["us", "ak", "hi"].map(a => `<clipPath id="cov-clip-${a}"><path d="${path(geo[a]) || ""}"/></clipPath>`).join("")}</defs><path d="${path(geo.nation)}" fill="var(--cov-land)"/>`;
    if (on.reach && st.rad > 0) {
      const circ = d3.geoCircle().radius(st.rad / 111.195).precision(2);
      for (const a of ["us", "ak", "hi"]) {
        const ms = st.metros.filter(m => area(M[m][2], M[m][3]) === a);
        if (ms.length) html += `<g clip-path="url(#cov-clip-${a})" fill="var(--cov-reach)">${ms.map(m => `<path d="${path(circ.center([M[m][3], M[m][2]])()) || ""}"/>`).join("")}</g>`;
      }
    }
    html += `<path d="${path(geo.borders)}" fill="none" stroke="var(--paper)" stroke-width="1.2"/>`;
    if (on.miss && st.cells) {
      const k = Math.max(.006, W / 975 * .011);
      html += `<g fill="var(--cov-miss)" fill-opacity=".62">${st.cells.filter(c => !c[4]).map(c => { const xy = proj([c[1], c[0]]); return xy ? `<circle cx="${xy[0].toFixed(1)}" cy="${xy[1].toFixed(1)}" r="${Math.max(.9, Math.sqrt(c[2]) * k).toFixed(1)}"/>` : ""; }).join("")}</g>`;
    }
    const groups = [], labels = [], boxes = [];
    for (const m of Object.keys(g)) {
      const xy = proj([M[m][3], M[m][2]]); if (!xy) continue;
      const items = g[m], n = items.length, r = n > 1 ? 5 + n * 1.6 : 0;
      const marks = items.map((s, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return shape(s.k, col(s.p), +(r * Math.cos(a)).toFixed(1), +(r * Math.sin(a)).toFixed(1)); }).join("");
      groups.push({ m, x: xy[0], y: xy[1], r, html: `<g class="cov-metro${m === sel ? " on" : ""}" data-m="${m}" tabindex="0" role="button" aria-label="${esc(M[m][0])}" transform="translate(${xy[0].toFixed(1)},${xy[1].toFixed(1)})"><circle class="hit" r="${r + 9}" fill="transparent"/>${marks}</g>` });
    }
    if (W >= 560) {
      const fits = b => !boxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)
        && !groups.some(q => q.x + q.r + 6 > b.x && q.x - q.r - 6 < b.x + b.w && q.y + q.r + 6 > b.y && q.y - q.r - 6 < b.y + b.h);
      const big = m => st.per?.[m]?.pop || 0;
      for (const q of [...groups].sort((a, b) => (b.m === sel) - (a.m === sel) || big(b.m) - big(a.m))) {
        const txt = M[q.m][0], w = txt.length * 7 + 4, h = 15;
        for (const [bx, anchor] of [[q.x + q.r + 8, "start"], [q.x - q.r - 8 - w, "end"]]) {
          const b = { x: bx, y: q.y - h / 2, w, h };
          if (bx > 2 && bx + w < W - 2 && fits(b)) { boxes.push(b); labels.push(`<text x="${(anchor === "start" ? bx : bx + w).toFixed(1)}" y="${(q.y + 4.5).toFixed(1)}" text-anchor="${anchor}">${esc(txt)}</text>`); break; }
        }
      }
    }
    svg.innerHTML = html + labels.join("") + groups.map(q => q.html).join("");
    const pos = m => { const q = groups.find(q => q.m === m); return q ? [q.x, q.y] : [0, 0]; };
    svg.querySelectorAll(".cov-metro").forEach(el => {
      const m = el.dataset.m, go = () => { sel = sel === m ? null : m; table(); draw(); };
      el.addEventListener("pointerenter", () => tipFor(m, ...pos(m)));
      el.addEventListener("pointerleave", () => tipFor(sel, ...pos(sel)));
      el.addEventListener("click", go);
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    if (sel && g[sel]) tipFor(sel, ...pos(sel)); else $("cov-tip").hidden = true;
  }

  function update() { chips(); compute(); if (sel && !stats.metros.includes(sel)) sel = null; figures(); table(); draw(); }
  update();
  new ResizeObserver(draw).observe($("cov-map"));

  Promise.all([fetch("data/coverage/us-states.json").then(r => r.json()), fetch("data/coverage/population-grid.json").then(r => r.json())])
    .then(([us, cells]) => {
      const gs = us.objects.states.geometries;
      geo = {
        nation: topojson.feature(us, us.objects.nation),
        borders: topojson.mesh(us, us.objects.states, (a, b) => a !== b),
        us: topojson.merge(us, gs.filter(g => +g.id < 60 && g.id !== "02" && g.id !== "15")),
        ak: topojson.feature(us, gs.find(g => g.id === "02")),
        hi: topojson.feature(us, gs.find(g => g.id === "15"))
      };
      grid = cells; $("cov-msg").remove(); update();
    })
    .catch(() => { $("cov-msg").textContent = "The map or population data didn't load."; });
})();
