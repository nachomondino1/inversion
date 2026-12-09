// Experimento de los cinco inversores (data/investors.json, P3_data_preparation/construct_investors.py). Usa show(), loadJSON(), $ de lib.js.
const money = v => "$" + Math.round(v).toLocaleString("es-AR");
const mult = v => v.toFixed(2).replace(".", ",") + "×";
const INV_IDS = ["inv-controls", "inv-summary", "inv-facts", "inv-window"];
showAll(INV_IDS, LOADING);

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

loadJSON("investors").then(inv => {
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
}).catch(() => showAll(INV_IDS, LOAD_ERROR));
