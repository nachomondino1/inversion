// Navegación compartida: se escribe una sola vez y se inyecta en cada página.
// Dos niveles: la barra de arriba tiene las áreas (Asset allocation, Renta variable); el logo vuelve al Mercado (home).
// Cada área tiene sus páginas, en el orden en que se recorren: en desktop con mouse se despliegan al pasar sobre el área
// (menú); en mobile/táctil hay un botón ☰ con todo el árbol.
// Páginas de consulta ocasional: no van en la navbar sino en el pie.
const FOOTER = [["riesgo.html", "Riesgo", "¿cuánta caída aguanto?"], ["correlacion.html", "Todas las correlaciones", "tabla completa"], ["graficos.html", "Gráficos", "opciones, pros y contras"], ["reglas.html", "Reglas de alerta", "cuándo avisa y por qué"]];
const SECTIONS = [
  ["Valor de mercado", "¿está caro o barato el mercado?", [
    ["valuacion.html", "Valor de mercado", "¿está caro o barato el mercado?"],
  ]],
  ["Asset allocation", "¿cuánto en cada clase de activo?", [
    ["clases.html", "Entre clases", "¿cuánto en cada clase y se mueven distinto?"],
  ]],
  ["Renta variable", "¿en qué países, sectores y tamaños?", [
    ["pais.html", "País", "¿en qué países?"],
    ["sector.html", "Sector", "¿en qué sectores?"],
    ["tamano.html", "Tamaño", "¿grandes, medianas o chicas?"],
  ]],
];
const current = document.body.dataset.page;
const active = SECTIONS.find(([, , pages]) => pages.some(p => p[0] === current));
const link = (href, label, hint, on) => `<a href="${href}" title="${hint}"${on ? ' aria-current="page"' : ""}>${label}</a>`;
const burger = `<details class="burger"><summary aria-label="Menú">☰</summary><div class="burger-panel">
  ${link("index.html", "Mercado", "¿cómo viene todo?", current === "index.html")}
  ${SECTIONS.map(([name, hint, pages]) => pages.length === 1 ? link(pages[0][0], name, hint, pages[0][0] === current)  // una sola página: un link con el nombre del área, sin título de grupo repetido
    : `<p class="burger-group">${name}</p>${pages.map(([href, label, h]) => link(href, label, h, href === current)).join("")}`).join("")}</div></details>`;
document.getElementById("nav").innerHTML = `<div class="nav-inner"><a class="brand" href="index.html" title="¿cómo viene todo?"${current === "index.html" ? ' aria-current="page"' : ""}>Inversión</a>
  <nav aria-label="Áreas">${SECTIONS.map(s => `<div class="dd">${link(s[2][0][0], s[0], s[1], s === active)}
    ${s[2].length > 1 ? `<div class="dd-menu">${s[2].map(([href, label, hint]) => link(href, label, hint, href === current)).join("")}</div>` : ""}</div>`).join("")}</nav>${burger}</div>`;
document.body.insertAdjacentHTML("beforeend", `<footer class="foot"><span>Más:</span> ${FOOTER.map(([href, label, hint]) => link(href, label, hint, href === current)).join(" · ")}</footer>`);
