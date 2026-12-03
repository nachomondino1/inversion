// Navegación compartida: se escribe una sola vez y se inyecta en cada página.
// Eje único: la pregunta que responde cada página.
const PAGES = [
  ["index.html", "Mercado", "¿cómo viene todo?"],
  ["asset-allocation.html", "Asset allocation", "¿cuánto en cada clase de activo?"],
  ["renta-variable.html", "Renta variable", "¿en qué países y sectores?"],
  ["caidas.html", "Caídas", "¿qué tan grave es y cuándo entro?"],
];
const current = document.body.dataset.page;
document.getElementById("nav").innerHTML = `<div class="nav-inner"><a class="brand" href="index.html">Inversión</a>
  <nav>${PAGES.map(([href, label, hint]) => `<a href="${href}" title="${hint}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav></div>`;
