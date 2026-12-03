const pct = (v, d = 0) => v == null ? "–" : `<span class="${v >= 0 ? "up" : "down"}">${(v * 100).toFixed(d)}%</span>`;
const $ = id => document.getElementById(id);
const show = (id, html) => { const el = $(id); if (el) el.innerHTML = html || `<p class="empty">Sin datos.</p>`; };
const IDS = ["assets", "corr-vs", "ratios-clases", "ratios-commodities", "ratios-rv", "cape", "corr", "div", "corr-countries"];
IDS.forEach(id => show(id, '<div class="skeleton" aria-busy="true"></div>'));
const fail = () => IDS.forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>'));

function spark(dates, values, extra = {}) {
  const n = values.length, min = Math.min(...values), max = Math.max(...values), W = 400, H = 100;
  const x = i => (i / (n - 1)) * W, y = v => H - ((v - min) / (max - min || 1)) * (H - 4) - 2;
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const mean = extra.mean != null ? `<line class="mean" x1="0" x2="${W}" y1="${y(extra.mean)}" y2="${y(extra.mean)}"/>` : "";
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><title>${dates[0]} → ${dates[n - 1]}</title>${mean}<polyline class="line" points="${pts}"/></svg>`;
}

function assets(list) {
  const groups = [...new Set(list.map(a => a.group))];
  let h = "<table><tr><th>Activo</th><th>Último</th><th>1d</th><th>1m</th><th>YTD</th><th>1a</th><th>5a</th><th>Vs. máx</th></tr>";
  for (const g of groups) {
    h += `<tr><td colspan="8" class="group">${g}</td></tr>`;
    for (const a of list.filter(a => a.group === g))
      h += `<tr><td>${a.name} <span class="muted">${a.key}</span></td><td>${a.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</td><td>${pct(a.d1, 1)}</td><td>${pct(a.m1, 1)}</td><td>${pct(a.ytd)}</td><td>${pct(a.y1)}</td><td>${pct(a.y5)}</td><td>${pct(a.drawdown)}</td></tr>`;
  }
  return h + "</table>";
}

function verdict(r) {
  if (!r.den_label) return "";
  const [cls, txt] = r.pctile >= 80 ? ["accent", `Favorece ${r.den_label}`] : r.pctile <= 20 ? ["accent", `Favorece ${r.num_label}`] : ["muted", "Sin señal clara"];
  return `<p class="verdict ${cls}">${txt}</p>`;
}

function ratios(list) {
  return list.map(r => `<div class="card"><h3>${r.name}</h3>${verdict(r)}
    <div><span class="big">${r.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</span>
    <span class="muted"> percentil ${r.pctile} · z ${r.zscore} · desde ${r.since.slice(0, 4)}</span></div>
    <div class="bar"><i style="width:${r.pctile}%"></i></div>
    ${spark(r.series.dates, r.series.values, {mean: r.mean})}
    ${r.link ? `<p class="muted"><a href="${r.link}" target="_blank" rel="noopener">Segunda opinión: ${r.link_label || "ver fuente"} ↗</a></p>` : ""}</div>`).join("");
}

function cape(c) {
  let h = `<p class="muted">Dato al ${c.date}. USA / mundo: ${c.usa_vs_world.last} (percentil ${c.usa_vs_world.pctile}).</p><div class="grid">
    <div class="card"><h3>CAPE USA en el tiempo</h3>${spark(c.usa.dates, c.usa.values)}</div></div>
    <div class="table-wrap"><table><tr><th>País</th><th>CAPE</th><th>Mediana</th><th>Percentil</th><th>Desde</th></tr>`;
  for (const p of c.countries)
    h += `<tr><td>${p.country}</td><td>${p.last}</td><td>${p.median}</td><td>${p.pctile}</td><td>${p.since}</td></tr>`;
  return h + "</table></div>";
}

// "¿Realmente diversifico?": correlación de cada activo contra uno base, ordenada de menor a mayor.
const corrLabel = v => v < 0.3 ? ["Diversifica", "good"] : v <= 0.7 ? ["Parcial", "muted"] : ["Se mueve igual", "bad"];
function corrVs(c, names, base) {
  const i = c.keys.indexOf(base);
  const rows = c.keys.map((k, j) => [k, c.matrix[i][j]]).filter(([k, v]) => k !== base && v != null).sort((a, b) => a[1] - b[1]);
  return `<label class="muted" for="corr-base">Comparar contra </label>
    <select id="corr-base">${c.keys.map(k => `<option value="${k}"${k === base ? " selected" : ""}>${names[k] || k}</option>`).join("")}</select>
    <div class="card corr-list">${rows.map(([k, v]) => {
      const [txt, cls] = corrLabel(v);
      return `<div class="corr-row"><span>${names[k] || k}</span>
        <span class="bar"><i style="width:${Math.max(v, 0) * 100}%"></i></span>
        <b class="num">${v.toFixed(2)}</b><span class="tag ${cls}">${txt}</span></div>`;
    }).join("")}</div>`;
}

function corr(c) {
  const col = v => v == null ? "transparent" : v >= 0 ? `rgba(var(--heat-pos),${Math.abs(v) * .6})` : `rgba(var(--heat-neg),${Math.abs(v) * .6})`;
  let h = "<table><tr><th></th>" + c.keys.map(k => `<th>${k}</th>`).join("") + "</tr>";
  c.matrix.forEach((row, i) => {
    h += `<tr><td>${c.keys[i]}</td>` + row.map(v => `<td class="cell" style="background:${col(v)}">${v == null ? "" : v.toFixed(2)}</td>`).join("") + "</tr>";
  });
  return h + "</table>";
}

const MINE_KEY = "mi-portafolio";
const loadMine = () => JSON.parse(localStorage.getItem(MINE_KEY) || "{}");

function diversification(dv) {
  const blocks = [["country", "País"], ["sector", "Sector"], ["size", "Tamaño"]].filter(([k]) => dv[k]);
  return blocks.map(([k, title]) => {
    let h = `<div class="card"><h3>${title}</h3>${k === "size" ? `<p class="muted">${dv.size_note}</p>` : ""}
      <table><tr><th></th><th>Ref. %</th><th>Yo %</th><th>Dif.</th></tr>`;
    for (const r of dv[k])
      h += `<tr><td>${r.name}</td><td>${r.weight.toFixed(1)}</td>
        <td><input class="mine" data-k="${k}|${r.name}" data-ref="${r.weight}" type="number" min="0" max="100" step="0.1"></td>
        <td class="diff"></td></tr>`;
    return h + `<tr><td>Total</td><td>${dv[k].reduce((a, r) => a + r.weight, 0).toFixed(0)}</td><td class="tot" data-block="${k}"></td><td></td></tr></table></div>`;
  }).join("");
}

function wireMine() {
  const mine = loadMine();
  const refresh = () => {
    document.querySelectorAll("input.mine").forEach(i => {
      const d = i.parentElement.nextElementSibling;
      const dv = i.value - i.dataset.ref; d.textContent = i.value === "" ? "" : (dv > 0 ? "+" : "") + dv.toFixed(1) + " pp";
    });
    document.querySelectorAll(".tot").forEach(t => {
      const sum = [...document.querySelectorAll("input.mine")].filter(i => i.dataset.k.startsWith(t.dataset.block + "|")).reduce((a, i) => a + (parseFloat(i.value) || 0), 0);
      t.textContent = sum ? sum.toFixed(0) : "";
    });
  };
  document.querySelectorAll("input.mine").forEach(i => {
    i.value = mine[i.dataset.k] ?? "";
    i.addEventListener("input", () => {
      const m = loadMine(); m[i.dataset.k] = i.value; localStorage.setItem(MINE_KEY, JSON.stringify(m)); refresh();
    });
  });
  refresh();
}

fetch("data/indicators.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  show("updated", "Actualizado: " + d.generated);
  show("assets", assets(d.assets));
  for (const g of ["clases", "commodities", "rv"]) show("ratios-" + g, ratios(d.ratios.filter(r => r.group === g)));
  if (d.cape) show("cape", cape(d.cape));
  show("corr", corr(d.correlations));
  if ($("corr-vs")) {
    const names = Object.fromEntries(d.assets.map(a => [a.key, a.name]));
    const draw = base => { show("corr-vs", corrVs(d.correlations, names, base)); $("corr-base").addEventListener("change", e => draw(e.target.value)); };
    draw("SP500");
  }
  if (d.diversification && $("div")) { show("div", diversification(d.diversification)); wireMine(); }
  IDS.forEach(id => $(id)?.querySelector(".skeleton") && show(id, ""));
}).catch(fail);

fetch("data/corr_countries.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).then(c => {
  if (!$("corr-countries")) return;
  if (!c) return show("corr-countries", "");
  $("corr-countries-note").textContent = `Pearson sobre retornos mensuales, ${c.months} meses (${c.from} a ${c.to}). Con tan pocos meses, tomalo como orientativo.`;
  show("corr-countries", corr(c));
});
