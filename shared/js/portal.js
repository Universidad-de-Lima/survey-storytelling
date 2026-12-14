/* ============================================================
   Portal v5.0 Console — Orquestador (adelgazado).
   Conserva: init, openPhase, switchFile, showDashboard,
   renderSidebar, PORTAL_PHASES,
   ICONS, svg, state, $, el, escapeHtml, renderInline,
   renderMarkdown, highlightEvidence, toggleMobileNav, refresh,
   renderArtifactViewer, renderUnderConstruction,
   renderPendingArtifact, renderPending, fetchArtifact,
   loadActiveFile y wiring de eventos.
   La lógica de datos/dashboard/survey/radar/filtros vive en
   shared/js/portal/portal-*.js (cargados ANTES que este archivo).
   ============================================================ */

// ---------- Phase definitions ----------
let PORTAL_PHASES = [
  { id: "1.1", order: 0, name: "Estudiantes Pregrado", fullName: "Estudiantes Pregrado", grupo: "Estudiantes",
    role: "Experiencia de pregrado", predecessor: null, successor: "1.2",
    icon: "marker" },
  { id: "1.2", order: 1, name: "Estudiantes Posgrado", fullName: "Estudiantes Posgrado", grupo: "Estudiantes",
    role: "Experiencia de posgrado", predecessor: "1.1", successor: "1.3",
    icon: "marker" },
  { id: "1.3", order: 2, name: "Graduados Pregrado", fullName: "Graduados Pregrado", grupo: "Graduados y Egresados",
    role: "Vinculación con graduados", predecessor: "1.2", successor: "1.4",
    icon: "graduation-cap" },
  { id: "1.4", order: 3, name: "Egresados Pregrado", fullName: "Egresados Pregrado", grupo: "Graduados y Egresados",
    role: "Inserción laboral", predecessor: "1.3", successor: "1.5",
    icon: "graduation-cap" },
  { id: "1.5", order: 4, name: "Egresados Posgrado", fullName: "Egresados Posgrado", grupo: "Graduados y Egresados",
    role: "Seguimiento de egresados", predecessor: "1.4", successor: "1.6",
    icon: "graduation-cap" },
  { id: "1.6", order: 5, name: "Docentes Pregrado", fullName: "Docentes Pregrado", grupo: "Colaboradores y Empleadores",
    role: "Experiencia del profesorado", predecessor: "1.5", successor: "1.7",
    icon: "user-medal" },
  { id: "1.7", order: 6, name: "Docentes Posgrado", fullName: "Docentes Posgrado", grupo: "Colaboradores y Empleadores",
    role: "Clima académico", predecessor: "1.6", successor: "1.8",
    icon: "user-medal" },
  { id: "1.8", order: 7, name: "Personal No Docente", fullName: "Personal No Docente", grupo: "Colaboradores y Empleadores",
    role: "Satisfacción del personal", predecessor: "1.7", successor: "1.9",
    icon: "users" },
  { id: "1.9", order: 9, name: "Empleadores", fullName: "Empleadores", grupo: "Colaboradores y Empleadores",
    role: "Vinculación con empleadores", predecessor: "1.9", successor: null,
    icon: "briefcase" }
];

// Overview metrics — derivados del estado real (fases con datos cargados)
function getOverview() {
  const d = window.SurveyPortalData || {};
  const total = PORTAL_PHASES.length;
  let completedPhases = 0;
  if (d.tieneDatosDeFase) {
    PORTAL_PHASES.forEach(function (p) {
      if (d.tieneDatosDeFase(p.id)) completedPhases++;
    });
  }
  return { completedCount: completedPhases, totalCount: total };
}


// ---------- State ----------
const state = {
  view: 'dashboard',
  activePhaseId: '1.2',
  activeFile: null,
  refreshing: false,
  mobileNavOpen: false,
  cache: new Map()
};

// ---------- DOM helpers ----------
function $(id) { return document.getElementById(id); }
function el(tag, attrs, html) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.startsWith('on') && typeof attrs[k] === 'function') {
        e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      } else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    }
  }
  if (html != null) e.innerHTML = html;
  return e;
}

// ---------- Markdown renderer ----------
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function highlightEvidence(text) {
  return text.replace(/\[(ED|EI|INF|HIP|INC)(:[^\]]+)?\]/g, function(m, code, rest) {
    const cls = code.toLowerCase();
    return '<mark class="' + cls + '">[' + code + (rest || '') + ']</mark>';
  });
}

function renderInline(text) {
  let s = escapeHtml(text);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, function(_, c) {
    codes.push(c);
    return '\u0000CODE' + (codes.length - 1) + '\u0000';
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(_, t, u) {
    return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>';
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, function(_, i) {
    return '<code>' + codes[+i] + '</code>';
  });
  s = highlightEvidence(s);
  return s;
}

function renderMarkdown(md) {
  if (!md) return '<p><em>Sin contenido</em></p>';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = [];
  let i = 0;
  let inUl = false, inOl = false, inBq = false;
  let paragraph = [];

  function closeParagraph() {
    if (paragraph.length) {
      html.push('<p>' + renderInline(paragraph.join(' ')) + '</p>');
      paragraph = [];
    }
  }
  function closeLists() {
    if (inUl) { html.push('</ul>'); inUl = false; }
    if (inOl) { html.push('</ol>'); inOl = false; }
  }
  function closeBlockquote() {
    if (inBq) { html.push('</blockquote>'); inBq = false; }
  }

  while (i < lines.length) {
    let line = lines[i];

    if (/^```/.test(line)) {
      closeParagraph(); closeLists(); closeBlockquote();
      const lang = line.replace(/^```/, '').trim();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        buf.push(lines[i]); i++;
      }
      i++;
      const code = escapeHtml(buf.join('\n'));
      html.push('<pre><code' + (lang ? ' class="language-' + lang + '"' : '') + '>' + code + '</code></pre>');
      continue;
    }

    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1])) {
      closeParagraph(); closeLists(); closeBlockquote();
      const headerCells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
        rows.push(cells);
        i++;
      }
      let tbl = '<div class="table-wrap"><table><thead><tr>';
      headerCells.forEach(c => { tbl += '<th>' + renderInline(c) + '</th>'; });
      tbl += '</tr></thead><tbody>';
      rows.forEach(r => {
        tbl += '<tr>';
        for (let j = 0; j < headerCells.length; j++) {
          tbl += '<td>' + renderInline(r[j] || '') + '</td>';
        }
        tbl += '</tr>';
      });
      tbl += '</tbody></table></div>';
      html.push(tbl);
      continue;
    }

    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      closeParagraph(); closeLists(); closeBlockquote();
      html.push('<hr/>');
      i++;
      continue;
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeParagraph(); closeLists(); closeBlockquote();
      const level = h[1].length;
      html.push('<h' + level + '>' + renderInline(h[2]) + '</h' + level + '>');
      i++;
      continue;
    }

    if (/^>\s?/.test(line)) {
      closeParagraph(); closeLists();
      if (!inBq) { html.push('<blockquote>'); inBq = true; }
      paragraph.push(line.replace(/^>\s?/, ''));
      i++;
      continue;
    } else {
      closeBlockquote();
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      closeParagraph();
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) { html.push('<ul>'); inUl = true; }
      html.push('<li>' + renderInline(line.replace(/^\s*[-*+]\s+/, '')) + '</li>');
      i++;
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      closeParagraph();
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (!inOl) { html.push('<ol>'); inOl = true; }
      html.push('<li>' + renderInline(line.replace(/^\s*\d+\.\s+/, '')) + '</li>');
      i++;
      continue;
    }

    if (/^\s*$/.test(line)) {
      closeParagraph(); closeLists();
      i++;
      continue;
    }

    closeLists();
    paragraph.push(line.trim());
    i++;
  }
  closeParagraph(); closeLists(); closeBlockquote();
  return html.join('\n');
}

// ---------- Criterio de vista por ítem ----------
// Un ítem muestra dashboard cuando su nivel está mapeado y ese nivel tiene periodos
// publicados. Antes había dos listas fijas (una de "en construcción" y otra de
// dashboards) que bloqueaban encuestas con datos ya generados: 1.2, 1.6, 1.7 y 1.8
// mostraban "PÁGINA EN CONSTRUCCIÓN" aunque tuvieran sus siete JSON. La fuente ahora
// es el estado real de los datos (periodos.json de cada nivel).
// Una página puede limitar qué ítems muestra: `data-portal-items="1.6,1.7,1.8"`.
function itemsPermitidos() {
  const lista = (document.body && document.body.getAttribute('data-portal-items')) || '';
  const ids = lista.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  return ids.length ? ids : null;
}

// Una página puede dejar con datos SOLO algunos ítems: `data-portal-solo="1.6,1.7,1.8"`.
// El menú sigue mostrando todos; los demás abren la página en construcción.
function itemsSolo() {
  const lista = (document.body && document.body.getAttribute('data-portal-solo')) || '';
  const ids = lista.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  return ids.length ? ids : null;
}

function variantePortal() {
  return (document.body && document.body.getAttribute('data-portal-variant')) || '';
}

// 1.6, 1.7 y 1.8 quedan a la espera del visto bueno de la Dirección de Personal: en la
// portada pública muestran la misma página que el ítem 1.5, sin dashboard.
const FASES_EN_ESPERA = ['1.6', '1.7', '1.8'];

function esFaseDeDashboard(phaseId) {
  const permitidos = itemsPermitidos();
  if (permitidos && permitidos.indexOf(phaseId) === -1) return false;
  const solo = itemsSolo();
  if (solo && solo.indexOf(phaseId) === -1) return false;
  if (variantePortal() === 'publica' && FASES_EN_ESPERA.indexOf(phaseId) !== -1) return false;
  const d = window.SurveyPortalData || {};
  if (!d.nivelDeFase || !d.tieneDatosDeFase) return false;
  return !!d.nivelDeFase(phaseId) && d.tieneDatosDeFase(phaseId);
}

// El tablero usa el mismo criterio que el menú para saber qué ítems están en construcción.
window.__esFaseDeDashboard = esFaseDeDashboard;

// ---------- Artifact fetching ----------
async function fetchArtifact(filename) {
  if (state.cache.has(filename)) return state.cache.get(filename);
  try {
    const res = await fetch('./portal-workspace/' + encodeURIComponent(filename), { cache: 'no-cache' });
    if (!res.ok) {
      const data = { name: filename, exists: false, bytes: 0, words: 0, lines: 0, mtime: null, content: '' };
      state.cache.set(filename, data);
      return data;
    }
    if (filename.endsWith('.zip')) {
      const buf = await res.arrayBuffer();
      const bytes = buf.byteLength;
      const data = { name: filename, exists: true, bytes, words: 0, lines: 0, mtime: null, content: null, isZip: true };
      state.cache.set(filename, data);
      return data;
    }
    const content = await res.text();
    const bytes = new Blob([content]).size;
    const words = content.split(/\s+/).filter(Boolean).length;
    const lines = content.split(/\n/).length;
    const mtime = res.headers.get('last-modified');
    const data = { name: filename, exists: true, bytes, words, lines, mtime, content };
    state.cache.set(filename, data);
    return data;
  } catch (e) {
    const data = { name: filename, exists: false, bytes: 0, words: 0, lines: 0, mtime: null, content: '', error: String(e) };
    state.cache.set(filename, data);
    return data;
  }
}

// ---------- Sidebar ----------
function renderSidebar(container) {
  container.replaceChildren();
  const nav = el('nav', { 'aria-label': 'Navegación de encuestas' });
  // El panel móvil lleva en la cabecera «Encuestas de Satisfacción», así que dentro usa «Ítems».
  const rotuloGrupo = container && container.id === 'sidebarMobile'
    ? 'Ítems' : 'Encuestas de Satisfacción';
  nav.appendChild(el('div', { class: 'sidebar-title', html: '<span class="marca-linea"><span class="marca-insignia">' + rotuloGrupo + '</span></span>' }));
  const ol = el('ol', { class: 'sidebar-list portal-scrollbar' });

  const permitidos = itemsPermitidos();
  PORTAL_PHASES.filter(function (p) { return !permitidos || permitidos.indexOf(p.id) !== -1; })
    .forEach((phase, idx) => {
    const li = el('li');
    const isActive = state.view === 'phase' && state.activePhaseId === phase.id;
    const btn = el('button', {
      class: 'sidebar-item' + (isActive ? ' active' : ''),

});
    btn.addEventListener('click', () => {
      // Si el ítem ya está abierto, un segundo clic lo deselecciona y vuelve al Dashboard.
      if (state.view === 'phase' && state.activePhaseId === phase.id) {
        showDashboard();
        closeMobileNav();
        return;
      }
      openPhase(phase.id);
    });
    if (idx < PORTAL_PHASES.length - 1) {
      btn.appendChild(el('span', { class: 'sidebar-connector' }));
    }
    // Estado real de la fase: con al menos un periodo publicado pasa a «done»; si no,
    // muestra su código.
    // La insignia sigue a lo que se muestra: un ítem en construcción va en «pending»
    // aunque su nivel tenga datos publicados.
    const conDatos = esFaseDeDashboard(phase.id);
    const badge = el('span', {
      class: 'sidebar-badge ' + (conDatos ? 'done' : 'pending'),
      'data-estado': conDatos ? 'done' : 'pending',
      'aria-label': phase.id + (conDatos ? ', con datos' : ', sin datos'),
      html: conDatos ? window.svg('check', 16) : '<span class="badge-codigo">' + phase.id + '</span>'
    });
    btn.appendChild(badge);

    const content = el('span', { class: 'sidebar-content' });
    const row = el('span', { class: 'sidebar-content-row' });
    row.appendChild(el('span', { class: 'icon', style: 'color:' + (isActive ? 'var(--primary)' : 'var(--muted-foreground)'), html: window.svg(phase.icon, 14) }));
    row.appendChild(el('span', { class: 'phase-id', html: phase.id }));
    row.appendChild(el('span', { class: 'phase-name', html: phase.name }));
    if (phase.optional) row.appendChild(el('span', { class: 'opt', html: 'IA' }));
    content.appendChild(row);
    content.appendChild(el('span', { class: 'sidebar-role', html: phase.role }));
    btn.appendChild(content);

    li.appendChild(btn);
    ol.appendChild(li);
  });
  nav.appendChild(ol);

  // Firma del portal al pie del menú: quién publica el informe.
  nav.appendChild(el('div', { class: 'sidebar-info sidebar-firma', html:
    '<span class="firma-linea firma-linea-marca">' +
      '<img src="shared/img/favicon.png" alt="" class="icono-firma">Universidad de Lima</span>' +
    '<span class="firma-linea firma-linea-suave">Dirección de Planificación y Acreditación</span>'
  }));
  container.appendChild(nav);
}

// ---------- Artifact viewer ----------
function renderArtifactViewer(phaseId) {
  const phase = PORTAL_PHASES.find(p => p.id === phaseId);
  if (!phase) { renderPending('Item desconocido: ' + phaseId); return; }
  // Pestañas = periodos publicados del grupo de ESTE ítem (mismo criterio para todos).
  const files = window.SurveyPortalData.getPeriodosDeFase(phase.id);
  if (!state.activeFile || files.indexOf(state.activeFile) === -1) {
    state.activeFile = files[0];
  }

  // Decisión del usuario: con un solo periodo también se muestra la pestaña,
  // porque es la forma de saber a qué periodo corresponden los datos.
  const fileTabsHtml = files.length > 0 ?
    '<div class="file-tabs">' +
      files.map(f =>
        '<button class="file-tab' + (state.activeFile === f ? ' active' : '') + '"  data-file="' + f + '">' + f + '</button>'
      ).join('') +
    '</div>' : '';

  const headerHtml =
    '<div class="artifact">' +
      '<header class="artifact-header">' +
        '<div class="artifact-header-row">' +
          '<div class="sin-desborde">' +
            '<div class="artifact-breadcrumb">' +
              '<span class="artifact-phase-tag">Item ' + phase.id + '</span>' +
              window.svg('chevron-right', 12) +
              '<span>' + phase.role + '</span>' +
            '</div>' +
            '<h1 class="artifact-title">' +
              '<span class="texto-marca">' + window.svg(phase.icon, 24) + '</span>' +
              phase.fullName +
            '</h1>' +
          '</div>' +
          fileTabsHtml +
        '</div>' +
      '</header>' +
      '<div class="main-scroll portal-scrollbar panel-desplazable">' +
        '<div class="main-inner ancho-lectura" id="artifactBody">' +
          '<div class="state-box"><div class="spinner"></div><p class="texto-carga">Cargando ' + state.activeFile + '…</p></div>' +
        '</div>' +
      '</div>' +
    '</div>';

  $('mainContent').innerHTML = headerHtml;
  // Adjuntar listeners a file-tabs (CAL-05: reemplaza onclick inline)
  document.querySelectorAll('#mainContent .file-tab').forEach(function (btn) {
    // La pestaña del periodo ya abierto no hace nada: volver a cargarla solo provoca el parpadeo
    // de «Cargando…» y da la impresión de que se está actualizando.
    btn.addEventListener('click', function () {
      if (btn.classList.contains('active')) return;
      switchFile(btn.getAttribute('data-file'));
    });
  });
  loadActiveFile(phase);
}

function renderUnderConstruction() {
  return '<div class="state-box caja-centrada">' +
    '<div class="aviso-construccion">' +
      '<img src="shared/img/todo-posible.webp" alt="En construcción" class="imagen-construccion">' +
      '<div class="raya-naranja"></div>' +
      '<h1 class="titulo-construccion">PÁGINA EN CONSTRUCCIÓN</h1>' +
      '<p class="texto-construccion">Esta sección está siendo desarrollada. Pronto podrás ver los resultados aquí.</p>' +
    '</div>' +
  '</div>';
}

async function loadActiveFile(phase) {
  const body = $('artifactBody');
  if (!body) return;
  const filename = state.activeFile;

  // Fases en construcción declaradas + fases cuyo dashboard todavía no tiene
  // datos publicados: ambas muestran la misma página.
  if (!esFaseDeDashboard(phase.id)) {
    body.innerHTML = renderUnderConstruction();
    return;
  }

  // Estudiantes Pregrado (1.1) / Graduados (1.3) y cualquier ítem con datos: dashboard
  // completo del portal, con el mismo renderizador compartido.
  if (esFaseDeDashboard(phase.id)) {
    body.innerHTML = '<div class="state-box"><div class="spinner"></div><p class="texto-carga">Cargando dashboard…</p></div>';
    await window.SurveyPortalData.initSurveyData(window.SurveyPortalData.nivelDeFase(phase.id), filename, pideCualitativo());
    if (!window.SurveyPortalData.getSurveyData()) {
      // El periodo figura en periodos.json pero sus datos no se pudieron leer
      // (carpeta/JSON ausentes). Sin este aviso la pantalla se quedaba en
      // "Cargando dashboard…" de forma indefinida.
      body.innerHTML = '<div class="state-box error">' + window.svg('alert-circle', 28) +
        '<p class="texto-carga">No se pudieron cargar los datos del periodo "' + escapeHtml(String(filename)) + '". Revisa que existan los archivos JSON de ese periodo.</p></div>';
      return;
    }
    window.SurveyPortalSurvey.renderSurveyView();
    return;
  }

  body.innerHTML = '<div class="state-box"><div class="spinner"></div><p class="texto-carga">Cargando ' + filename + '…</p></div>';

  const data = await fetchArtifact(filename);

  if (data.error) {
    body.innerHTML = '<div class="state-box error">' + window.svg('alert-circle', 28) + '<p class="texto-carga">Error al cargar: ' + escapeHtml(data.error) + '</p></div>';
    return;
  }
  if (!data.exists) {
    body.innerHTML = renderPendingArtifact(phase, filename);
    return;
  }

  const isZip = filename.endsWith('.zip');
  const sizeKb = (data.bytes / 1024).toFixed(1).replace('.', ',');
  const mtimeStr = data.mtime
    ? new Date(data.mtime).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })
    : '';

  let metaBar = '<div class="file-meta-bar">' +
    '<span class="item filename">' + window.svg('file-text', 14) + data.name + '</span>';
  if (!isZip) {
    metaBar += '<span class="item">' + window.svg('file-type', 12) + data.words.toLocaleString('es-PE', { useGrouping: false }) + ' palabras</span>' +
      '<span class="item">' + window.svg('hash', 12) + data.lines.toLocaleString('es-PE', { useGrouping: false }) + ' líneas</span>';
  }
  metaBar += '<span class="item"><span class="dot"></span>' + sizeKb + ' KB</span>';
  if (mtimeStr) {
    metaBar += '<span class="item">' + window.svg('clock', 12) + mtimeStr + '</span>';
  }
  metaBar += '<a class="btn-download" href="./portal-workspace/' + encodeURIComponent(filename) + '" download="' + filename + '">' + window.svg('download', 12) + 'Descargar</a>';
  metaBar += '</div>';

  let contentHtml;
  if (isZip) {
    contentHtml = '<div class="zip-box">' +
      '<div class="zip-icono">' + window.svg('download', 32) + '</div>' +
      '<p class="titulo-paquete">Paquete de cambios binario</p>' +
      '<a class="btn-zip" href="./portal-workspace/' + encodeURIComponent(filename) + '" download="' + filename + '">' + window.svg('download', 14) + 'Descargar ' + filename + '</a>' +
    '</div>';
  } else {
    contentHtml = '<div class="portal-md">' + renderMarkdown(data.content) + '</div>';
  }

  body.innerHTML = metaBar + contentHtml +
    '<div class="postcondition">' + window.svg('check-circle', 16) +
      '<span>Postcondición del Item ' + phase.id + ' cumplida. Artefacto entregado conforme a la plantilla del portal v5.0.</span>' +
    '</div>';
}

function renderPendingArtifact(phase, filename) {
  return '<div class="pending-box">' +
    '<div class="pending-circle">' + window.svg(phase.icon, 28) + '</div>' +
    '<div>' +
      '<p class="pending-title">Item ' + phase.id + ' pendiente de ejecución</p>' +
      '<p class="pending-desc">El artefacto <code class="pending-code">' + escapeHtml(filename) + '</code> aún no ha sido generado. Este item requiere que el item anterior entregue su artefacto.</p>' +
    '</div>' +
    '<div class="pending-role"><span>Rol: </span><span class="role-name">' + phase.role + '</span></div>' +
  '</div>';
}

function renderPending(msg) {
  $('mainContent').innerHTML = '<div class="state-box"><p>' + msg + '</p></div>';
}

// ---------- Navigation ----------
function openPhase(id) {
  state.view = 'phase';
  state.activePhaseId = id;
  state.activeFile = null;
  closeMobileNav();
  $('dashboardBtn').classList.remove('active');
  renderSidebar($('sidebarDesktop'));
  renderSidebar($('sidebarMobile'));
  renderArtifactViewer(id);
  $('mainScroll').scrollTop = 0;
}

// La portada publica no dibuja el bloque cualitativo: no hay que bajar sus MB.
function pideCualitativo() {
  const marca = (document.body && document.body.getAttribute('data-portal-variant')) || '';
  if (marca) return marca !== 'publica';
  return /directores/i.test(window.location.pathname || '');
}

function switchFile(filename) {
  // Si ya es el periodo abierto, no hay nada que recargar.
  if (filename === state.activeFile) return;
  state.activeFile = filename;
  const phase = PORTAL_PHASES.find(p => p.id === state.activePhaseId) || {};
  const nivel = window.SurveyPortalData.nivelDeFase(phase.id);
  // Solo los ítems con vista de dashboard cargan los datos del periodo elegido.
  if (esFaseDeDashboard(phase.id)) {
    window.SurveyPortalData.initSurveyData(nivel, filename, pideCualitativo()).then(() => {
      renderArtifactViewer(state.activePhaseId);
    });
    return;
  }
  renderArtifactViewer(state.activePhaseId);
}

function showDashboard() {
  state.view = 'dashboard';
  closeMobileNav();
  $('dashboardBtn').classList.add('active');
  renderSidebar($('sidebarDesktop'));
  renderSidebar($('sidebarMobile'));
  window.SurveyPortalDashboard.renderDashboard();
  $('mainScroll').scrollTop = 0;
}

function toggleMobileNav() {
  const dlg = $('mobileOverlay');
  if (!dlg) return;
  if (state.mobileNavOpen) { closeMobileNav(); return; }
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  state.mobileNavOpen = true;
  $('hamburgerBtn').setAttribute('aria-expanded', 'true');
}

function closeMobileNav() {
  const dlg = $('mobileOverlay');
  state.mobileNavOpen = false;
  if (dlg) {
    if (typeof dlg.close === 'function' && dlg.hasAttribute('open')) dlg.close();
    else dlg.removeAttribute('open');
  }
  const btn = $('hamburgerBtn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

// ---------- Volver a leer lo publicado ----------
// Todo corre en el mismo servidor: el boton de refrescar limpia la cache del navegador y
// vuelve a leer los JSON que hay en disco. El proceso que los genera se lanza aparte (ETL).

function mostrarAviso(texto) {
  let aviso = document.getElementById('portalAviso');
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = 'portalAviso';
    aviso.setAttribute('role', 'status');
    // Centrado en la pantalla (antes salia pegado al borde inferior).
    // Colores del Manual de Marca: naranja institucional con letras blancas.
    aviso.className = 'aviso-refresco';
    document.body.appendChild(aviso);
  }
  aviso.textContent = texto; // textContent: nunca se inyecta HTML
  aviso.style.display = 'block';
  clearTimeout(aviso.dataset.timer || 0);
  aviso.dataset.timer = setTimeout(() => {
    aviso.style.display = 'none';
  }, 7000);
}

async function pedirProcesamiento() {
  // Solo lectura: se descarta lo que había en memoria y se vuelve a pedir a disco.
  state.cache.clear();
  try {
    await window.SurveyPortalData.loadPeriodosDeNiveles();
    mostrarAviso('Datos releídos desde el servidor.');
  } catch {
    mostrarAviso('No se pudieron releer los datos del servidor.');
  }
}

// Cada clic relee todos los JSON: con varios clics seguidos no se adelanta nada. Se ignora
// el clic mientras hay una lectura en curso y durante unos segundos despues.
const ESPERA_ENTRE_CLICS_MS = 15000;
let peticionEnCurso = false;
let ultimaPeticion = 0;

function refresh() {
  const boton = $('refreshBtn');
  if (peticionEnCurso) {
    mostrarAviso('La solicitud anterior sigue en curso. Espera un momento.');
    return;
  }
  if (Date.now() - ultimaPeticion < ESPERA_ENTRE_CLICS_MS) {
    mostrarAviso('Acabas de pedir la actualizacion. Prueba en unos segundos.');
    return;
  }
  ultimaPeticion = Date.now();
  peticionEnCurso = true;
  if (boton) boton.disabled = true;

  state.refreshing = true;
  const icon = $('refreshIcon');
  if (icon) icon.classList.add('girando');
  state.cache.clear();

  pedirProcesamiento().finally(() => {
    peticionEnCurso = false;
    if (boton) boton.disabled = false;
    setTimeout(() => {
      if (icon) icon.classList.remove('girando');
      state.refreshing = false;
      if (state.view === 'dashboard') window.SurveyPortalDashboard.renderDashboard();
      else renderArtifactViewer(state.activePhaseId);
    }, 500);
  });
}

// Funciones de navegación expuestas globalmente (los file-tabs usan addEventListener, no onclick inline)
window.openPhase = openPhase;
window.switchFile = switchFile;

// ---------- Exponer estado/compartidos vía window para los módulos portal-* ----------
window.state = state;
window.PORTAL_PHASES = PORTAL_PHASES;
window.escapeHtml = escapeHtml;
window.renderMarkdown = renderMarkdown;
window.$ = $;
window.el = el;
// El aviso del portal (mostrarAviso) es el unico lugar donde la pagina avisa al
// usuario: lo comparten el boton de refrescar y el control de subida de la cabecera.
window.SurveyPortalAviso = mostrarAviso;

// ---------- Wire up events ----------
$('dashboardBtn').addEventListener('click', showDashboard);
// El boton de actualizar solo existe en la pagina de Direccion.
const botonActualizar = $('refreshBtn');
if (botonActualizar) botonActualizar.addEventListener('click', refresh);
// El control de subida vive en la cabecera (index.html), no en la barra lateral.
if (window.SurveyPortalSubir) window.SurveyPortalSubir.iniciar();
$('hamburgerBtn').addEventListener('click', toggleMobileNav);
$('closeMobileBtn').addEventListener('click', closeMobileNav);
$('mobileOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'mobileOverlay') closeMobileNav();
});

// El <dialog> avisa cuando se cierra (Esc o clic en el fondo): sincroniza la insignia.
$('mobileOverlay').addEventListener('close', function () {
  state.mobileNavOpen = false;
  const btn = $('hamburgerBtn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
});

// ---------- Initial render ----------
async function init() {
  // Load initial data
  await window.SurveyPortalData.loadPeriodosDeNiveles();

  const permitidos = itemsPermitidos() || itemsSolo();
  if (permitidos && permitidos.length) state.activePhaseId = permitidos[0];
  const inicial = permitidos ? permitidos[0] : '1.1';
  const periodo = state.activeFile || window.SurveyPortalData.getPeriodoDeFase(inicial);
  if (periodo) {
    await window.SurveyPortalData.initSurveyData(window.SurveyPortalData.nivelDeFase(inicial), periodo, pideCualitativo());
  }
  await window.SurveyPortalData.loadGraduateData();

  renderSidebar($('sidebarDesktop'));
  renderSidebar($('sidebarMobile'));
  const soloEstos = itemsPermitidos() || itemsSolo();
  // Se deja a mano lo que ofrece esta página (si limita sus ítems) para que el asistente
  // no responda con encuestas que no se ven aquí.
  window.__itemsDeLaPagina = soloEstos || null;
  // Una página puede pedir que se abra en el tablero aunque limite sus ítems
  // (`data-portal-inicio="dashboard"`).
  const inicioEnDashboard =
    ((document.body && document.body.getAttribute('data-portal-inicio')) || '') === 'dashboard';
  if (!soloEstos || inicioEnDashboard) window.SurveyPortalDashboard.renderDashboard();

  // Footer date
  const dateStr = new Date().toLocaleDateString('es-PE', { dateStyle: 'medium' });
  const setFooter = (id, val) => { const el = $(id); if (el) el.textContent = val; };
  setFooter('footerDate', 'Generado ' + dateStr);
  const ov = getOverview();
  setFooter('footerCompleted', ov.completedCount);
  setFooter('footerTotal', ov.totalCount);

  if (soloEstos && soloEstos.length && !inicioEnDashboard) openPhase(soloEstos[0]);
}

init();
