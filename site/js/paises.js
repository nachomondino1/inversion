// Backtest «comprar los países más baratos según el CAPE» (data/country_backtest.json, P3_data_preparation/construct_country_backtest.py).
// Cada mes se ordenan los países por su CAPE (o por el percentil de su propia historia) conocido al empezar el mes y se arma una cartera
// con los N más baratos, a partes iguales y rebalanceada todos los meses (el mejor caso). Se compara con repartir igual entre TODOS los
// países disponibles ese mes (sin darle bola al CAPE) y con los N más caros. Usa $, show(), loadJSON(), pct(), lineChart(), LOAD_ERROR de lib.js.
const CB_START = 10;  // el backtest arranca cuando hay al menos tantos países con dato
const cbYearOpts = (a, b, sel) => Array.from({length: b - a + 1}, (_, k) => a + k).map(y => `<option value="${y}"${y === sel ? " selected" : ""}>${y}</option>`).join("");

// Retorno mensual de cada cartera en el mes t: {cheap, all, dear} (null si no hay suficientes países con dato).
function cbMonth(d, t, st) {
  const sc = st.how === "pct" ? d.pct : d.cape;
  const el = d.countries.filter(c => d.ret[c.key][t] != null && sc[c.key][t] != null);
  if (el.length < CB_START) return null;
  const sorted = [...el].sort((a, b) => sc[a.key][t] - sc[b.key][t]), n = Math.min(st.n, Math.floor(el.length / 2));
  const mean = list => list.reduce((s, c) => s + d.ret[c.key][t], 0) / list.length;
  return {cheap: mean(sorted.slice(0, n)), all: mean(el), dear: mean(sorted.slice(-n)), picks: sorted.slice(0, n).map(c => c.name), count: el.length};
}

function cbRun(d, st) {
  const months = [];
  d.dates.forEach((dt, t) => { const y = +dt.slice(0, 4); if (y < st.y0 || y > st.y1) return; const m = cbMonth(d, t, st); if (m) months.push({t, dt, ...m}); });
  if (st.mode === "once" && months.length) {  // elijo una sola vez, con lo que se conocía en el primer mes, y mantengo sin tocar (compra y mantiene)
    const t0 = months[0].t, sc = st.how === "pct" ? d.pct : d.cape, el = d.countries.filter(c => d.ret[c.key][t0] != null && sc[c.key][t0] != null);
    const sorted = [...el].sort((a, b) => sc[a.key][t0] - sc[b.key][t0]), n = Math.min(st.n, Math.floor(el.length / 2));
    const groups = {cheap: sorted.slice(0, n), all: el, dear: sorted.slice(-n)};
    for (const [k, list] of Object.entries(groups)) {
      const g = list.map(() => 1); let prev = 1;
      for (const m of months) { list.forEach((c, i) => { g[i] *= 1 + (d.ret[c.key][m.t] ?? 0); }); const v = g.reduce((a, b) => a + b, 0) / g.length; m[k] = v / prev - 1; prev = v; }
    }
    months.start = {dt: months[0].dt, cheap: groups.cheap.map(c => c.name), dear: groups.dear.map(c => c.name), count: el.length, names: el.map(c => c.name)};
  }
  const stat = k => {
    let v = 100, peak = 100, dd = 0; const curve = [], byYear = {};
    for (const m of months) { v *= 1 + m[k]; peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); curve.push(v); (byYear[m.dt.slice(0, 4)] ||= []).push(m[k]); }
    const mean = months.reduce((s, m) => s + m[k], 0) / months.length, sd = Math.sqrt(months.reduce((s, m) => s + (m[k] - mean) ** 2, 0) / months.length);
    const years = Object.fromEntries(Object.entries(byYear).map(([y, r]) => [y, r.reduce((p, x) => p * (1 + x), 1) - 1]));
    return {v, dd, curve, cagr: (v / 100) ** (12 / months.length) - 1, vol: sd * Math.sqrt(12), years};
  };
  return {months, cheap: stat("cheap"), all: stat("all"), dear: stat("dear")};
}

function cbRender(d, st) {
  const r = cbRun(d, st);
  if (r.months.length < 24) return `<p class="muted">Elegí un período de al menos dos años, desde ${d.dates[0].slice(0, 4)}, con al menos ${CB_START} países con dato.</p>`;
  const yrs = Object.keys(r.all.years), wins = yrs.filter(y => r.cheap.years[y] > r.all.years[y]).length;
  const diff = (r.cheap.cagr - r.all.cagr) * 100, held = diff > 0.5 && wins > yrs.length / 2;
  const row = (name, s, extra = "") => `<tr><td>${name}${extra}</td><td>${pct(s.cagr, 1)}</td><td>${pct(s.dd, 0)}</td><td>${(s.vol * 100).toFixed(0)}%</td><td>${Math.round(s.v).toLocaleString("en-US")}</td></tr>`;
  const labels = r.months.map(m => m.dt.slice(0, 4)), last = r.months[r.months.length - 1], once = st.mode === "once", sd = r.months.start;
  const chart = lineChart(labels, [{v: r.dear.curve, cls: "c"}, {v: r.all.curve, cls: "b"}, {v: r.cheap.curve, cls: "a"}], {fmt: v => Math.round(v), label: "Crecimiento de 100 según la cartera", vlines: 5});
    return `<div class="card hip"><b>🧪 Hipótesis:</b> comprar los países con el CAPE más barato rinde más que repartir por igual entre todos, sin darle bola al CAPE.</div>
    <div class="table-wrap"><table><thead><tr><th>Cartera (${once ? "elegida una vez y sin tocar" : "se vuelve a elegir y rebalancea todos los meses"})</th><th>Retorno por año</th><th>Peor caída</th><th>Volatilidad</th><th>100 se convirtieron en</th></tr></thead><tbody>
      ${row("🟢 Los " + st.n + " países más baratos", r.cheap)}
      ${row("⚪ Todos los países por igual", r.all)}
      ${row("🔴 Los " + st.n + " países más caros", r.dear)}</tbody></table></div>
    <p class="muted note">${once ? `En ${sd.dt} había ${sd.count} países con dato y CAPE: ${sd.names.join(", ")}. Elegí los ${st.n} más baratos (<b>${sd.cheap.join(", ")}</b>) y los ${st.n} más caros (<b>${sd.dear.join(", ")}</b>), y los mantuve hasta ${last.dt} sin tocar. Los países que entran después (por ejemplo China, que tiene CAPE desde 2004) no participan.` : `Cada mes se vuelve a elegir entre los países que ya tienen dato ese mes: al empezar (${r.months[0].dt}) hay ${r.months[0].count} y se suman otros más adelante (China desde 2004, India desde 2012…). En el último mes (${last.dt}) los ${st.n} más baratos eran <b>${last.picks.join(", ")}</b>, entre ${last.count} países.`}</p>
    <p class="gkey"><i style="background:var(--accent)"></i>Más baratos<i style="background:#b7791f"></i>Todos<i style="background:var(--bad)"></i>Más caros · 100 en ${r.months[0].dt}</p>${chart}
    <div class="card conclusion"><h4>Conclusión</h4><ul class="theory-list">
      <li class="hyp-verdict">${held ? "✅ <b>No se rechaza la hipótesis.</b>" : "❌ <b>Se rechaza la hipótesis.</b>"} Entre ${r.months[0].dt} y ${last.dt}, los ${st.n} países más baratos rindieron ${pct(r.cheap.cagr, 1)} por año contra ${pct(r.all.cagr, 1)} de repartir por igual (${Math.abs(diff) < 0.05 ? "igual" : (diff >= 0 ? "+" : "") + diff.toFixed(1) + " puntos por año"}), y le ganaron en ${wins} de ${yrs.length} años calendario.</li>
      <li>Los ${st.n} países más caros rindieron ${pct(r.dear.cagr, 1)} por año. ${r.cheap.cagr > r.dear.cagr ? "Barato rindió más que caro" : "Caro rindió igual o más que barato"}, ${Math.abs(r.cheap.dd - r.all.dd) < 0.02 ? `con una caída máxima parecida a la de repartir por igual (${pct(r.cheap.dd, 0)} contra ${pct(r.all.dd, 0)})` : r.cheap.dd < r.all.dd ? `pero con más caída máxima (${pct(r.cheap.dd, 0)} contra ${pct(r.all.dd, 0)})` : `y con menos caída máxima (${pct(r.cheap.dd, 0)} contra ${pct(r.all.dd, 0)})`}.</li>
      <li class="muted">Ojo: ${once ? "sin comisiones ni impuestos y con una sola elección, que depende de en qué mes se haga" : "es el mejor caso (rebalanceo mensual, sin comisiones ni impuestos)"}, con diferencias de acceso entre países, con ETF en dólares y ${r.months.length} meses que cubren pocos ciclos. Los países baratos suelen ser más volátiles (Turquía, Brasil), y el «todos por igual» no es el mercado por capitalización. Probá otros períodos y otras formas de medir lo barato antes de sacar conclusiones.</li></ul></div>`;
}

function cbWire(d, st, draw) {
  for (const [id, key, num] of [["cb-n", "n", true], ["cb-how", "how", false], ["cb-mode", "mode", false], ["cb-y0", "y0", true], ["cb-y1", "y1", true]]) $(id).addEventListener("change", e => { st[key] = num ? +e.target.value : e.target.value; draw(); });
  $("cb-pre").addEventListener("change", e => {
    const [a, b] = {all: [Y0(d), Y1(d)], dot: [2000, 2009], post: [2010, Y1(d)], last10: [Y1(d) - 9, Y1(d)]}[e.target.value] || [];
    if (a) { st.y0 = Math.max(Y0(d), a); st.y1 = Math.min(Y1(d), b); $("cb-y0").value = st.y0; $("cb-y1").value = st.y1; draw(); }
  });
}
const Y0 = d => +d.dates.find((_, t) => cbMonth(d, t, {how: "cape", n: 3}))?.slice(0, 4), Y1 = d => +d.dates[d.dates.length - 1].slice(0, 4);

if ($("country-backtest")) loadJSON("country_backtest").then(d => {
  const st = {n: 5, how: "cape", mode: "once", y0: Y0(d), y1: Y1(d)};
  show("country-backtest", `<div class="calc-controls fila3">
      <label>Cuántos países compro<select id="cb-n">${[3, 5, 8].map(n => `<option value="${n}"${n === st.n ? " selected" : ""}>${n} más baratos</option>`).join("")}</select></label>
      <label>Cuándo elijo<select id="cb-mode"><option value="once">Una sola vez, al empezar el período, y mantengo</option><option value="monthly">Todos los meses (rebalanceo mensual)</option></select></label>
      <label>«Barato» según<select id="cb-how"><option value="cape">el CAPE (el número)</option><option value="pct">el percentil de su propia historia</option></select></label>
      <label>Atajos<select id="cb-pre"><option value="">Elegir un período…</option><option value="all">Todo</option><option value="dot">2000-2009</option><option value="post">2010 en adelante</option><option value="last10">Últimos 10 años</option></select></label></div>
    <div class="calc-controls fila"><label>Período: desde<select id="cb-y0">${cbYearOpts(st.y0, st.y1, st.y0)}</select></label><label>hasta<select id="cb-y1">${cbYearOpts(st.y0, st.y1, st.y1)}</select></label></div>
    <div id="cb-out"></div>`);
  const draw = () => show("cb-out", cbRender(d, st));
  cbWire(d, st, draw); draw();
}).catch(() => show("country-backtest", `<p class="muted">Todavía no hay datos de ETF por país para el backtest (se actualizan con <code>make update</code>).</p>`));
