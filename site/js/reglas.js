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
// Una idea = una tarjeta; sus reglas (niveles) comparten el porqué y el riesgo, y cada nivel trae su umbral y su medidor.
function level(r, n) {
  const [cls, txt] = r.active ? ["accent", "Se cumple hoy"] : ["muted", "No se cumple hoy"];
  return `<div class="level"><h4>${n > 1 || r.level > 1 ? `Nivel ${r.level}: ` : ""}${r.title} <span class="verdict ${cls}">· ${txt}${r.cross ? " · avisa al cruzar" : ""}</span></h4>
    <p class="rule-do"><b>Qué hacer:</b> ${r.message}</p>${r.warning ? `<p class="warn"><b>⚠️ Ojo:</b> ${r.warning}${r.data_date ? ` Último dato del CAPE: <b>${r.data_date}</b>.` : ""}</p>` : ""}<p class="muted"><b>Cuándo avisa:</b> ${r.when}</p>${r.now.map(gauge).join('<p class="gauge-and muted">y a la vez</p>')}</div>`;
}
function idea(rs) {
  const r = rs[0], many = rs.length;
  return `<div class="card rule"><h3 class="rule-title"><span class="rule-emoji">${r.emoji}</span> ${r.idea_title || r.title}</h3>
    ${rs.map(x => level(x, many)).join("")}
    <p class="muted gauge-key">Sombreado: donde la regla se cumple · punto: dónde está hoy.</p>
    <details class="example"><summary>Por qué tiene sentido</summary><p class="muted">${r.idea_why || r.why}</p></details>
    <details class="example"><summary>Riesgos</summary><p class="muted">${r.idea_risk || r.risk}</p></details></div>`;
}
const GROUPS = ["rules-comprar"];
const byIdea = list => Object.values(list.reduce((m, r) => ((m[r.idea] = m[r.idea] || []).push(r), m), {})).map(rs => rs.sort((a, b) => a.level - b.level));
showAll(GROUPS, LOADING);
loadJSON("rules").then(list => GROUPS.forEach(id => show(id, byIdea(list.filter(r => "rules-" + r.action === id)).map(idea).join("")))).catch(() => showAll(GROUPS, LOAD_ERROR));
// Fecha del último dato de CAPE (el que cargás a mano en la hoja) y cuántos días pasaron.
loadJSON("indicators").then(d => show("cape-updated", `CAPE al ${d.cape.date} (${hace(d.cape.date)})`)).catch(() => {});
