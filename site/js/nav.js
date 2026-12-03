// Navegación compartida: se escribe una sola vez y se inyecta en cada página.
// Eje único: la pregunta que responde cada página.
const PAGES = [
  ["index.html", "Mercado", "precios"],
  ["valuacion.html", "Valuación", "¿qué está caro o barato?"],
  ["ratios.html", "Ratios", "¿qué conviene frente a qué?"],
  ["correlaciones.html", "Correlaciones", "¿qué se mueve junto?"],
  ["diversificacion.html", "Diversificación", "¿cómo se reparte el mercado?"],
];
const current = document.body.dataset.page;
document.getElementById("nav").innerHTML = `<div class="nav-inner"><a class="brand" href="index.html">Inversión</a>
  <nav>${PAGES.map(([href, label, hint]) => `<a href="${href}" title="${hint}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav></div>`;
