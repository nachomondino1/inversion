// Página Caídas: todo sale de data/drawdowns.json (P3_data_preparation/construct_drawdowns.py). Usa spark(), pct(), td(), dur(), fdate() y makeSortable() de lib.js.

function ddBuckets(b) {
  let h = "<table><thead><tr><th>Caída</th><th>Cuántas</th><th>Una cada</th><th>Máx. → piso</th><th>Piso → recuperar</th><th>Total</th></tr></thead><tbody>";
  for (const r of b)
    h += `<tr><td>${r.label}${r.open ? ` <span class="muted">(${r.open} en curso)</span>` : ""}</td><td>${r.n}</td><td>${r.every_years == null ? "–" : r.every_years.toString().replace(".", ",") + " años"}</td>
      <td>${dur(r.days_to_trough)}</td><td>${dur(r.days_to_recover)}</td><td>${dur(r.days_total)}</td></tr>`;
  return h + "</tbody></table>";
}

function ddEpisodes(list) {
  let h = `<table class="sortable"><thead><tr><th>Máximo</th><th>Caída</th><th>Piso</th><th>Recuperó</th><th>Máx. → piso</th><th>Piso → recuperar</th><th>Total</th></tr></thead><tbody>`;
  for (const e of list)
    h += `<tr>${td(e.peak_date, fdate(e.peak_date))}${td(e.depth, pct(e.depth, 1))}${td(e.trough_date, fdate(e.trough_date))}${td(e.recovery_date, e.recovery_date ? fdate(e.recovery_date) : "en curso")}
      ${td(e.days_to_trough, dur(e.days_to_trough))}${td(e.days_to_recover, dur(e.days_to_recover))}${td(e.days_total, dur(e.days_total))}</tr>`;
  return h + "</tbody></table>";
}

loadJSON("drawdowns").then(d => {
  show("dd-updated", `Datos al ${d.last_date} (${hace(d.last_date)}) · caídas de 10% o más`);
  show("dd-chart", spark(d.series.dates, d.series.values.map(v => v * 100), null, false));
  show("dd-buckets", ddBuckets(d.buckets));
  show("dd-episodes", ddEpisodes(d.episodes));
  makeSortable($("dd-episodes"));
}).catch(() => showAll(["dd-chart", "dd-buckets", "dd-episodes"], LOAD_ERROR));
