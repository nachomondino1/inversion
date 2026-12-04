// Utilidades compartidas por todas las páginas (formatos, gráfico de línea, tablas ordenables). Se carga antes que el resto.
const pct = (v, d = 0) => v == null ? "–" : `<span class="${v >= 0 ? "up" : "down"}">${(v * 100).toFixed(d)}%</span>`;
// "hace cuántos días" respecto de hoy, por día calendario (no por horas): hoy / ayer / hace N días.
const hace = ds => {
  const d = new Date(ds.slice(0, 10) + "T00:00"), t = new Date(), hoy = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const n = Math.round((hoy - d) / 864e5);
  return n <= 0 ? "hoy" : n === 1 ? "ayer" : `hace ${n} días`;
};
const $ = id => document.getElementById(id);
const show = (id, html) => { const el = $(id); if (el) el.innerHTML = html || `<p class="empty">Sin datos.</p>`; };

// Gráfico de línea con referencias: eje Y (máx / mediana / mín), eje X (fechas), puntos en máx, mín y último,
// y una línea de texto con las fechas de los extremos. Las etiquetas son HTML encima del SVG (el SVG se estira
// con preserveAspectRatio="none" y deformaría el texto y los círculos).
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fmtNum = v => Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
const fmtDate = (d, long) => long ? `${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : d.slice(0, 4);

function spark(dates, values, band) {  // band = {mean, std}: media y ±1/±2 desvíos; o {levels:[p10,p25,p50,p75,p90]}: bandas por percentiles
  const n = values.length, W = 400, H = 100, PAD = 5;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const sorted = [...values].sort((a, b) => a - b);
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const iMin = values.indexOf(min), iMax = values.indexOf(max), last = values[n - 1];
  const x = i => (i / (n - 1)) * W, y = v => H - ((v - min) / span) * (H - 2 * PAD) - PAD;
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lv = band && band.levels, center = lv ? lv[2] : band ? band.mean : median;  // con bandas, la línea central es la media (el z-score se mide contra ella)
  const yMed = Math.min(Math.max(y(center), y(max) + 14), y(min) - 14);
  const sigmaLines = lv ? [[0, 2], [1, 1], [3, 1], [4, 2]].filter(([i]) => lv[i] > min && lv[i] < max).map(([i, k]) =>
    `<line class="sigma s${k}" x1="0" x2="${W}" y1="${y(lv[i])}" y2="${y(lv[i])}"/>`).join("") : band ? [-2, -1, 1, 2].filter(k => band.mean + k * band.std > min && band.mean + k * band.std < max).map(k =>
    `<line class="sigma s${Math.abs(k)}" x1="0" x2="${W}" y1="${y(band.mean + k * band.std)}" y2="${y(band.mean + k * band.std)}"/>`).join("") : ""; // la etiqueta de la mediana se corre si pisaría a máx/mín
  const yTick = (v, top, cls = "") => `<span class="${cls}" style="top:${top}%">${fmtNum(v)}</span>`;
  const dot = (i, v, cls) => `<i class="dot ${cls}" style="left:${(x(i) / W * 100).toFixed(2)}%;top:${y(v).toFixed(2)}%"></i>`;
  const long = new Date(dates[n - 1]) - new Date(dates[0]) < 3 * 365 * 864e5;
  const xTicks = [0, 1, 2, 3].map(k => dates[Math.round(k * (n - 1) / 3)]).map((d, k) => `<span>${fmtDate(d, long || k === 3)}</span>`).join("");
  return `<div class="chart"><div class="chart-y">${yTick(max, y(max))}${yTick(center, yMed, "med")}${yTick(min, y(min))}</div>
    <div class="chart-plot"><svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"
      aria-label="Evolución de ${dates[0]} a ${dates[n - 1]}: mínimo ${fmtNum(min)}, máximo ${fmtNum(max)}, mediana ${fmtNum(median)}, último ${fmtNum(last)}">
      <line class="edge" x1="0" x2="${W}" y1="${y(max)}" y2="${y(max)}"/><line class="edge" x1="0" x2="${W}" y1="${y(min)}" y2="${y(min)}"/>
      <line class="mean" x1="0" x2="${W}" y1="${y(center)}" y2="${y(center)}"/>${sigmaLines}<polyline class="line" points="${pts}"/></svg>
      ${dot(iMax, max, "ext")}${dot(iMin, min, "ext")}${dot(n - 1, last, "last")}</div>
    <div class="chart-x">${xTicks}</div></div>
    <p class="chart-note">Máx ${fmtNum(max)} (${fmtDate(dates[iMax], true)}) · Mín ${fmtNum(min)} (${fmtDate(dates[iMin], true)}) · ${band && !lv ? "Media" : "Mediana"} ${fmtNum(center)} · Último ${fmtNum(last)}${lv ? `<br>Líneas finas: percentiles 10, 25, 75 y 90 de su historia` : band ? `<br>Líneas finas: ±1 y ±2 desvíos estándar (las que usa el veredicto)` : ""}</p>`;
}


// Formatos compartidos (páginas Caídas y Asset allocation)
const dur = days => days == null ? "–" : days < 60 ? `${days} días` : days < 730 ? `${Math.round(days / 30.44)} meses` : `${(days / 365.25).toFixed(1).replace(".", ",")} años`;
const fdate = d => d ? fmtDate(d, true) : "–";
const pc = (v, d = 0) => v == null ? "–" : `${(v * 100).toFixed(d)}%`;

const td = (v, html) => `<td data-v="${v ?? ""}">${html}</td>`;  // data-v = valor crudo para ordenar

// Tablas ordenables: clic en el encabezado = 1° orden natural (texto A-Z, números mayor a menor), 2° al revés,
// 3° vuelve al orden original. Los vacíos van siempre al final. Para sumar otra tabla:
// clase "sortable", <thead>/<tbody> y data-v en cada <td> (ver td()).
function makeSortable(root) {
  root.querySelectorAll("table.sortable").forEach(table => {
    if (table.dataset.wired) return;  // idempotente: varias páginas/scripts pueden llamarla
    table.dataset.wired = "1";
    const body = table.tBodies[0], original = [...body.rows], ths = [...table.tHead.rows[0].cells];
    let col = -1, dir = 0;
    const cellV = (row, i) => row.cells[i]?.dataset.v ?? "";
    const render = () => {
      ths.forEach((th, i) => th.setAttribute("aria-sort", i === col && dir ? (dir > 0 ? "ascending" : "descending") : "none"));
      if (!dir) { original.forEach(r => body.append(r)); return; }
      const rows = [...original];  // copia: sort() ordena en el lugar y se perdería el orden original
      const numeric = rows.every(r => cellV(r, col) === "" || !isNaN(cellV(r, col)));
      rows.sort((a, b) => {
        const x = cellV(a, col), y = cellV(b, col);
        if (x === "" || y === "") return (x === "") - (y === "");
        return dir * (numeric ? x - y : x.localeCompare(y, "es"));
      }).forEach(r => body.append(r));
    };
    ths.forEach((th, i) => {
      th.innerHTML = `<button type="button">${th.textContent}</button>`;
      th.querySelector("button").addEventListener("click", () => {
        const numeric = original.some(r => cellV(r, i) !== "" && !isNaN(cellV(r, i)));
        const first = numeric && i > 0 ? -1 : 1;  // números: mayor a menor primero
        if (col !== i) { col = i; dir = first; } else if (dir === first) dir = -first; else { dir = 0; col = -1; }
        render();
      });
    });
  });
}

