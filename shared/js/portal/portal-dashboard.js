/* ============================================================
   SURVEY PORTAL DASHBOARD — Vista "Dashboard" del portal v5.0:
   anillos con la última medición de cada encuesta.
   Expone window.SurveyPortalDashboard.
   Depende de SurveyPortalCore (fmtNum/svg vía window) y
   SurveyPortalData (datos de encuesta y graduados).
   ============================================================ */
(function () {
  'use strict';

  var _core = window.SurveyPortalCore;
  var _data = window.SurveyPortalData;
  var fmtNum = _core.fmtNum;
  var $ = window.SurveyDOMHelpers.$;

  // Umbrales de color (desde constants.js, fuente canónica)
  const META_CSAT = window.SURVEY_META?.('CSAT');
  const META_CSAT_MEDIO = window.SURVEY_META?.('CSAT_MEDIO');
  const META_NPS = window.SURVEY_META?.('NPS');
  const META_NPS_MEDIO = window.SURVEY_META?.('NPS_MEDIO');

  // ── Anillos: la última medición de cada encuesta ──
  // Un anillo por encuesta con su periodo más reciente. El anillo se llena
  // sobre la escala real del NPS (-100 a +100: medio anillo es cero) y el
  // color sigue las metas del proyecto.
  const GRUPOS_ANILLOS = ['Estudiantes', 'Graduados y Egresados', 'Colaboradores y Empleadores'];

  function colorDeNps(valor) {
    if (valor == null) return 'var(--muted)';
    const f = window.SurveyFormatters || {};
    if (f.colorDeNps) return f.colorDeNps(valor);
    if (valor >= META_NPS) return 'var(--ulima-green)';
    return valor >= META_NPS_MEDIO ? 'var(--ulima-yellow)' : 'var(--ulima-red)';
  }

  // Posición en el anillo: -100 → 0 %, 0 → 50 %, +100 → 100 %.
  function llenadoDeNps(valor) {
    if (valor == null) return '0.00';
    const pct = (Number(valor) + 100) / 2;
    return Math.max(0, Math.min(100, pct)).toFixed(2);
  }

  // Métrica que más se movió (suba o baje) entre las dos del anillo. Pura y exportada para
  // poder probarla sin datos: {nombre, valor} o null si no hay con qué comparar.
  function metricasDeTendencia(medicion) {
    const m = medicion || {};
    const candidatas = [];
    if (m.delta != null) candidatas.push({ nombre: 'NPS', valor: m.delta });
    if (m.deltaCsat != null) candidatas.push({ nombre: 'Satisfacción', valor: m.deltaCsat });
    if (!candidatas.length) return null;
    return candidatas.reduce(function (mayor, c) {
      return Math.abs(c.valor) > Math.abs(mayor.valor) ? c : mayor;
    });
  }

  function tendenciaDe(medicion) {
    if (!medicion || medicion.nps == null) return '<span class="ring-tend pendiente">sin datos</span>';
    // Se comparan las dos medidas del anillo y se muestra la que más se movió, suba o baje:
    // la mayor bajada o la mayor subida. Si en el periodo anterior falta una de las dos, se
    // usa la que exista; si empatan, se queda el NPS (orden de la lista).
    const elegida = metricasDeTendencia(medicion);
    if (!elegida) return '<span class="ring-tend pendiente">primera medición</span>';
    const sube = elegida.valor > 0;
    const clase = sube ? 'sube' : 'baja';
    const signo = sube ? '▲ +' : '▼ ';
    // El texto va del color del aro (que es el del NPS de esa encuesta), no del sentido de la
    // flecha: verde si el NPS está en meta, ámbar en el rango medio, rojo por debajo.
    const color = colorDeNps(medicion.nps);
    return '<span class="ring-tend ' + clase + '" style="--c:' + color + '">' + elegida.nombre + ' ' + signo +
      fmtNum(elegida.valor, 2) + ' vs ' + _core.esc(medicion.anterior || '') + '</span>';
  }

  function anilloDeEncuesta(phase, medicion) {
    const esc2 = _core.esc;
    const hayDatos = !!(medicion && medicion.nps != null);
    if (!hayDatos) {
      return '<div class="ring pendiente">' +
        '<div class="ring-aro vacio">' +
          '<div class="ring-centro"><b class="sin-dato">—</b><i>NPS</i></div>' +
        '</div>' +
        '<span class="ring-nom">' + esc2(phase.name) + '</span>' +
        '<span class="ring-per">próximamente</span>' +
        '<span class="ring-satisf"><span class="ring-satisf-label">Satisfacción</span>' +
          '<span class="ring-barra"><i class="ring-relleno" style="--w:0%"></i></span>' +
          '<span class="sin-dato">—</span></span>' +
        tendenciaDe(medicion) +
      '</div>';
    }

    const color = colorDeNps(medicion.nps);
    const signo = medicion.nps > 0 ? '+' : '';
    const csatPct = medicion.csat == null ? '0.00' : medicion.csat.toFixed(2);
    const csatTexto = medicion.csat == null ? '—' : fmtNum(medicion.csat, 2) + ' %';
    const colorCsat = medicion.csat == null ? 'var(--muted)'
      : ((window.SurveyFormatters && window.SurveyFormatters.colorDeNivel)
        ? window.SurveyFormatters.colorDeNivel(medicion.csat)
        : (medicion.csat >= META_CSAT ? 'var(--ulima-green)'
          : medicion.csat >= META_CSAT_MEDIO ? 'var(--ulima-yellow)' : 'var(--ulima-red)'));
    const detalle = esc2(medicion.periodo || '') +
      (medicion.respuestas != null ? ' · ' + fmtNum(medicion.respuestas, 0) + ' encuestados' : '');

    return '<div class="ring">' +
      '<div class="ring-aro" style="--aro:conic-gradient(' + color + ' 0 ' + llenadoDeNps(medicion.nps) +
        '%, var(--ring-track) 0)">' +
        '<div class="ring-centro"><b class="ring-nps" style="--c:' + color + '">' + signo + fmtNum(medicion.nps, 2) + '</b><i style="--c:' + color + '">NPS</i></div>' +
      '</div>' +
      '<span class="ring-nom">' + esc2(phase.name) + '</span>' +
      '<span class="ring-per">' + detalle + '</span>' +
      '<span class="ring-satisf"><span class="ring-satisf-label" style="--c:' + colorCsat + '">SAT</span>' +
        '<span class="ring-barra"><i class="ring-relleno" style="--w:' + csatPct + '%; --c:' + colorCsat +
        '"></i></span><span class="ring-satisf-texto" style="--c:' + colorCsat + '">' + csatTexto + '</span></span>' +
      tendenciaDe(medicion) +
    '</div>';
  }

  function renderAnillos(mediciones, fases) {
    const porFase = {};
    (mediciones || []).forEach(function (m) { porFase[m.faseId] = m; });

    // Un ítem cuya página está en construcción en ESTA página no enseña su medición: el aro
    // va en gris, como el de un ítem sin datos. La regla es la misma que usa el menú.
    const disponibleEnEstaPagina = function (faseId) {
      const fn = window.__esFaseDeDashboard;
      return typeof fn === 'function' ? !!fn(faseId) : true;
    };

    const secciones = GRUPOS_ANILLOS.map(function (grupo) {
      const delGrupo = (fases || []).filter(function (p) { return !p.optional && p.grupo === grupo; });
      if (!delGrupo.length) return '';
      return '<div class="ring-grupo">' + _core.esc(grupo) + '</div>' +
        '<div class="ring-grid">' + delGrupo.map(function (p) {
          return anilloDeEncuesta(p, disponibleEnEstaPagina(p.id) ? porFase[p.id] : null);
        }).join('') + '</div>';
    }).join('');

    // El título y la frase de escalas van fuera de la tarjeta, con las mismas clases
    // que los títulos de sección del informe (barra de color + frase de apoyo).
    return '<section class="survey-section dash-seccion">' +
      '<h2 class="survey-section-title">' + window.svg('gauge', 16) + 'Última medición por grupo de encuestas</h2>' +
      '<p class="section-headline">Escala de satisfacción de 5 puntos (SAT) · ' +
        'Escala de percepción de 10 puntos (NPS)</p>' +
      '<div class="repo-card">' +
        /* flex-wrap:nowrap es imprescindible: el contenedor del portal trae
           "wrap" en fila, y en columna eso estiraba las tarjetas de anillo a
           349/532 px cuando su contenido mide 165. */
        '<div class="repo-card-inner apilado">' +
          secciones +
        '</div>' +
      '</div>' +
    '</section>';
  }

  let _renderToken = 0;

  async function renderDashboard() {
    // Las mediciones llegan por red; si mientras cargaba se pidió otro render,
    // este se descarta para no pisar el más reciente.
    const token = ++_renderToken;
    const mediciones = await _data.loadMedicionesDeEncuestas();
    if (token !== _renderToken) return;

    const PORTAL_PHASES = window.PORTAL_PHASES;

    const html =
      '<div class="main-inner">' +
        renderAnillos(mediciones, PORTAL_PHASES) +
      '</div>';

    $('mainContent').innerHTML = html;
  }

  // Tarjeta de metadatos del archivo (estilo web de referencia)
  // filename = periodo (ej. "2026-1"), nivel = "students/undergraduate" | "students/graduate"
  async function renderMetaCard(filename, nivel) {
    const svg = window.svg;
    const D = _data.getSurveyData() || {};
    const resumen = D.resumen || {};
    // El ZIP de datos y su peso son material de trabajo: solo para la vista de Dirección.
    const soloDireccion = (document.body && document.body.getAttribute('data-portal-variant')) === 'directores';

    const encuestados = resumen.encuestas != null ? fmtNum(resumen.encuestas, 0) + ' encuestados' : '';
    // Posgrado declara «Programa» en vez de «Carrera» y no tiene facultades: la barra se rotula
    // con lo que la encuesta mide de verdad. En el resto de encuestas el rótulo no cambia.
    const declaraPrograma = (function () {
      const decl = (D.filtros && D.filtros.preguntas) || [];
      if (!Array.isArray(decl)) return false;
      const fila = decl.filter(function (x) { return x && x.id === 'carrera'; })[0];
      return !!fila && String(fila.nombre || '').trim() === 'Programa';
    })();
    const singularPlural = function (n, uno, varios) { return Number(n) === 1 ? uno : varios; };
    const unidad = (_data && _data.unidad) ? _data.unidad()
      : { singular: declaraPrograma ? 'programa' : 'carrera', plural: declaraPrograma ? 'programas' : 'carreras' };
    // El Programa de Estudios Generales no es una carrera ni una facultad: en las encuestas
    // El Programa de Estudios Generales no es una carrera ni una facultad: en las encuestas
    // que lo incluyen se cuenta aparte y las otras dos cifras se descuentan, para no publicar
    // El Programa de Estudios Generales no es una carrera ni una facultad: cuando el catálogo
    // lo trae como una más (Docentes Pregrado) se cuenta aparte y se descuenta de las otras dos
    // cifras. Se decide por los datos, no por el número del ítem: en Personal No Docente hay una
    // dependencia que se llama igual y ahí NO se separa.
    const esElPrograma = function (v) { return /estudios generales/i.test(String(v)); };
    const listaCarreras = (D.filtros && D.filtros.carreras) || [];
    const listaFacultades = (D.filtros && D.filtros.facultades) || [];
    const programaEnFacultades = listaFacultades.some(esElPrograma);
    const hayGrupoPrograma = !!((resumen.grupos || {}).estudios_generales);
    const separaPrograma = programaEnFacultades;
    const hayPrograma = programaEnFacultades || hayGrupoPrograma;

    // Las cifras se cuentan, no se escriben: si el año trae 12, 14 o 15 carreras, se refleja.
    const totalCarreras = separaPrograma
      ? listaCarreras.filter(function (v) { return !esElPrograma(v); }).length
      : resumen.carreras;
    const totalFacultades = separaPrograma
      ? listaFacultades.filter(function (v) { return !esElPrograma(v); }).length
      : resumen.facultades;

    const rotuloCarrera = hayPrograma && !declaraPrograma
      ? singularPlural(totalCarreras, 'carrera', 'carreras')
      : singularPlural(totalCarreras, unidad.singular, unidad.plural);
    const carreras = totalCarreras != null ? fmtNum(totalCarreras, 0) + ' ' + rotuloCarrera : '';
    const programas = hayPrograma ? '1 programa' : '';
    const facultades = (!declaraPrograma && totalFacultades)
      ? fmtNum(totalFacultades, 0) + ' ' + singularPlural(totalFacultades, 'facultad', 'facultades')
      : '';

    // Fecha del JSON del periodo (resumen.fecha_fin); sin fallback hardcodeado
    let fechaItem = '';
    const fechaFin = resumen && resumen.fecha_fin;
    if (fechaFin) {
      const d = new Date(fechaFin + 'T00:00:00');
      if (!isNaN(d.getTime())) {
        fechaItem = '<span class="item">' + svg('clock', 12) +
          d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }) +
        '</span>';
      }
    }

    // Nombre del ZIP publicado en <nivel>/<periodo>/exports/. El ETL lo deriva del nombre del
    // CSV (lib/csv_exporter.py: data_<base>.zip) con el periodo en guiones bajos. Antes solo
    // distinguía graduados y todo lo demás pedía el ZIP de «estudiantil pregrado», así que en
    // docentes, no docentes y en 2026-1 / 2026-2 la descarga devolvía 404.
    const BASE_ZIP = {
      'students/undergraduate': 'data_encuesta_de_satisfacción_estudiantil_pregrado_',
      'students/postgraduate': 'data_encuesta_de_satisfacción_estudiantil_escuela_de_posgrado_',
      'students/graduate': 'data_encuesta_de_satisfacción_graduados_pregrado_',
      'facultystaff/undergraduate': 'data_encuesta_de_satisfacción_docente_pregrado_',
      'facultystaff/postgraduate': 'data_encuesta_de_satisfacción_docente_escuela_de_posgrado_',
      'nonfacultystaff': 'data_encuesta_de_satisfacción_no_docente_'
    };

    function zipFilename(nivel, periodo) {
      const base = BASE_ZIP[nivel] || BASE_ZIP['students/undergraduate'];
      return base + periodo.replace(/-/g, '_') + '.zip';
    }

    const zipName = zipFilename(nivel, filename);
    const zipUrl = './' + nivel + '/' + filename + '/exports/' + encodeURIComponent(zipName);

    // Tamaño y botón se resuelven con un HEAD al ZIP: si el archivo no está publicado no se
    // ofrece la descarga (antes el botón aparecía igual y llevaba a un 404).
    let sizeItem = '';
    let botonDescarga = '';
    if (soloDireccion) {
      try {
        const head = await fetch(zipUrl, { method: 'HEAD', cache: 'no-store' });
        if (head.ok) {
          const bytes = parseInt(head.headers.get('content-length') || '0', 10);
          if (bytes > 0) {
            const kb = (bytes / 1024).toFixed(1).replace('.', ',');
            sizeItem = '<span class="item"><span class="dot"></span>' + kb + ' KB</span>';
          }
          botonDescarga =
            '<a href="' + zipUrl + '" download="' + zipName + '" class="btn-download sin-subrayado">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" class="icono-svg"><path d="M12 15V3"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path></svg>Descargar' +
            '</a>';
        }
      } catch (e) { /* sin red: sin tamaño ni descarga */ }
    }

    return '<div class="file-meta-bar subir-8">' +
      '<span class="item filename texto-marca">' +
        svg('calendar', 14) +
        filename +
      '</span>' +
      (encuestados ? '<span class="item">' + svg('users', 12) + encuestados + '</span>' : '') +
      (carreras ? '<span class="item">' + svg('graduation-cap', 12) + carreras + '</span>' : '') +
      (programas ? '<span class="item">' + svg('book-open', 12) + programas + '</span>' : '') +
      (facultades ? '<span class="item">' + svg('landmark', 12) + facultades + '</span>' : '') +
      sizeItem +
      fechaItem +
      botonDescarga +
    '</div>';
  }

  window.SurveyPortalDashboard = {
    renderDashboard: renderDashboard,
    metricasDeTendencia: metricasDeTendencia,
    renderMetaCard: renderMetaCard
  };
})();
