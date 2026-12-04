// Página Caídas: todo sale de data/drawdowns.json (P3_data_preparation/construct_drawdowns.py). Usa spark(), pct(), td(), dur(), fdate() y makeSortable() de dashboard.js.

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
  const ex = e.rows.find(r => r.threshold === -0.2) || e.rows[0];
  const lvl = r => Math.abs(r.threshold * 100);
  const g3 = ex.entry["3"], any3 = e.all_days["3"];
  const story = `<div class="card"><h3>En una frase</h3><p>Cuando el S&amp;P 500 ya estaba <b>${lvl(ex)}% abajo</b> de su máximo, comprar rindió en la mediana <b>${pct(g3.median, 0)}</b> a 3 años
    (ganaste en ${(g3.pos * 100).toFixed(0)}% de los ${g3.n} casos). Comprar un día cualquiera rindió <b>${pct(any3.median, 0)}</b>.
    Pero ojo: después de llegar a −${lvl(ex)}% todavía cayó otro ${Math.abs(ex.extra_drop * 100).toFixed(0)}% hasta el piso, así que nunca vas a comprar justo en el fondo.</p></div>`;
  const gain = s => s.median == null ? "–" : pct(s.median, 0);
  let h = `<div class="table-wrap"><table><thead><tr><th>Comprás cuando ya cayó…</th><th>Veces que pasó</th><th>Todavía cayó más (mediana)</th><th>Ganancia a 1 año</th><th>a 3 años</th><th>a 5 años</th></tr></thead><tbody>`;
  for (const r of e.rows)
    h += `<tr><td>${lvl(r)}% desde el máximo</td><td>${r.n}</td><td>${pct(r.extra_drop, 0)}</td><td>${gain(r.entry["1"])}</td><td>${gain(r.entry["3"])}</td><td>${gain(r.entry["5"])}</td></tr>`;
  h += `<tr><td><b>Un día cualquiera</b> <span class="muted">(referencia)</span></td><td>–</td><td>–</td><td>${gain(e.all_days["1"])}</td><td>${gain(e.all_days["3"])}</td><td>${gain(e.all_days["5"])}</td></tr>`;
  return story + h + `</tbody></table></div><p class="muted note">Ganancia = mediana del retorno de precio, sin dividendos, desde el día en que la caída llegó a ese nivel. Cada fila cuenta cada caída una sola vez; con pocos casos, tomalo como orientativo.</p>`;
}

function ddEpisodes(list) {
  let h = `<table class="sortable"><thead><tr><th>Máximo</th><th>Caída</th><th>Piso</th><th>Recuperó</th><th>Máx. → piso</th><th>Piso → recuperar</th><th>Total</th></tr></thead><tbody>`;
  for (const e of list)
    h += `<tr>${td(e.peak_date, fdate(e.peak_date))}${td(e.depth, pct(e.depth, 1))}${td(e.trough_date, fdate(e.trough_date))}${td(e.recovery_date, e.recovery_date ? fdate(e.recovery_date) : "en curso")}
      ${td(e.days_to_trough, dur(e.days_to_trough))}${td(e.days_to_recover, dur(e.days_to_recover))}${td(e.days_total, dur(e.days_total))}</tr>`;
  return h + "</tbody></table>";
}

fetch("data/drawdowns.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  show("updated", `Datos al ${d.last_date} (${hace(d.last_date)}) · caídas de 10% o más`);
  show("dd-now", ddNow(d));
  show("dd-chart", spark(d.series.dates, d.series.values.map(v => v * 100)).replace(/ ?<p class="chart-note">.*?<\/p>/s, ""));
  show("dd-buckets", ddBuckets(d.buckets));
  show("dd-entry", ddEntry(d.entry));
  show("dd-episodes", ddEpisodes(d.episodes));
  makeSortable($("dd-episodes"));
}).catch(() => ["dd-now", "dd-chart", "dd-buckets", "dd-entry", "dd-episodes"].forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>')));

// ---- Experimento de los cinco inversores (data/investors.json, P3_data_preparation/construct_investors.py)
const money = v => "$" + Math.round(v).toLocaleString("es-AR");
const mult = v => v.toFixed(2).replace(".", ",") + "×";
const INV_IDS = ["inv-controls", "inv-summary", "inv-facts", "inv-window"];
INV_IDS.forEach(id => show(id, '<div class="skeleton" aria-busy="true"></div>'));

function invSummary(inv, hz) {
  const s = hz.summary, top = Math.max(...inv.investors.map(i => s.multiple[i.key].median));
  let h = `<table><thead><tr><th>Inversor</th><th>Mediana (por $1 aportado)</th><th></th><th>Peor ventana</th><th>Mejor ventana</th></tr></thead><tbody>`;
  for (const i of inv.investors) {
    const m = s.multiple[i.key];
    h += `<tr><td title="${i.desc}">${i.name}<br><span class="muted">${i.desc}</span></td><td><b>${mult(m.median)}</b></td>
      <td style="min-width:140px"><div class="bar"><i style="width:${(m.median / top * 100).toFixed(0)}%"></i></div></td><td>${mult(m.min)}</td><td>${mult(m.max)}</td></tr>`;
  }
  return h + `</tbody></table><p class="muted note">${s.n} ventanas de ${hz.windows[0].end - hz.windows[0].start + 1} años. Múltiplo = patrimonio final / total aportado: 1× es quedar igual.</p>`;
}

function invFacts(s) {
  const f = (t, big, sub) => `<div class="card"><h3>${t}</h3><span class="big">${big}</span><p class="muted">${sub}</p></div>`;
  return f("Acertar el mejor día cada año", "+" + (s.perfect_vs_lump * 100).toFixed(0) + "%", "más patrimonio que el lump sum, en la mediana. Un esfuerzo enorme para algo que casi nadie logra.")
    + f("Errar siempre, el peor día", (s.worst_vs_lump * 100).toFixed(0) + "%", `menos que el lump sum. Pero le ganó al ahorrador en el ${(s.worst_beats_cash * 100).toFixed(0)}% de las ventanas.`)
    + f("Todo de una vs. por mes", (s.lump_beats_dca * 100).toFixed(0) + "%", "de las ventanas en que invertir todo el primer día le ganó a repartirlo por mes.")
    + f("Invertir vs. no hacer nada", (s.lump_beats_cash * 100).toFixed(0) + "%", "de las ventanas en que el lump sum terminó arriba del efectivo.");
}

function invWindow(inv, hz, start) {
  const w = hz.windows.find(x => x.start === start) || hz.windows[hz.windows.length - 1];
  const top = Math.max(...inv.investors.map(i => w.final[i.key]));
  return `<label class="muted" for="inv-start">Ventana que empieza en </label><select id="inv-start">${hz.windows.map(x => `<option value="${x.start}"${x.start === w.start ? " selected" : ""}>${x.start} → ${x.end}</option>`).join("")}</select>
    <div class="corr-list">${inv.investors.map(i => `<div class="corr-row"><span>${i.name}</span><span class="bar"><i style="width:${(w.final[i.key] / top * 100).toFixed(0)}%"></i></span><b class="num">${money(w.final[i.key])}</b><span class="muted">${mult(w.final[i.key] / (inv.contrib * (w.end - w.start + 1)))}</span></div>`).join("")}</div>`;
}

fetch("data/investors.json", {cache: "no-cache"}).then(r => r.json()).then(inv => {
  const st = {src: Object.keys(inv.sources)[0], h: "20", start: null};
  $("inv-contrib").textContent = money(inv.contrib);
  const draw = () => {
    const src = inv.sources[st.src], hz = src.horizons[st.h];
    show("inv-controls", `<label>Datos <select id="inv-src">${Object.entries(inv.sources).map(([k, v]) => `<option value="${k}"${k === st.src ? " selected" : ""}>${v.label}</option>`).join("")}</select></label>
      <label>Ventana <select id="inv-h">${Object.keys(src.horizons).map(h => `<option value="${h}"${h === st.h ? " selected" : ""}>${h} años</option>`).join("")}</select></label>`);
    show("inv-summary", invSummary(inv, hz));
    show("inv-facts", invFacts(hz.summary));
    show("inv-window", invWindow(inv, hz, st.start));
    $("inv-src").addEventListener("change", e => { st.src = e.target.value; st.start = null; draw(); });
    $("inv-h").addEventListener("change", e => { st.h = e.target.value; st.start = null; draw(); });
    $("inv-start").addEventListener("change", e => { st.start = +e.target.value; draw(); });
  };
  draw();
}).catch(() => INV_IDS.forEach(id => show(id, '<p class="error">No pude cargar los datos. Probá recargar.</p>')));
