// Página Reglas: lista las reglas de common/alerts.yaml (data/rules.json) con su estado de hoy, por qué existen y qué riesgo tienen.
const KIND = {ratio_zscore: "desvíos del ratio", cape_pctile: "percentil del CAPE mundial", ratio_pctile: "percentil del ratio", ratio: "ratio", price: "precio"};
const PERIOD = {drawdown: "caída desde el máximo", vs_ma200: "distancia a la media de 200 días"};
function nowLine(c) {
  const isPct = c.kind === "return", f = v => isPct ? pc(v, 1) : Number(v).toFixed(c.kind === "ratio_zscore" ? 2 : 0);
  const what = isPct ? `${c.key}: ${PERIOD[c.period] || c.period}` : `${c.key}: ${KIND[c.kind] || c.kind}`;
  const ok = c.current != null && (c.op === ">=" ? c.current >= c.value : c.current <= c.value);
  return `<li>${what} — hoy <b>${c.current == null ? "sin dato" : f(c.current)}</b>, umbral ${c.op} ${f(c.value)} <span class="${ok ? "up" : "muted"}">${ok ? "✓ se cumple" : "no se cumple"}</span></li>`;
}
function rule(r) {
  const [cls, txt] = r.active ? ["accent", "Se cumple hoy"] : ["muted", "No se cumple hoy"];
  return `<div class="card"><h3>${r.title}</h3><p class="verdict ${cls}">${txt}${r.cross ? " · avisa solo el día que se cruza" : ""}</p>
    <p><b>Cuándo avisa.</b> ${r.when}</p><ul class="muted">${r.now.map(nowLine).join("")}</ul>
    <p><b>Por qué tiene sentido.</b> ${r.why}</p><p><b>Riesgos y por qué podría no servir.</b> ${r.risk}</p>
    <details class="example"><summary>Mensaje que llega</summary><p class="muted">${r.message}</p></details></div>`;
}
show("rules", '<div class="skeleton" aria-busy="true"></div>');
fetch("data/rules.json", {cache: "no-cache"}).then(r => r.json()).then(list => show("rules", list.map(rule).join("")))
  .catch(() => show("rules", '<p class="error">No pude cargar las reglas. Probá recargar.</p>'));
