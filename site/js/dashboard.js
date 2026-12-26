// Páginas con datos de indicators.json (Mercado, Asset allocation, Renta variable): arma cada bloque y lo cablea. Usa js/lib.js.
// Qué ratios va en cada caja de las páginas (claves de common/watchlist.yaml).
const RATIO_BOXES = {"ratios-renta-fija": ["SP500_TLT", "SP500_SGOV"], "ratios-commodities": ["SP500_GOLD", "SP500_SILVER"], "ratios-oro": ["GOLD_SILVER", "BTC_GOLD"], "ratios-rv": ["US_EXUS"]};
const IDS = ["assets", "size-falls", "corr-vs", ...Object.keys(RATIO_BOXES), "macro", "rates", "cape-world", "cape-forward", "cape-alloc", "cape-linear", "timing-evidence", "cape", "corr", "corr-countries"];
showAll(IDS, LOADING);
// CAGR: retorno total de un período de `years` años -> retorno anualizado.
const cagr = (total, years) => total == null ? null : (1 + total) ** (1 / years) - 1;
// Asterisco: no tenemos el dato de dividendos/intereses de este activo (income: missing en la watchlist).
const star = a => a.income === "missing" ? "<sup class=\"star\">*</sup>" : "";
function assets(list) {
  let h = "<table class=\"sortable\"><thead><tr><th>Activo</th><th>Clase</th><th>Último</th><th>1d</th><th>1m</th><th>YTD</th><th>1a</th><th>5a</th><th title=\"Retorno anualizado de 5 años solo por precio (valuación)\">CAGR 5a precio</th><th title=\"Retorno anualizado de 5 años con dividendos o intereses reinvertidos\">CAGR 5a total</th><th>Vs. máx</th><th title=\"Distancia del precio a su media de los últimos 200 datos: positivo = por encima de su tendencia, negativo = por debajo\">Vs. media 200d</th></tr></thead><tbody>";
  for (const a of list)
    h += `<tr>${td(a.key, `<a class="gsearch" href="https://www.google.com/search?q=${encodeURIComponent(a.ticker + " stock price")}" target="_blank" rel="noopener" title="Ver precio actualizado en Google">${a.key}</a>${star(a)} <span class="muted">${a.name.replace(` (${a.key})`, "")}</span>`)}${td(a.group, a.group)}${td(a.last, a.last.toLocaleString("en-US", {maximumFractionDigits: 2}))}${td(a.d1, pct(a.d1, 1))}${td(a.m1, pct(a.m1, 1))}${td(a.ytd, pct(a.ytd))}${td(a.y1, pct(a.y1))}${td(a.y5, pct(a.y5))}${td(cagr(a.y5_price, 5), pct(cagr(a.y5_price, 5), 1))}${td(cagr(a.y5, 5), pct(cagr(a.y5, 5), 1) + star(a))}${td(a.drawdown, pct(a.drawdown))}${td(a.vs_ma200, pct(a.vs_ma200, 1))}</tr>`;
  const missing = list.filter(a => a.income === "missing").map(a => a.name);
  const note = missing.length ? `<p class="muted note">* Ojo: de ${missing.join(", ")} no tenemos el dato de dividendos, así que su retorno es solo por precio y subestima el total real.</p>` : "";
  return h + "</tbody></table>" + note;
}

// Veredicto por desvíos estándar respecto de la media histórica : ±1 se aleja, ±2 extremo.
function verdict(r) {
  if (!r.den_label) return "";
  const z = r.zscore, side = z > 0 ? r.den_label : r.num_label, a = Math.abs(z);
  const [cls, txt] = a >= 2 ? ["accent", `Extremo: conviene comprar ${side}`] : a >= 1 ? ["accent", `Se aleja de la media: tiende a convenir comprar ${side}`] : ["muted", "Cerca de la media: sin señal clara"];
  return `<p class="verdict ${cls}">${txt}</p>`;
}

// Balanza de los ratios: el punto grande es la posición de hoy (0-100) y los claros, la de hace 12 y 6 meses.
const TRAIL = [[12, .22], [6, .5]];  // [meses atrás, opacidad]: más viejo, más clarito
const rankUp = (vs, v) => vs.filter(x => x <= v).length / vs.length * 100;    // percentil histórico de un valor dentro de su serie
function scale(r, left, right, onLeft, onRight) {  // el punto grande es el percentil de hoy (r.pctile)
  const {dates, values} = r.series, t = new Date(dates.at(-1));
  const past = TRAIL.map(([m, o]) => {
    const d = new Date(t); d.setMonth(d.getMonth() - m);
    const i = dates.findLastIndex(x => x <= d.toISOString().slice(0, 10));
    if (i < 0) return "";
    const p = rankUp(values, values[i]);
    return `<i class="past" style="left:${p.toFixed(1)}%;opacity:${o}" title="Hace ${m} meses: ${p.toFixed(0)}"></i>`;
  }).join("");
  return `<div class="scale"><div class="scale-track">${past}<i style="left:${r.pctile}%"></i></div>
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
    ${scale(r, `◀ Comprar ${r.num_label}`, `Comprar ${r.den_label} ▶`, r.zscore <= -1, r.zscore >= 1)}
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
    const chart = spark(m.series.dates, m.series.values, null, false);
    return `<div class="card"><h3>${m.name}</h3>${txt ? `<p class="verdict ${cls}">${txt}</p>` : ""}
      <div><span class="big">${cfg.fmt(m.last)}</span><span class="muted"> percentil ${m.pctile} · desde ${m.since}${chg}</span></div>
      <p class="muted">${cfg.hint || ""}</p>${chart}</div>`;
  }).join("");
}

// CAPE mundial (columna "Promedio ponderado tamaño" del Sheet): hoy + historia en una sección, y los retornos siguientes en otra.
function capeNow(c) {
  const w = c.world_calc;
  if (!w) return "";
  const [cls, txt] = w.pctile >= 90 ? ["accent", "Muy caro frente a su historia"] : w.pctile >= 75 ? ["accent", "Caro"] : w.pctile >= 50 ? ["muted", "Algo caro"] : w.pctile >= 25 ? ["muted", "Algo barato"] : ["accent", "Barato"];
  return `<div class="card"><p class="verdict ${cls}">${txt}</p>
    <div><span class="big">${w.last}</span><span class="muted"> percentil ${w.pctile} · mediana ${w.median} · desde ${w.since} · dato al ${w.date}</span></div>
    <p class="muted">Promedio de los CAPE de cada país ponderado por su peso en el mercado mundial. Se mide en <strong>percentiles</strong>: percentil ${Math.round(w.pctile)} = solo el ${100 - Math.round(w.pctile)}% de su historia estuvo más caro.</p>
    ${spark(c.world.dates, c.world.values, {levels: [w.p10, w.p25, w.median, w.p75, w.p90]})}</div>`;
}
// Retorno del S&P 500 después, según qué tan caro estaba el CAPE: un bloque por "cuándo" (cualquier momento / con el S&P en caída) y, adentro, una tabla por corte de percentil.
const FWD = [1, 3, 5, 10, 15];  // horizontes de la tabla de retornos siguientes (claves de cape_forward)
// Conclusiones que se leen de las tablas de arriba, con los números de hoy (se recalculan solas con cada actualización).
const HIP = {};  // veredicto de cada hipótesis (lo llena cada experimento al calcularse) → se muestra también en el resumen
const hipVerdict = (n, rejected, text) => { HIP[n] = {rejected, text}; const r = document.getElementById("hip-resumen"); if (r) r.innerHTML = hipResumen(); return `<li class="hyp-verdict">${rejected ? "❌ <b>Se rechaza la hipótesis.</b>" : "✅ <b>No se rechaza la hipótesis.</b>"} ${text}</li>`; };
const HIP_TITLES = {1: "Un CAPE alto trae retornos más bajos a 5-10 años", 2: "Un buen timing rinde mucho más que uno malo", 3: "Asignar según el valor de mercado rinde más y cae menos que una mezcla fija"};
const hipResumen = () => `<div class="card hip-res"><h4>Hipótesis de cada experimento</h4><ul class="theory-list marks">${[1, 2, 3].filter(n => HIP[n]).map(n => `<li>${HIP[n].rejected ? "❌" : "✅"} <b>Experimento ${n}, ${HIP[n].rejected ? "se rechaza" : "no se rechaza"}:</b> ${HIP_TITLES[n]}. <span class="muted">${HIP[n].text}</span></li>`).join("")}</ul></div>`;
function capeConclusions(w) {
  const t50 = w.forward.find(t => t.cut === 50), t75 = w.forward.find(t => t.cut === 75);
  if (!t50 || !t75) return "";
  const g = (t, dd, i, y) => { const r = t.rows.filter(r => r.dd === dd)[i]; return r && r[y] ? pct(r[y].median) : "–"; };
  const dd7 = t75.rows.filter(r => r.dd)[1];
  const lowHigh = y => [g(t50, false, 0, y), g(t50, false, 1, y)], m = (t, y) => { const r = t.rows.filter(r => r.dd === false); return r[0]?.[y] && r[1]?.[y] ? [r[0][y].median, r[1][y].median] : null; };
  const [m5, m10] = [m(t50, 5), m(t50, 10)], held = !!m5 && !!m10 && m5[0] > m5[1] && m10[0] > m10[1];
  return `<div class="card"><h5>Conclusiones del experimento 1: qué dicen las tablas</h5><ul class="theory-list">
    ${hipVerdict(1, !held, `A 5 años, el CAPE barato rindió ${lowHigh(5)[0]} contra ${lowHigh(5)[1]} del caro; a 10 años, ${lowHigh(10)[0]} contra ${lowHigh(10)[1]}. Lo caro rindió menos después, aunque no dice cuándo.`)}
    <li><b>El CAPE de partida habla del largo plazo, no del corto.</b> A 1 año: barato (percentil ≤ 50) ${g(t50, false, 0, 1)}, caro ${g(t50, false, 1, 1)}. A 5 años: barato ${g(t50, false, 0, 5)}, caro ${g(t50, false, 1, 5)}. La brecha se ensancha con el plazo.</li>
    <li><b>Con el CAPE en el cuarto más caro de la historia (&gt; 75),</b> el retorno típico a 3 años fue ${g(t75, false, 1, 3)} y a 5 años ${g(t75, false, 1, 5)}; el resto del tiempo, ${g(t75, false, 0, 3)} y ${g(t75, false, 0, 5)}. A 10 años: ${g(t75, false, 1, 10)} contra ${g(t75, false, 0, 10)}.</li>
    <li><b>Una caída sola no alcanza: importa con qué CAPE se compra.</b> Con el S&amp;P 500 a −20% o más de su máximo, comprar con el CAPE barato rindió ${g(t50, true, 0, 3)} a 3 años y ${g(t50, true, 0, 5)} a 5; con el CAPE caro, ${g(t50, true, 1, 3)} y ${g(t50, true, 1, 5)}.</li>
    <li><b>Es contexto, no una señal de salida.</b> Aun con el CAPE muy caro, a 15 años la mediana fue ${g(t75, false, 1, 15)}: caro anticipa retornos más bajos, no una pérdida segura. Por eso no lo uso para vender ni para cambiar cuánto pongo en acciones.</li>
    <li class="muted"><b>Ojo con los pocos casos:</b> son pocos episodios independientes, y la fila «&gt; 75 con caída» tiene ${dd7 ? dd7.n : "pocos"} meses, que es una sola crisis.</li></ul></div>`;
}
function capeForward(c) {
  const w = c.world_calc;
  if (!w) return "";
  const table = (t, dd, tag) => `<h5>${tag} · Cortando en el percentil ${t.cut}</h5><div class="table-wrap"><table><thead><tr><th rowspan="2">CAPE mundial</th><th rowspan="2">Meses</th><th colspan="${FWD.length}" style="text-align:center">Retorno acumulado a…</th></tr><tr>${FWD.map(y => `<th>${y} ${y === 1 ? "año" : "años"}</th>`).join("")}</tr></thead><tbody>${t.rows.filter(r => r.dd === dd).map((r, i) =>
    `<tr><td>${r.label} <span class="muted">(CAPE ${i ? ">" : "≤"} ${fmtNum(t.cape_cut)})</span></td><td>${r.n}</td>${FWD.map(y => `<td>${r[y] ? pct(r[y].median) : "–"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const block = (letter, title, dd) => `<h4>${letter}. ${title}</h4>${w.forward.map((t, i) => table(t, dd, letter + (i + 1))).join("")}`;
  return `<p class="muted">Si el CAPE mundial estaba caro o barato en un mes, ¿cómo le fue al S&amp;P 500 (solo precio) 1, 3, 5, 10 y 15 años después? Cada tabla separa los meses según el percentil del CAPE de ese mes: el retorno es la mediana (el caso del medio). Es orientativo, no una promesa.</p>
    <details class="method"><summary>Cómo se calcula y qué tener en cuenta</summary>
      <p class="muted">Para cada mes desde 1982 se toma el CAPE mundial de ese mes (el CAPE de partida) y su percentil dentro de toda la historia del CAPE mundial. Después se mide el retorno del S&amp;P 500 desde ese mes hasta 1, 3 y 5 años más tarde. Los meses se agrupan según el percentil de partida: «≤ 50» es la mitad más barata de la historia y «&gt; 50» la mitad más cara; lo mismo con el corte en 75. Cada tabla muestra la mediana de esos retornos.</p>
      <ul class="muted">
        <li><strong>El percentil mira toda la historia, incluido lo que vino después.</strong> Un percentil 80 de hoy podría haber sido otro en 2000. Sirve para describir, no como backtest estricto.</li>
        <li><strong>Pocos episodios independientes.</strong> Los meses vecinos comparten casi todo su retorno a 5 años, así que en realidad son pocos casos (2001-05, 2008-09, 2020, 2022).</li>
        <li><strong>Las filas con pocos meses</strong> (por ejemplo, percentil &gt; 75 con caída) son una sola crisis.</li>
        <li><strong>«Cualquier momento» o «S&amp;P 500 a −20% o más de su máximo»:</strong> el segundo bloque solo cuenta los meses en que el S&amp;P ya venía cayendo.</li>
      </ul></details>
    ${block("A", "En cualquier momento", false)}${block("B", "Cuando el S&amp;P 500 estaba a −20% o más de su máximo", true)}
    ${capeConclusions(w)}`;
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

// Mezclas acciones/letras según el CAPE de partida: la misma historia que la tabla de arriba, pero probando cuánto poner en renta variable.
// Resumen para el CAPE de hoy: una fila por horizonte con la mezcla de mayor retorno típico, comparada con 100% acciones.
function allocSummary(a, cur, ind) {
  if (cur < 0) return "";
  const mid = c => !c ? null : ind ? (c.ind ? (c.ind.lo + c.ind.hi) / 2 : null) : c.median;   // con períodos independientes se ordena por el punto medio del rango
  const show = c => ind ? pctRange(c.ind) : (c.median * 100).toFixed(1) + "%";
  const rows = [1, 3, 5, 10, 15, 20].map(y => {
    const cells = a.mixes.map(eq => [eq, a.cells[`${eq}|${y}|${cur}`]]).filter(([, c]) => mid(c) != null);
    if (!cells.length) return "";
    const [eq, c] = cells.reduce((b, x) => mid(x[1]) > mid(b[1]) ? x : b);
    const all = a.cells[`100|${y}|${cur}`], k = c.ind?.k;
    return `<tr><td>${y} ${y === 1 ? "año" : "años"}</td><td>${eq}% acciones · ${100 - eq}% letras</td><td>${show(c)}</td><td>${mid(all) != null ? show(all) : "–"}</td><td>${ind ? (k[0] === k[1] ? k[0] : k[0] + "-" + k[1]) : `${c.n} (≈${indep(c.n, y)})`}</td></tr>`;
  }).join("");
  return `<h4>Con el CAPE de hoy, según el horizonte</h4>
    <div class="table-wrap"><table><thead><tr><th>Horizonte</th><th>Mezcla de mayor retorno típico</th><th>Retorno por año</th><th>Con 100% acciones</th><th>${ind ? "Períodos que no se solapan" : "Meses (≈ indep.)"}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Conclusiones del análisis (cifras tomadas de los datos, tramo «caro» = el último): qué se puede y qué no se puede decir.
function allocConclusions(a) {
  const c = (eq, y, i) => a.cells[`${eq}|${y}|${i}`], hi = a.buckets.length - 1, p0 = v => Math.round(v * 100) + "%";
  const [s1, s3, s5, s10, s15, s20] = [1, 3, 5, 10, 15, 20].map(y => c(100, y, hi)), l15 = c(0, 15, hi), l20 = c(0, 20, hi), b1 = c(100, 1, 0);
  if (![s1, s3, s5, s10, s15, s20, l15, l20, b1].every(Boolean) || !s3.ind || !s5.ind || !s20.ind) return "";
  return `<h4>Conclusiones</h4>
    <p class="muted">Lo que muestran los datos de esta historia (no es una recomendación personalizada). «Caro» = CAPE mundial en el tramo más alto (percentil &gt; 75), con 100% acciones salvo que se diga otra cosa.</p>
    <ul class="theory-list">
      <li><b>Corto plazo (1 año):</b> un CAPE caro no avisa una caída inmediata: el retorno típico fue ${pct(s1.median, 1)} por año. Pero tampoco la descarta: ${p0(s1.loss)} de los períodos de 1 año terminó en pérdida (con CAPE barato, ${p0(b1.loss)}) y el peor fue ${pct(s1.worst, 1)}.</li>
      <li><b>Mediano plazo (3 a 5 años):</b> es donde más pesa el CAPE alto, más como estancamiento que como caída: retorno típico de ${pct(s3.median, 1)} por año a 3 años y ${pct(s5.median, 1)} a 5, con pérdida en el ${p0(s3.loss)} y el ${p0(s5.loss)} de los períodos. Con períodos que no se solapan el rango es ${pctRange(s3.ind)} y ${pctRange(s5.ind)} (3 a 5 períodos): hay señal, pero poca certeza.</li>
      <li><b>Largo plazo (15 a 20 años):</b> las acciones superaron a las letras en todos los tramos de CAPE, también empezando caro: ${pct(s15.median, 1)} contra ${pct(l15.median, 1)} por año a 15 años y ${pct(s20.median, 1)} contra ${pct(l20.median, 1)} a 20. El peor caso de las acciones (${pct(s15.worst, 1)} y ${pct(s20.worst, 1)}) quedó por encima del retorno típico de las letras. En esta historia, la diferencia entre mezclas a ese plazo no se explicó por el CAPE de partida sino por tener o no acciones.</li>
      <li><b>Lo que cuesta empezar caro:</b> con todos los meses, el retorno típico a 20 años fue ${pct(s20.median, 1)} por año contra ${pct(c(100, 20, 0).median, 1)} y ${pct(c(100, 20, 1).median, 1)} empezando barato o medio. Con períodos que no se solapan, los rangos se pisan, pero a 20 años hay ${s20.ind.k[0]} a ${s20.ind.k[1]} períodos: no alcanza para saber si la diferencia es real o no.</li>
      <li><b>Lo que no muestra:</b> es solo EE.UU. y desde ${a.from.slice(0, 4)}, un período muy bueno para sus acciones, y a 20 años es casi una sola ventana. Compara con letras, no con bonos largos, y en dólares sin inflación. Tampoco muestra el camino: ventanas que terminan bien incluyeron caídas de cerca de la mitad (2000-02, 2008-09), y eso es lo que hay que poder aguantar.</li>
    </ul>`;
}

// Evidencia para la comparación de escuelas: 100% acciones, retorno típico por año y % de veces en pérdida según el CAPE de partida, por horizonte.
function timingEvidence(c) {
  const a = c.world_calc?.allocation;
  if (!a) return "";
  const hi = a.buckets.length - 1, cur = a.buckets.findIndex(b => c.world_calc.pctile > b.lo && c.world_calc.pctile <= b.hi);
  const hs = [1, 3, 5, 10, 15, 20], g = (y, i) => a.cells[`100|${y}|${i}`];
  const head = a.buckets.map((b, i) => `<th colspan="2"${i === cur ? ' class="now"' : ""}>${["CAPE barato", "CAPE medio", "CAPE caro"][i] || "tramo " + (i + 1)}<br><span class="muted">percentil ${b.lo ? b.lo + "-" : "≤ "}${b.hi}${i === cur ? " · hoy" : ""}</span></th>`).join("");
  const rows = hs.map(y => `<tr><td>${y} ${y === 1 ? "año" : "años"}</td>${a.buckets.map((_, i) => { const v = g(y, i); return v ? `<td class="${i === cur ? "now" : ""}">${pct(v.median, 1)}</td><td class="${i === cur ? "now" : ""} muted">${Math.round(v.loss * 100)}%</td>` : `<td>–</td><td>–</td>`; }).join("")}</tr>`).join("");
  const [b1, h1, b20, h20] = [g(1, 0), g(1, hi), g(20, 0), g(20, hi)];
  const resumen = [b1, h1, b20, h20].every(Boolean) ? `<p>A 1 año, empezando con el CAPE caro, el retorno típico fue <b>${pct(h1.median, 1)}</b> por año (barato: ${pct(b1.median, 1)}), y terminó en pérdida el ${Math.round(h1.loss * 100)}% de las veces (barato: ${Math.round(b1.loss * 100)}%). A 20 años, <b>${pct(h20.median, 1)}</b> empezando caro contra <b>${pct(b20.median, 1)}</b> empezando barato${h20.ind && b20.ind ? `; contando solo períodos que no se solapan, ${pctRange(h20.ind)} contra ${pctRange(b20.ind)}, con ${h20.ind.k[0] === h20.ind.k[1] ? h20.ind.k[0] : h20.ind.k[0] + " a " + h20.ind.k[1]} períodos en el tramo caro` : ""}.</p>` : "";
  return `<div class="table-wrap"><table><thead><tr><th rowspan="2">Horizonte</th>${head}</tr><tr>${a.buckets.map(() => "<th>Retorno por año</th><th>En pérdida</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>
    ${resumen}<p class="muted note">S&amp;P 500 con dividendos reinvertidos desde ${a.from.slice(0, 4)}, en dólares. «En pérdida»: % de los períodos que terminaron por debajo de donde empezaron. Los períodos de meses consecutivos se solapan: a 10 años o más hay muy pocos independientes, así que son pocas historias, no una ley. Detalle y metodología en el simulador, más abajo.</p>`;
}

// Metodología y robustez del simulador de asignación: qué se calcula exactamente y cuánto cambia el resultado con otras decisiones razonables.
function allocMethod(a) {
  const r = a.robust, pc = v => v ? (v.median * 100).toFixed(1) + "%" : "–", ym = d => d.replace("-", "/");
  const rob = !r ? "" : `<h5>Qué tan robusto es: 100% acciones, retorno típico por año</h5>
    <div class="table-wrap"><table><thead><tr><th rowspan="2">Cómo se define «caro»</th>${[5, 10, 15].map(y => `<th colspan="3" style="text-align:center">${y} años</th>`).join("")}</tr>
      <tr>${[5, 10, 15].map(() => ["barato", "medio", "caro"].map(t => `<th>${t}</th>`).join("")).join("")}</tr></thead>
      <tbody>${r.variants.map(v => `<tr><td>${v.label}</td>${[5, 10, 15].map(y => [0, 1, 2].map(i => `<td>${pc(v.cells[`${y}|${i}`])}</td>`).join("")).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="muted note">Con el percentil calculado solo con la historia previa, el tramo «caro» incluye casi toda la suba de los 90 (el CAPE iba marcando máximos) y el resultado cambia mucho: la conclusión depende de cómo se defina «caro».</p>
    <h5>Los episodios del tramo caro (CAPE mundial en percentil &gt; 75)</h5>
    <div class="table-wrap"><table><thead><tr><th>Período</th><th>Meses</th><th>Retorno típico a 5 años (por año)</th></tr></thead><tbody>${r.episodes.map(e =>
      `<tr><td>${ym(e.from)} a ${ym(e.to)}</td><td>${e.months}</td><td>${e.median5 == null ? "todavía sin 5 años de futuro" : pct(e.median5, 1) + ` <span class="muted">(${e.n5} meses)</span>`}</td></tr>`).join("")}</tbody></table></div>`;
  return `<details class="example"><summary>Metodología y qué tan robusto es</summary>
    <ul class="theory-list">
      <li><b>Acciones:</b> S&amp;P 500 retorno total (^SP500TR de Yahoo: precio más dividendos reinvertidos), en dólares, antes de impuestos y comisiones. Hay datos desde ${a.from}.</li>
      <li><b>Letras:</b> T-bill de 13 semanas de EE.UU. (^IRX de Yahoo). Cada mes devenga la tasa vigente al empezar el mes dividida por 12, compuesta. No incluye bonos largos, oro, ni acciones de otros países.</li>
      <li><b>Mezcla:</b> se rebalancea cada mes al % indicado. Todo en dólares nominales: sin inflación, así que «pérdida» es perder dólares, no poder de compra.</li>
      <li><b>CAPE mundial:</b> columna «Promedio ponderado tamaño» de una hoja de cálculo externa, un promedio de los CAPE de cada país (11 países en 1982, 24 hoy). No puedo verificar cómo pondera ni su composición a lo largo del tiempo.</li>
      <li><b>Tramos:</b> el percentil de cada mes se mide sobre toda la historia del CAPE (1982 a hoy), así que mira el futuro; los cortes 50 y 75 equivalen a un CAPE de ${a.buckets.slice(0, 2).map(b => fmtNum(b.cape_hi)).join(" y ")}.</li>
      <li><b>Retorno:</b> de cada fin de mes se mira el retorno compuesto hasta N años después, anualizado; se muestra la mediana, el peor caso y el % de períodos que terminaron por debajo de donde empezaron. Se usan meses completos hasta ${ym(a.to)}.</li>
      <li><b>Períodos superpuestos:</b> los meses consecutivos comparten casi todo su retorno, por eso al lado de los meses se muestra cuántos períodos independientes equivalen (≈ meses ÷ (12 × años)). Con pocos períodos independientes, la mediana es una anécdota.</li>
      <li><b>Cómo se verificó:</b> la serie de acciones coincide con los retornos anuales publicados del S&amp;P 500 con dividendos (1995: 37,6%, 2008: −37,0%, 2022: −18,1%, entre otros); las letras, con los retornos aproximados de los T-bills (dentro de 0,1 punto); y las ${Object.keys(a.cells).length} celdas de la tabla se recalcularon a mano con otro método y coinciden.</li>
    </ul>${rob}</details>`;
}

const ALLOC_METRICS = {median: ["Retorno típico por año", "la mediana (el caso del medio)"], worst: ["Peor caso por año", "el peor de todos los períodos"], loss: ["Veces que terminó en pérdida", "% de los períodos que terminaron por debajo de donde empezaron"]};
const pctRange = r => r.lo === r.hi ? pct(r.lo, 1) : `${(r.lo * 100).toFixed(1)}% a ${pct(r.hi, 1)}`;
const indep = (n, y) => Math.max(1, Math.round(n / (12 * y)));  // meses de inicio consecutivos se superponen: ~ n / (12 × años) períodos que no se solapan
function capeAllocation(c) {
  const a = c.world_calc?.allocation;
  if (!a) return "";
  const st = {y: "5", metric: "median", ind: false}, now = c.world_calc.pctile;
  const cur = a.buckets.findIndex(b => now > b.lo && now <= b.hi);
  const kfmt = k => k[0] === k[1] ? k[0] : `${k[0]}-${k[1]}`;
  const val = v => !v ? null : st.ind ? (v.ind ? (v.ind.lo + v.ind.hi) / 2 : null) : v.median;  // con períodos independientes se ordena por el punto medio del rango
  const cell = (v, metric) => st.ind ? (!v?.ind ? "–" : pctRange(v.ind)) : !v ? "–" : metric === "loss" ? `<span class="${v.loss > .25 ? "down" : ""}">${Math.round(v.loss * 100)}%</span>` : pct(v[metric], 1);
  const draw = () => {
    const head = a.buckets.map((b, i) => `<th${i === cur ? ' class="now"' : ""}>${i === cur ? "Hoy: " : ""}CAPE ${i === 0 ? "≤ " + fmtNum(b.cape_hi) : i === a.buckets.length - 1 ? "> " + fmtNum(a.buckets[i - 1].cape_hi) : fmtNum(a.buckets[i - 1].cape_hi) + " a " + fmtNum(b.cape_hi)}<br><span class="muted">percentil ${b.lo ? b.lo + "-" : "≤ "}${b.hi}</span></th>`).join("");
    const get = (eq, i) => a.cells[`${eq}|${st.y}|${i}`];
    const best = a.buckets.map((_, i) => a.mixes.filter(eq => val(get(eq, i)) != null).reduce((b, eq) => b == null || val(get(eq, i)) > val(get(b, i)) ? eq : b, null));  // la de mayor retorno típico de cada columna
    const rows = a.mixes.map(eq => `<tr><td>${eq}% acciones · ${100 - eq}% letras</td>${a.buckets.map((_, i) => `<td class="${i === cur ? "now" : ""}${best[i] === eq ? " best" : ""}">${cell(get(eq, i), st.metric)}</td>`).join("")}</tr>`).join("");
    $("alloc-summary").innerHTML = allocSummary(a, cur, st.ind);
    const bc = get(best[cur], cur);
    $("alloc-best").innerHTML = best[cur] == null ? "" : `Con el CAPE de hoy, la mezcla de <b>mayor retorno típico a ${st.y} ${st.y === "1" ? "año" : "años"}</b> fue <b>${best[cur]}% acciones · ${100 - best[cur]}% letras</b>: ${st.ind ? pctRange(bc.ind) + " por año (rango según desde qué mes se cuente), en " + kfmt(bc.ind.k) + " períodos que no se solapan" : (bc.median * 100).toFixed(1) + "% por año, en " + bc.n + " meses de historia"}. Marcada en la tabla en cada columna${st.ind ? " (por el punto medio del rango)" : ""}.`;
    const n = a.buckets.map((_, i) => a.cells[`100|${st.y}|${i}`]?.n ?? 0), ks = a.buckets.map((_, i) => a.cells[`100|${st.y}|${i}`]?.ind?.k);
    $("alloc-table").innerHTML = `<div class="table-wrap"><table><thead><tr><th>${ALLOC_METRICS[st.metric][0]}<br><span class="muted">${st.y} ${st.y === "1" ? "año" : "años"} adelante</span></th>${head}</tr></thead><tbody>${rows}<tr><td class="muted">${st.ind ? "Períodos que no se solapan" : "Meses de historia (≈ períodos independientes)"}</td>${st.ind ? ks.map(k => `<td class="muted">${k ? kfmt(k) : "–"}</td>`).join("") : n.map(x => `<td class="muted">${x} (≈${indep(x, st.y)})</td>`).join("")}</tr></tbody></table></div>
      <p class="muted note">${st.ind ? "Cada celda es el rango de la mediana de los períodos que no se solapan (según desde qué mes se empiece a contar) y abajo, cuántos períodos son. Con pocos períodos, el rango es ancho: eso es lo que realmente sabemos. " : ""}${ALLOC_METRICS[st.metric][0]}: ${ALLOC_METRICS[st.metric][1]}, empezando en cada tramo de CAPE y mirando ${st.y} ${st.y === "1" ? "año" : "años"} adelante.${+st.y >= 10 ? ` <b>A ${st.y} años casi no hay períodos independientes:</b> con datos desde ${a.from.slice(0, 4)} caben ${(2026 - a.from.slice(0, 4)) / st.y < 2 ? "menos de dos" : "pocos"}, y los meses vecinos comparten casi todo su retorno.` : ""}</p>`;
  };
  setTimeout(() => {
    $("alloc-y").addEventListener("change", e => { st.y = e.target.value; draw(); });
    $("alloc-m").addEventListener("change", e => { st.metric = e.target.value; draw(); });
    $("alloc-p").addEventListener("change", e => {
      st.ind = e.target.value === "ind";
      if (st.ind) { st.metric = "median"; $("alloc-m").value = "median"; }  // con períodos independientes solo se muestra el retorno típico
      $("alloc-m").disabled = st.ind; draw();
    });
    draw();
  });
  return `<p class="muted">¿Cómo le habría ido a cada mezcla de acciones (S&amp;P 500, retorno total) y letras del Tesoro de 3 meses (rebalanceada cada mes) según qué tan caro estaba el CAPE mundial al empezar? Un CAPE alto no avisa una caída cercana, pero a 3-5 años suele pesar: la tabla muestra cuánto.</p>
    <div class="calc-controls fila"><label>Mirando<select id="alloc-y">${[1, 3, 5, 10, 15, 20].map(y => `<option value="${y}"${y == 5 ? " selected" : ""}>${y} ${y === 1 ? "año" : "años"} adelante</option>`).join("")}</select></label>
      <label>Períodos<select id="alloc-p"><option value="all">Todos los meses de inicio</option><option value="ind">Solo períodos que no se solapan</option></select></label>
      <label>Mostrar<select id="alloc-m">${Object.entries(ALLOC_METRICS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select></label></div>
    <p id="alloc-best" class="verdict accent"></p>
    <div id="alloc-table"></div>
    <div id="alloc-summary"></div>
    ${allocConclusions(a)}
    <p class="muted note">Datos desde ${a.from} (cuando empieza el retorno total del S&amp;P 500): casi 40 años y solo unos pocos ciclos, con los meses vecinos muy parecidos entre sí. Cada mezcla se mantiene fija todo el período: no compara trayectorias (por ejemplo, más letras al principio y más acciones después), así que la «mejor» es la mejor mezcla constante, no la mejor secuencia. Sin comisiones ni impuestos, y las letras rinden según la tasa de cada época. Es historia, no una promesa.</p>
    ${allocMethod(a)}`;
}

// Asignar según el valor de mercado: el % en acciones depende del percentil del CAPE mundial, con distintas formas de la curva (todas van de `hi` en el percentil 0 a `lo` en el 100).
// Se prueba cómo le habría ido desde 1988 (percentil calculado solo con la historia previa a cada mes, rebalanceo mensual = el mejor caso) contra asignar por perfil de riesgo (% fijo).
const CAPE_CURVES = [
  ["lineal", "Lineal", "baja parejo al subir el CAPE", (x, hi, lo) => hi + (lo - hi) * x],
  ["exp", "Exponencial", "baja rápido apenas se encarece y después se aplana", (x, hi, lo) => lo + (hi - lo) * (Math.exp(-3 * x) - Math.exp(-3)) / (1 - Math.exp(-3))],
  ["tardia", "Tardía", "casi no toca las acciones hasta que está muy caro y ahí baja rápido", (x, hi, lo) => hi - (hi - lo) * x ** 3],
  ["tramos", "Por tramos", "cuatro escalones: percentil 0-25, 25-50, 50-75 y 75-100", (x, hi, lo) => hi - (hi - lo) * Math.min(3, Math.floor(x * 4)) / 3],
];
const yearOpts = (a, b, sel) => Array.from({length: b - a + 1}, (_, k) => a + k).map(y => `<option value="${y}"${y === sel ? " selected" : ""}>${y}</option>`).join("");
function capeLinear(c) {
  const w = c.world_calc, s = w?.allocation?.series;
  if (!w || !s) return "";
  const Y0 = +s.dates[0].slice(0, 4), Y1 = +s.dates[s.dates.length - 1].slice(0, 4), st = {hi: 90, lo: 30, fx: 60, y0: Y0, y1: Y1};
  let ix = s.dates.map((_, i) => i);  // meses del período elegido (desde/hasta, por año)
  const eqAt = (k, p) => Math.min(100, Math.max(0, CAPE_CURVES[k][3](p / 100, st.hi, st.lo)));
  const run = pick => {  // pick(mes) -> % en acciones; devuelve CAGR, peor caída y valor final de 100
    let v = 100, peak = 100, dd = 0;
    ix.forEach(i => { const e = pick(i) / 100; v *= 1 + e * s.rs[i] + (1 - e) * s.rc[i]; peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); });
    return {cagr: (v / 100) ** (12 / ix.length) - 1, dd, v};
  };
  const hold = x => {  // sin tocar: arranca con x% en acciones y nunca rebalancea (los pesos se mueven solos)
    let S = x, C = 100 - x, peak = 100, dd = 0;
    ix.forEach(i => { S *= 1 + s.rs[i]; C *= 1 + s.rc[i]; peak = Math.max(peak, S + C); dd = Math.min(dd, (S + C) / peak - 1); });
    return {cagr: ((S + C) / 100) ** (12 / ix.length) - 1, dd, v: S + C};
  };
  const draw = () => {
    ix = s.dates.map((_, i) => i).filter(i => { const y = +s.dates[i].slice(0, 4); return y >= st.y0 && y <= st.y1; });
    if (ix.length < 24) { $("lin-out").innerHTML = `<p class="muted">Elegí un período de al menos dos años (el «hasta» tiene que ser posterior al «desde»).</p>`; return; }
    const mine = run(() => st.fx), still = hold(st.fx), all = run(() => 100);
    const rules = CAPE_CURVES.map(([, name, desc], k) => { const eqs = s.pct.map(p => eqAt(k, p)); return {name, desc, today: eqAt(k, w.pctile), avg: ix.reduce((a, i) => a + eqs[i], 0) / ix.length, ...run(i => eqs[i])}; });
    const ps = [0, 25, 50, 75, 90, 100];
    const row = (name, r, avg) => `<tr><td>${name}</td><td>${avg == null ? "–" : Math.round(avg) + "%"}</td><td>${pct(r.cagr, 1)}</td><td>${pct(r.dd, 0)}</td><td>${Math.round(r.v).toLocaleString("en-US")}</td></tr>`;
    const group = t => `<tr><th colspan="5" class="grp">${t}</th></tr>`;
    // Comparación justa: cada curva contra una mezcla fija con SU mismo % medio en acciones (así solo cambia cuándo se tiene cada %, no cuánto en promedio).
    const fair = rules.map(r => ({...r, f: run(() => r.avg)})), beat = fair.filter(r => r.cagr > r.f.cagr + 0.0015), calmer = fair.filter(r => r.dd > r.f.dd + 0.005);
    const best = fair.reduce((b, r) => Math.abs(r.cagr - r.f.cagr) > Math.abs(b.cagr - b.f.cagr) ? r : b), bd = (best.cagr - best.f.cagr) * 100;
    const byAvg = [...rules].sort((a, b) => a.avg - b.avg), monotone = byAvg.every((r, i) => i === 0 || r.cagr >= byAvg[i - 1].cagr) && byAvg.every((r, i) => i === 0 || r.dd <= byAvg[i - 1].dd);
    const [nFix, nAll] = [rules.filter(r => r.cagr > mine.cagr + 0.0015).length, rules.filter(r => r.cagr > all.cagr).length];
    const rejected3 = !(beat.length > fair.length / 2 && calmer.length > fair.length / 2);
    const conclusion = `<div class="card conclusion"><h4>Conclusión</h4><ul class="theory-list">
      ${hipVerdict(3, rejected3, `Contra una mezcla fija con el mismo % medio, rindió más en ${beat.length} de ${fair.length} curvas y cayó menos en ${calmer.length} de ${fair.length}, con una diferencia máxima de ${Math.abs(bd).toFixed(1)} puntos por año.`)}
      <li><b>Contra una mezcla fija con el mismo % medio en acciones</b> (la comparación justa), asignar según el valor de mercado rindió más en <b>${beat.length} de ${fair.length}</b> curvas y tuvo menos caída máxima en <b>${calmer.length} de ${fair.length}</b>. La mayor diferencia fue de <b>${Math.abs(bd).toFixed(1)} puntos por año ${bd >= 0 ? "a favor" : "en contra"}</b> (${best.name.toLowerCase()}).</li>
      ${monotone ? `<li><b>Lo que cambia entre las curvas es sobre todo cuántas acciones tienen, no cuándo compran y venden:</b> las que tienen menos acciones en promedio rinden menos y caen menos, y las que tienen más, al revés.</li>` : ""}
      <li><b>${nFix + nAll === 0 ? "Contra las otras formas de asignar, la ventaja no aparece:" : "Contra las otras formas de asignar, la ventaja depende de con cuál se compare:"}</b> contra el ${st.fx}% fijo del perfil de riesgo, asignar según el valor de mercado rindió más en <b>${nFix} de ${rules.length}</b> curvas, y contra 100% acciones, en <b>${nAll} de ${rules.length}</b>. Cambiar acciones por letras cuando está caro cuesta el retorno que las acciones dieron igual.</li>
      ${rejected3 ? `<li><b>El beneficio que uno imagina, un salto de rentabilidad por salir cuando está caro y entrar cuando está barato, no apareció:</b> lo máximo fueron <b>${Math.abs(bd).toFixed(1)} puntos por año</b> con la misma exposición${calmer.length === 0 ? ", y con más caída máxima" : ""}. El CAPE sí ayuda a estimar qué retorno esperar a plazos largos (ver el experimento 1), pero convertirlo en cambios de asignación mejoró poco.</li>`
        : `<li><b>En este período el valor de mercado sí mejoró algo:</b> hasta <b>${Math.abs(bd).toFixed(1)} puntos por año</b> con la misma exposición y menos caída máxima en ${calmer.length} de ${fair.length} curvas. Pero es una ventana en particular: probá otros períodos (por ejemplo, 1998-2009) y fijate si se repite antes de darlo por seguro.</li>`}
      <li class="muted">Con las salvedades de siempre: solo tres o cuatro ciclos, EE.UU. desde 1988, mejor caso (rebalanceo mensual, sin costos) y curvas elegidas por mí. ${rejected3 ? "No prueba que nunca funcione; muestra que no es la ventaja segura que parece." : "Una ventana corta que sale bien no prueba que funcione siempre."}</li></ul></div>`;
    const cmp = r => { const d = (r.cagr - mine.cagr) * 100, dd = r.dd - mine.dd; return `<li><b>${r.name}</b> (promedio ${Math.round(r.avg)}% en acciones): ${Math.abs(d) < 0.15 ? "rindió casi lo mismo" : d > 0 ? `rindió ${d.toFixed(1)} puntos por año más` : `rindió ${(-d).toFixed(1)} puntos por año menos`}, con una caída máxima ${dd > 0.005 ? "menor" : dd < -0.005 ? "mayor" : "parecida"}.</li>`; };
    $("lin-out").innerHTML = `<div class="card"><p class="verdict accent">Con el CAPE de hoy (percentil ${w.pctile}), según el valor de mercado el % en acciones sería: ${rules.map(r => `<b>${Math.round(r.today)}%</b> (${r.name.toLowerCase()})`).join(", ")}. Según el perfil de riesgo: <b>${st.fx}%</b>.</p>
      <div class="table-wrap"><table><thead><tr><th>% en acciones según el percentil del CAPE mundial</th>${ps.map(p => `<th>${p}</th>`).join("")}</tr></thead>
        <tbody>${CAPE_CURVES.map(([, name], k) => `<tr><td>${name}</td>${ps.map(p => `<td>${Math.round(eqAt(k, p))}%</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>
      <h4>¿Cómo le habría ido entre ${s.dates[ix[0]]} y ${s.dates[ix[ix.length - 1]]}? <span class="muted">(${(ix.length / 12).toFixed(0)} años)</span></h4>
      <div class="table-wrap"><table><thead><tr><th>Forma de asignar</th><th>% medio en acciones</th><th>Retorno por año</th><th>Peor caída</th><th>100 se convirtieron en</th></tr></thead><tbody>
        ${group("Según el perfil de riesgo o pasivo (el % no depende del mercado)")}
        ${row(st.fx + "% en acciones fijo, rebalanceado todos los meses", mine, st.fx)}
        ${row("Sin tocar nada: arranco con " + st.fx + "% y lo dejo como está (sin rebalancear)", still, st.fx)}
        ${row("100% acciones", all, 100)}
        ${group("Según el valor de mercado (el % cambia con el CAPE, ajustado todos los meses)")}${rules.map(r => row(`${r.name} <span class="muted">· ${r.desc}</span>`, r, r.avg)).join("")}</tbody></table></div>
      ${conclusion}
      <p class="muted"><b>Cada forma de valor de mercado contra el ${st.fx}% fijo:</b></p><ul class="theory-list">${rules.map(cmp).join("")}</ul>
      <p class="muted">Ojo: las curvas tienen distinto % medio en acciones que el fijo, así que parte de la diferencia es solo tener más o menos acciones. Para comparar justo, mové el % fijo hasta el % medio de la curva (<button type="button" id="lin-match" class="linkbtn">igualar al de la lineal: ${Math.round(rules[0].avg)}%</button>). Las curvas están en su mejor caso: rebalancean todos los meses, sin comisiones ni impuestos.</p>`;
    const mt = $("lin-match"); if (mt) mt.addEventListener("click", () => { st.fx = Math.round(rules[0].avg / 5) * 5; $("lin-fx").value = st.fx; $("lin-fx-v").textContent = st.fx + "%"; draw(); });
  };
  setTimeout(() => {
    for (const [id, key] of [["lin-hi", "hi"], ["lin-lo", "lo"], ["lin-fx", "fx"]]) $(id).addEventListener("input", e => { st[key] = +e.target.value; $(id + "-v").textContent = st[key] + "%"; draw(); });
    for (const [id, key] of [["lin-y0", "y0"], ["lin-y1", "y1"]]) $(id).addEventListener("change", e => { st[key] = +e.target.value; draw(); });
    $("lin-pre").addEventListener("change", e => {
      const v = e.target.value, pre = {all: [Y0, Y1], dot: [1998, 2009], post: [2010, Y1], last10: [Y1 - 9, Y1]}[v];
      if (pre) { [st.y0, st.y1] = [Math.max(Y0, pre[0]), Math.min(Y1, pre[1])]; $("lin-y0").value = st.y0; $("lin-y1").value = st.y1; draw(); }
    });
    draw();
  });
  return `<p class="muted">El experimento que compara las dos formas de asignar. <b>Según el perfil de riesgo:</b> un % fijo, el que sale de mi horizonte y mi tolerancia, o directamente no tocar nada. <b>Según el valor de mercado:</b> el % en acciones depende del percentil del CAPE mundial en su historia y se ajusta todos los meses (el mejor caso). Elegís dos puntos, el % con el CAPE más barato (percentil 0) y con el más caro (percentil 100), y la curva que los une puede tener distinta forma: lineal, exponencial, tardía o por tramos.</p>
    <div class="calc-controls fila3"><label>Acciones con el CAPE más barato (percentil 0): <b id="lin-hi-v">${st.hi}%</b><input id="lin-hi" type="range" min="0" max="100" step="5" value="${st.hi}"></label>
      <label>Acciones con el CAPE más caro (percentil 100): <b id="lin-lo-v">${st.lo}%</b><input id="lin-lo" type="range" min="0" max="100" step="5" value="${st.lo}"></label>
      <label>Según el perfil de riesgo: % en acciones fijo: <b id="lin-fx-v">${st.fx}%</b><input id="lin-fx" type="range" min="0" max="100" step="5" value="${st.fx}"></label></div>
    <div class="calc-controls fila"><label>Período: desde<select id="lin-y0">${yearOpts(Y0, Y1, st.y0)}</select></label><label>hasta<select id="lin-y1">${yearOpts(Y0, Y1, st.y1)}</select></label>
      <label>Atajos<select id="lin-pre"><option value="">Elegir un período…</option><option value="all">Todo (${Y0} a ${Y1})</option><option value="dot">Burbuja punto com y crisis (1998-2009)</option><option value="post">Después de la crisis (2010 en adelante)</option><option value="last10">Últimos 10 años</option></select></label></div>
    <div id="lin-out"></div>
    <ul class="theory-list">
      <li><b>No es una recomendación personalizada:</b> muestra lo que daría cada regla mecánica por valor de mercado y cómo le habría ido contra un % fijo por perfil de riesgo (#1), para contrastar las dos formas.</li>
      <li><b>Pocos ciclos:</b> desde 1988 hay solo tres o cuatro (1990, 2000-02, 2008-09, 2020-22), y el percentil de los primeros años se calcula con apenas cinco años de historia. Probar muchas curvas y quedarse con la mejor es sobreajustar: si una gana por poco, probablemente es casualidad.</li>
      <li><b>Sin comisiones ni impuestos,</b> con rebalanceo mensual: una regla así en la vida real cuesta más cambios y más decisiones. Y no incluye el costo de equivocarse en el momento en que más duele.</li></ul>`;
}


loadJSON("indicators").then(d => {
  show("updated", `Actualizado: ${d.generated} (${hace(d.generated)})`);
  const byKey = Object.fromEntries(d.assets.map(a => [a.key, a])), names = Object.fromEntries(d.assets.map(a => [a.key, a.name]));
  show("assets", assets(d.assets));
  if ($("assets")) stickyHead($("assets"));  // #assets solo existe en el index; sin la guarda, en las otras páginas tira y corta el resto del render
  for (const [id, keys] of Object.entries(RATIO_BOXES)) show(id, ratios(d.ratios.filter(r => keys.includes(r.key)), byKey));
  if ($("size-falls") && d.size_episodes) show("size-falls", sizeFalls(d.size_episodes, names));
  const rates = ["US10Y", "CURVE"];  // tasas: van en Asset allocation (acciones vs. bonos); el resto del clima, en Valor de mercado
  if ($("macro")) show("macro", d.macro && macroCards(d.macro.filter(m => !rates.includes(m.key))));
  if ($("rates")) show("rates", d.macro && macroCards(d.macro.filter(m => rates.includes(m.key))));
  for (const [id, fn] of [["cape-world", capeNow], ["cape-forward", capeForward], ["cape-alloc", capeAllocation], ["cape-linear", capeLinear], ["timing-evidence", timingEvidence]]) if ($(id)) show(id, d.cape && fn(d.cape));
  if (d.cape && $("cape")) { show("cape", cape(d.cape)); wireCape(d.cape); }
  show("corr", corr(d.correlations));
  if ($("corr-vs")) {
    const draw = base => { show("corr-vs", corrVs(d.correlations, names, base)); $("corr-base").addEventListener("change", e => draw(e.target.value)); };
    draw("SP500");
  }
  IDS.forEach(id => $(id)?.querySelector(".skeleton") && show(id, ""));
  makeSortable(document);
}).catch(() => showAll(IDS, LOAD_ERROR));

if ($("corr-countries")) loadJSON("corr_countries").catch(() => null).then(c => {  // solo la página País
  if (!c) return show("corr-countries", "");
  $("corr-countries-note").textContent = `Pearson sobre retornos mensuales, ${c.months} meses (${c.from} a ${c.to}). Con tan pocos meses, tomalo como orientativo.`;
  show("corr-countries", corr(c));
});

// Pesos del mercado mundial por país y por sector (data/weights.json): referencia para replicar, no una señal. Una barra por fila.
const WEIGHT_IDS = ["w-country", "w-sector"].filter($);
if (WEIGHT_IDS.length) {
  showAll(WEIGHT_IDS, LOADING);
  const bars = (list, label) => {
    const top = Math.max(...list.map(x => x.pct));
    return `<div class="table-wrap"><table><thead><tr><th>${label}</th><th>Peso en el mercado</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td>${x.name}</td><td><b>${x.pct.toFixed(1).replace(".", ",")}%</b></td><td style="min-width:160px"><div class="bar"><i style="width:${(x.pct / top * 100).toFixed(0)}%"></i></div></td></tr>`).join("")}</tbody></table></div>`;
  };
  loadJSON("weights").then(w => {
    if ($("w-country")) show("w-country", bars(w.countries, "País") + `<p class="muted note">Peso de cada país en el mercado mundial por capitalización (columna de pesos de la hoja de cálculo del CAPE; ${w.countries.length} países, el resto es lo que no cubre).</p>`);
    if ($("w-sector")) show("w-sector", bars(w.sectors, "Sector") + `<p class="muted note">${w.source}, al ${w.as_of.split("-").reverse().join("/")}. Se actualiza a mano de vez en cuando.</p>`);
  }).catch(() => showAll(WEIGHT_IDS, LOAD_ERROR));
}
