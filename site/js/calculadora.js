// "¿Cuánta caída aguanto?": cruza el % en renta variable con las peores caídas del S&P 500 (data/drawdowns.json). Usa dur(), fdate(), pct() de dashboard.js.
// Supuestos: el resto está en efectivo que ni sube ni baja y no se rebalancea; recuperar el máximo del portafolio = recuperar el del S&P.
const CALC_KEY = "caidas-calc";
const calcLoad = () => { try { return {eq: 60, tol: 30, ...JSON.parse(localStorage.getItem(CALC_KEY) || "{}")}; } catch { return {eq: 60, tol: 30}; } };

function calcRender(d, st) {
  const w = st.eq / 100, tol = st.tol / 100;
  const worst = d.episodes.slice(0, 6);  // vienen ordenadas de la más profunda
  const since1950 = d.episodes.filter(e => e.peak_date >= "1950")[0];
  const maxEq = depth => Math.min(100, Math.floor(tol / -depth * 100));
  let h = `<div class="calc-controls card">
    <label>% en renta variable: <b id="eq-out">${st.eq}%</b><input id="eq" type="range" min="0" max="100" step="5" value="${st.eq}"></label>
    <label>Pérdida máxima que tolero: <b id="tol-out">${st.tol}%</b><input id="tol" type="range" min="5" max="80" step="5" value="${st.tol}"></label>
    <p class="verdict accent">Para no pasarte de ${st.tol}% ni en la peor caída desde 1950 (${pct(since1950.depth, 0)}, ${fdate(since1950.peak_date)}), el tope es <b>${maxEq(since1950.depth)}%</b> en renta variable.
      Contando la Gran Depresión (${pct(d.episodes[0].depth, 0)}), <b>${maxEq(d.episodes[0].depth)}%</b>.</p></div>
    <div class="table-wrap"><table><thead><tr><th>Caída</th><th>S&P 500</th><th>Tu portafolio</th><th>Hasta el piso</th><th>Hasta recuperar</th></tr></thead><tbody>`;
  for (const e of worst) {
    const loss = e.depth * w, over = -loss > tol;
    h += `<tr><td>${fdate(e.peak_date)} → ${fdate(e.trough_date)}</td><td>${pct(e.depth, 0)}</td>
      <td><b class="${over ? "down" : ""}">${pct(loss, 0)}</b>${over ? ` <span class="tag bad">te pasás</span>` : ` <span class="tag good">lo aguantás</span>`}</td>
      <td>${dur(e.days_to_trough)}</td><td>${e.days_to_recover == null ? "en curso" : dur(e.days_to_recover)}</td></tr>`;
  }
  return h + `</tbody></table></div><p class="muted note">Pérdida = % en acciones × caída del S&amp;P (de precio, sin dividendos). Con efectivo que rinde algo, te recuperás un poco antes. "Aguantás" depende de si de verdad no vendés durante años: la 1929 tardó ${dur(d.episodes[0].days_to_recover)} en recuperarse.</p>`;
}

fetch("data/drawdowns.json", {cache: "no-cache"}).then(r => r.json()).then(d => {
  const st = calcLoad();
  const draw = () => {
    show("dd-calc", calcRender(d, st));
    for (const k of ["eq", "tol"]) $(k).addEventListener("input", e => { st[k] = +e.target.value; localStorage.setItem(CALC_KEY, JSON.stringify(st)); draw(); $(k).focus(); });
  };
  draw();
}).catch(() => show("dd-calc", '<p class="error">No pude cargar los datos. Probá recargar.</p>'));
