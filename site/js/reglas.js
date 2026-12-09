// Página Reglas: lista las reglas de common/alerts.yaml (data/rules.json) con su estado de hoy, por qué existen y qué riesgo tienen.
const KIND = {ratio_zscore: "desvíos del ratio", cape_pctile: "percentil del CAPE mundial", ratio_pctile: "percentil del ratio", ratio: "ratio", price: "precio"};
const PERIOD = {drawdown: "caída desde el máximo", vs_ma200: "distancia a la media de 200 días"};
// Barra visual de una condición: la zona sombreada es donde la regla se cumple; el punto, dónde está hoy.
const SCALE = {ratio_zscore: [-3, 3], cape_pctile: [0, 100], drawdown: [-0.5, 0], vs_ma200: [-0.1, 0.1]};
function gauge(c) {
  const isPct = c.kind === "return", [lo, hi] = SCALE[isPct ? c.period : c.kind] || [0, 1];
  const fmt = v => isPct ? `${v > 0 ? "+" : ""}${Math.round(v * 100)}%` : c.kind === "ratio_zscore" ? `${v > 0 ? "+" : ""}${v}σ` : String(v);
  const at = v => Math.min(Math.max((v - lo) / (hi - lo), 0), 1) * 100, t = at(c.value);
  const [zl, zw] = c.op === ">=" ? [t, 100 - t] : [0, t];
  const ok = c.current != null && (c.op === ">=" ? c.current >= c.value : c.current <= c.value);
  const name = isPct ? PERIOD[c.period] || c.period : KIND[c.kind] || c.kind;
  return `<div class="gauge"><div class="gauge-name">${c.key}: ${name} · hoy <b>${c.current == null ? "sin dato" : isPct ? pc(c.current, 1) : Number(c.current).toFixed(c.kind === "ratio_zscore" ? 2 : 0)}</b></div><div class="gauge-bar">
    <i class="gauge-zone" style="left:${zl}%;width:${zw}%"></i><i class="gauge-th" style="left:${t}%"></i>
    ${c.current == null ? "" : `<i class="gauge-dot${ok ? " on" : ""}" style="left:${at(c.current)}%" title="Hoy: ${isPct ? pc(c.current, 1) : c.current}"></i>`}</div>
    <div class="gauge-scale"><span>${fmt(lo)}</span><span class="gauge-tlabel" style="left:${t}%">umbral ${fmt(c.value)}</span><span>${fmt(hi)}</span></div></div>`;
}
function rule(r) {
  const [cls, txt] = r.active ? ["accent", "Se cumple hoy"] : ["muted", "No se cumple hoy"];
  return `<div class="card rule"><h3 class="rule-title"><span class="rule-emoji">${r.emoji}</span> ${r.title}</h3><p class="verdict ${cls}">${txt}${r.cross ? " · avisa solo el día que se cruza" : ""}</p>
    <p class="rule-do"><b>Qué hacer:</b> ${r.message}</p>
    <p class="muted"><b>Cuándo avisa:</b> ${r.when}</p>${r.now.map(gauge).join('<p class="gauge-and muted">y a la vez</p>')}
    <p class="muted gauge-key">Sombreado: donde la regla se cumple · punto: dónde está hoy.</p>
    <details class="example"><summary>Por qué tiene sentido</summary><p class="muted">${r.why}</p></details>
    <details class="example"><summary>Riesgos</summary><p class="muted">${r.risk}</p></details></div>`;
}
show("rules", '<div class="skeleton" aria-busy="true"></div>');
fetch("data/rules.json", {cache: "no-cache"}).then(r => r.json()).then(list => show("rules", list.map(rule).join("")))
  .catch(() => show("rules", '<p class="error">No pude cargar las reglas. Probá recargar.</p>'));
