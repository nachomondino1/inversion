// Experimento de los cinco inversores (data/investors.json, P3_data_preparation/construct_investors.py). Usa show(), loadJSON(), $ de lib.js.
const money = v => "$" + Math.round(v).toLocaleString("es-AR");
const mult = v => v.toFixed(2).replace(".", ",") + "×";
const INV_IDS = ["inv-controls", "inv-summary", "inv-facts", "inv-window", "inv-concl"];
showAll(INV_IDS, LOADING);

function invSummary(inv, hz, years) {
  const s = hz.summary, total = inv.contrib * years, top = Math.max(...inv.investors.map(i => s.multiple[i.key].median * total));
  let h = `<p>Caso: aportar <b>${money(inv.contrib)} por año durante ${years} años</b>, o sea <b>${money(total)} en total</b>. Esto es lo que habría quedado al final, en dólares, según cuándo compró cada año:</p>
    <table><thead><tr><th>Inversor</th><th>Puso en total</th><th>Terminó con (caso típico)</th><th></th><th>Por cada $1</th><th>Peor caso</th><th>Mejor caso</th></tr></thead><tbody>`;
  for (const i of inv.investors) {
    const m = s.multiple[i.key], fin = m.median * total;
    h += `<tr><td title="${i.desc}">${i.name}<br><span class="muted">${i.desc}</span></td><td>${money(total)}</td><td><b>${money(fin)}</b></td>
      <td style="min-width:120px"><div class="bar"><i style="width:${(fin / top * 100).toFixed(0)}%"></i></div></td><td>${mult(m.median)}</td><td>${money(m.min * total)}</td><td>${money(m.max * total)}</td></tr>`;
  }
  return h + `</tbody></table><p class="muted note">Caso típico = la mediana de ${s.n} ventanas de ${years} años que empiezan en años distintos. Peor y mejor caso: la peor y la mejor de esas ventanas. «Por cada $1» es lo que terminó valiendo cada dólar puesto (1× es quedar igual).</p>`;
}

function invFacts(s) {
  const f = (t, big, sub) => `<div class="card"><h3>${t}</h3><span class="big">${big}</span><p class="muted">${sub}</p></div>`;
  return f("Acertar el mejor día cada año", "+" + (s.perfect_vs_lump * 100).toFixed(0) + "%", "más patrimonio que el lump sum, en la mediana. Un esfuerzo enorme para algo que casi nadie logra.")
    + f("Errar siempre, el peor día", (s.worst_vs_lump * 100).toFixed(0) + "%", `menos que el lump sum. Pero le ganó al ahorrador en el ${(s.worst_beats_cash * 100).toFixed(0)}% de las ventanas.`)
    + f("Todo de una vs. por mes", (s.lump_beats_dca * 100).toFixed(0) + "%", "de las ventanas en que invertir todo el primer día le ganó a repartirlo por mes.")
    + f("Invertir vs. no hacer nada", (s.lump_beats_cash * 100).toFixed(0) + "%", "de las ventanas en que el lump sum terminó arriba del efectivo.");
}

// Conclusiones del experimento, con los números de la ventana elegida: qué dice sobre el pro «comprar barato y vender caro rinde más».
function invConclusions(inv, hz, years) {
  const s = hz.summary, m = k => s.multiple[k].median, p0 = v => Math.round(v * 100) + "%";
  const near0 = m("worst") / m("perfect"), gap = m("perfect") - m("worst"), inv_vs_cash = m("worst") - m("cash");
  const near = m("worst") / m("perfect");
  return `<div class="card"><h5>Conclusiones del experimento 2</h5><ul class="theory-list">
    ${hipVerdict(2, near0 >= 0.7, `El peor timing posible logró el ${p0(near0)} de lo que logró el mejor (${mult(m("worst"))} contra ${mult(m("perfect"))} por cada $1), así que la distancia no es tan grande como se esperaría.`)}
    <li>🤯 <b>La gran sorpresa: incluso con la peor suerte del mundo, la rentabilidad queda muy cerca de la del timing perfecto.</b> Entrando siempre en el día más caro de cada año, cada $1 terminó valiendo <b>${mult(m("worst"))}</b>; con el timing perfecto, ${mult(m("perfect"))}; con el timing «normal» (todo el primer día o repartido por mes), ${mult(m("lump"))} y ${mult(m("dca"))}. O sea, el peor timing posible logró el <b>${p0(near)}</b> de lo que logró el mejor.</li>
    <li>⏳ <b>Lo que más pesa es estar invertido, no cuándo:</b> el peor timing terminó con ${mult(m("worst"))} contra ${mult(m("cash"))} del ahorrador, y le ganó al efectivo en el ${p0(s.worst_beats_cash)} de las ventanas. La distancia entre el peor timing y no invertir (${mult(m("worst"))} contra ${mult(m("cash"))}) es ${inv_vs_cash > gap ? "mayor" : "menor"} que la que hay entre el mejor y el peor timing (${mult(m("perfect"))} contra ${mult(m("worst"))}).</li>
    <li>🔮 <b>Con información perfecta sí rinde más, pero poco:</b> acertar el mejor día de cada año terminó con <b>${p0(s.perfect_vs_lump)} más</b> que invertir el primer día, en la mediana. Es el techo de lo que podría dar un timing, y requiere conocer el futuro.</li>
    <li>✅ <b>Tener la plata invertida le ganó al efectivo</b> en el ${p0(s.lump_beats_cash)} de las ventanas de ${years} años, y invertir todo de una le ganó a repartirlo por mes en el ${p0(s.lump_beats_dca)}.</li>
    <li class="muted">📌 <b>Lectura para los pros:</b> el valor de mercado promete acercarse al «timing perfecto», pero el premio de acertar es chico frente al costo de no estar invertido. El experimento 3 muestra cuánto de ese techo se logra con una regla real. Y ${s.n} ventanas de ${years} años que se solapan son pocos casos independientes.</li></ul></div>`;
}

function invWindow(inv, hz, start) {
  const w = hz.windows.find(x => x.start === start) || hz.windows[hz.windows.length - 1];
  const top = Math.max(...inv.investors.map(i => w.final[i.key]));
  return `<label class="muted" for="inv-start">Ventana que empieza en </label><select id="inv-start">${hz.windows.map(x => `<option value="${x.start}"${x.start === w.start ? " selected" : ""}>${x.start} → ${x.end}</option>`).join("")}</select>
    <div class="corr-list">${inv.investors.map(i => `<div class="corr-row inv-row"><span>${i.name}</span><span class="bar"><i style="width:${(w.final[i.key] / top * 100).toFixed(0)}%"></i></span><b class="num">${money(w.final[i.key])}</b><span class="muted num">${mult(w.final[i.key] / (inv.contrib * (w.end - w.start + 1)))}</span></div>`).join("")}</div>`;
}

loadJSON("investors").then(inv => {
  const st = {src: Object.keys(inv.sources)[0], h: "20", start: null};
  $("inv-contrib").textContent = money(inv.contrib);
  const draw = () => {
    const src = inv.sources[st.src], hz = src.horizons[st.h];
    show("inv-controls", `<label>Ventana <select id="inv-h">${Object.keys(src.horizons).map(h => `<option value="${h}"${h === st.h ? " selected" : ""}>${h} años</option>`).join("")}</select></label>`);
    show("inv-summary", invSummary(inv, hz, +st.h));
    show("inv-facts", invFacts(hz.summary));
    show("inv-window", invWindow(inv, hz, st.start));
    show("inv-concl", invConclusions(inv, hz, +st.h));
    $("inv-h").addEventListener("change", e => { st.h = e.target.value; st.start = null; draw(); });
    $("inv-start").addEventListener("change", e => { st.start = +e.target.value; draw(); });
  };
  draw();
}).catch(() => showAll(INV_IDS, LOAD_ERROR));
