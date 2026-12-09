// Página Fundamentos: tablas de data/fundamentals.json (P3_data_preparation/construct_fundamentals.py). Usa show(), loadJSON(), pct() de lib.js.
const FUND_IDS = ["windows", "years", "best-days", "rates"];
showAll(FUND_IDS, LOADING);

const p1 = v => (v * 100).toFixed(1) + "%";
const yrs = n => `${n} ${n === 1 ? "año" : "años"}`;

function windowsTable(w, since) {
  const rows = w.windows.map(r => `<tr><td>${yrs(r.years)}</td><td><b>${p1(r.loss)}</b></td><td>${pct(r.median, 1)}</td><td>${pct(r.worst, 1)}</td><td>${pct(r.best, 1)}</td></tr>`).join("");
  const a = w.windows[0], z = w.windows[w.windows.length - 1];
  return `<div class="table-wrap"><table><thead><tr><th>Plazo</th><th>Terminó en pérdida</th><th>Retorno por año (típico)</th><th>Peor caso</th><th>Mejor caso</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p>A 1 año, el ${p1(a.loss)} de las veces terminó en pérdida; a ${yrs(z.years)}, el ${p1(z.loss)}. El retorno típico por año baja poco (de ${p1(a.median)} a ${p1(z.median)}): lo que más cambia con el plazo es el riesgo de terminar en pérdida.</p>
    <p class="muted note">S&amp;P 500 de solo precio (sin dividendos) desde ${since.slice(0, 4)}, en dólares nominales y sin inflación. Las ventanas se solapan: son pocas historias independientes, sobre todo a 20 años.</p>`;
}

function yearsBlock(y) {
  return `<p>Desde ${y.from}, <b>${y.negative} de ${y.n} años</b> calendario (${p1(y.negative / y.n)}) terminaron en pérdida: casi 1 de cada 3, con solo precio. Un año malo es normal, no una excepción.</p>`;
}

function bestDaysTable(b) {
  const base = b.rows[0].annual;
  const rows = b.rows.map(r => `<tr><td>${r.missed ? `Se pierde los ${r.missed} mejores días` : "Siempre invertido"}</td><td><b>${pct(r.annual, 1)}</b></td><td>${r.missed ? pct(r.annual - base, 1).replace("%", " pts") : "–"}</td></tr>`).join("");
  return `<div class="table-wrap"><table><thead><tr><th>Últimos ${b.years} años</th><th>Retorno por año</th><th>Diferencia</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p>Perderse solo los 10 mejores días de ${b.days.toLocaleString("es-AR")} bajó el retorno de ${p1(base)} a ${p1(b.rows[1].annual)} por año; con 40 días, quedó en ${pct(b.rows[b.rows.length - 1].annual, 1)}.</p>
    <p class="muted note">S&amp;P 500 con dividendos reinvertidos, del ${b.from} al ${b.to}. Esos días se reemplazan por retorno cero. Los mejores días suelen caer cerca de los peores, en plena caída.</p>`;
}

function ratesBlock(r) {
  const f = v => v.toFixed(2);
  return `<h3>¿Y las tasas de interés?</h3>
    <p class="muted">Correlación entre el cambio mensual de la tasa a 10 años de EE.UU. y el retorno de cada activo (${r.months} meses, ${r.from} a ${r.to}):</p>
    <div class="table-wrap"><table><thead><tr><th>Activo</th><th>Correlación con el cambio de la tasa</th><th>Qué significa</th></tr></thead><tbody>
      <tr><td>Bonos largos (TLT)</td><td><b>${f(r.long_bonds)}</b></td><td>Cuando la tasa sube, el precio de los bonos largos baja: el bono viejo paga menos que los nuevos.</td></tr>
      <tr><td>S&amp;P 500</td><td><b>${f(r.stocks)}</b></td><td>Casi nula: las tasas no explican lo que hacen las acciones mes a mes.</td></tr></tbody></table></div>
    <p class="muted note">Los bonos de muy corto plazo (como las letras) casi no mueven su precio con las tasas: lo que cambia es cuánto rinden de ahí en adelante.</p>`;
}

loadJSON("fundamentals").then(f => {
  show("windows", windowsTable(f, f.since));
  show("years", yearsBlock(f.years));
  show("best-days", bestDaysTable(f.best_days));
  show("rates", ratesBlock(f.rates));
}).catch(() => showAll(FUND_IDS, LOAD_ERROR));
