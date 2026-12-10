// Página Mercado, sección «S&P 500 hoy»: el S&P 500 en grande y cuánto está abajo de su máximo. Sale de data/drawdowns.json. Usa js/lib.js.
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
    <h3>⏱️ Cuánto tiempo pasa el mercado en caída</h3><div class="chips" id="dd-chips">${v.chips}</div></div>
    <div class="card"><h3>📉 Drawdown del S&P 500</h3>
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
show("dd-now", LOADING);
loadJSON("drawdowns").then(d => { show("dd-now", ddNow(d)); wireDd(d); }).catch(() => show("dd-now", LOAD_ERROR));
