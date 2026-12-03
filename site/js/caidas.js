// Página Caídas: todo sale de data/drawdowns.json (P3_data_preparation/construct_drawdowns.py). Usa spark(), pct(), td() y makeSortable() de dashboard.js.
const dur = days => days == null ? "–" : days < 60 ? `${days} días` : days < 730 ? `${Math.round(days / 30.44)} meses` : `${(days / 365.25).toFixed(1).replace(".", ",")} años`;
const fdate = d => d ? `${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "–";
const pc = (v, d = 0) => v == null ? "–" : `${(v * 100).toFixed(d)}%`;

function ddNow(d) {
  const c = d.current, inDd = c.drawdown < -0.001;
  const head = inDd ? `Desde el máximo de ${fdate(c.peak_date)} (hace ${dur(c.days_since_peak)})` : "En máximos históricos";
  const time = d.time_in.map(t => `<p class="muted">Estuvo ${Math.abs(t.threshold * 100)}% o más debajo del máximo el <b>${pc(t.share)}</b> del tiempo.</p>`).join("");
  return `<div class="card"><h3>${d.key === "SP500" ? "S&P 500" : d.key}</h3><p class="verdict muted">${head}</p>
    <div><span class="big">${pct(c.drawdown, 1)}</span> <span class="muted">${c.last.toLocaleString("en-US")} vs. máx ${c.peak.toLocaleString("en-US")}</span></div>
    <p class="muted">Desde ${d.since.slice(0, 4)} (${d.years} años), el ${c.pctile.toFixed(0)}% de los días estuvo igual o más lejos del máximo que hoy.</p></div>
    <div class="card"><h3>Cuánto tiempo pasa el mercado en caída</h3>${time}</div>`;
}

function ddBuckets(b) {
  let h = "<table><thead><tr><th>Caída</th><th>Cuántas</th><th>Una cada</th><th>Máx. → piso</th><th>Piso → recuperar</th><th>Total</th></tr></thead><tbody>";
  for (const r of b)
    h += `<tr><td>${r.label}${r.open ? ` <span class="muted">(${r.open} en curso)</span>` : ""}</td><td>${r.n}</td><td>${r.every_years == null ? "–" : r.every_years.toString().replace(".", ",") + " años"}</td>
      <td>${dur(r.days_to_trough)}</td><td>${dur(r.days_to_recover)}</td><td>${dur(r.days_total)}</td></tr>`;
  return h + "</tbody></table>";
}

function ddEntry(e) {
  const hs = ["1", "3", "5"];
  const cell = s => s.median == null ? "–" : `${pct(s.median, 0)} <span class="muted">${(s.pos * 100).toFixed(0)}% ✓</span>`;
  return e.rows.map(r => `<div class="card"><h3>Entrando a ${(r.threshold * 100).toFixed(0)}% del máximo</h3>
    <p class="muted">Pasó en <b>${r.n}</b> caídas. Llegó a ese nivel ${dur(r.days_peak_to_entry)} después del máximo; desde ahí cayó ${pct(r.extra_drop, 0)} más (mediana) hasta el piso, ${dur(r.days_to_trough)} después.</p>
    <table><thead><tr><th>Retorno a</th><th>Comprando ahí</th><th>En el máximo</th><th>Cualquier día</th></tr></thead><tbody>
    ${hs.map(h => `<tr><td>${h} ${h === "1" ? "año" : "años"} <span class="muted">n=${r.entry[h].n}</span></td><td>${cell(r.entry[h])}</td><td>${cell(r.at_peak[h])}</td><td>${cell(e.all_days[h])}</td></tr>`).join("")}
    </tbody></table></div>`).join("") + `<p class="muted note">Mediana del retorno acumulado de precio; ✓ = % de casos en positivo. "En el máximo" = comprar en el pico de esas mismas caídas.</p>`;
}

function ddEpisodes(list) {
  let h = `<table class="sortable"><thead><tr><th>Máximo</th><th>Caída</th><th>Piso</th><th>Recuperó</th><th>Máx. → piso</th><th>Piso → recuperar</th><th>Total</th></tr></thead><tbody>`;
  for (const e of list)
    h += `<tr>${td(e.peak_date, fdate(e.peak_date))}${td(e.depth, pct(e.depth, 1))}${td(e.trough_date, fdate(e.trough_date))}${td(e.recovery_date, e.recovery_date ? fdate(e.recovery_date) : "en curso")}
      ${td(e.days_to_trough, dur(e.days_to_trough))}${td(e.days_to_recover, dur(e.days_to_recover))}${td(e.days_total, dur(e.days_total))}</tr>`;
  return h + "</tbody></table>";
}

fetch("data/drawdowns.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  show("updated", `Datos al ${d.last_date} · caídas de 10% o más`);
  show("dd-now", ddNow(d));
  show("dd-chart", spark(d.series.dates, d.series.values.map(v => v * 100)).replace(/ ?<p class="chart-note">.*?<\/p>/s, ""));
  show("dd-buckets", ddBuckets(d.buckets));
  show("dd-entry", ddEntry(d.entry));
  show("dd-episodes", ddEpisodes(d.episodes));
  makeSortable($("dd-episodes"));
}).catch(() => ["dd-now", "dd-chart", "dd-buckets", "dd-entry", "dd-episodes"].forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>')));
