const pct = (v, d = 0) => v == null ? "–" : `<span class="${v >= 0 ? "up" : "down"}">${(v * 100).toFixed(d)}%</span>`;
// "hace cuántos días" respecto de hoy, por día calendario (no por horas): hoy / ayer / hace N días.
const hace = ds => {
  const d = new Date(ds.slice(0, 10) + "T00:00"), t = new Date(), hoy = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const n = Math.round((hoy - d) / 864e5);
  return n <= 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
};
const $ = id => document.getElementById(id);
const show = (id, html) => { const el = $(id); if (el) el.innerHTML = html || `<p class="empty">Sin datos.</p>`; };
const IDS = ["assets", "corr-vs", "ratios-clases", "ratios-commodities", "ratios-rv", "cape", "corr", "div-country", "div-sector", "div-size", "corr-countries"];
IDS.forEach(id => show(id, '<div class="skeleton" aria-busy="true"></div>'));
const fail = () => IDS.forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>'));

// Gráfico de línea con referencias: eje Y (máx / mediana / mín), eje X (fechas), puntos en máx, mín y último,
// y una línea de texto con las fechas de los extremos. Las etiquetas son HTML encima del SVG (el SVG se estira
// con preserveAspectRatio="none" y deformaría el texto y los círculos).
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fmtNum = v => Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
const fmtDate = (d, long) => long ? `${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : d.slice(0, 4);

function spark(dates, values, band) {  // band = {mean, std}: media y ±1/±2 desvíos; o {levels:[p10,p25,p50,p75,p90]}: bandas por percentiles
  const n = values.length, W = 400, H = 100, PAD = 5;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const sorted = [...values].sort((a, b) => a - b);
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const iMin = values.indexOf(min), iMax = values.indexOf(max), last = values[n - 1];
  const x = i => (i / (n - 1)) * W, y = v => H - ((v - min) / span) * (H - 2 * PAD) - PAD;
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lv = band && band.levels, center = lv ? lv[2] : band ? band.mean : median;  // con bandas, la línea central es la media (el z-score se mide contra ella)
  const yMed = Math.min(Math.max(y(center), y(max) + 14), y(min) - 14);
  const sigmaLines = lv ? [[0, 2], [1, 1], [3, 1], [4, 2]].filter(([i]) => lv[i] > min && lv[i] < max).map(([i, k]) =>
    `<line class="sigma s${k}" x1="0" x2="${W}" y1="${y(lv[i])}" y2="${y(lv[i])}"/>`).join("") : band ? [-2, -1, 1, 2].filter(k => band.mean + k * band.std > min && band.mean + k * band.std < max).map(k =>
    `<line class="sigma s${Math.abs(k)}" x1="0" x2="${W}" y1="${y(band.mean + k * band.std)}" y2="${y(band.mean + k * band.std)}"/>`).join("") : ""; // la etiqueta de la mediana se corre si pisaría a máx/mín
  const yTick = (v, top, cls = "") => `<span class="${cls}" style="top:${top}%">${fmtNum(v)}</span>`;
  const dot = (i, v, cls) => `<i class="dot ${cls}" style="left:${(x(i) / W * 100).toFixed(2)}%;top:${y(v).toFixed(2)}%"></i>`;
  const long = new Date(dates[n - 1]) - new Date(dates[0]) < 3 * 365 * 864e5;
  const xTicks = [0, 1, 2, 3].map(k => dates[Math.round(k * (n - 1) / 3)]).map((d, k) => `<span>${fmtDate(d, long || k === 3)}</span>`).join("");
  return `<div class="chart"><div class="chart-y">${yTick(max, y(max))}${yTick(center, yMed, "med")}${yTick(min, y(min))}</div>
    <div class="chart-plot"><svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"
      aria-label="Evolución de ${dates[0]} a ${dates[n - 1]}: mínimo ${fmtNum(min)}, máximo ${fmtNum(max)}, mediana ${fmtNum(median)}, último ${fmtNum(last)}">
      <line class="edge" x1="0" x2="${W}" y1="${y(max)}" y2="${y(max)}"/><line class="edge" x1="0" x2="${W}" y1="${y(min)}" y2="${y(min)}"/>
      <line class="mean" x1="0" x2="${W}" y1="${y(center)}" y2="${y(center)}"/>${sigmaLines}<polyline class="line" points="${pts}"/></svg>
      ${dot(iMax, max, "ext")}${dot(iMin, min, "ext")}${dot(n - 1, last, "last")}</div>
    <div class="chart-x">${xTicks}</div></div>
    <p class="chart-note">Máx ${fmtNum(max)} (${fmtDate(dates[iMax], true)}) · Mín ${fmtNum(min)} (${fmtDate(dates[iMin], true)}) · ${band && !lv ? "Media" : "Mediana"} ${fmtNum(center)} · Último ${fmtNum(last)}${lv ? `<br>Líneas finas: percentiles 10, 25, 75 y 90 de su historia` : band ? `<br>Líneas finas: ±1 y ±2 desvíos estándar (las que usa el veredicto)` : ""}</p>`;
}

// CAGR: retorno total de un período de `years` años -> retorno anualizado.
const cagr = (total, years) => total == null ? null : (1 + total) ** (1 / years) - 1;
// Asterisco: no tenemos el dato de dividendos/intereses de este activo (income: missing en la watchlist).
const star = a => a.income === "missing" ? "<sup class=\"star\">*</sup>" : "";
const td = (v, html) => `<td data-v="${v ?? ""}">${html}</td>`;  // data-v = valor crudo para ordenar

function assets(list) {
  const groups = [...new Set(list.map(a => a.group))];
  let h = "<table class=\"sortable\"><thead><tr><th>Activo</th><th>Último</th><th>1d</th><th>1m</th><th>YTD</th><th>1a</th><th>5a</th><th title=\"Retorno anualizado de 5 años solo por precio (valuación)\">CAGR 5a precio</th><th title=\"Retorno anualizado de 5 años con dividendos o intereses reinvertidos\">CAGR 5a total</th><th>Vs. máx</th></tr></thead><tbody>";
  for (const g of groups) {
    h += `<tr class="group-row"><td colspan="10" class="group">${g}</td></tr>`;
    for (const a of list.filter(a => a.group === g))
      h += `<tr>${td(a.name, `<a class="gsearch" href="https://www.google.com/search?q=${encodeURIComponent(a.name.replace(/\s*\(.*?\)/g, "") + " stock price")}" target="_blank" rel="noopener" title="Ver precio actualizado en Google">${a.name}</a>${star(a)} <span class="muted">${a.key}</span>`)}${td(a.last, a.last.toLocaleString("en-US", {maximumFractionDigits: 2}))}${td(a.d1, pct(a.d1, 1))}${td(a.m1, pct(a.m1, 1))}${td(a.ytd, pct(a.ytd))}${td(a.y1, pct(a.y1))}${td(a.y5, pct(a.y5))}${td(cagr(a.y5_price, 5), pct(cagr(a.y5_price, 5), 1))}${td(cagr(a.y5, 5), pct(cagr(a.y5, 5), 1) + star(a))}${td(a.drawdown, pct(a.drawdown))}</tr>`;
  }
  const missing = list.filter(a => a.income === "missing").map(a => a.name);
  const note = missing.length ? `<p class="muted note">* Ojo: de ${missing.join(", ")} no tenemos el dato de dividendos, así que su retorno es solo por precio y subestima el total real.</p>` : "";
  return h + "</tbody></table>" + note;
}

// Tablas ordenables: clic en el encabezado = 1° orden natural (texto A-Z, números mayor a menor), 2° al revés,
// 3° vuelve al orden original (con sus grupos). Los vacíos van siempre al final. Para sumar otra tabla:
// clase "sortable", <thead>/<tbody> y data-v en cada <td> (ver td()).
function makeSortable(root) {
  root.querySelectorAll("table.sortable").forEach(table => {
    if (table.dataset.wired) return;  // idempotente: varias páginas/scripts pueden llamarla
    table.dataset.wired = "1";
    const body = table.tBodies[0], original = [...body.rows], ths = [...table.tHead.rows[0].cells];
    let col = -1, dir = 0;
    const cellV = (row, i) => row.cells[i]?.dataset.v ?? "";
    const render = () => {
      ths.forEach((th, i) => th.setAttribute("aria-sort", i === col && dir ? (dir > 0 ? "ascending" : "descending") : "none"));
      if (!dir) { original.forEach(r => { r.hidden = false; body.append(r); }); return; }
      const rows = original.filter(r => !r.classList.contains("group-row"));
      original.filter(r => r.classList.contains("group-row")).forEach(r => { r.hidden = true; });
      const numeric = rows.every(r => cellV(r, col) === "" || !isNaN(cellV(r, col)));
      rows.sort((a, b) => {
        const x = cellV(a, col), y = cellV(b, col);
        if (x === "" || y === "") return (x === "") - (y === "");
        return dir * (numeric ? x - y : x.localeCompare(y, "es"));
      }).forEach(r => body.append(r));
    };
    ths.forEach((th, i) => {
      th.innerHTML = `<button type="button">${th.textContent}</button>`;
      th.querySelector("button").addEventListener("click", () => {
        const numeric = original.some(r => !r.classList.contains("group-row") && cellV(r, i) !== "" && !isNaN(cellV(r, i)));
        const first = numeric && i > 0 ? -1 : 1;  // números: mayor a menor primero
        if (col !== i) { col = i; dir = first; } else if (dir === first) dir = -first; else { dir = 0; col = -1; }
        render();
      });
    });
  });
}

// Veredicto por desvíos estándar respecto de la media histórica (mismo criterio que las alertas): ±1 se aleja, ±2 extremo.
function verdict(r) {
  if (!r.den_label) return "";
  const z = r.zscore, side = z > 0 ? r.den_label : r.num_label, a = Math.abs(z);
  const [cls, txt] = a >= 2 ? ["accent", `Extremo: favorece ${side}`] : a >= 1 ? ["accent", `Se aleja de la media: tiende a favorecer ${side}`] : ["muted", "Cerca de la media: sin señal clara"];
  return `<p class="verdict ${cls}">${txt}</p>`;
}

function trendingCard(r) {
  const pct = v => (v * 100).toFixed(1) + "%";
  const state = r.last >= 0 ? `${r.num_label} en máximos relativos` : `${r.num_label} lleva ${r.years_below} años abajo de su máximo vs. ${r.den_label}`;
  const chart = spark(r.series.dates, r.series.values.map(v => v * 100)).replace(/ ?<p class="chart-note">.*?<\/p>/s, "");  // eje en %, sin la nota de extremos
  return `<div class="card"><h3>${r.name}</h3><p class="verdict muted">${state}</p>
    <div><span class="big">${pct(r.last)}</span><span class="muted"> peor ${pct(r.max_dd)} · racha máx. ${r.longest_below} años</span></div>
    ${chart}</div>`;
}

function ratios(list) {
  return list.map(r => r.kind === "drawdown" ? trendingCard(r) : `<div class="card"><h3>${r.name}</h3>${verdict(r)}
    <div><span class="big">${r.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</span>
    <span class="muted"> percentil ${r.pctile} · z ${r.zscore} · desde ${r.since.slice(0, 4)}</span></div>
    <div class="bar"><i style="width:${r.pctile}%"></i></div>
    ${spark(r.series.dates, r.series.values, {mean: r.mean, std: r.std})}
    ${r.link ? `<p class="muted"><a href="${r.link}" target="_blank" rel="noopener">Segunda opinión: ${r.link_label || "ver fuente"} ↗</a></p>` : ""}</div>`).join("");
}

const CAPE_COLORS = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#4b5563"];
// Varios países superpuestos: cada uno en su percentil histórico (0-100), comparables entre sí sin suponer ninguna distribución.
function capeOverlay(c, sel) {
  const W = 400, H = 140, n = c.dates.length, y = q => H - 4 - (q / 100) * (H - 8);
  const rank = p => { const s = p.values.filter(v => v != null).sort((a, b) => a - b); return v => s.filter(x => x <= v).length / s.length * 100; };
  const lines = sel.map((p, k) => {
    const r = rank(p);
    const pts = p.values.map((v, i) => v == null ? null : `${(i / (n - 1) * W).toFixed(1)},${y(r(v)).toFixed(1)}`).filter(Boolean).join(" ");
    return `<polyline fill="none" stroke="${CAPE_COLORS[k % 8]}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${pts}"/>`;
  }).join("");
  const guides = [[10, 2], [25, 1], [50, 0], [75, 1], [90, 2]].map(([q, k]) => `<line class="${k ? "sigma s" + k : "mean"}" x1="0" x2="${W}" y1="${y(q)}" y2="${y(q)}"/>`).join("");
  const yl = [90, 75, 50, 25, 10].map(q => `<span style="top:${(y(q) / H * 100).toFixed(1)}%">P${q}</span>`).join("");
  const xt = [0, 1, 2, 3].map(k => `<span>${fmtDate(c.dates[Math.round(k * (n - 1) / 3)])}</span>`).join("");
  const legend = sel.map((p, k) => `<span style="color:${CAPE_COLORS[k % 8]}">● ${p.country} (P${p.pctile})</span>`).join(" &nbsp; ");
  return `<div class="chart"><div class="chart-y">${yl}</div><div class="chart-plot"><svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="CAPE en percentil histórico de cada país">${guides}${lines}</svg></div>
    <div class="chart-x">${xt}</div></div><p class="chart-note">${legend}<br>Cada país medido en su percentil histórico (P50 = mediana; líneas finas: P10, P25, P75 y P90).</p>`;
}

function capeChart(c, names) {
  const sel = c.countries.filter(p => names.includes(p.country));
  if (!sel.length) return `<p class="empty">Elegí al menos un país.</p>`;
  if (sel.length > 1) return capeOverlay(c, sel);
  const p = sel[0], i0 = p.values.findIndex(v => v != null);
  const dates = c.dates.slice(i0), values = p.values.slice(i0).map(v => v == null ? NaN : v);
  const ok = values.map((v, i) => [dates[i], v]).filter(([, v]) => !isNaN(v));
  return spark(ok.map(r => r[0]), ok.map(r => r[1]), {levels: [p.p10, p.p25, p.median, p.p75, p.p90]});
}

function cape(c) {
  const chips = c.countries.map(p => `<label class="chip"><input type="checkbox" class="cape-sel" value="${p.country}"${p.country === "USA" ? " checked" : ""}> ${p.country}</label>`).join("");
  let h = `<p class="muted">Dato al ${c.date}. USA / mundo: ${c.usa_vs_world.last} (percentil ${c.usa_vs_world.pctile}).</p><div class="grid">
    <div class="card"><h3>CAPE por país en el tiempo</h3><p class="muted">Elegí uno para ver su CAPE con bandas de percentiles, o varios para superponerlos (en percentil, para compararlos).</p>
    <div class="chips">${chips}</div><div id="cape-chart"></div></div></div>
    <div class="table-wrap"><table class="sortable"><thead><tr><th>País</th><th title="Año desde el que hay datos de este país">Historia desde</th><th title="Mediana del CAPE en toda su historia">Mediana histórica</th><th>CAPE actual</th><th title="Qué porcentaje de su historia tuvo un CAPE igual o menor al actual">Percentil del CAPE actual</th></tr></thead><tbody>`;
  for (const p of c.countries)
    h += `<tr>${td(p.country, p.country)}${td(p.since, p.since)}${td(p.median, p.median)}${td(p.last, p.last)}${td(p.pctile, p.pctile)}</tr>`;
  return h + "</tbody></table></div>";
}

function wireCape(c) {
  const draw = () => { $("cape-chart").innerHTML = capeChart(c, [...document.querySelectorAll(".cape-sel:checked")].map(i => i.value)); };
  document.querySelectorAll(".cape-sel").forEach(i => i.addEventListener("change", draw));
  draw();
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

// Formatos compartidos (páginas Caídas y Asset allocation)
const dur = days => days == null ? "–" : days < 60 ? `${days} días` : days < 730 ? `${Math.round(days / 30.44)} meses` : `${(days / 365.25).toFixed(1).replace(".", ",")} años`;
const fdate = d => d ? `${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "–";
const pc = (v, d = 0) => v == null ? "–" : `${(v * 100).toFixed(d)}%`;

function diversification(dv, k, title) {  // un bloque (country / sector / size) en su propia página
  return [[k, title]].map(([k, title]) => {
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
      d.className = "diff" + (i.value === "" || Math.abs(dv) < 0.05 ? "" : dv > 0 ? " up" : " down");  // verde = más que el mercado, rojo = menos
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
  show("updated", `Actualizado: ${d.generated} (${hace(d.generated)})`);
  show("assets", assets(d.assets));
  for (const g of ["clases", "commodities", "rv"]) show("ratios-" + g, ratios(d.ratios.filter(r => r.group === g)));
  if (d.cape && $("cape")) { show("cape", cape(d.cape)); wireCape(d.cape); }
  show("corr", corr(d.correlations));
  if ($("corr-vs")) {
    const names = Object.fromEntries(d.assets.map(a => [a.key, a.name]));
    const draw = base => { show("corr-vs", corrVs(d.correlations, names, base)); $("corr-base").addEventListener("change", e => draw(e.target.value)); };
    draw("SP500");
  }
  if (d.diversification) {
    [["country", "País"], ["sector", "Sector"], ["size", "Tamaño"]].forEach(([k, t]) => { if ($("div-" + k) && d.diversification[k]) show("div-" + k, diversification(d.diversification, k, t)); });
    wireMine();
  }
  IDS.forEach(id => $(id)?.querySelector(".skeleton") && show(id, ""));
  makeSortable(document);
}).catch(fail);

fetch("data/corr_countries.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).then(c => {
  if (!$("corr-countries")) return;
  if (!c) return show("corr-countries", "");
  $("corr-countries-note").textContent = `Pearson sobre retornos mensuales, ${c.months} meses (${c.from} a ${c.to}). Con tan pocos meses, tomalo como orientativo.`;
  show("corr-countries", corr(c));
});
