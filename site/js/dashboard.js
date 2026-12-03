const pct = v => v == null ? "–" : `<span class="${v >= 0 ? "up" : "down"}">${(v * 100).toFixed(1)}%</span>`;
const $ = id => document.getElementById(id);

function spark(dates, values, extra = {}) {
  const n = values.length, min = Math.min(...values), max = Math.max(...values), W = 400, H = 100;
  const x = i => (i / (n - 1)) * W, y = v => H - ((v - min) / (max - min || 1)) * (H - 4) - 2;
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const mean = extra.mean != null ? `<line x1="0" x2="${W}" y1="${y(extra.mean)}" y2="${y(extra.mean)}" stroke="#8b98a5" stroke-dasharray="4"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><title>${dates[0]} → ${dates[n - 1]}</title>${mean}<polyline fill="none" stroke="#58a6ff" stroke-width="1.5" points="${pts}"/></svg>`;
}

function assets(list) {
  const groups = [...new Set(list.map(a => a.group))];
  let h = "<table><tr><th>Activo</th><th>Último</th><th>1d</th><th>1m</th><th>YTD</th><th>1a</th><th>5a</th><th>Vs. máx</th></tr>";
  for (const g of groups) {
    h += `<tr><td colspan="8" class="muted">${g}</td></tr>`;
    for (const a of list.filter(a => a.group === g))
      h += `<tr><td>${a.name} <span class="muted">${a.key}</span></td><td>${a.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</td><td>${pct(a.d1)}</td><td>${pct(a.m1)}</td><td>${pct(a.ytd)}</td><td>${pct(a.y1)}</td><td>${pct(a.y5)}</td><td>${pct(a.drawdown)}</td></tr>`;
  }
  return h + "</table>";
}

function ratios(list) {
  return list.map(r => `<div class="card"><h3>${r.name}</h3>
    <div><span class="big">${r.last.toLocaleString("en-US", {maximumFractionDigits: 2})}</span>
    <span class="muted"> percentil ${r.pctile} · z ${r.zscore} · desde ${r.since.slice(0, 4)}</span></div>
    <div class="bar"><i style="width:${r.pctile}%"></i></div>
    ${spark(r.series.dates, r.series.values, {mean: r.mean})}</div>`).join("");
}

function cape(c) {
  let h = `<p class="muted">Dato al ${c.date}. USA / mundo: ${c.usa_vs_world.last} (percentil ${c.usa_vs_world.pctile}).</p><div class="grid">
    <div class="card"><h3>CAPE USA (azul) en el tiempo</h3>${spark(c.usa.dates, c.usa.values)}</div></div>
    <div class="table-wrap"><table><tr><th>País</th><th>CAPE</th><th>Mediana</th><th>Percentil</th><th>Desde</th></tr>`;
  for (const p of c.countries)
    h += `<tr><td>${p.country}</td><td>${p.last}</td><td>${p.median}</td><td>${p.pctile}</td><td>${p.since}</td></tr>`;
  return h + "</table></div>";
}

function corr(c) {
  const col = v => v == null ? "#222" : v >= 0 ? `rgba(63,185,80,${Math.abs(v)})` : `rgba(248,81,73,${Math.abs(v)})`;
  let h = "<table><tr><th></th>" + c.keys.map(k => `<th>${k}</th>`).join("") + "</tr>";
  c.matrix.forEach((row, i) => {
    h += `<tr><td>${c.keys[i]}</td>` + row.map(v => `<td class="cell" style="background:${col(v)}">${v == null ? "" : v.toFixed(2)}</td>`).join("") + "</tr>";
  });
  return h + "</table>";
}

fetch("data/indicators.json").then(r => r.json()).then(d => {
  $("updated").textContent = "Actualizado: " + d.generated;
  $("assets").innerHTML = assets(d.assets);
  $("ratios").innerHTML = ratios(d.ratios);
  if (d.cape) $("cape").innerHTML = cape(d.cape);
  $("corr").innerHTML = corr(d.correlations);
});
