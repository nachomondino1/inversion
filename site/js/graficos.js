// Página Gráficos: seis vistas del mismo par (S&P 500 / Oro, últimos 10 años) con los datos semanales de indicators.json.
const f1 = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1).replace(".", ",") + "%";
const f0 = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%";
const card = (title, note, svg, read) => `<div class="card"><h3>${title}</h3><p class="muted">${note}</p>${svg}<p class="verdict">${read}</p></div>`;

fetch("data/indicators.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  const A = d.assets.find(a => a.key === "SP500").series, Bs = d.assets.find(a => a.key === "GOLD").series;
  const dates = A.dates, a = A.values, b = Bs.values, n = a.length;
  const year = ds => ds.slice(0, 4), yrs = dates.map(year);
  const ratio = a.map((v, i) => v / b[i]), last = ratio[n - 1];
  const mean = ratio.reduce((s, v) => s + v, 0) / n, std = Math.sqrt(ratio.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  const peakI = ratio.indexOf(Math.max(...ratio)), mon = ds => fmtDate(ds, true);
  const dd = ratio.map((v, i) => (v / Math.max(...ratio.slice(0, i + 1)) - 1) * 100);
  const base = (s, i) => s[i] / s[0] * 100;
  const roll = k => ratio.map((v, i) => i < k ? null : (v / ratio[i - k] - 1) * 100);
  const r1 = roll(52), ma = ratio.map((v, i) => i < 156 ? null : (v / (ratio.slice(i - 155, i + 1).reduce((s, x) => s + x, 0) / 156) - 1) * 100);
  const ends = {}; yrs.forEach((y, i) => ends[y] = i);  // último dato de cada año; el primer año es parcial y se omite
  const ys = Object.keys(ends).sort(), bars = ys.slice(1).map((y, k) => (ratio[ends[y]] / ratio[ends[ys[k]]] - 1) * 100);
  const bl = ys.slice(1).map(y => y + (ends[y] === n - 1 ? "*" : ""));
  const key = `<span class="gkey"><i style="background:var(--accent)"></i>S&amp;P 500<i style="background:#b7791f"></i>Oro</span>`;
  $("ejemplos").innerHTML = [
    card("1. Ratio con bandas", "El ratio S&amp;P 500 / Oro, con su media (línea punteada) y ±1 y ±2 desvíos.",
      lineChart(yrs, [{v: ratio, cls: "a"}], {refs: [-2, -1, 1, 2].map(k => ({y: mean + k * std, cls: "ref"})).concat([{y: mean, cls: "mid"}]), label: "Ratio con bandas"}),
      `Hoy ${last.toFixed(2).replace(".", ",")}, z ${Math.abs((last - mean) / std) < .05 ? "0" : ((last - mean) / std).toFixed(1).replace(".", ",")}: justo en su media de estos 10 años. Con otra ventana la media es otra y la conclusión cambia: por eso solo sirve si el ratio vuelve a ella.`),
    card("2. Caída relativa", "Cuánto falta para volver al máximo del ratio (en esta ventana de 10 años).",
      lineChart(yrs, [{v: dd, cls: "a"}], {zero: true, area: true, fmt: f0, label: "Caída relativa"}),
      `Hoy ${f1(dd[n - 1])}, máximo en ${mon(dates[peakI])}. La caída llegó a ${f0(Math.min(...dd))} aunque el S&amp;P 500 subió ${f0(a[n - 1] / a[0] * 100 - 100)}.`),
    card("3. Base 100", `Las dos líneas desde ${mon(dates[0])}, ambas en 100 al arrancar. ${key}`,
      lineChart(yrs, [{v: a.map((_, i) => base(b, i)), cls: "b"}, {v: a.map((_, i) => base(a, i)), cls: "a"}], {fmt: v => v.toFixed(0), label: "Base 100"}),
      `S&amp;P 500: ${(a[n - 1] / a[0] * 100).toFixed(0)}. Oro: ${(b[n - 1] / b[0] * 100).toFixed(0)}. Los dos subieron; se ve quién ganó y que ninguno «perdió».`),
    card("4. Retorno relativo móvil (1 año)", "Cuánto le ganó (o perdió) el S&amp;P 500 al oro en cada período de 12 meses.",
      lineChart(yrs, [{v: r1, cls: "a"}], {zero: true, fmt: f0, label: "Retorno relativo a 1 año"}),
      `Hoy ${f1(r1[n - 1])}: en el último año el S&amp;P 500 le ${r1[n - 1] >= 0 ? "ganó" : "perdió"} al oro. Arriba de 0 gana el S&amp;P 500; abajo, el oro.`),
    card("5. Retorno relativo por año", "Una barra por año calendario: cuánto le ganó (verde) o perdió (rojo) el S&amp;P 500 al oro. * = año en curso.",
      lineChart(bl, [{v: bars}], {bars: true, zero: true, fmt: f0, label: "Retorno relativo por año"}),
      `Mirás los ciclos de un vistazo: ${bars.filter(v => v > 0).length} años de ${bars.length} ganó el S&amp;P 500.`),
    card("6. Distancia a su media móvil (3 años)", "Cuánto está el ratio por encima o por debajo de su promedio de los últimos 3 años.",
      lineChart(yrs, [{v: ma, cls: "a"}], {zero: true, fmt: f0, label: "Distancia a la media móvil de 3 años"}),
      `Hoy ${f1(ma[n - 1])} respecto de su media de 3 años. Sube y baja alrededor de 0: una media que se mueve con el ratio.`)].join("");
}).catch(() => show("ejemplos", '<p class="error">No pude cargar los datos. Probá recargar.</p>'));
