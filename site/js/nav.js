// Navegación compartida: se escribe una sola vez y se inyecta en cada página.
// Dos niveles: la barra de arriba tiene las áreas (Asset allocation, Renta variable); el logo vuelve al Mercado (home).
// Cada área tiene una sub-barra con sus páginas, en el orden en que se recorren.
const SECTIONS = [
  ["Asset allocation", "¿cuánto en cada clase de activo?", [
    ["riesgo.html", "Riesgo", "¿cuánta caída aguanto?"],
    ["clases.html", "Entre clases", "¿cuánto en cada clase?"],
    ["diversificacion.html", "Diversificación", "¿realmente diversifico?"],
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
document.getElementById("nav").innerHTML = `<div class="nav-inner"><a class="brand" href="index.html" title="¿cómo viene todo?"${current === "index.html" ? ' aria-current="page"' : ""}>Inversión</a>
  <nav aria-label="Áreas">${SECTIONS.map(s => link(s[2][0][0], s[0], s[1], s === active)).join("")}</nav></div>
  ${active ? `<div class="subnav"><nav aria-label="${active[0]}">${active[2].map(([href, label, hint]) => link(href, label, hint, href === current)).join("")}</nav></div>` : ""}`;
