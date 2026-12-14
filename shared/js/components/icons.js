/* ============================================================
   ICONOS COMPARTIDOS — SVG estilo Lucide 24x24 (plan v3.1).
   Extraídos de portal.js para que el portal y la ficha usen los mismos.
   Expone window.SurveyIcons, window.ICONS y window.svg.
   ============================================================ */
// ---------- SVG icons (Lucide-style, 24x24 stroke) ----------
const ICONS = {
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  'file-text': '<path d="M15 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  'bar-chart': '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>',
  'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  'shield-alert': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  'file-search': '<path d="M14 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><circle cx="11" cy="13" r="3"/><path d="m14 15 2 2"/>',
  'list-checks': '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  'circle-dot': '<circle cx="12" cy="12" r="10"/><circle class="icono-punto" cx="12" cy="12" r="1.5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  hash: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
  'file-type': '<path d="M14.5 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13h6"/><path d="M9 17h6"/><path d="M9 9h1"/>',
  'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  circle: '<circle cx="12" cy="12" r="10"/>',
  'badge-check': '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  'drafting-compass': '<path d="M12 3a2 2 0 0 1 2 2c0 .42-.13.81-.35 1.13"/><path d="m14.83 11.83 6.05 6.05"/><path d="M2.97 12.92A10 10 0 0 0 12 22c.7 0 1.39-.07 2.05-.21"/><path d="M2.12 8.36A10 10 0 0 1 12 2c1.32 0 2.59.26 3.74.72"/><path d="m9 13-1.83 5.66"/><path d="M9.13 4a2 2 0 0 1 2.74 0"/>',
  'search-check': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="m8 11 2 2 4-4"/>',
  'clipboard-list': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  'briefcase': '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/><path d="M2 13h20"/>',
  'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  'help-circle': '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  // Persona con medalla (docentes): cabeza y hombros a la izquierda y, a la derecha,
  // una medalla sólida colgada de su cinta. Dibujada para leerse a 14 px.
  'user-medal': '<circle cx="8.4" cy="6.9" r="3.4"/>'
    + '<path d="M2.8 20.9v-1.5a5.5 5.5 0 0 1 5.5-5.5h1.2"/>'
    + '<path d="M15.2 9.4 17.4 13.6"/>'
    + '<path d="M20.8 9.4 17.8 13.6"/>'
    + '<circle cx="17.6" cy="16.9" r="3.5" fill="currentColor" stroke="none"/>',
  // Iconos que faltaban y caían al círculo de respaldo:
  // «Análisis Detallado» (una tabla) y los comentarios del análisis cualitativo.
  'table': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M12 9v12"/>',
  'message-square': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  // Pastel con una porción desprendida («Análisis Detallado»), según la imagen de
  // referencia del usuario: círculo con un escalón (los dos radios del cuadrante que
  // se quita) y esa porción, sólida y algo mayor, desplazada hacia arriba-derecha.
  // El `stroke-width` va en el propio path para que este icono sea más fino que el
  // resto (fidelidad al dibujo de referencia); los radios compensan ese trazo menor.
  // Para volver al grosor de la familia: quitar el atributo y usar 7.6 / 8.5 con 2.
  'pie-exploded': '<path d="M10.6 5.6V13.4H18.4A7.8 7.8 0 1 1 10.6 5.6Z" stroke-width="1.6"/>'
    + '<path d="M12.9 11.1V2.5a8.6 8.6 0 0 1 8.6 8.6Z" fill="currentColor" stroke="none"/>',
  'dictating': '<circle cx="12" cy="4" r="2.5"/><path d="M12 7v5"/><rect x="7" y="12" width="10" height="2.5" rx="1"/><path d="M5 15h14v2.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>',
  'marker': '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  // ── Dirección de la tendencia (tarjetas KPI) ──
  // El icono dice cómo va la tarjeta contra el periodo anterior; sin comparación o sin
  // variación se usa check-circle.
  'trending-down': '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
  'bar-chart-up': '<line x1="6" x2="6" y1="20" y2="16"/><line x1="12" x2="12" y1="20" y2="12"/><line x1="18" x2="18" y1="20" y2="5"/>',
  'bar-chart-down': '<line x1="6" x2="6" y1="20" y2="5"/><line x1="12" x2="12" y1="20" y2="12"/><line x1="18" x2="18" y1="20" y2="16"/>',
  'gauge-right': '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  'gauge-left': '<path d="m12 14-4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  // Balanza con el fiel inclinado: el Promedio Ponderado.
  'balance-up': '<path d="M12 4v17"/><path d="M8.5 21h7"/><path d="M3.5 10.5 20.5 5.5"/>' +
    '<path d="M3.5 10.5 2.5 14"/><path d="M1 14a2 2 0 0 0 4 0"/>' +
    '<path d="M20.5 5.5 19.5 9"/><path d="M18 9a2 2 0 0 0 4 0"/>',
  'balance-down': '<path d="M12 4v17"/><path d="M8.5 21h7"/><path d="M3.5 5.5 20.5 10.5"/>' +
    '<path d="M3.5 5.5 2.5 9"/><path d="M1 9a2 2 0 0 0 4 0"/>' +
    '<path d="M20.5 10.5 19.5 14"/><path d="M18 14a2 2 0 0 0 4 0"/>',
  // Maletín con flecha: el Índice de Empleabilidad.
  'briefcase-up': '<rect width="20" height="13" x="2" y="8" rx="2"/><path d="M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>' +
    '<path d="M12 18v-6"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5"/>',
  'briefcase-down': '<rect width="20" height="13" x="2" y="8" rx="2"/><path d="M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>' +
    '<path d="M12 12v6"/><path d="m9.5 15.5 2.5 2.5 2.5-2.5"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>'
};

function svg(name, size) {
  size = size || 14;
  const path = ICONS[name] || ICONS.circle;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" class="icono-svg">' + path + '</svg>';
}

window.SurveyIcons = { ICONS: ICONS, svg: svg };
window.ICONS = ICONS;
window.svg = svg;
