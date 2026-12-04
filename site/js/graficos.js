// Página Gráficos: dibuja cada gráfico dentro de su tarjeta. Una variable: S&P 500. Dos variables: S&P 500 / Oro. Datos semanales de 10 años (indicators.json).
const f1 = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1).replace(".", ",") + "%";
const f0 = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%";
const put = (n, svg, read) => show("g-" + n, `${svg}<p class="verdict">${read}</p>`);
const avg = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;

fetch("data/indicators.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  const A = d.assets.find(a => a.key === "SP500").series, G = d.assets.find(a => a.key === "GOLD").series;
  const dates = A.dates, a = A.values, b = G.values, n = a.length;
  const yrs = dates.map(x => x.slice(0, 4)), mon = ds => fmtDate(ds, true);

  // ---- una variable: S&P 500 ----
  const dd = a.map((v, i) => (v / Math.max(...a.slice(0, i + 1)) - 1) * 100);
  const worst = Math.min(...dd), worstI = dd.indexOf(worst);
  put(1, lineChart(yrs, [{v: dd, cls: "a"}], {zero: true, area: true, fmt: f0, label: "Drawdown del S&P 500"}),
    `Hoy ${f1(dd[n - 1])} de su máximo. La peor caída fue ${f1(worst)} (${mon(dates[worstI])}).`);
  const ma = a.map((v, i) => i < 39 ? null : (v / avg(a.slice(i - 39, i + 1)) - 1) * 100);
  put(2, lineChart(yrs, [{v: ma, cls: "a"}], {zero: true, fmt: f0, label: "Distancia a la media de 40 semanas"}),
    `Hoy ${f1(ma[n - 1])} respecto de su media de 40 semanas: ${ma[n - 1] >= 0 ? "arriba" : "abajo"} de la media.`);

  // ---- dos variables: S&P 500 / Oro ----
  const ratio = a.map((v, i) => v / b[i]), last = ratio[n - 1];
  const mean = avg(ratio), std = Math.sqrt(avg(ratio.map(v => (v - mean) ** 2)));
  const base = (s, i) => s[i] / s[0] * 100;
  const key = `<p class="gkey"><i style="background:var(--accent)"></i>S&amp;P 500<i style="background:#b7791f"></i>Oro · base 100 en ${mon(dates[0])}</p>`;
  put(3, lineChart(yrs, [{v: a.map((_, i) => base(b, i)), cls: "b"}, {v: a.map((_, i) => base(a, i)), cls: "a"}], {fmt: v => v.toFixed(0), label: "Base 100"}) + key,
    `S&amp;P 500: ${base(a, n - 1).toFixed(0)}. Oro: ${base(b, n - 1).toFixed(0)}. Los dos subieron; se ve quién ganó y que ninguno «perdió».`);
  const r1 = ratio.map((v, i) => i < 52 ? null : (v / ratio[i - 52] - 1) * 100);
  put(4, lineChart(yrs, [{v: r1, cls: "a"}], {zero: true, fmt: f0, label: "Retorno relativo a 1 año"}),
    `Hoy ${f1(r1[n - 1])}: en el último año el S&amp;P 500 le ${r1[n - 1] >= 0 ? "ganó" : "perdió"} al oro. Arriba de 0 gana el S&amp;P 500; abajo, el oro.`);
  const ends = {}; yrs.forEach((y, i) => ends[y] = i);  // último dato de cada año; el primer año es parcial y se omite
  const ys = Object.keys(ends).sort(), bars = ys.slice(1).map((y, k) => (ratio[ends[y]] / ratio[ends[ys[k]]] - 1) * 100);
  const bl = ys.slice(1).map(y => y + (ends[y] === n - 1 ? "*" : ""));
  put(5, lineChart(bl, [{v: bars}], {bars: true, zero: true, fmt: f0, label: "Retorno relativo por año"}),
    `${bars.filter(v => v > 0).length} años de ${bars.length} le ganó el S&amp;P 500 al oro.`);
  const z = (last - mean) / std;
  put(6, lineChart(yrs, [{v: ratio, cls: "a"}], {refs: [-2, -1, 1, 2].map(k => ({y: mean + k * std, cls: "ref"})).concat([{y: mean, cls: "mid"}]), label: "Ratio con bandas"}),
    `Hoy ${last.toFixed(2).replace(".", ",")}, z ${Math.abs(z) < .05 ? "0" : z.toFixed(1).replace(".", ",")}: ${Math.abs(z) < 1 ? "dentro de su rango de estos 10 años" : "fuera de su rango habitual de estos 10 años"}. Con otra ventana la media es otra.`);
}).catch(() => ["1", "2", "3", "4", "5", "6"].forEach(n => show("g-" + n, '<p class="error">No pude cargar los datos. Probá recargar.</p>')));
