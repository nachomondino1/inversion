// Páginas con datos de indicators.json (Mercado, Asset allocation, Renta variable): arma cada bloque y lo cablea. Usa js/lib.js.
// Qué ratios va en cada caja de las páginas (claves de common/watchlist.yaml).
const RATIO_BOXES = {"ratios-renta-fija": ["SP500_TLT", "SP500_SGOV"], "ratios-commodities": ["SP500_GOLD", "SP500_SILVER"], "ratios-oro": ["GOLD_SILVER", "BTC_GOLD"], "ratios-rv": ["US_EXUS"], "ratios-tamano": ["IJH_SP500", "IWM_SP500"], "ratios-sector": ["XLK_SP500", "XLV_SP500", "XLF_SP500", "XLE_SP500"], "ratios-industria": ["SMH_SP500", "IHAK_SP500", "CIBR_SP500"]};
const IDS = ["assets", "size-falls", "corr-vs", ...Object.keys(RATIO_BOXES), "macro", "rates", "cape-world", "cape", "corr", "div-country", "div-sector", "div-size", "corr-countries"];
IDS.forEach(id => show(id, '<div class="skeleton" aria-busy="true"></div>'));
const fail = () => IDS.forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>'));
// CAGR: retorno total de un período de `years` años -> retorno anualizado.
const cagr = (total, years) => total == null ? null : (1 + total) ** (1 / years) - 1;
// Asterisco: no tenemos el dato de dividendos/intereses de este activo (income: missing en la watchlist).
const star = a => a.income === "missing" ? "<sup class=\"star\">*</sup>" : "";
function assets(list) {
  let h = "<table class=\"sortable\"><thead><tr><th>Activo</th><th>Clase</th><th>Último</th><th>1d</th><th>1m</th><th>YTD</th><th>1a</th><th>5a</th><th title=\"Retorno anualizado de 5 años solo por precio (valuación)\">CAGR 5a precio</th><th title=\"Retorno anualizado de 5 años con dividendos o intereses reinvertidos\">CAGR 5a total</th><th>Vs. máx</th><th title=\"Distancia del precio a su media de los últimos 200 datos: positivo = por encima de su tendencia, negativo = por debajo\">Vs. media 200d</th></tr></thead><tbody>";
  for (const a of list)
    h += `<tr>${td(a.name, `<a class="gsearch" href="https://www.google.com/search?q=${encodeURIComponent(a.ticker + " stock price")}" target="_blank" rel="noopener" title="Ver precio actualizado en Google">${a.name}</a>${star(a)} <span class="muted">${a.key}</span>`)}${td(a.group, a.group)}${td(a.last, a.last.toLocaleString("en-US", {maximumFractionDigits: 2}))}${td(a.d1, pct(a.d1, 1))}${td(a.m1, pct(a.m1, 1))}${td(a.ytd, pct(a.ytd))}${td(a.y1, pct(a.y1))}${td(a.y5, pct(a.y5))}${td(cagr(a.y5_price, 5), pct(cagr(a.y5_price, 5), 1))}${td(cagr(a.y5, 5), pct(cagr(a.y5, 5), 1) + star(a))}${td(a.drawdown, pct(a.drawdown))}${td(a.vs_ma200, pct(a.vs_ma200, 1))}</tr>`;
  const missing = list.filter(a => a.income === "missing").map(a => a.name);
  const note = missing.length ? `<p class="muted note">* Ojo: de ${missing.join(", ")} no tenemos el dato de dividendos, así que su retorno es solo por precio y subestima el total real.</p>` : "";
  return h + "</tbody></table>" + note;
}

// Veredicto por desvíos estándar respecto de la media histórica (mismo criterio que las alertas): ±1 se aleja, ±2 extremo.
function verdict(r) {
  if (!r.den_label) return "";
  const z = r.zscore, side = z > 0 ? r.den_label : r.num_label, a = Math.abs(z);
  const [cls, txt] = a >= 2 ? ["accent", `Extremo: conviene comprar ${side}`] : a >= 1 ? ["accent", `Se aleja de la media: tiende a convenir comprar ${side}`] : ["muted", "Cerca de la media: sin señal clara"];
  return `<p class="verdict ${cls}">${txt}</p>`;
}

// Balanza de los ratios: el punto grande es la posición de hoy (0-100) y los claros, la de hace 12 y 6 meses.
const TRAIL = [[12, .22], [6, .5]];  // [meses atrás, opacidad]: más viejo, más clarito
const rankUp = (vs, v) => vs.filter(x => x <= v).length / vs.length * 100;    // ratio: percentil histórico
function scale(r, rank, pos, left, right, onLeft, onRight) {
  const {dates, values} = r.series, t = new Date(dates.at(-1));
  const past = TRAIL.map(([m, o]) => {
    const d = new Date(t); d.setMonth(d.getMonth() - m);
    const i = dates.findLastIndex(x => x <= d.toISOString().slice(0, 10));
    if (i < 0) return "";
    const p = rank(values, values[i]);
    return `<i class="past" style="left:${p.toFixed(1)}%;opacity:${o}" title="Hace ${m} meses: ${p.toFixed(0)}"></i>`;
  }).join("");
  return `<div class="scale"><div class="scale-track">${past}<i style="left:${pos}%"></i></div>
    <div class="scale-ends"><span${onLeft ? ' class="on"' : ""}>${left}</span><span${onRight ? ' class="on"' : ""}>${right}</span></div>
    <p class="scale-note">● hoy · ○ hace 6 y 12 meses</p></div>`;
}

const corrLabel = v => v < 0.3 ? ["Diversifica", "good"] : v <= 0.7 ? ["Parcial", "muted"] : ["Se mueve igual", "bad"];
const corrNote = r => r.corr == null ? "" : `<p class="muted">Correlación <b class="num">${r.corr.toFixed(2)}</b> <span class="tag ${corrLabel(r.corr)[1]}">${corrLabel(r.corr)[0]}</span></p>`;
// Par sin reversión a la media: dos retornos lado a lado (1, 3 y 5 años) y las dos líneas en base 100. Sin cocientes ni máximos.
const PERIODS = [[1, "1 año"], [3, "3 años"], [5, "5 años"]];
function periodReturn(s, years) {  // retorno de los últimos `years` años; null si la serie no llega tan atrás
  const last = s.dates.length - 1, t = new Date(s.dates[last]);
  t.setFullYear(t.getFullYear() - years);
  const target = t.toISOString().slice(0, 10);
  if (s.dates[0] > target) return null;
  let i = last; while (i > 0 && s.dates[i] > target) i--;
  return s.values[last] / s.values[i] - 1;
}
function pairCard(r, byKey) {
  if (!byKey[r.num] || !byKey[r.den]) return "";
  const A = byKey[r.num].series, B = byKey[r.den].series;
  const sgn = v => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(0) + "%";
  const rows = PERIODS.map(([y, label]) => [label, periodReturn(A, y), periodReturn(B, y)]).filter(([, a, b]) => a != null && b != null);
  const wins = rows.filter(([, a, b]) => a > b).length;
  const verdict = rows.length ? `<p class="verdict ${wins === rows.length ? "accent" : "muted"}">${r.num_label} le ganó a ${r.den_label} en ${wins} de ${rows.length} períodos</p>` : "";
  const cell = (v, other) => v == null ? "–" : `<td class="${v > other ? "win" : ""}">${sgn(v)}</td>`;
  const table = `<table class="pair"><thead><tr><th></th><th>${r.num_label}</th><th>${r.den_label}</th></tr></thead><tbody>${rows.map(([l, a, b]) => `<tr><th>${l}</th>${cell(a, b)}${cell(b, a)}</tr>`).join("")}</tbody></table>`;
  // base 100: ambos arrancan en 100 hace 5 años (o al empezar el más corto), alineados por fecha
  const bAt = Object.fromEntries(B.dates.map((d, i) => [d, B.values[i]]));
  const from = new Date(A.dates[A.dates.length - 1]); from.setFullYear(from.getFullYear() - 5);
  const idx = A.dates.map((d, i) => i).filter(i => A.dates[i] >= from.toISOString().slice(0, 10) && bAt[A.dates[i]] != null);
  const base = vs => idx.map(i => vs(i) / vs(idx[0]) * 100);
  // el S&P 500 va siempre del mismo color (azul), esté de numerador o de denominador; la otra línea, dorada
  const [cA, cB] = r.den === "SP500" ? ["b", "a"] : ["a", "b"], col = c => c === "a" ? "var(--accent)" : "#b7791f";
  const yrsBack = Math.min(5, (new Date(A.dates.at(-1)) - new Date(A.dates[idx[0]])) / 3.156e10).toFixed(0);
  const chart = idx.length > 8 ? lineChart(idx.map(i => A.dates[i].slice(0, 4)), [{v: base(i => bAt[A.dates[i]]), cls: cB}, {v: base(i => A.values[i]), cls: cA}], {fmt: v => v.toFixed(0), label: `${r.num_label} y ${r.den_label}, base 100`})
    + `<p class="gkey"><i style="background:${col(cA)}"></i>${r.num_label}<i style="background:${col(cB)}"></i>${r.den_label} · base 100 hace ${yrsBack} años</p>` : "";
  return `<div class="card"><h3>${r.name}<span class="kind dd">Comparación</span></h3>${verdict}${table}${corrNote(r)}${chart}</div>`;
}

function ratios(list, byKey) {
  return list.map(r => r.kind === "drawdown" ? pairCard(r, byKey) : `<div class="card"><h3>${r.name}<span class="kind">Ratio</span></h3>${verdict(r)}
    <div><span class="big">${r.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</span>
    <span class="muted"> percentil ${r.pctile} · z ${r.zscore} · desde ${r.since.slice(0, 4)}</span></div>
    ${corrNote(r)}
    ${scale(r, rankUp, r.pctile, `◀ Comprar ${r.num_label}`, `Comprar ${r.den_label} ▶`, r.zscore <= -1, r.zscore >= 1)}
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
    return `<polyline fill="none" stroke="${CAPE_COLORS[k % 8]}" stroke-width="${sel.length > 8 ? 1 : 1.5}" stroke-opacity="${sel.length > 8 ? .6 : 1}" vector-effect="non-scaling-stroke" points="${pts}"/>`;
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

// Clima del mercado: VIX, curva de tasas, tasa a 10 años y dólar. Etiquetas por convención (VIX) o por definición (curva invertida).
const MACRO = {
  VIX: {hint: "Cuánta volatilidad espera el mercado: sube cuando hay miedo.", fmt: v => v.toFixed(1),
    verdict: v => v < 15 ? ["muted", "Calma"] : v < 20 ? ["muted", "Normal"] : v < 30 ? ["accent", "Nervioso"] : ["accent", "Miedo"]},
  CURVE: {hint: "Tasa a 10 años menos la de 3 meses. Si es negativa, la curva está invertida.", fmt: v => (v > 0 ? "+" : "") + v.toFixed(2) + " pp",
    verdict: v => v < 0 ? ["accent", "Invertida: históricamente anticipó recesiones (no dice cuándo)"] : ["muted", "Normal: el plazo largo paga más que el corto"]},
  US10Y: {hint: "Lo que paga el bono del Tesoro a 10 años: si sube, los bonos largos pierden valor.", fmt: v => v.toFixed(2) + "%"},
  DXY: {hint: "Valor del dólar contra una canasta de monedas: un dólar fuerte suele pesar sobre oro, commodities y emergentes.", fmt: v => v.toFixed(1)},
};
function macroCards(list) {
  return list.map(m => {
    const cfg = MACRO[m.key] || {fmt: v => v.toFixed(2)}, [cls, txt] = cfg.verdict ? cfg.verdict(m.last) : [];
    const chg = m.change == null ? "" : m.change_kind === "pp" ? ` · 1 año: ${m.change > 0 ? "+" : ""}${m.change.toFixed(2)} pp` : ` · 1 año: ${m.change > 0 ? "+" : ""}${pc(m.change, 0)}`;
    const chart = spark(m.series.dates, m.series.values).replace(/ ?<p class="chart-note">.*?<\/p>/s, "");
    return `<div class="card"><h3>${m.name}</h3>${txt ? `<p class="verdict ${cls}">${txt}</p>` : ""}
      <div><span class="big">${cfg.fmt(m.last)}</span><span class="muted"> percentil ${m.pctile} · desde ${m.since}${chg}</span></div>
      <p class="muted">${cfg.hint || ""}</p>${chart}</div>`;
  }).join("");
}

// CAPE mundial (columna "Promedio ponderado tamaño" del Sheet): grande, con su percentil y qué rindió el S&P 500 después según qué tan caro estaba.
function capeWorld(c) {
  const w = c.world_calc;
  if (!w) return "";
  const [cls, txt] = w.pctile >= 90 ? ["accent", "Muy caro frente a su historia"] : w.pctile >= 75 ? ["accent", "Caro"] : w.pctile >= 50 ? ["muted", "Algo caro"] : w.pctile >= 25 ? ["muted", "Algo barato"] : ["accent", "Barato"];
  const cell = (r, y) => r[y] ? `${pct(r[y].median)} <span class="muted">· ${Math.round(r[y].pos * 100)}%</span>` : "–";
  const tables = w.forward.map(t => `<h3>Cortando en el percentil ${t.cut}</h3><div class="table-wrap"><table><thead><tr><th>CAPE mundial</th><th>Cuándo</th><th>Meses</th><th>1 año</th><th>3 años</th><th>5 años</th></tr></thead><tbody>${t.rows.map(r =>
    `<tr><td>${r.label}</td><td>${r.dd ? "S&amp;P 500 a -20% o más de su máximo" : "Cualquier momento"}</td><td>${r.n}</td><td>${cell(r, "1")}</td><td>${cell(r, "3")}</td><td>${cell(r, "5")}</td></tr>`).join("")}</tbody></table></div>`).join("");
  const ok = c.world.dates.map((d, i) => [d, c.world.values[i]]);
  return `<div class="card"><p class="verdict ${cls}">${txt}</p>
    <div><span class="big">${w.last}</span><span class="muted"> percentil ${w.pctile} · mediana ${w.median} · desde ${w.since} · dato al ${w.date}</span></div>
    <p class="muted">Promedio de los CAPE de cada país ponderado por su peso en el mercado mundial. Se mide en <strong>percentiles</strong>: percentil ${Math.round(w.pctile)} = solo el ${100 - Math.round(w.pctile)}% de su historia estuvo más caro.</p>
    ${spark(ok.map(r => r[0]), ok.map(r => r[1]), {levels: [w.p10, w.p25, w.median, w.p75, w.p90]})}</div>
    <h3>¿Qué rindió el S&amp;P 500 después?</h3>
    <p class="muted">Mediana del retorno (solo precio) a 1, 3 y 5 años de estar en cada situación, y, después del punto, el % de veces que fue positivo. Desde 1982: son pocos episodios independientes (2001-05, 2008-09, 2020, 2022), así que es orientativo, no una promesa. Ojo con las filas de pocos meses (por ejemplo, percentil > 75 con caída: 7 meses seguidos de una sola crisis). Las alertas de compra usan el corte en 50 junto con la caída del S&amp;P 500.</p>${tables}`;
}

function cape(c) {
  const chips = c.countries.map(p => `<label class="chip"><input type="checkbox" class="cape-sel" value="${p.country}"${p.country === "USA" ? " checked" : ""}> ${p.country}</label>`).join("");
  let h = `<p class="muted">Dato al ${c.date}. USA / mundo: ${c.usa_vs_world.last} (percentil ${c.usa_vs_world.pctile}).</p><div class="grid">
    <div class="card"><h3>CAPE por país en el tiempo</h3><p class="muted">Elegí uno para ver su CAPE con bandas de percentiles, o varios para superponerlos (en percentil, para compararlos).</p>
    <div class="chips-actions"><button type="button" id="cape-all">Todos</button><button type="button" id="cape-none">Ninguno</button></div>
    <div class="chips">${chips}</div><div id="cape-chart"></div></div></div>
    <div class="table-wrap"><table class="sortable"><thead><tr><th>País</th><th title="Año desde el que hay datos de este país">Historia desde</th><th title="CAPE más bajo de su historia">Mínimo histórico</th><th title="Mediana del CAPE en toda su historia">Mediana histórica</th><th title="CAPE más alto de su historia">Máximo histórico</th><th>CAPE actual</th><th title="Qué porcentaje de su historia tuvo un CAPE igual o menor al actual">Percentil del CAPE actual</th></tr></thead><tbody>`;
  for (const p of c.countries) {
    const v = p.values.filter(x => x != null); p.min = Math.min(...v); p.max = Math.max(...v);
    h += `<tr>${td(p.country, p.country)}${td(p.since, p.since)}${td(p.min, p.min)}${td(p.median, p.median)}${td(p.max, p.max)}${td(p.last, p.last)}${td(p.pctile, p.pctile)}</tr>`;
  }
  return h + "</tbody></table></div>";
}

function wireCape(c) {
  const draw = () => { $("cape-chart").innerHTML = capeChart(c, [...document.querySelectorAll(".cape-sel:checked")].map(i => i.value)); };
  document.querySelectorAll(".cape-sel").forEach(i => i.addEventListener("change", draw));
  const setAll = on => { document.querySelectorAll(".cape-sel").forEach(i => { i.checked = on; }); draw(); };
  $("cape-all").addEventListener("click", () => setAll(true));
  $("cape-none").addEventListener("click", () => setAll(false));
  draw();
}

// "¿Se mueven distinto?": correlación de cada activo contra uno base, ordenada de menor a mayor.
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

// Caídas por tamaño: una fila por caída grande del mercado, con la caída máxima y el rebote a 1 año del piso de cada tamaño.
function sizeFalls(eps, names) {
  const keys = Object.keys(eps[0].assets);
  const cell = a => a ? `<td>${pct(a.drop)}</td><td>${a.rebound == null ? "–" : pct(a.rebound)}</td>` : `<td colspan="2" class="muted">sin datos</td>`;
  return `<div class="table-wrap"><table><thead><tr><th rowspan="2">Caída</th>${keys.map(k => `<th colspan="2">${names[k]}</th>`).join("")}</tr>
    <tr>${keys.map(() => "<th>Cayó</th><th>Rebote 1 año</th>").join("")}</tr></thead>
    <tbody>${eps.map(e => `<tr><td>${e.name} <span class="muted">${e.from === e.to ? e.from : e.from + "-" + e.to}</span></td>${keys.map(k => cell(e.assets[k])).join("")}</tr>`).join("")}</tbody></table></div>`;
}

const MINE_KEY = "mi-portafolio";
const loadMine = () => JSON.parse(localStorage.getItem(MINE_KEY) || "{}");


function diversification(dv, k, title) {  // un bloque (country / sector / size) en su propia página
  let h = `<div class="card"><h3>${title}</h3>${k === "size" ? `<p class="muted">${dv.size_note}</p>` : ""}
    <table><tr><th></th><th>Ref. %</th><th>Yo %</th><th>Dif.</th></tr>`;
  for (const r of dv[k])
    h += `<tr><td>${r.name}</td><td>${r.weight.toFixed(1)}</td>
      <td><input class="mine" data-k="${k}|${r.name}" data-ref="${r.weight}" type="number" min="0" max="100" step="0.1"></td>
      <td class="diff"></td></tr>`;
  return h + `<tr><td>Total</td><td>${dv[k].reduce((a, r) => a + r.weight, 0).toFixed(0)}</td><td class="tot" data-block="${k}"></td><td></td></tr></table></div>`;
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
  for (const [id, keys] of Object.entries(RATIO_BOXES)) show(id, ratios(d.ratios.filter(r => keys.includes(r.key)), Object.fromEntries(d.assets.map(a => [a.key, a]))));
  if ($("size-falls") && d.size_episodes) show("size-falls", sizeFalls(d.size_episodes, Object.fromEntries(d.assets.map(a => [a.key, a.name]))));
  const rates = ["US10Y", "CURVE"];  // tasas: van en Asset allocation (acciones vs. bonos); el resto del clima, en Valor de mercado
  if ($("macro")) show("macro", d.macro && macroCards(d.macro.filter(m => !rates.includes(m.key))));
  if ($("rates")) show("rates", d.macro && macroCards(d.macro.filter(m => rates.includes(m.key))));
  if ($("cape-world")) show("cape-world", d.cape && capeWorld(d.cape));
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

// "Dónde estamos hoy" (Mercado): el S&P 500 en grande y cuánto está abajo de su máximo. Sale de data/drawdowns.json.
// Drawdown del S&P 500 sobre el período elegido: el máximo se mide dentro del período (lo que viviría quien empezó ahí). Usa el precio semanal de drawdowns.json.
const DD_PERIODS = [[null, "Todo"], [50, "50 años"], [30, "30 años"], [10, "10 años"], [5, "5 años"]];
function ddView(d, years) {
  const w = d.weekly, day = i => new Date(Date.parse(w.start + "T00:00:00Z") + i * 7 * 864e5).toISOString().slice(0, 10);
  const from = years ? Math.max(0, w.values.length - 1 - Math.round(years * 52.18)) : 0, vals = w.values.slice(from);
  let peak = -Infinity, peakI = 0, ep = null; const dd = [], eps = [];
  vals.forEach((v, i) => {
    if (v >= peak) { peak = v; peakI = i; ep = null; }
    const x = v / peak - 1;
    dd.push(x * 100);
    if (!ep && x <= -0.2) { ep = {i: peakI, min: x}; eps.push(ep); }  // caída de 20% o más: se marca su máximo
    if (ep && x < ep.min) ep.min = x;
  });
  const sorted = [...dd].sort((a, b) => a - b), at = p => sorted[Math.floor(p * (sorted.length - 1))];
  const median = at(.5), worst = at(.25), range = -Math.min(...dd), far = (v, others) => others.every(o => Math.abs(v - o) > range * .1);
  const lines = [median, worst], ticks = lines.filter((v, k) => far(v, [0, -range, ...lines.slice(0, k)]));  // sin rótulos que se pisen
  const span = vals.length / 52.18, every = span <= 12 ? 1 : span <= 40 ? 5 : 10;
  const marks = eps.map(e => ({i: e.i, v: 0, title: `Máximo de ${fdate(day(from + e.i))}: cayó ${(e.min * 100).toFixed(0)}%`}));
  const svg = lineChart(dd.map((_, i) => day(from + i).slice(0, 4)), [{v: dd, cls: "a"}], {zero: true, area: true, vlines: every, marks, ticks, refs: lines.map(y => ({y, cls: "mid"})), fmt: v => v.toFixed(0) + "%", label: "Drawdown del S&P 500"});
  const chips = [-10, -20, -30].map(t => `<span class="chip">−${-t}% o más · <b>${pc(dd.filter(x => x <= t).length / dd.length)}</b> del tiempo</span>`).join("");
  const f = v => "−" + Math.abs(v).toFixed(0) + "%";
  const legend = `<span class="chip" title="La mitad del tiempo estuvo más abajo">- - Mediana <b>${f(median)}</b></span><span class="chip" title="El 25% del tiempo estuvo más abajo todavía">- - Peor cuarto <b>${f(worst)}</b></span><span class="chip" title="Máximo del que empezó una caída de 20% o más (pasá el mouse por el punto)">● Caídas de 20% o más</span>`;
  return {svg, chips, legend};
}
function ddNow(d) {
  const c = d.current, inDd = c.drawdown < -0.001, v = ddView(d, null);
  const head = inDd ? `Desde el máximo de ${fdate(c.peak_date)} (hace ${dur(c.days_since_peak)})` : "En máximos históricos";
  return `<div class="card"><h3>${d.key === "SP500" ? "S&P 500" : d.key}</h3>
    <div><span class="big">${c.last.toLocaleString("en-US")}</span> <span class="muted">al ${d.last_date} (${hace(d.last_date)})</span></div>
    <p class="verdict muted">${head}</p>
    <div><span class="big">${pct(c.drawdown, 1)}</span> <span class="muted">vs. máx ${c.peak.toLocaleString("en-US")}</span></div>
    <p class="muted">Desde ${d.since.slice(0, 4)} (${d.years} años), el ${c.pctile.toFixed(0)}% de los días estuvo igual o más lejos del máximo que hoy.</p>
    <h3>Cuánto tiempo pasa el mercado en caída</h3><div class="chips" id="dd-chips">${v.chips}</div></div>
    <div class="card"><h3>Drawdown del S&P 500</h3>
    <div class="seg" id="dd-seg">${DD_PERIODS.map(([y, l], k) => `<button type="button" data-y="${y ?? ""}" aria-pressed="${k === 0}">${l}</button>`).join("")}</div>
    <div id="dd-chart">${v.svg}</div>
    <div class="chips" id="dd-legend">${v.legend}</div></div>`;
}
function wireDd(d) {
  $("dd-seg")?.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $("dd-seg").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    const v = ddView(d, b.dataset.y ? +b.dataset.y : null);
    $("dd-chart").innerHTML = v.svg; $("dd-chips").innerHTML = v.chips; $("dd-legend").innerHTML = v.legend;
  });
}
if ($("dd-now")) {
  show("dd-now", '<div class="skeleton" aria-busy="true"></div>');
  fetch("data/drawdowns.json", {cache: "no-cache"}).then(r => r.json()).then(d => { show("dd-now", ddNow(d)); wireDd(d); })
    .catch(() => show("dd-now", '<p class="error">No pude cargar los datos. Probá recargar.</p>'));
}
