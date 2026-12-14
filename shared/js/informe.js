/* ============================================================
   INFORME — Módulo único de la vista de encuesta (plan v3.1).
   Lo usa el portal: KPIs, distribuciones, hallazgos, top3 por
   categoría, radar, tabla detalle, visibilidad y cualitativo.
   Expone window.SurveyPortalSurvey (compatibilidad).
   Depende de SurveyPortalCore, SurveyPortalData,
   SurveyPortalFilters, SurveyPortalDashboard y SurveyPortalRadar.
   NOTA: showBarTooltip/hideBarTooltip usan un tooltip propio
   (#barTooltip.bar-tooltip) porque SurveyTooltip externo usa
   #tooltip.tooltip con estilos que no están en el portal.
   ============================================================ */
(function () {
  'use strict';

  var _core = window.SurveyPortalCore;
  var _data = window.SurveyPortalData;

  var _filters = window.SurveyPortalFilters;
  var _dashboard = window.SurveyPortalDashboard;
  var _dh = window.SurveyDOMHelpers;
  var esc = _core.esc;
  var fmtNum = _core.fmtNum;
  // Enteros sin separador de miles, igual que el resto del proyecto
  // (SurveyFormatters.formatInteger: 1000, no 1 000).
  var fmtInt = function (n) { return fmtNum(n || 0, 0); };
  var $ = _dh.$;
  // Pareja de TEXTO de un color de KPI: los tonos vivos no pasan WCAG AA como texto.
  var _fmt = window.SurveyFormatters || {};
  var textoDeKpi = _fmt.textoDeKpi || function (c) { return c; };

  // Texto visible de un contador de la escala del periodo: en posgrado la respuesta es
  // «Totalmente de acuerdo …», y el ETL lo publica en `escala.etiquetas`. Sin mapa, la clave.
  var ET = function (clave) { return window.SURVEY_ETIQUETA ? window.SURVEY_ETIQUETA(clave) : clave; };

  // Opciones de la vista: el portal las pasa al llamar a renderSurveyView
  // (`variante`), y si no llegan se deducen de la marca de la página.
  var _opciones = {};

  // Metas de satisfacción (desde constants.js, fuente canónica): `CSAT` es la meta
  // (verde) y `CSAT_MEDIO` el corte ámbar; por debajo de ese corte, rojo.
  const META_CSAT = window.SURVEY_META?.('CSAT');
  const META_CSAT_MEDIO = window.SURVEY_META?.('CSAT_MEDIO');

  // ── Las dos versiones del portal (pública y Dirección) ──
  // El ANÁLISIS CUALITATIVO (comentarios y sentimiento) solo se dibuja en la
  // versión que se despliega a la Dirección. La versión pública usa la MISMA
  // base y simplemente no pinta esa sección (ni aviso ni hueco).
  // La marca la pone la página (`data-portal-variant` en <body>); si no está,
  // se deduce del propio camino desde el que se sirve (`/directores...`).
  function esVersionDirectores() {
    if (_opciones.variante) return _opciones.variante !== 'publica';
    const marca = (document.body && document.body.getAttribute('data-portal-variant')) || '';
    if (marca) return marca === 'directores' || marca === 'dup';
    const camino = (window.location && window.location.pathname) || '';
    return /directores/i.test(camino);
  }


  // ── Top 3 por categoría (réplica index.html) ──
  // Grupos del dashboard: salen de los datos (la 'categoria' de cada dimensión, que
  // es el grupo del libro). Esta lista solo fija el orden y el título visible; si
  // aparece un grupo nuevo, se agrega solo al final.
  const GRUPOS_TOP3 = [
    { titulo: 'Académico', categoria: 'Académico' },
    { titulo: 'Servicios al Estudiante', categoria: 'Administrativo y Bienestar' },
    { titulo: 'Docencia', categoria: 'Docencia' },
    { titulo: 'Tecnología', categoria: 'Tecnología' },
    { titulo: 'Desarrollo Profesional', categoria: 'Desarrollo Profesional' },
    { titulo: 'Infraestructura', categoria: 'Infraestructura' },
    { titulo: 'Investigación', categoria: 'Investigación' },
    { titulo: 'Liderazgo y clima laboral', categoria: 'Liderazgo y clima laboral' },
    { titulo: 'Puesto de trabajo', categoria: 'Puesto de trabajo' }
  ];
  const SLUG_TOP3 = {
    'Académico': 'academico',
    'Administrativo y Bienestar': 'admin-bienestar',
    'Docencia': 'docencia',
    'Tecnología': 'tecnologia',
    'Desarrollo Profesional': 'desarrollo',
    'Infraestructura': 'infraestructura',
    'Investigación': 'investigacion',
    'Liderazgo y clima laboral': 'liderazgo',
    'Puesto de trabajo': 'puesto-trabajo'
  };

  // Cómo nombra cada encuesta a su satisfacción («con la Universidad»,
  // «con la Escuela de Posgrado»). Sale de scripts/config/encuestas.json: una
  // encuesta nueva se rotula al darse de alta, sin tocar este módulo.
  const ETIQUETA_CSAT = {
    'alumni/undergraduate': 'con la Universidad',
    'facultystaff/postgraduate': 'con la Escuela de Posgrado',
    'facultystaff/undergraduate': 'con la Universidad',
    'nonfacultystaff': 'con la Universidad',
    'students/graduate': 'con la Universidad',
    'students/postgraduate': 'con la Escuela de Posgrado',
    'students/undergraduate': 'con la Universidad',
  };

  function slugGrupo(nombre) {
    return String(nombre).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function chartIdDe(grupo) {
    return 'chart-' + (SLUG_TOP3[grupo] || slugGrupo(grupo));
  }

  function showBarTooltip(e, text) {
    let tip = document.getElementById('barTooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'barTooltip';
      tip.className = 'bar-tooltip';
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    tip.style.display = 'block';
    const x = e.clientX + 12;
    const y = e.clientY + 12;
    tip.style.left = (x + tip.offsetWidth > window.innerWidth ? e.clientX - tip.offsetWidth - 12 : x) + 'px';
    tip.style.top = (y + tip.offsetHeight > window.innerHeight ? e.clientY - tip.offsetHeight - 12 : y) + 'px';
  }

  function hideBarTooltip() {
    const tip = document.getElementById('barTooltip');
    if (tip) tip.style.display = 'none';
  }

  function initBarLabelTooltips(container) {
    const labels = container.querySelectorAll('.bar-label');
    labels.forEach(function (label) {
      label.dataset.full = label.textContent;
      const updateClipped = function () {
        const span = label.querySelector('.bar-label-text') || label;
        label._barClipped = span.scrollWidth > span.clientWidth + 1;
      };
      updateClipped();
      label.addEventListener('mousemove', function (e) {
        if (!label._barClipped) return;
        showBarTooltip(e, label.dataset.full);
      });
      label.addEventListener('mouseleave', hideBarTooltip);
      if (!window.__barTooltipResizeBound) {
        window.__barTooltipResizeBound = true;
        let t;
        window.addEventListener('resize', function () {
          clearTimeout(t);
          t = setTimeout(function () {
            document.querySelectorAll('.bar-item .bar-label').forEach(function (l) {
              const span = l.querySelector('.bar-label-text') || l;
              l._barClipped = span.scrollWidth > span.clientWidth + 1;
            });
          }, 150);
        });
      }
    });
  }

  function renderTop3Bars(containerId, data) {
    const container = $(containerId);
    if (!container) return;
    const visible = (data || []).filter(function (item) {
      // Se muestra toda dimensión publicada (incluidas las de 0 % de top 3 box:
      // tener respuestas negativas no es "no tener datos"). Las preguntas sin
      // ninguna respuesta ya no llegan en el JSON.
      return item && item.t3b_pct !== null && item.t3b_pct !== undefined;
    });
    container.innerHTML = visible.map(function (item, index) {
      const pct = item.t3b_pct;
      const barClass = pct >= META_CSAT ? 'high' : pct >= META_CSAT_MEDIO ? 'medium' : 'low';
      return '<div class="bar-item">' +
        '<div class="bar-label"><span class="bar-label-text">' + window.SurveyFormatters.formatDimensionName(item.dimension) + '</span></div>' +
        '<div class="bar-container">' +
          '<div class="bar-fill animated ' + barClass + '" style="--w:' + pct + '%; --delay:' + (index * 0.08) + 's">' +
            '<span class="bar-value">' + fmtNum(pct, 2) + ' %</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
    initBarLabelTooltips(container);
  }

  function renderTop3Cards(dims) {
    const source = dims || (_data.getSurveyData() && _data.getSurveyData().dims) || [];
    const presentes = {};
    source.forEach(function (d) { if (d && d.categoria) presentes[d.categoria] = true; });
    const grupos = GRUPOS_TOP3
      .filter(function (c) { return presentes[c.categoria]; })
      .concat(Object.keys(presentes)
        .filter(function (g) {
          return !GRUPOS_TOP3.some(function (c) { return c.categoria === g; });
        })
        .sort()
        .map(function (g) { return { titulo: g, categoria: g }; }));
    const contenedor = $('top3-cards');
    const usados = {};
    grupos.forEach(function (c) {
      // Si el grupo es nuevo, la tarjeta no está en el HTML: se crea al vuelo.
      if (!$(chartIdDe(c.categoria)) && contenedor) {
        const card = document.createElement('div');
        card.className = 'card';
        const titulo = document.createElement('div');
        titulo.className = 'card-title';
        titulo.textContent = c.titulo;
        const chart = document.createElement('div');
        chart.className = 'bar-chart';
        chart.id = chartIdDe(c.categoria);
        card.appendChild(titulo);
        card.appendChild(chart);
        contenedor.appendChild(card);
      }
      const data = source
        .filter(function (d) { return d.categoria === c.categoria; })
        .sort(function (a, b) { return b.t3b_pct - a.t3b_pct; });
      const id = chartIdDe(c.categoria);
      renderTop3Bars(id, data);
      const chartEl = $(id);
      if (!chartEl) return;
      usados[chartEl.id] = true;
      const card = chartEl.closest('.card');
      if (card) card.style.display = data.length ? '' : 'none';
    });
    // Las tarjetas de los grupos que esta vista no trae se ocultan.
    if (contenedor) {
      Array.prototype.forEach.call(contenedor.querySelectorAll('.bar-chart'), function (chart) {
        if (usados[chart.id]) return;
        const card = chart.closest('.card');
        if (card) card.style.display = 'none';
      });
    }
  }

  // `Math.round(-0.4)` devuelve -0: al pintarlo con el signo daba «+-0». Se normaliza.
  function enteroSinCeroNegativo(valor) {
    const n = Math.round(Number(valor) || 0);
    return n === 0 ? 0 : n;
  }

  function tablaFilaHtml(item) {
    const fmt = window.SurveyFormatters || {};
    // La columna se llama «Nivel de Satisfacción» en la vista pública (Top 2 Box) y «Top 3 Box»
    // en Dirección: la misma fila sirve para las dos, eligiendo el valor según la variante.
    const esPublico = (document.body && document.body.getAttribute('data-portal-variant')) === 'publica';
    // Rótulo de la primera columna (también lo usa la vista de tarjetas en móvil).
    const rotuloUnidad = (_data.unidad ? _data.unidad().etiqueta : 'Carrera');
    const csatValor = esPublico ? item.csat_pos : item.csat_score;
    const csatVs = esPublico ? item.vsPromPos : item.vsPromCsat;
    const csatVsEntero = enteroSinCeroNegativo(csatVs);
    const vsCsatTxt = csatVsEntero > 0
      ? '<span class="valor-sube">+' + fmt.formatInteger(csatVsEntero) + '</span>'
      : '<span class="valor-' + (csatVsEntero < 0 ? 'baja' : 'sube') + '">' + fmt.formatInteger(csatVsEntero) + '</span>';
    const npsVsEntero = enteroSinCeroNegativo(item.vsPromNps);
    const vsNpsTxt = npsVsEntero > 0
      ? '<span class="valor-sube">+' + fmt.formatInteger(npsVsEntero) + '</span>'
      : '<span class="valor-' + (npsVsEntero < 0 ? 'baja' : 'sube') + '">' + fmt.formatInteger(npsVsEntero) + '</span>';
    return '<tr>' +
      '<td data-rotulo="' + esc(rotuloUnidad) + '">' + esc(item.carrera) + '</td>' +
      '<td class="text-center" data-rotulo="Encuestados">' + fmt.formatInteger(item.encuestas) + '</td>' +
      '<td class="text-center celda-negrita" data-rotulo="Satisfacción">' + fmt.formatPercent(csatValor, 2) + '</td>' +
      '<td class="text-center" data-rotulo="Vs prom.">' + vsCsatTxt + '</td>' +
      '<td class="text-center celda-negrita" data-rotulo="Promotor neto">' + fmt.formatDecimal(item.nps_score, 2) + '</td>' +
      '<td class="text-center" data-rotulo="Vs prom.">' + vsNpsTxt + '</td>' +
    '</tr>';
  }

  // Las dos cabeceras «VS PROMEDIO (x %)» de la tabla de detalle deben partir igual: si al
  // estrecharse la ventana una manda la referencia a la segunda línea y la otra no, se fuerzan las
  // dos. (La altura de la celda no sirve para medirlo: todas las celdas de la fila crecen igual.)
  function igualarCabecerasPromedio() {
    const pares = [$('detalle-promedio-ref'), $('detalle-promedio-nps-ref')]
      .map(function (ref) { return ref ? { th: ref.closest('th'), ref: ref } : null; })
      .filter(Boolean);
    if (pares.length !== 2) return;
    pares.forEach(function (p) { p.th.classList.remove('dos-lineas'); });
    // Líneas reales del texto de la cabecera: el rango de nodos devuelve un rectángulo por línea.
    const lineas = function (p) {
      const rango = document.createRange();
      rango.selectNodeContents(p.th);
      const tops = new Set();
      Array.prototype.forEach.call(rango.getClientRects(), function (r) {
        tops.add(Math.round(r.top));
      });
      rango.detach && rango.detach();
      return tops.size || 1;
    };
    const conteo = pares.map(lineas);
    if (conteo[0] !== conteo[1]) {
      pares.forEach(function (p) { p.th.classList.add('dos-lineas'); });
    }
  }

  // ── Orden por columna ──────────────────────────────────────────────────────
  // Tres pasos por columna: de mayor a menor, de menor a mayor y vuelta al orden
  // natural (el que trae el cálculo de cada tabla). Solo en las tablas del informe:
  // la del bloque cualitativo no participa.
  const ORDEN = {
    detalle: { clave: '', dir: -1 },
    preguntas: { clave: '', dir: -1 },
    visibilidad: { clave: '', dir: -1 },
  };
  const COLADOR_TEXTO = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  const ID_TABLA = { detalle: 'tabla-detalle', preguntas: 'tabla-preguntas', visibilidad: 'tabla-visibilidad' };

  // `obtener(item, clave)` devuelve el valor a comparar de esa fila y columna.
  function ordenarPor(tabla, filas, obtener) {
    const estado = ORDEN[tabla];
    if (!estado || !estado.clave) return filas;
    return filas.slice().sort(function (a, b) {
      const va = obtener(a, estado.clave);
      const vb = obtener(b, estado.clave);
      const r = typeof va === 'string' ? COLADOR_TEXTO.compare(va, vb) : (Number(va) || 0) - (Number(vb) || 0);
      return r * estado.dir;
    });
  }

  function pintarFlechas(tabla) {
    const estado = ORDEN[tabla];
    if (!estado) return;
    const id = ID_TABLA[tabla] || tabla;
    document.querySelectorAll('#' + id + ' thead th[data-orden]').forEach(function (th) {
      const activa = th.getAttribute('data-orden') === estado.clave;
      th.setAttribute('aria-sort', activa ? (estado.dir === 1 ? 'ascending' : 'descending') : 'none');
      const flecha = th.querySelector('.th-flecha');
      if (flecha) flecha.textContent = activa ? (estado.dir === 1 ? '↑' : '↓') : '';
    });
  }

  function ciclarOrden(tabla, clave) {
    const estado = ORDEN[tabla];
    if (!estado) return;
    if (estado.clave !== clave) {
      estado.clave = clave;
      estado.dir = -1;               // primer clic: de mayor a menor
    } else if (estado.dir === -1) {
      estado.dir = 1;
    } else {
      estado.clave = '';             // tercer clic: orden natural
      estado.dir = -1;
    }
    if (tabla === 'detalle') renderTablaDetalle();
    else if (tabla === 'preguntas') renderPreguntas();
    else if (tabla === 'visibilidad') renderVisibilidad();
  }

  // Valor de cada columna de la tabla «detallado por …».
  function valorDetalle(item, clave, esPublico) {
    switch (clave) {
      case 'unidad': return item.carrera || '';
      case 'encuestados': return Number(item.encuestas) || 0;
      case 'nivel': return Number(esPublico ? item.csat_pos : item.csat_score) || 0;
      case 'nivel_vs': return Number(esPublico ? item.vsPromPos : item.vsPromCsat) || 0;
      case 'nps': return Number(item.nps_score) || 0;
      case 'nps_vs': return Number(item.vsPromNps) || 0;
      default: return 0;
    }
  }

  // Un solo manejador delegado: las tablas se repintan enteras al filtrar.
  document.addEventListener('click', function (evento) {
    const boton = evento.target.closest ? evento.target.closest('.survey-table thead .th-orden') : null;
    if (!boton) return;
    const th = boton.closest('th');
    const tabla = boton.closest('table');
    if (!th || !tabla) return;
    // El id del DOM no coincide con la clave del estado: se traduce.
    const nombre = Object.keys(ID_TABLA).find(function (k) { return ID_TABLA[k] === tabla.id; });
    if (!nombre) return;                 // la tabla del bloque cualitativo no participa
    const clave = th.getAttribute('data-orden');
    if (clave) ciclarOrden(nombre, clave);
  });

  function renderTablaDetalle() {
    const tbody = $('tbody-detalle');
    if (!tbody) return;
    const det = _data.getDetalleData();
    const fmt = window.SurveyFormatters || {};
    const esPublico = (document.body && document.body.getAttribute('data-portal-variant')) === 'publica';
    const refCsatEl = $('detalle-promedio-ref');
    if (refCsatEl) refCsatEl.textContent = '(' + fmt.formatDecimal(esPublico ? det.csatPosRef : det.csatRef, 2) + ' %)';
    const refNpsEl = $('detalle-promedio-nps-ref');
    if (refNpsEl) refNpsEl.textContent = '(' + fmt.formatDecimal(det.npsRef, 2) + ')';
    const filas = ordenarPor('detalle', det.rows, function (item, clave) {
      return valorDetalle(item, clave, esPublico);
    });
    tbody.innerHTML = filas.map(tablaFilaHtml).join('');
    igualarCabecerasPromedio();
    pintarFlechas('detalle');
  }

  // ── Nivel de satisfacción detallado (tabla por dimensión con distribución) ──
  // Réplica fiel de index (dashboard.js renderPreguntas): agrupa dimensiones.json
  // por dimensión, calcula Top 3 Box / Top 2 Box / Ponderado y pinta segmentos.
  function renderPreguntas() {
    const tbody = $('tbody-preguntas');
    if (!tbody) return;
    const g = window.__surveyFilter.preguntas || { fac: '', car: '', ciclos: '' };
    const rawCic = g.ciclos;
    // Normalizar array vacío a '' (igual que __applyFilter): un array vacío
    // en filtrarDatos filtra TODO (truthy en JS); '' o null = sin restricción.
    const ciclos = (Array.isArray(rawCic) && rawCic.length) ? rawCic : '';
    const raw = _data.getSurveyData().dimensiones_raw || [];
    const filtered = _data.filtrarDatos(raw, g.fac, g.car || _data.programasDelGrado(g.grado), ciclos);
    const dimMap = {};
    filtered.forEach((r) => {
      if (!dimMap[r.dimension]) {
        dimMap[r.dimension] = {
          categoria: r.categoria, totSat: 0, muySat: 0, sat: 0, insat: 0, totInsat: 0,
        };
      }
      dimMap[r.dimension].totSat += r['Totalmente satisfecho'] || 0;
      dimMap[r.dimension].muySat += r['Muy satisfecho'] || 0;
      dimMap[r.dimension].sat += r['Satisfecho'] || 0;
      dimMap[r.dimension].insat += r['Insatisfecho'] || 0;
      dimMap[r.dimension].totInsat += r['Totalmente insatisfecho'] || 0;
      dimMap[r.dimension].encuestas = (dimMap[r.dimension].encuestas || 0) + (r.total ?? r.count ?? 1);
    });

    // Escala de dos positivas (posgrado: acuerdo y satisfacción numérica): el «Top 3 Box» incluye
    // la respuesta neutra, así que la tabla se ordena y se colorea por la columna que se muestra
    // de verdad: en Dirección el «Top 2 Box» y en la portada el «Nivel de Satisfacción» (que en
    // estas escalas también es el Top 2 Box).
    const escalaDecl = (_data.getSurveyData().filtros || {}).escala || {};
    const dosPositivas = (escalaDecl.positivas || []).length === 2;
    const enPublico = (document.body && document.body.getAttribute('data-portal-variant')) === 'publica';
    const resaltaTop2 = !enPublico && dosPositivas;
    const nPosEscala = (window.SURVEY_POSITIVAS ? window.SURVEY_POSITIVAS() : []).length || 3;
    // Clave de orden = la columna de valor que ve el usuario.
    const claveOrden = (item) => parseFloat(
      enPublico
        ? (nPosEscala >= 3 ? item.top3box : item.top2box)
        : (resaltaTop2 ? item.top2box : item.top3box));

    // Lo que muestra la columna de valor (Nivel de Satisfacción o Top 3 Box).
    function posPctDe(item) {
      return nPosEscala >= 3 ? item.top3box : item.top2box;
    }

    const data = Object.entries(dimMap)
      .map(([dim, val]) => {
        const total = val.totSat + val.muySat + val.sat + val.insat + val.totInsat;
        const top3 = val.totSat + val.muySat + val.sat;
        const p1 = total > 0 ? (val.totSat / total) * 100 : 0;
        const p2 = total > 0 ? (val.muySat / total) * 100 : 0;
        const p3 = total > 0 ? (val.sat / total) * 100 : 0;
        const p4 = total > 0 ? (val.insat / total) * 100 : 0;
        const p5 = total > 0 ? (val.totInsat / total) * 100 : 0;
        return {
          dimension: dim,
          categoria: val.categoria,
          encuestas: val.encuestas || total,
          top3box: total > 0 ? ((top3 / total) * 100).toFixed(2) : '0.00',
          top2box: total > 0 ? (((val.totSat + val.muySat) / total) * 100).toFixed(2) : '0.00',
          ponderado: total > 0 ? (((5 * val.totSat + 4 * val.muySat + 3 * val.sat + 2 * val.insat + 1 * val.totInsat) / total) / 5 * 100).toFixed(2) : '0.00',
          totSat: val.totSat, muySat: val.muySat, sat: val.sat, insat: val.insat, totInsat: val.totInsat,
          total,
          pctTotSat: p1, pctMuySat: p2, pctSat: p3, pctInsat: p4, pctTotInsat: p5,
        };
      })
      // Regla: se lista toda dimensión con respuestas, aunque su top 3 box sea 0
      // (tener respuestas negativas no es "no tener datos"). Las preguntas sin
      // ninguna respuesta ya no llegan en el JSON.
      .filter((item) => item.total > 0 || item.encuestas > 0)
      .sort((a, b) => claveOrden(b) - claveOrden(a));

    // Orden por columna elegido por el usuario (la clave de cada columna tiene prefijo preg_).
    const filasPreguntas = ordenarPor('preguntas', data, function (item, clave) {
      switch (clave) {
        case 'preg_dim': return item.dimension || '';
        case 'preg_resp': return Number(item.encuestas) || 0;
        case 'preg_nivel': return Number(posPctDe(item));
        case 'preg_nivel_vs': return Number(posPctDe(item)) - Number(referenciaPreguntas);
        case 'preg_t2b': return Number(item.top2box) || 0;
        case 'preg_ponderado': return Number(item.ponderado) || 0;
        case 'preg_categoria': return item.categoria || '';
        default: return 0;
      }
    });

    const fmt = window.SurveyFormatters || {};
    const esc = _core.esc;
    // Referencia de «VS PROMEDIO»: la misma que usa la tabla «Detalle por …» (positivas de toda
    // la encuesta en la portada). Solo se pinta la columna en la portada pública.
    const detalleRefs = _data.getDetalleData();
    const referencia = enPublico ? detalleRefs.csatPosRef : detalleRefs.csatRef;
    const referenciaPreguntas = referencia;
    const refEl = $('preguntas-promedio-ref');
    if (refEl) {
      refEl.textContent = '(' + (fmt.formatDecimal ? fmt.formatDecimal(referencia, 2)
        : Number(referencia).toFixed(2).replace('.', ',')) + ' %)';
    }
    const fragment = document.createDocumentFragment();
    filasPreguntas.forEach((item) => {
      const tr = document.createElement('tr');
      const catCorta =
        item.categoria === 'Administrativo y Bienestar' ? 'Servicios' :
        item.categoria === 'Desarrollo Profesional' ? 'Desarrollo' :
        item.categoria;
      const calor = (valor) =>
        parseFloat(valor) >= META_CSAT ? 'heat-high' :
        parseFloat(valor) >= META_CSAT_MEDIO ? 'heat-medium' : 'heat-low';
      const heatClass = calor(item.top3box);
      const heatClassT2 = calor(item.top2box);

      // La primera columna de valores es «Nivel de Satisfacción» en la vista pública: usa las
      // etiquetas positivas de la escala del periodo (5+4+3 en texto, 5+4 en posgrado), igual
      // que la tarjeta KPI. En Dirección la columna es «Top 3 Box» y se añade «Top 2 Box».
      const posPct = nPosEscala >= 3 ? item.top3box : item.top2box;
      const pct = (valor) => fmt.formatPercent ? fmt.formatPercent(parseFloat(valor), 2) : valor + ' %';
      const score = (valor) => fmt.formatScore ? fmt.formatScore(parseFloat(valor), 2) : valor + ' %';

      const celdaMetrica = enPublico
        ? '<td class="text-center" data-rotulo="Nivel de Satisfacción"><span class="heatmap-cell ' + calor(posPct) + '">' + pct(posPct) + '</span></td>'
        : (resaltaTop2
          ? '<td class="text-center celda-negrita" data-rotulo="Top 3 Box">' + score(item.top3box) + '</td>' +
            '<td class="text-center" data-rotulo="Top 2 Box"><span class="heatmap-cell ' + heatClassT2 + '">' + pct(item.top2box) + '</span></td>'
          : '<td class="text-center" data-rotulo="Top 3 Box"><span class="heatmap-cell ' + heatClass + '">' + pct(item.top3box) + '</span></td>' +
            '<td class="text-center celda-negrita" data-rotulo="Top 2 Box">' + score(item.top2box) + '</td>');

      // Diferencia de la dimensión con el promedio de la encuesta, como en la tabla
      // «Detalle por …»: entero con signo y color (sube / baja).
      const deltaPromedio = parseFloat(posPct) - Number(referencia);
      const deltaTxt = enteroSinCeroNegativo(deltaPromedio);
      const celdaVsPromedio = enPublico
        ? '<td class="text-center" data-rotulo="Vs prom.">' +
          '<span class="' + (deltaTxt < 0 ? 'valor-baja' : 'valor-sube') + '">' +
          (deltaTxt > 0 ? '+' : '') + (fmt.formatInteger ? fmt.formatInteger(deltaTxt) : deltaTxt) +
          '</span></td>'
        : '';

      tr.innerHTML =
        '<td data-rotulo="Dimensión">' + (fmt.formatDimensionName ? fmt.formatDimensionName(item.dimension) : esc(item.dimension)) + '</td>' +
        // Respuestas: la base del porcentaje (las cinco etiquetas de la escala; sin «No utilizo»,
        // «No conozco» ni vacías). Solo en la portada pública: Dirección tiene sus propias
        // columnas (Top 3 Box, Top 2 Box, Ponderado).
        (enPublico ? '<td class="text-center" data-rotulo="Respuestas">' + (fmt.formatInteger ? fmt.formatInteger(item.total) : item.total) + '</td>' : '') +
        celdaMetrica +
        celdaVsPromedio +
        (MOSTRAR_PONDERADO ? '<td class="text-center celda-negrita" data-rotulo="Ponderado">' + score(item.ponderado) + '</td>' : '') +
        '<td class="text-center" data-rotulo="Categoría">' + esc(catCorta) + '</td>' +
        '<td data-rotulo="Distribución"><div class="distribution-bar animated">' +
          '<div class="distribution-segment csat-totsat" style="--w:' + item.pctTotSat + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctTotSat, 2) : '') + '" data-label="' + ET('Totalmente satisfecho') + '" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.totSat) : item.totSat) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.totSat, item.total) : '') + ')"></div>' +
          '<div class="distribution-segment csat-muysat" style="--w:' + item.pctMuySat + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctMuySat, 2) : '') + '" data-label="' + ET('Muy satisfecho') + '" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.muySat) : item.muySat) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.muySat, item.total) : '') + ')"></div>' +
          '<div class="distribution-segment csat-sat" style="--w:' + item.pctSat + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctSat, 2) : '') + '" data-label="' + ET('Satisfecho') + '" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.sat) : item.sat) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.sat, item.total) : '') + ')"></div>' +
          '<div class="distribution-segment csat-insat" style="--w:' + item.pctInsat + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctInsat, 2) : '') + '" data-label="' + ET('Insatisfecho') + '" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.insat) : item.insat) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.insat, item.total) : '') + ')"></div>' +
          '<div class="distribution-segment csat-totinsat" style="--w:' + item.pctTotInsat + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctTotInsat, 2) : '') + '" data-label="' + ET('Totalmente insatisfecho') + '" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.totInsat) : item.totInsat) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.totInsat, item.total) : '') + ')"></div>' +
        '</div></td>';
      // El globo sale al pasar el mouse por CUALQUIER punto de la CELDA de distribución
      // (no solo por la barrita de 16 px): dentro, se busca el tramo por la posición
      // horizontal, así los tramos de 1-2 px también se pueden consultar.
      const barraDist = tr.querySelector('.distribution-bar');
      const celdaDist = (barraDist && barraDist.closest('td')) || barraDist;
      if (barraDist && celdaDist) {
        const tramos = Array.prototype.slice.call(barraDist.querySelectorAll('.distribution-segment'));
        // El globo se resuelve en cada movimiento: así funciona aunque el módulo de
        // tooltip se cargue después de este script.
        const globoDist = function () { return window.SurveyTooltip; };
        celdaDist.addEventListener('mousemove', function (e) {
          if (!tramos.length) return;
          const ttp = globoDist();
          if (!ttp || !ttp.show) return;
          const caja = barraDist.getBoundingClientRect();
          const x = e.clientX - caja.left;
          let directo = null;
          let cercano = null;
          let distanciaMin = Infinity;
          for (let k = 0; k < tramos.length; k++) {
            const seg = tramos[k];
            const r = seg.getBoundingClientRect();
            const izq = r.left - caja.left;
            const der = r.right - caja.left;
            if (r.width > 0 && x >= izq && x < der) { directo = seg; break; }
            const d = x < izq ? izq - x : (x > der ? x - der : 0);
            if (d < distanciaMin) { distanciaMin = d; cercano = seg; }
          }
          const elegido = directo || cercano;
          if (elegido) ttp.show(e, elegido.dataset.label + ' — ' + elegido.dataset.pct, false);
        });
        celdaDist.addEventListener('mouseleave', function () {
          const ttp = globoDist();
          if (ttp && ttp.hide) ttp.hide();
        });
      }
      fragment.appendChild(tr);
    });
    tbody.replaceChildren();
    tbody.appendChild(fragment);
    pintarFlechas('preguntas');
  }

  // ── Visibilidad de Servicios (réplica index.html renderVisibilidad) ──
  function renderVisibilidad() {
    const g = window.__surveyFilter.visibilidad || { fac: '', car: '', ciclos: '' };
    const rawCic = g.ciclos;
    const ciclos = (Array.isArray(rawCic) && rawCic.length) ? rawCic : '';
    const raw = _data.getSurveyData().dimensiones_raw || [];
    const filtered = _data.filtrarDatos(raw, g.fac, g.car || _data.programasDelGrado(g.grado), ciclos);
    const dimMap = {};
    filtered.forEach((r) => {
      if (!dimMap[r.dimension]) dimMap[r.dimension] = { noConozco: 0, noUtilizo: 0, conoce: 0, encuestas: 0 };
      dimMap[r.dimension].noConozco += r['No conozco'] || 0;
      dimMap[r.dimension].noUtilizo += r['No utilizo'] || 0;
      dimMap[r.dimension].conoce += (r['Totalmente satisfecho'] || 0) + (r['Muy satisfecho'] || 0) + (r['Satisfecho'] || 0) + (r['Insatisfecho'] || 0) + (r['Totalmente insatisfecho'] || 0);
      dimMap[r.dimension].encuestas += (r.total ?? r.count ?? 0);
    });
    const data = Object.entries(dimMap)
      .filter(([, val]) => val.noConozco > 0 || val.noUtilizo > 0)
      .map(([dim, val]) => {
        const total = val.noConozco + val.noUtilizo + val.conoce;
        return {
          dimension: dim,
          encuestas: val.encuestas || val.noConozco + val.noUtilizo + val.conoce,
          noConozco: val.noConozco,
          noUtilizo: val.noUtilizo,
          conoce: val.conoce,
          pctNoConozco: total > 0 ? (val.noConozco / total) * 100 : 0,
          pctNoUtilizo: total > 0 ? (val.noUtilizo / total) * 100 : 0,
          pctConoce: total > 0 ? (val.conoce / total) * 100 : 0,
          total,
        };
      })
      .sort((a, b) => a.pctNoConozco + a.pctNoUtilizo - (b.pctNoConozco + b.pctNoUtilizo));

    const tbody = $('tbody-visibilidad');
    if (!tbody) return;
    const fmt = window.SurveyFormatters || {};
    const esc = _core.esc;
    const vis = visibilidadDeclarada(_data.getSurveyData());

    // Orden por columna (las de visibilidad se numeran vis_0, vis_1, …).
    const filasVisibilidad = ordenarPor('visibilidad', data, function (item, clave) {
      if (clave === 'vis_dim') return item.dimension || '';
      if (clave === 'vis_resp') return Number(item.encuestas) || 0;
      const m = /^vis_(\d+)$/.exec(clave);
      if (m) {
        const decl = vis[Number(m[1])];
        return decl ? Number(item[decl.pct]) || 0 : 0;
      }
      return 0;
    });
    const fragment = document.createDocumentFragment();
    filasVisibilidad.forEach((item) => {
      const tr = document.createElement('tr');
      const pctTxt = function (valor, base) {
        return (fmt.formatInteger ? fmt.formatInteger(valor) : valor) + ' (' +
          (fmt.formatDecimal ? fmt.formatDecimal(base, 2) : base) + ' %)';
      };
      const celdas = vis.map(function (v) {
        return '<td class="text-center" data-rotulo="' + esc(v.etiqueta) + '">' +
          pctTxt(item[v.campo], item[v.pct]) + '</td>';
      }).join('');
      const segmentos = vis.map(function (v) {
        return '<div class="visibility-segment ' + (v.clave === 'No conozco' ? 'no-conozco' : 'no-utilizo') +
          '" style="--w:' + item[v.pct] + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item[v.pct], 2) : '') +
          '" data-label="' + esc(v.etiqueta) + '" data-value="' + pctTxt(item[v.campo], item[v.pct]) + '"></div>';
      }).join('');
      tr.innerHTML =
        '<td data-rotulo="Dimensión">' + (fmt.formatDimensionName ? fmt.formatDimensionName(item.dimension) : esc(item.dimension)) + '</td>' +
        '<td class="text-center" data-rotulo="Respuestas">' + (fmt.formatInteger ? fmt.formatInteger(item.encuestas) : item.encuestas) + '</td>' +
        celdas +
        '<td data-rotulo="Distribución">' +
          '<div class="visibility-bar animated">' +
            segmentos +
            '<div class="visibility-segment conocido" style="--w:' + item.pctConoce + '%" data-pct="' + (fmt.formatPercent ? fmt.formatPercent(item.pctConoce, 2) : '') + '" data-label="Conozco / Utilizo" data-value="' + (fmt.formatInteger ? fmt.formatInteger(item.conoce) : item.conoce) + ' (' + (fmt.formatPctDecimal ? fmt.formatPctDecimal(item.conoce, item.total) : '') + ')"></div>' +
          '</div>' +
        '</td>';
      tr.querySelectorAll('.visibility-segment').forEach((seg) => {
        seg.addEventListener('mousemove', (e) => {
          const ttp = window.SurveyTooltip;
          if (ttp && ttp.show) ttp.show(e, seg.dataset.label + ' — ' + seg.dataset.pct, false);
        });
        seg.addEventListener('mouseleave', () => {
          const ttp = window.SurveyTooltip;
          if (ttp && ttp.hide) ttp.hide();
        });
      });
      fragment.appendChild(tr);
    });
    tbody.replaceChildren();
    tbody.appendChild(fragment);
    pintarFlechas('visibilidad');

    updateInsightAtencion(data);
  }

  // ── Insight "Oportunidad de mejora" (réplica index.html updateInsightAtencion) ──
  function updateInsightAtencion(data) {
    const insight = $('insight-atencion');
    if (!insight || !data.length) {
      if (insight) insight.innerHTML = 'Sin datos suficientes para el análisis.';
      return;
    }
    const g = window.__surveyFilter.visibilidad || {};
    const fac = g.fac, car = g.car, cic = g.ciclos;
    // Solo cuentan los contadores que la encuesta usa: «No conozco / No utilizo» o «No aplica».
    const vis = visibilidadDeclarada(_data.getSurveyData());
    const nombresVis = vis.map((v) => v.etiqueta).join(' o ');
    const pctVis = (d) => vis.reduce((s, v) => s + (d[v.pct] || 0), 0);
    const sorted = data.toSorted((a, b) => pctVis(b) - pctVis(a));
    const criticos = sorted.filter((d) => pctVis(d) >= 50);
    const moderados = sorted.filter((d) => {
      const sumVal = pctVis(d);
      return sumVal >= 25 && sumVal < 50;
    });
    const hayFiltro = fac || car || (Array.isArray(cic) ? cic.length > 0 : cic);
    const contexto = hayFiltro ? [fac, car, Array.isArray(cic) ? cic.join(', ') : cic].filter(Boolean).join(' · ') : '';
    const esc = _core.esc;
    const fmt = window.SurveyFormatters || {};
    const fmtP = (v) => fmt.formatDecimal(v, 2) + ' %';
    // «3,4 % · No aplica» o «0,0 % · No conozco + 0,8 % · No utilizo».
    const sufijoVis = (d) => vis.map((v) => fmtP(d[v.pct] || 0) + ' · ' + v.etiqueta).join(' + ');
    // formatDimensionName ya devuelve HTML escapado: no se vuelve a escapar.
    const fmtD = (d) => (fmt.formatDimensionName ? fmt.formatDimensionName(d) : esc(d));
    let txt = '';
    if (hayFiltro) {
      txt += '<strong class="rotulo-mayusculas">' + esc(contexto) + '</strong><br>';
      if (criticos.length) {
        txt += (criticos.length === 1 ? 'El servicio con <strong>menor visibilidad</strong> es' : 'Los servicios con <strong>menor visibilidad</strong> son') + ' ';
        txt += criticos
          .slice(0, 3)
          .map((d) => '<strong>' + fmtD(d.dimension) + '</strong> (' + sufijoVis(d) + ')')
          .join(', ');
        txt += '. En total, <strong>' + criticos.length + '</strong> de ' + data.length + ' dimensiones tienen más del 50 % de respuestas ' + nombresVis + '.';
      } else if (moderados.length) {
        txt += 'No hay servicios con un nivel crítico (>50 %). Las dimensiones con mayor oportunidad son ';
        txt += moderados
          .slice(0, 2)
          .map((d) => '<strong>' + fmtD(d.dimension) + '</strong> (' + sufijoVis(d) + ')')
          .join(' y ');
        txt += '.';
      } else {
        txt += 'Los servicios presentan niveles aceptables de visibilidad. Las dimensiones con mayor margen de mejora son ';
        txt += sorted
          .slice(0, 2)
          .map((d) => '<strong>' + fmtD(d.dimension) + '</strong> (' + sufijoVis(d) + ')')
          .join(' y ');
        txt += '.';
      }
    } else {
      if (sorted.length >= 2) {
        const [first, second] = sorted;
        txt += 'Las dimensiones <strong>' + fmtD(first.dimension) + '</strong> (' + sufijoVis(first) + ') y ';
        txt += '<strong>' + fmtD(second.dimension) + '</strong> (' + sufijoVis(second) + ') ';
        txt += 'son las que presentan <strong>menor visibilidad</strong>.';
        if (criticos.length) {
          txt += ' En total, <strong>' + criticos.length + '</strong> de ' + data.length + ' dimensiones superan el 50 % de respuestas ' + nombresVis + '.';
        }
      } else if (sorted.length === 1) {
        const [first] = sorted;
        txt += 'La dimensión <strong>' + fmtD(first.dimension) + '</strong> (' + sufijoVis(first) + ') es la que presenta <strong>menor visibilidad</strong>.';
      }
    }
    insight.innerHTML = txt;
  }


  // ── Titular de cada sección ────────────────────────────────────────────────
  // Una línea con el mensaje clave, calculada con lo que ya trae el JSON (sin IA).
  // Si falta el dato, el titular queda vacío y la sección se pinta como siempre.
  function esEncuestaDeProgramas(D) {
  // Posgrado declara la columna de agrupación como «Programa»; el resto, «Carrera».
  const decl = (D && D.filtros && D.filtros.preguntas) || [];
  if (!Array.isArray(decl)) return false;
  const fila = decl.filter(function (x) { return x && x.id === 'carrera'; })[0];
  return !!fila && String(fila.nombre || '').trim() === 'Programa';
}

  // La unidad de agrupación y la población encuestada salen del JSON (filtros.unidad y
  // filtros.sujeto), no de una palabra fija: Docentes Pregrado agrupa por «carrera o programa»,
  // Docentes Posgrado por «programa» y No Docentes por «dependencia».
  function unidadDe(D) {
    const F = (D && D.filtros) || {};
    if (F.unidad && F.unidad.etiqueta) return F.unidad;
    const esProg = esEncuestaDeProgramas(D);
    return {
      dimension: esProg ? 'Programa' : 'Carrera',
      etiqueta: esProg ? 'Programa' : 'Carrera',
      singular: esProg ? 'programa' : 'carrera',
      plural: esProg ? 'programas' : 'carreras',
      pregunta: ''
    };
  }

  function sujetoDe(D) {
    const s = (D && D.filtros && D.filtros.sujeto) || null;
    return (s && s.sujeto) ? s : { sujeto: 'los encuestados', verbo: 'están satisfechos' };
  }

  // «de la carrera», «del programa», «de la dependencia», «de la carrera o programa».
  function deUnidad(u) {
    if (u.singular === 'programa') return 'del programa';
    if (u.singular === 'dependencia') return 'de la dependencia';
    if (/^carrera o programa$/.test(u.singular)) return 'de la carrera o programa';
    return 'de la carrera';
  }

  // «el programa», «la carrera», «la dependencia»: para «conforme avanza …».
  function articuloUnidad(u) {
    return (u.singular === 'programa' ? 'el ' : 'la ') + u.singular;
  }

  // «de los estudiantes», «del personal no docente»: contrae «de + el».
  function deSujeto(sujeto) {
    const s = String(sujeto || '');
    return s.indexOf('el ') === 0 ? 'del ' + s.slice(3) : 'de ' + s;
  }

  // Contadores de visibilidad que usa la encuesta, con su texto visible: «No conozco / No
  // utilizo» en las de escala de texto y solo «No aplica» en Docente Posgrado, que responde
  // «NA = No aplica…» (el contador canónico sigue siendo «No utilizo»).
  function visibilidadDeclarada(D) {
    const esc = (D && D.filtros && D.filtros.escala) || {};
    const claves = (Array.isArray(esc.visibilidad) && esc.visibilidad.length)
      ? esc.visibilidad : ['No conozco', 'No utilizo'];
    const etiq = esc.visibilidad_etiquetas || {};
    const orden = ['No conozco', 'No utilizo'].filter(function (k) { return claves.indexOf(k) !== -1; });
    return (orden.length ? orden : claves).map(function (k) {
      return {
        clave: k,
        etiqueta: etiq[k] || k,
        campo: k === 'No conozco' ? 'noConozco' : 'noUtilizo',
        pct: k === 'No conozco' ? 'pctNoConozco' : 'pctNoUtilizo'
      };
    });
  }

function titulares(D, etiquetaNivel) {    const T = { ejecutivo: '', operativo: '', detallado: '', visibilidad: '', cualitativo: '' };
    const h = (D && D.hallazgos) || null;
    const plano = function (nombre) {
      const f = window.SurveyFormatters || {};
      const t = f.formatDimensionName ? f.formatDimensionName(nombre) : String(nombre);
      return String(t).replace(/<[^>]*>/g, '');
    };

    // Ejecutivo: satisfacción + NPS + cómo cambia en la carrera.
    // El CSAT sale del resumen (97,34), no del hallazgo redondeado (97).
    const rr = (D && D.resumen) || {};
    const csat = (rr.csat && rr.csat.score != null) ? Number(rr.csat.score)
      : (h && h.csat_pct != null ? Number(h.csat_pct) : null);
    // El NPS se muestra como en la nota («+66»), no con los decimales del KPI.
    const npsVal = (h && h.nps_score != null) ? Number(h.nps_score)
      : ((rr.nps && rr.nps.score != null) ? Number(rr.nps.score) : null);
    if (csat != null && npsVal != null) {
      const nps = (npsVal >= 0 ? '+' : '') + fmtNum(npsVal, 0);
      const tipo = (h && h.nps_tipo) ? ' (' + esc(h.nps_tipo) + ')' : '';
      const delta = h ? Math.abs(Number(h.delta) || 0) : 0;
      const cambia = (h && h.tendencia && delta)
        ? ' · ' + esc(h.tendencia) + ' ' + fmtNum(delta, 0) + (delta === 1 ? ' punto del inicio al final ' : ' puntos del inicio al final ')
        + deUnidad(unidadDe(D))
        : '';
      // «con la Universidad» / «con la Escuela de Posgrado»: cada encuesta nombra su
      // satisfacción; si la configuración no la trae, el titular queda como antes.
      const conQuien = etiquetaNivel ? ' ' + etiquetaNivel : '';
      T.ejecutivo = fmtNum(csat, 2) + ' % de satisfacción' + conQuien + ' · NPS ' + nps + tipo + cambia;
    }

    // Operativo y Detallado: conteo por umbral sobre las dimensiones publicadas.
    const dims = (D && D.dims) || [];
    const porDim = {};
    dims.forEach(function (d) {
      if (d && d.dimension && d.t3b_pct != null && porDim[d.dimension] == null) {
        porDim[d.dimension] = Number(d.t3b_pct);
      }
    });
    const valores = Object.keys(porDim).map(function (k) { return { dimension: k, pct: porDim[k] }; });
    if (valores.length) {
      const fortaleza = valores.filter(function (d) { return d.pct >= META_CSAT; });
      const atencion = valores.filter(function (d) { return d.pct < META_CSAT_MEDIO; })
        .sort(function (a, b) { return a.pct - b.pct; });
      const nombres = atencion.slice(0, 2).map(function (d) {
        return plano(d.dimension) + ' (' + fmtNum(d.pct, 2) + ' %)';
      }).join(' y ');
      T.operativo = fortaleza.length + ' dimensiones en fortaleza (≥ ' + META_CSAT + ' %)' +
        (atencion.length
          ? '; ' + atencion.length + ' por debajo de ' + META_CSAT_MEDIO + ' %: ' + nombres
          : '; ninguna por debajo de ' + META_CSAT_MEDIO + ' %');
      const adecuado = valores.length - fortaleza.length - atencion.length;
      T.detallado = valores.length + ' dimensiones publicadas: ' + fortaleza.length + ' en fortaleza, ' +
        adecuado + ' en adecuado y ' + atencion.length + ' en atención';
    }

    // Visibilidad: cuánto pesa «No conozco / No utilizo» (o «No aplica») en las respuestas.
    const raw = (D && D.dimensiones_raw) || [];
    if (raw.length) {
      const vis = visibilidadDeclarada(D);
      let ocultas = 0, sat = 0;
      raw.forEach(function (row) {
        vis.forEach(function (v) { ocultas += row[v.clave] || 0; });
        sat += (row['Totalmente satisfecho'] || 0) + (row['Muy satisfecho'] || 0) + (row['Satisfecho'] || 0) +
          (row['Insatisfecho'] || 0) + (row['Totalmente insatisfecho'] || 0);
      });
      const total = ocultas + sat;
      if (total > 0) {
        const nombres = vis.map(function (v) { return v.etiqueta; }).join(' o ');
        T.visibilidad = fmtNum((ocultas / total) * 100, 2) + ' % de las respuestas son ' + nombres;
      }
    }

    // Cualitativo: volumen, tono y tema con más comentarios.
    const s = (D && D.sentimiento) || null;
    const rs = (s && s.resumen) || null;
    if (rs && rs.total_analizados) {
      const d = rs.distribucion_sentimiento || {};
      const pos = d.positivo || 0;
      const total = (pos + (d.neutro || 0) + (d.negativo || 0)) || rs.total_analizados;
      if (total > 0) {
        const Rc = D && D.resumen_cualitativo;
        const frasesCuali = (Rc && Rc.resumen && Rc.resumen.frases) || rs.total_analizados;
        const encuestados = (D && D.resumen && D.resumen.encuestas) || total;
        const nuc = (Rc && Rc.nucleos && Rc.nucleos[0]) ? Rc.nucleos[0].dimension : '';
        T.cualitativo = fmtInt(encuestados) + ' encuestados, ' + fmtInt(frasesCuali) +
          ' frases analizadas · ' + fmtNum((pos / total) * 100, 2) + ' % positivas' +
          (nuc ? ' · dimensión principal: ' + esc(nuc) : '');
      }
    }
    return T;
  }

    // El «Promedio Ponderado» solo se publica en la página que lo pide expresamente con
    // `data-portal-ponderado="1"` (dpa.html). En el resto se oculta de la pantalla —KPI y
    // tablas—, aunque el cálculo sigue en los JSON y el asistente lo puede citar.
    const MOSTRAR_PONDERADO =
      !!document.body && document.body.getAttribute('data-portal-ponderado') === '1';

  async function renderSurveyView(opciones) {
    if (opciones) _opciones = Object.assign({}, _opciones, opciones);
    const op = opciones || {};
    const svg = window.svg;
    const ICONS = window.ICONS;
    // Variante de la página: decide qué se muestra en público y qué solo en Dirección.
    const varianteVista = (document.body && document.body.getAttribute('data-portal-variant')) || 'publica';
    const esPublico = varianteVista === 'publica';
    const esDireccion = varianteVista === 'directores';
    const D = _data.getSurveyData();
    if (!D || !D.resumen) {
      // Sin datos no se puede pintar el dashboard. Se registra el motivo y se
      // deja lo que ya haya en pantalla (portal.js muestra "en construccion"),
      // en lugar de lanzar una excepcion que congelaba el indicador de carga.
      console.error('[portal] renderSurveyView sin datos: no se renderiza el dashboard.');
      return;
    }
    const nivel = op.nivel || _data.nivelDeFase(window.state.activePhaseId);
    const T = titulares(D, (nivel && ETIQUETA_CSAT[nivel]) || '');
    const r = D.resumen;
    const metaCardHtml = await _dashboard.renderMetaCard(op.archivo || window.state.activeFile, nivel);
    window.__surveyFilter = window.__surveyFilter || {
      top3: { fac: '', car: '', ciclos: [] },
      radar: { fac: '', car: '', ciclos: [], cats: [] },
      preguntas: { fac: '', car: '', ciclos: [] },
      detalle: { fac: '', ciclos: [] },
      visibilidad: { fac: '', car: '', ciclos: [] }
    };

    // KPIs ejecutivos: nombre arriba, valor en medio y comparativa con el periodo anterior.
    // La comparativa sale del resumen del periodo previo que adjunta portal-data (D.anterior);
    // si no hay anterior, la línea dice «Primera medición».
    const anterior = (D.anterior && D.anterior.resumen) || null;
    const periodoAnterior = D.anterior ? (D.anterior.periodo || '') : '';
    const deltaDe = function (actual, previo) {
      if (actual == null || previo == null) return null;
      const a = Number(actual);
      const p = Number(previo);
      if (!isFinite(a) || !isFinite(p)) return null;
      return Math.round((a - p) * 100) / 100;
    };
    // El bloque ejecutivo se redibuja desde otra función: se deja a mano el resumen del
    // periodo anterior para poder comparar también cuando hay filtro.
    window.__anteriorResumen = anterior || null;
    const campoAnterior = function (clave, campo) {
      const bloque = anterior && anterior[clave];
      return bloque && bloque[campo] != null ? bloque[campo] : null;
    };
    const lineaTendencia = function (delta) {
      if (delta == null) {
        return '<p class="survey-kpi-tend pendiente">Primera medición</p>';
      }
      const sube = delta > 0;
      return '<p class="survey-kpi-tend ' + (sube ? 'sube' : 'baja') + '">' +
        (sube ? '▲ +' : '▼ ') + fmtNum(delta, 2) +
        (periodoAnterior ? ' vs ' + esc(periodoAnterior) : '') + '</p>';
    };
    // «Nivel de Satisfacción» (vista pública) es el CSAT de la escala del periodo: en posgrado
    // son 5+4 (Top 2 Box). La vista de Dirección muestra además el Top 3 Box real (5+4+3), que
    // en las escalas de dos positivas NO es el mismo número.
    const csatTop3 = (r.csat.top3_pct != null) ? r.csat.top3_pct : r.csat.score;
    // Semáforo por valor, igual que el anillo y la barra del Dashboard: solo se colorea
    // la tarjeta que equivale al «Nivel de Satisfacción» (T3B con 3 opciones positivas,
    // T2B con 2) y el NPS. El resto de tarjetas va en el gris de Empleabilidad.
    const GRIS = 'var(--kpi-neutro)';
    const colorNivel = (_fmt.colorDeNivel) || function () { return GRIS; };
    const colorNps = (_fmt.colorDeNps) || function () { return GRIS; };
    const nPositivas = (window.SURVEY_POSITIVAS ? window.SURVEY_POSITIVAS() : []).length || 3;
    const resaltaT3B = !esDireccion || nPositivas >= 3;
    /**
     * Las tarjetas del ejecutivo. Sin argumento usan las cifras publicadas del periodo; con
     * `datos` (filtro del bloque activo) se recalculan sobre ese subconjunto y se omiten las
     * que no se pueden recalcular por unidad (grupos, empleabilidad) y la comparación anual.
     */
    /** Icono de la tarjeta: mezcla el ESTADO (el color, que sale del valor frente a la meta)
     *  con la VARIACIÓN frente al periodo anterior.
     *  · gris (sin meta que juzgar): solo la dirección, en gris; sin datos, check.
     *  · verde: sube → flecha que sube · se mantiene → check · baja → alerta.
     *  · rojo: baja → flecha que baja · sube o se mantiene → alerta.
     *  · ámbar: siempre alerta (no se celebra ni se condena a medias).
     *  · primera medición (sin comparación) se trata como «se mantiene». */
    const estadoDeColor = function (color) {
      const c = String(color || '').toLowerCase();
      if (c.indexOf('kpi-neutro') !== -1) return 'gris';
      if (c.indexOf('ulima-red') !== -1) return 'rojo';
      if (c.indexOf('ulima-green') !== -1) return 'verde';
      return 'ambar';
    };
    const iconoDeTendencia = function (delta, color, sube, baja) {
      const estado = estadoDeColor(color);
      const sinCambio = delta == null || !isFinite(Number(delta)) || Number(delta) === 0;
      // El gris no juzga: cuenta la dirección y nunca avisa de nada.
      if (estado === 'gris') return sinCambio ? 'check-circle' : (Number(delta) > 0 ? sube : baja);
      if (sinCambio) return estado === 'verde' ? 'check-circle' : 'alert-circle';
      const subeDeVerdad = Number(delta) > 0;
      if (estado === 'verde') return subeDeVerdad ? sube : 'alert-circle';
      if (estado === 'rojo') return subeDeVerdad ? 'alert-circle' : baja;
      return 'alert-circle';
    };
    const tarjetasKpi = function (datos) {
      const filtrado = !!datos;
      const nivel = filtrado ? datos.csat.score : (esDireccion ? csatTop3 : r.csat.score);
      const t2b = filtrado ? datos.csat.t2b_pct : r.csat.t2b_pct;
      const npsVal = filtrado ? datos.nps.score : r.nps.score;
      // Con filtro la comparación sale del mismo subconjunto del periodo anterior (si ese
      // periodo publicó los agregados por unidad); si no, del resumen anual de siempre.
      const ant = (filtrado && datos && datos.previo) ? datos.previo : anterior;
      const campoAnt = function (bloque, campo) {
        const b = ant && ant[bloque];
        return b && b[campo] != null ? b[campo] : null;
      };
      const valorNivel = esDireccion && !filtrado ? csatTop3 : nivel;
      const deltaNivel = deltaDe(valorNivel, esDireccion && !filtrado
        ? campoAnt('csat', 'top3_pct') : campoAnt('csat', 'score'));
      const deltaT2b = deltaDe(t2b, campoAnt('csat', 't2b_pct'));
      const deltaNps = deltaDe(npsVal, campoAnt('nps', 'score'));
      const deltaPonderado = deltaDe(filtrado ? (datos && datos.csat.ponderado) : r.csat.ponderado,
        campoAnt('csat', 'ponderado'));
      // Con filtro se usa el índice del subconjunto; solo si ese periodo no publica el
      // desglose se cae a la cifra del periodo (y la tarjeta lo advierte).
      const empleoFiltrado = filtrado && datos ? datos.empleabilidad : null;
      const empleoValor = empleoFiltrado ? empleoFiltrado.score : (r.empleabilidad && r.empleabilidad.score);
      const deltaEmpleo = deltaDe(empleoValor,
        (filtrado && datos && datos.previo && datos.previo.empleabilidad)
          ? datos.previo.empleabilidad.score : campoAnt('empleabilidad', 'score'));
      // El color es el mismo que pinta la tarjeta: se calcula una vez y lo usan el valor y el icono.
      const colorNivelDelNivel = esDireccion
        ? (resaltaT3B ? colorNivel(nivel) : GRIS)
        : colorNivel(nivel);
      const colorT2b = resaltaT3B ? GRIS : colorNivel(t2b);
      const colorEmpleo = (empleoValor != null) ? colorNivel(empleoValor) : GRIS;
      const lista = [
        { clave: 'nivel', label: esDireccion ? 'Top 3 Box' : 'Nivel de Satisfacción',
          value: fmtNum(nivel, 2) + ' %',
          color: colorNivelDelNivel,
          icon: iconoDeTendencia(deltaNivel, colorNivelDelNivel, 'trending-up', 'trending-down'),
          delta: deltaNivel }
      ];
      if (!esPublico) {
        lista.push({ clave: 'top2', label: 'Top 2 Box', value: fmtNum(t2b, 2) + ' %',
          color: colorT2b,
          icon: iconoDeTendencia(deltaT2b, colorT2b, 'gauge-right', 'gauge-left'),
          delta: deltaT2b });
        if (MOSTRAR_PONDERADO) {
          const pond = filtrado && datos ? datos.csat.ponderado : r.csat.ponderado;
          lista.push({ clave: 'ponderado', label: 'Promedio Ponderado', value: fmtNum(pond, 2) + ' %',
            color: GRIS,
            icon: iconoDeTendencia(deltaPonderado, GRIS, 'balance-up', 'balance-down'),
            delta: deltaPonderado });
        }
      }
      // La empleabilidad se mide una vez por periodo (no por unidad): con filtro se mantiene
      // la cifra del periodo, y la propia línea lo advierte.
      if (empleoValor != null) {
        lista.push({ clave: 'empleabilidad', label: 'Índice de Empleabilidad',
          value: fmtNum(empleoValor, 2) + ' %',
          color: colorEmpleo,
          icon: iconoDeTendencia(deltaEmpleo, colorEmpleo, 'briefcase-up', 'briefcase-down'),
          delta: deltaEmpleo,
          nota: (!filtrado || empleoFiltrado) ? '' : 'periodo completo' });
      }
      // Cierra la fila: el Índice Promotor Neto va siempre al final.
      lista.push({ clave: 'nps', label: 'Índice Promotor Neto', value: fmtNum(npsVal, 2),
        color: colorNps(npsVal),
        icon: iconoDeTendencia(deltaNps, colorNps(npsVal), 'bar-chart-up', 'bar-chart-down'),
        delta: deltaNps });
      return lista;
    };
    const htmlDeTarjetas = function (lista) {
      return lista.map(k =>
        '<div class="survey-kpi" data-kpi="' + k.clave + '" style="--kpi-color:' + k.color +
          '; --kpi-texto:' + textoDeKpi(k.color) + ';">' +
          '<div class="survey-kpi-bar-top"></div>' +
          '<div class="survey-kpi-body">' +
            '<p class="survey-kpi-label">' + k.label + '</p>' +
            '<p class="survey-kpi-value">' + k.value + '</p>' +
            (k.sinTendencia ? '' : lineaTendencia(k.delta)) +
            (k.nota ? '<span class="survey-kpi-nota">' + k.nota + '</span>' : '') +
          '</div>' +
          '<div class="survey-kpi-icon">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" class="icono-svg">' + ICONS[k.icon] + '</svg>' +
          '</div>' +
        '</div>'
      ).join('');
    };
    // Si hay un filtro puesto (al cambiar de periodo o de ítem), las tarjetas se pintan
    // directamente con el subconjunto: pintar el total y repintar costaba dos pasadas.
    const datosKpi = conteosDelBloqueKpi(seleccionDeGrupo('kpi'));
    const kpiHtml = htmlDeTarjetas(tarjetasKpi(datosKpi || undefined));
    // Se guarda para el redibujo cuando cambie el filtro del bloque.
    window.__pintarKpiEjecutivo = function (datos) {
      return htmlDeTarjetas(datos ? tarjetasKpi(datos) : tarjetasKpi());
    };

    // Filtros (3 grupos independientes + preguntas)
    const filtroTop3Html = _filters.buildFiltroHtml('top3');
    const filtroRadarHtml = _filters.buildFiltroHtml('radar');
    const filtroPreguntasHtml = _filters.buildFiltroHtml('preguntas');
    const filtroDetalleHtml = _filters.buildFiltroHtml('detalle');
    const filtroVisibilidadHtml = _filters.buildFiltroHtml('visibilidad');
    // El grupo «cuali» no existía: se registra antes de construir su barra de filtros.
    (function () {
      window.__surveyFilter = window.__surveyFilter || {
        top3: { fac: '', car: '', ciclos: [] },
        radar: { fac: '', car: '', ciclos: [], cats: [] },
        preguntas: { fac: '', car: '', ciclos: [] },
        detalle: { fac: '', ciclos: [] }
      };
      window.__surveyFilter.cuali = window.__surveyFilter.cuali || { fac: '', car: '', ciclos: [] };
      // Los gráficos de composición y matriz llevan su propia barra de filtros.
      window.__surveyFilter.cualiComp = window.__surveyFilter.cualiComp || { fac: '', car: '', ciclos: [] };
      // El bloque de KPI y sus dos distribuciones llevan su propia barra.
      window.__surveyFilter.kpi = window.__surveyFilter.kpi || { fac: '', car: '', ciclos: [] };
    })();
    const filtroCualiHtml = _filters.buildFiltroHtml('cuali');
  const filtroCualiCompHtml = _filters.buildFiltroHtml('cualiComp');

    // ── DISTRIBUCIONES CSAT / NPS ──
      // Cada distribución va dentro de su tarjeta, con el título adentro (como «Prioridades
      // por dimensión»), y las dos juntas cierran el bloque del ejecutivo.
      // Cada distribución va en su propia sección, una debajo de la otra, con el título
      // dentro de su tarjeta (como «Prioridades por dimensión»).
      const distribucionesHtml =
        '<section class="survey-section">' +
          '<div class="cuali-card distribucion-card">' +
            '<h4 class="cuali-titulo">Distribución del Nivel de Satisfacción · SAT</h4>' +
            '<div class="csat-distribution">' +
              '<div class="csat-bar" id="csat-bar"></div>' +
              '<div class="legend" id="csat-legend"></div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="survey-section">' +
          '<div class="cuali-card distribucion-card">' +
            '<h4 class="cuali-titulo">Distribución del Índice Promotor Neto · NPS</h4>' +
            '<div class="csat-distribution">' +
              '<div class="csat-bar" id="nps-bar"></div>' +
              '<div class="legend" id="nps-legend"></div>' +
            '</div>' +
          '</div>' +
        '</section>';

    // ── Top 3 por categoría (réplica index.html) ──
    // Una tarjeta por grupo del libro; las que no tengan datos se ocultan solas.
    const top3CardsHtml = '<div class="grid-2" id="top3-cards">' +
      GRUPOS_TOP3.map(c =>
        '<div class="card"><div class="card-title">' + esc(c.titulo) + '</div>' +
        '<div class="bar-chart" id="' + chartIdDe(c.categoria) + '"></div></div>'
      ).join('') +
      '</div>';

    // ── Análisis Cualitativo ──
    // Solo se dibuja en la versión de Dirección y solo si hay comentarios que analizar:
    // sin respuestas de texto la sección no tiene nada que contar (2025-2 tiene la pregunta
    // pero ninguna respuesta, y Estudiantes Posgrado no tiene la pregunta).
    // `UNIDAD_DECL` se declara aquí porque la sección cualitativa ya la usa en sus cabeceras.
    const UNIDAD_DECL = unidadDe(D);
    // Texto del desplegable del explorador cuando no hay filtro: «Todas las carreras»,
    // «Todos los programas», «Todas las dependencias»…
    const pluralUnidad = String(UNIDAD_DECL.plural || 'carreras');
    const VACIO_UNIDAD = ({
      carreras: 'Todas las carreras',
      programas: 'Todos los programas',
      dependencias: 'Todas las dependencias',
      'carreras o programas': 'Todas las carreras o programas',
    }[String(UNIDAD_DECL.plural || 'carreras').toLowerCase()]) || ('Todas las ' + pluralUnidad);
    const esDirectores = esVersionDirectores();
    const hayCualitativo = !!((D.sentimiento && D.sentimiento.resumen
      && (D.sentimiento.resumen.total_con_comentario || 0) > 0));
    // Aviso de revisión: comentarios que mencionan expresiones de riesgo. No es un filtro:
    // el comentario sigue en su sitio y cuenta igual. Solo se pide que alguien lo lea.
    // El aviso de revisión es exclusivo de dpa.html: la página lo pide con data-portal-alertas.
    const pideAlertas = !!(document.body && document.body.getAttribute('data-portal-alertas') === '1');
    const casosAlerta = (pideAlertas && D.alertas && Array.isArray(D.alertas.casos)) ? D.alertas.casos : [];
    const avisoRevision = casosAlerta.length ? `
      <details class="alerta-revision" id="alerta-revision">
        <summary class="alerta-revision-titulo">
          <span class="alerta-revision-marca">${casosAlerta.length}</span>
          ${casosAlerta.length === 1 ? 'comentario requiere revisión' : 'comentarios requieren revisión'}
        </summary>
        <p class="alerta-revision-ayuda">Estos comentarios mencionan expresiones de riesgo. No se han
          filtrado ni reclasificado: siguen contando como cualquier otro. Conviene que alguien los lea.</p>
        ${casosAlerta.map(c => `
          <div class="alerta-revision-caso">
            <p class="alerta-revision-texto">«${esc(c.texto)}»</p>
            <p class="alerta-revision-datos">${esc((c.motivos || []).join(' · '))}
              ${c.carrera ? ' · ' + esc(c.carrera) : ''}${c.ciclo ? ' · ' + esc(c.ciclo) : ''}
              ${c.nps_score !== null && c.nps_score !== undefined ? ' · NPS ' + c.nps_score : ''}
              ${c.sentimiento ? ' · ' + esc(c.sentimiento) : ''}</p>
          </div>`).join('')}
      </details>` : '';

    const seccionCualitativa = `
    <section class="survey-section" id="cualitativo-section">
      <h3 class="survey-section-title">${svg('message-square', 16)}Análisis Cualitativo</h3>
      ${T.cualitativo ? '<p class="section-headline">' + T.cualitativo + '</p>' : ''}

      ${avisoRevision}

      <h3 class="survey-subsection-title">Composición y Matriz de sentimiento</h3>
            <div class="cuali-filtro">${filtroCualiCompHtml}</div>
            <div class="cuali-graficos">
<div class="card cuali-grafico-card">
        <div class="cuali-cabecera">
          <h4 class="cuali-titulo">Composición por categoría</h4>
          <p class="cuali-ayuda" id="cuali-ayuda-composicion">Cada categoría agrupa sus dimensiones: a la
            izquierda el porcentaje de frases negativas, a la derecha el de positivas, y al final el número
            de frases. Ordenado de más a menos volumen. Solo se dibujan las categorías con ${MINIMO_FRASES}
            frases o más. Si el globo dice dónde mirar, esta tabla dice cómo está repartido el conjunto.</p>
        </div>
        <div id="cuali-barras"></div>
      </div>

<div class="card cuali-grafico-card">
        <div class="cuali-cabecera">
          <h4 class="cuali-titulo">Matriz de sentimiento por intensidad</h4>
          <p class="cuali-ayuda" id="cuali-ayuda-matriz">Cruza el sentimiento con la fuerza con la que
            está escrita cada frase. Aquí la intensidad sirve para matizar, no para separar: la mayoría de
            las frases se concentra en los niveles 2 y 3, así que como eje no distingue. Por eso se lee como
            detalle y no como coordenada.</p>
        </div>
        <div id="cuali-matriz-intensidad"></div>
      </div>

      
      </div>

      <h3 class="survey-subsection-title">Sentimiento por dimensión</h3>
      <div class="cuali-filtro">${filtroCualiHtml}</div>
      <div class="cuali-grid">
        <div class="cuali-card">
          <div class="cuali-cabecera">
            <h4 class="cuali-titulo">Prioridades por dimensión</h4>
            <p class="cuali-ayuda" id="cuali-ayuda-prioridades">Cada globo es una dimensión, haz clic en él para ver los comentarios tal como los escribieron. Solo se dibujan las dimensiones con ${MINIMO_FRASES} frases o más. Para más detalle consultar la tabla <strong>Búsqueda de comentarios</strong></p>
          </div>
          <div id="cuali-matriz"></div>
          <div class="cuali-leyenda">
            <span><i class="cuali-punto atender"></i>atender ya</span>
            <span><i class="cuali-punto mantener"></i>mantener / vigilar</span>
            <span><i class="cuali-punto pocos"></i>pocos casos, muy negativos</span>
            <span><i class="cuali-punto poco"></i>poco crítico</span>
          </div>
        </div>
        <aside class="cuali-card" id="cuali-detalle">
          <span class="cuali-etiqueta">Dimensión seleccionada</span>
          <h4 class="cuali-titulo" id="cuali-cat">—</h4>
          <div class="cuali-kpis">
            <div class="cuali-kpi"><span class="cuali-kpi-v" id="cuali-n">—</span><span class="cuali-kpi-l">frases</span></div>
            <div class="cuali-kpi"><span class="cuali-kpi-v rojo" id="cuali-neg">—</span><span class="cuali-kpi-l">% negativas</span></div>
            <div class="cuali-kpi"><span class="cuali-kpi-v neutro" id="cuali-neu">—</span><span class="cuali-kpi-l">% neutras</span></div>
            <div class="cuali-kpi"><span class="cuali-kpi-v verde" id="cuali-pos">—</span><span class="cuali-kpi-l">% positivas</span></div>
            <div class="cuali-kpi"><span class="cuali-kpi-v" id="cuali-int">—</span><span class="cuali-kpi-l">intensidad</span></div>
          </div>
          <div class="cuali-grupo">
            <span class="cuali-etiqueta rojo">Lo que dicen en negativo
              <span class="cuali-cuenta" id="cuali-neg-cuenta"></span></span>
            <div id="cuali-citas-neg" class="cuali-lista"></div>
          </div>
          <div class="cuali-grupo">
            <span class="cuali-etiqueta verde">Lo que dicen en positivo
              <span class="cuali-cuenta" id="cuali-pos-cuenta"></span></span>
            <div id="cuali-citas-pos" class="cuali-lista"></div>
          </div>

        </aside>
      </div>


      <h3 class="survey-subsection-title" id="cuali-comentarios">Búsqueda de comentarios</h3>
        <p class="nota-cualitativa">
          Busque y filtre las respuestas textuales de los encuestados. En la columna <strong>Comentarios</strong>
          va el comentario tal como lo escribieron, con el trozo analizado en negrita.
        </p>
        <div class="filter-container fila-flexible" role="group" aria-label="Controles del explorador cualitativo">
          <div class="filter-group grupo-flexible">
            <input type="text" id="explorador-search" class="filter-select campo-busqueda" placeholder="Buscar en los comentarios…">
          </div>
          <div class="filter-group grupo-flexible">
            <label class="filter-label" for="explorador-categoria">Categoría:</label>
            <select class="filter-select" id="explorador-categoria">
              <option value="">Todas las categorías</option>
            </select>
          </div>
          <div class="filter-group grupo-flexible">
            <label class="filter-label" for="explorador-sentimiento">Sentimiento:</label>
            <select class="filter-select" id="explorador-sentimiento">
              <option value="">Todos los sentimientos</option>
              <option value="positivo">Positivo</option>
              <option value="neutro">Neutro</option>
              <option value="negativo">Negativo</option>
            </select>
          </div>
          <div class="salto-filtros" aria-hidden="true"></div>
        <div class="filter-group grupo-flexible" id="explorador-unidad-grupo">
          <label class="filter-label" for="explorador-unidad">${UNIDAD_DECL.etiqueta}:</label>
          <select class="filter-select" id="explorador-unidad" data-vacio="${VACIO_UNIDAD}">
            <option value="">${VACIO_UNIDAD}</option>
          </select>
        </div>
          <button class="filter-reset a-la-derecha" id="explorador-reset" type="button">Limpiar</button>
        </div>
        <div class="tabla-banda">
          <span class="tabla-banda-tapa" aria-hidden="true"></span>
        <div class="table-scroll portal-scrollbar espacio-abajo-12">
          <table class="survey-table" id="tabla-explorador-comentarios" role="region" aria-label="Explorador de comentarios cualitativos">
            <caption class="sr-only">Explorador de comentarios con filtros de categoría y sentimiento</caption>
            <thead><tr>
              <th class="col-16 col-izq" scope="col">${UNIDAD_DECL.etiqueta}</th>
              <th scope="col" class="text-center col-5">Ciclo</th>
              <th scope="col" class="text-center col-5">NPS</th>
              <th class="col-35 text-center" scope="col">Comentarios</th>
              <th class="col-18 text-center" scope="col">Dimensión</th>
              <th scope="col" class="text-center col-5">Sentimiento</th>
              <th scope="col" class="text-center col-5">Intensidad</th>
            </tr></thead>
            <tbody id="tbody-explorador-comentarios"></tbody>
          </table>
        </div>
        </div>

      <div class="insight-box warning">
        <p class="insight-title">Nota</p>
        <p class="insight-text">Análisis semántico automatizado de los comentarios de los encuestados. Los comentarios se clasifican en dimensiones y categorías, y se valoran por sentimiento e intensidad con un modelo de lenguaje. La intensidad mide el énfasis de lo que se escribe, no la gravedad del problema: por eso no se usa como eje del gráfico.</p>
      </div>
    </section>
    `;

    const cualitativoHtml = (esDirectores && hayCualitativo) ? seccionCualitativa : '';

    // Sujeto de la tarjeta «Hallazgos»: posgrado mide programas de una escuela, no carreras de
    // una universidad. Se decide por la declaración de la columna (Programa), igual que el resto.
    const esPrograma = esEncuestaDeProgramas(D);
    const SUJETO = sujetoDe(D);
    const ORG = esPrograma ? 'la Escuela de Posgrado' : 'la Universidad de Lima';
    const ORG_CORTA = esPrograma ? 'a la escuela' : 'a la institución';
    const UNIDAD = articuloUnidad(UNIDAD_DECL);
    const VISIBILIDAD_DECL = visibilidadDeclarada(D);
    const VISIBILIDAD_TITULO = VISIBILIDAD_DECL.map(function (v) { return v.etiqueta; }).join(' / ');

    // Nota del método: en la portada explica el «Nivel de Satisfacción» (las etiquetas positivas de
    // esa escala, que son dos en posgrado); en Dirección explica Top 3 Box, Top 2 Box y Ponderado.
    const COMILLAS = function (lista) {
      return lista.map(function (c) { return '<strong>' + ET(c) + '</strong>'; });
    };
    const UNIR = function (lista) {
      if (lista.length <= 1) return lista[0] || '';
      return lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];
    };
    // Sin comillas: los textos del portal nombran las respuestas directamente.
    const EXCLUIDAS = VISIBILIDAD_DECL.map(function (v) {
      return '<strong>' + esc(v.etiqueta) + '</strong>';
    }).join(', ');
    const POSITIVAS_ESCALA = (window.SURVEY_POSITIVAS ? window.SURVEY_POSITIVAS() : []).slice();
    const ETIQUETAS_POSITIVAS = POSITIVAS_ESCALA.length
      ? POSITIVAS_ESCALA : ['Totalmente satisfecho', 'Muy satisfecho', 'Satisfecho'];
    const NOTA_METODO = esPublico
      ? 'El <strong>Nivel de Satisfacción</strong> se calcula dividiendo la suma de las respuestas ' +
        UNIR(COMILLAS(ETIQUETAS_POSITIVAS)) +
        ' entre el total de respuestas, excluyendo ' + EXCLUIDAS + ' y las respuestas <strong>vacías</strong>.'
      : 'El <strong>Top 3 Box</strong> se calcula dividiendo la suma de las respuestas ' +
        UNIR(COMILLAS(['Totalmente satisfecho', 'Muy satisfecho', 'Satisfecho'])) +
        ' entre el total de respuestas, excluyendo ' + EXCLUIDAS + ' y las respuestas <strong>vacías</strong>. ' +
        'El <strong>Top 2 Box</strong> se calcula dividiendo la suma de las respuestas ' +
        UNIR(COMILLAS(['Totalmente satisfecho', 'Muy satisfecho'])) +
        ' entre el total de respuestas, excluyendo ' + EXCLUIDAS + ' y las respuestas <strong>vacías</strong>. ' +
        'El <strong>Promedio Ponderado</strong> se calcula mediante la proporción de cada respuesta entre el ' +
        'total de respuestas, dando a cada respuesta un peso del 5 al 1 desde <strong>' +
        ET('Totalmente satisfecho') + '</strong> = 5 a <strong>' + ET('Totalmente insatisfecho') +
        '</strong> = 1, dividiendo la suma entre 5, excluyendo ' + EXCLUIDAS +
        ' y las respuestas <strong>vacías</strong>.';
    // La cifra de Hallazgos es la misma que la tarjeta KPI (97,62), no su redondeo (98): con
    // el redondeo el texto decía «+98 %» mientras la tarjeta decía 97,62 %.
    const csatHallazgo = (D.resumen && D.resumen.csat && D.resumen.csat.score != null)
      ? Number(D.resumen.csat.score)
      : Number(D.hallazgos.csat_pct);

    // La sección de Visibilidad solo tiene sentido si el cuestionario ofrece «No conozco» /
    // «No utilizo». Alumnos Posgrado responde con escala de acuerdo, así que no tiene datos
    // y la sección se oculta (decisión del 9/11/2026).
    const hayVisibilidad = (function () {
      const filas = D.dimensiones_raw || [];
      return filas.some(function (r) {
        return (Number(r['No utilizo']) || 0) + (Number(r['No conozco']) || 0) > 0;
      });
    })();
      // El bloque del ejecutivo (tarjetas y sus dos distribuciones) lleva su propia barra.
      const filtroKpiHtml = _filters.buildFiltroHtml('kpi');

    // Las etapas del NPS solo existen si la encuesta pregunta ciclo o nivel. Sin ellas la frase
    // no se pinta: antes salía «Inicial (NaN) → Intermedio (NaN) → Avanzado (NaN)».
    const etapasNps = (D.hallazgos && D.hallazgos.nps_etapas) || {};
    const hayEtapasNps = ['Inicial', 'Intermedio', 'Avanzado'].every(function (k) {
      return Number.isFinite(Number(etapasNps[k]));
    });
    const deltaNps = Number(D.hallazgos && D.hallazgos.delta) || 0;
    const colaEtapas = hayEtapasNps
      ? ', pero <strong>' + esc(D.hallazgos.tendencia) + '</strong> conforme avanza ' + UNIDAD +
        ': <strong>Inicial (' + fmtNum(etapasNps.Inicial, 2) + ')</strong> → ' +
        '<strong>Intermedio (' + fmtNum(etapasNps.Intermedio, 2) + ')</strong> → ' +
        '<strong>Avanzado (' + fmtNum(etapasNps.Avanzado, 2) + ')</strong>. Teniendo una diferencia de ' +
        '<strong>-' + fmtNum(deltaNps, 0) + '</strong> ' + (deltaNps === 1 ? 'punto' : 'puntos') +
        ' en el ciclo de vida estudiantil.'
      : '.';

    const html = `
    ${metaCardHtml}

    <!-- ── EJECUTIVO ── -->
    <section class="survey-section" id="ejecutivo">
      <h3 class="survey-section-title">${svg('gauge', 16)}Análisis Ejecutivo</h3>
      ${T.ejecutivo ? '<p class="section-headline">' + T.ejecutivo + '</p>' : ''}
      <h3 class="survey-subsection-title">Indicadores y distribución clave de desempeño · KPI</h3>
      ${filtroKpiHtml}
      <div class="survey-kpi-grid" id="kpi-grid">${kpiHtml}</div>
    </section>

    ${distribucionesHtml}

    <section class="survey-section">
      <div class="insight-box info">
        <p class="insight-title">Hallazgos</p>
        <p class="insight-text">Actualmente, <strong>${fmtNum(csatHallazgo, 2)} %</strong> ${deSujeto(SUJETO.sujeto)} ${SUJETO.verbo} con ${ORG}. El Índice Promotor Neto, que es de <strong>+${fmtNum(D.hallazgos.nps_score, 0)}</strong>, posiciona ${ORG_CORTA} en el rango <strong>${esc(D.hallazgos.nps_tipo)}</strong> a nivel global${colaEtapas}
        </p>
      </div>
    </section>

    <!-- ── OPERATIVO ── -->
    <section class="survey-section" id="operativo">
      <h3 class="survey-section-title">${svg('bar-chart', 16)}Análisis Operativo</h3>
      ${T.operativo ? '<p class="section-headline">' + T.operativo + '</p>' : ''}
      <h3 class="survey-subsection-title">Nivel de Satisfacción por categoría y dimensión</h3>
      ${filtroTop3Html}
      ${top3CardsHtml}
      <h3 class="survey-subsection-title">Nivel de Satisfacción por categoría · Radar general</h3>
      ${filtroRadarHtml}
      <div class="card radar-container">
        <svg class="radar-svg" viewBox="-40 -40 600 600" preserveAspectRatio="xMidYMid meet" id="radar-chart" role="img" aria-label="Gráfico radar de satisfacción por dimensión"></svg>
        <div class="legend">${window.SurveyDOMHelpers.leyendaNiveles()}</div>
      </div>
      <div class="insight-box success">
        <p class="insight-title">Fortalezas</p>
        <p class="insight-text" id="insight-fortaleza" aria-live="polite">Cargando...</p>
      </div>
    </section>

    <!-- ── DETALLADO ── -->
    <section class="survey-section" id="detallado">
      <h3 class="survey-section-title">${svg('pie-exploded', 16)}Análisis Detallado</h3>
      ${T.detallado ? '<p class="section-headline">' + T.detallado + '</p>' : ''}
      <h3 class="survey-subsection-title">Nivel de Satisfacción detallado por dimensión</h3>
      ${filtroPreguntasHtml}
      <div class="survey-table-wrap">
        <table class="survey-table" id="tabla-preguntas">
          <thead><tr>
            <th class="${esPublico ? 'col-20' : 'col-25'}" data-orden="preg_dim" aria-sort="none"><button type="button" class="th-orden">Dimensión <span class="th-flecha" aria-hidden="true"></span></button></th>
            ${esPublico ? '<th class="text-center col-9" data-orden="preg_resp" aria-sort="none"><button type="button" class="th-orden">Respuestas <span class="th-flecha" aria-hidden="true"></span></button></th>' : ''}
            <th class="text-center col-12" data-orden="preg_nivel" aria-sort="none"><button type="button" class="th-orden">${esPublico ? 'Nivel de Satisfacción' : 'Top 3 Box'} <span class="th-flecha" aria-hidden="true"></span></button></th>
            ${esPublico ? '<th class="text-center col-15 th-minusculas" data-orden="preg_nivel_vs" aria-sort="none"><button type="button" class="th-orden">vs. PROM <span id="preguntas-promedio-ref"></span> <span class="th-flecha" aria-hidden="true"></span></button></th>' : ''}
            ${esPublico ? '' : '<th class="text-center col-12" data-orden="preg_t2b" aria-sort="none"><button type="button" class="th-orden">Top 2 Box <span class="th-flecha" aria-hidden="true"></span></button></th>'}
            ${MOSTRAR_PONDERADO ? '<th class="text-center col-12" data-orden="preg_ponderado" aria-sort="none"><button type="button" class="th-orden">Ponderado <span class="th-flecha" aria-hidden="true"></span></button></th>' : ''}
            <th class="text-center col-12" data-orden="preg_categoria" aria-sort="none"><button type="button" class="th-orden">Categoría <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th class="text-center col-15">Distribución</th>
          </tr></thead>
          <tbody id="tbody-preguntas"></tbody>
        </table>
      </div>
      <div class="legend">
        <div class="legend-item"><div class="legend-dot punto-gris800"></div> ${ET('Totalmente satisfecho')}</div>
        <div class="legend-item"><div class="legend-dot punto-gris500"></div> ${ET('Muy satisfecho')}</div>
        <div class="legend-item"><div class="legend-dot punto-gris300"></div> ${ET('Satisfecho')}</div>
        <div class="legend-item"><div class="legend-dot punto-naranja"></div> ${ET('Insatisfecho')}</div>
        <div class="legend-item"><div class="legend-dot punto-rojo"></div> ${ET('Totalmente insatisfecho')}</div>
      </div>
      <div class="insight-box warning">
        <p class="insight-title">Nota</p>
        <p class="insight-text">${NOTA_METODO}</p>
      </div>
      <h3 class="survey-subsection-title">Nivel de Satisfacción detallado por ${UNIDAD_DECL.singular || UNIDAD_DECL.etiqueta.toLowerCase()}</h3>
      ${filtroDetalleHtml}
      <div class="survey-table-wrap">
        <table class="survey-table" id="tabla-detalle" role="region" aria-label="NPS y Nivel de Satisfacción por ${UNIDAD_DECL.singular}">
          <caption class="sr-only">Detalle de NPS y Nivel de Satisfacción por ${UNIDAD_DECL.singular}</caption>
          <thead><tr>
            <th class="col-15" scope="col" data-orden="unidad" aria-sort="none"><button type="button" class="th-orden">${UNIDAD_DECL.etiqueta} <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th scope="col" class="text-center col-17" data-orden="encuestados" aria-sort="none"><button type="button" class="th-orden">Encuestados <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th scope="col" class="text-center col-17" data-orden="nivel" aria-sort="none"><button type="button" class="th-orden">${esPublico ? 'Nivel de Satisfacción' : 'Top 3 Box'} <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th scope="col" class="text-center col-17 th-minusculas" data-orden="nivel_vs" aria-sort="none"><button type="button" class="th-orden">vs. PROM <span id="detalle-promedio-ref"></span> <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th scope="col" class="text-center col-17" data-orden="nps" aria-sort="none"><button type="button" class="th-orden">Índice Promotor Neto <span class="th-flecha" aria-hidden="true"></span></button></th>
            <th scope="col" class="text-center col-17 th-minusculas" data-orden="nps_vs" aria-sort="none"><button type="button" class="th-orden">vs. PROM <span id="detalle-promedio-nps-ref"></span> <span class="th-flecha" aria-hidden="true"></span></button></th>
          </tr></thead>
          <tbody id="tbody-detalle"></tbody>
        </table>
      </div>
      <div class="legend">
        <span>Las columnas <strong>vs. PROM</strong>. muestran la diferencia en puntos frente a su
          respectivo <strong>promedio</strong>; en
          <span class="en-verde">verde</span> por encima y en
          <span class="en-rojo">rojo</span> por debajo.</span>
      </div>
    </section>

    ${hayVisibilidad ? `
    <!-- ── VISIBILIDAD ── -->
    <section class="survey-section" id="visibilidad">
      <h3 class="survey-subsection-title">Visibilidad por dimensión (${VISIBILIDAD_TITULO})</h3>
      ${T.visibilidad ? '<p class="section-headline">' + T.visibilidad + '</p>' : ''}
      ${filtroVisibilidadHtml}
      <div class="survey-table-wrap">
        <table class="survey-table" id="tabla-visibilidad" role="region" aria-label="Visibilidad por dimensión">
          <caption class="sr-only">Visibilidad por dimensión de cada ${UNIDAD_DECL.singular}</caption>
          <thead><tr>
              <th class="col-35" scope="col" data-orden="vis_dim" aria-sort="none"><button type="button" class="th-orden">Dimensión <span class="th-flecha" aria-hidden="true"></span></button></th>
              <th scope="col" class="text-center col-15" data-orden="vis_resp" aria-sort="none"><button type="button" class="th-orden">Respuestas <span class="th-flecha" aria-hidden="true"></span></button></th>
              ${VISIBILIDAD_DECL.map(function (v, i) {
                // La caja la pone el CSS (`th { text-transform: uppercase }`): aquí va normal.
                return '<th scope="col" class="text-center col-15" data-orden="vis_' + i + '" aria-sort="none">' +
                  '<button type="button" class="th-orden">' + esc(v.etiqueta) + ' <span class="th-flecha" aria-hidden="true"></span></button></th>';
              }).join('')}
            <th scope="col" class="text-center col-20">Distribución</th>
          </tr></thead>
          <tbody id="tbody-visibilidad"></tbody>
        </table>
      </div>
      <div class="legend">
        ${VISIBILIDAD_DECL.map(function (v, i) {
          const punto = i === 0 ? 'punto-gris800' : 'punto-gris500';
          return '<div class="legend-item"><div class="legend-dot ' + punto + '"></div> ' + esc(v.etiqueta) + '</div>';
        }).join('')}
        <div class="legend-item"><div class="legend-dot punto-gris300"></div> Conozco / Utilizo</div>
      </div>
      <div class="insight-box warning">
        <p class="insight-title">Oportunidad de mejora</p>
        <p class="insight-text" id="insight-atencion" aria-live="polite">Cargando...</p>
      </div>
    </section>
    ` : ''}

    <!-- ── CUALITATIVO (solo Dirección y solo con comentarios) ── -->
    ${cualitativoHtml ? '<span id="cualitativo"></span>' : ''}
    ${cualitativoHtml}
    `;

    const contenedor = document.getElementById(op.contenedor || 'artifactBody');
    if (!contenedor) { console.error('[informe] sin contenedor para la vista'); return; }
    contenedor.innerHTML = html;
    if (datosKpi) renderDistributions(datosKpi.csat, datosKpi.nps);
    else renderDistributions();
    renderTop3Cards(_data.getDimsTop3());
    window.SurveyPortalRadar.renderRadarIndependiente();
    _filters.bindCustomSelect('srv-fac-top3', 'top3');
    _filters.bindCustomSelect('srv-car-top3', 'top3');
    _filters.bindMultiselect('srv-ciclo-top3', 'top3');
    _filters.bindMultiselect('srv-cat-radar', 'radar', 'Todas las categorías', 'categorías');
    _filters.bindCustomSelect('srv-fac-radar', 'radar');
    _filters.bindCustomSelect('srv-car-radar', 'radar');
    _filters.bindMultiselect('srv-ciclo-radar', 'radar');
    _filters.bindCustomSelect('srv-fac-preguntas', 'preguntas');
    _filters.bindCustomSelect('srv-car-preguntas', 'preguntas');
    _filters.bindMultiselect('srv-ciclo-preguntas', 'preguntas');
    _filters.bindCustomSelect('srv-fac-detalle', 'detalle');
    _filters.bindMultiselect('srv-ciclo-detalle', 'detalle');
    _filters.bindCustomSelect('srv-fac-visibilidad', 'visibilidad');
    _filters.bindCustomSelect('srv-car-visibilidad', 'visibilidad');
    _filters.bindMultiselect('srv-ciclo-visibilidad', 'visibilidad');
      // El bloque del ejecutivo (tarjetas y sus dos distribuciones) se dibuja en todas las
      // versiones del portal, así que sus filtros se enlazan aquí y no en el cualitativo.
      _filters.bindCustomSelect('srv-fac-kpi', 'kpi');
      _filters.bindCustomSelect('srv-car-kpi', 'kpi');
      _filters.bindMultiselect('srv-ciclo-kpi', 'kpi');
      // El filtro de grado académico solo existe en las encuestas de posgrado.
      ['top3', 'radar', 'preguntas', 'visibilidad', 'kpi', 'detalle'].forEach(function (g) {
        _filters.bindCustomSelect('srv-grado-' + g, g);
      });
    // Poblar paneles de los multiselects (ciclo, categorías) y cascada en el
    // render inicial: SurveyMultiselect.create() no llama update()/renderOptions().
    _filters.refreshSelects('top3');
    _filters.refreshSelects('radar');
    _filters.refreshSelects('preguntas');
    _filters.refreshSelects('detalle');
    _filters.refreshSelects('visibilidad');
    renderPreguntas();
    renderTablaDetalle();
    if (hayVisibilidad) renderVisibilidad();
    if (esDirectores && hayCualitativo) renderCualitativo();
    // Al cambiar de ítem o de periodo la vista se redibuja: se vuelve a aplicar el filtro
    // que estaba puesto, para que las cifras sigan siendo las del subconjunto elegido.
    if (_filters.restaurarGrupos) _filters.restaurarGrupos();
  }

  // ── Análisis Cualitativo: matriz de prioridades, citas y explorador ────────
  // Los gráficos salen de `resumen_cualitativo.json` (decenas de KB) y el explorador del
  // sentimiento.json completo, que se pide igual al abrir el periodo en Dirección.
  const CUALI_MEDIA = '<p class="cuali-vacio">No hay resumen cualitativo para este periodo.</p>';
  const CUALI_ESTADO = { filas: null, seleccion: null, sel: null, lote: 120, dibujadas: null };
  let marcarGlobo = function () {};

  // El SVG se dibuja con un viewBox igual al ancho real del contenedor: así 1 unidad = 1 px
  // y los tamaños de letra no se encogen al escalar (antes 640 unidades en 552 px = 0,86).
    // Comentarios del periodo que pasan el filtro activo de la sección.
    function comentariosConFiltro(seleccion) {
      const D2 = _data.getSurveyData() || {};
      const fuente = (D2.sentimiento && D2.sentimiento.comentarios) || [];
      const sel = (seleccion === undefined ? (CUALI_ESTADO.sel || {}) : (seleccion || {}));
      const esEG = !!(sel.fac && window.SurveyDOMHelpers && window.SurveyDOMHelpers.esEstudiosGen
        && window.SurveyDOMHelpers.esEstudiosGen(sel.fac));
      const ciclosEG = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.CICLOS_ESTUDIOS_GENERALES) || [];
      const ciclosBuscados = esEG
        ? ((sel.ciclos && sel.ciclos.length) ? sel.ciclos : ciclosEG)
        : (sel.ciclos || []);
      return fuente.filter(function (c) {
        if (c.es_valido === false) return false;
        const programasCuali = sel.car || (_data.programasDelGrado ? _data.programasDelGrado(sel.grado) : null);
        if (programasCuali && !(Array.isArray(programasCuali) ? programasCuali : [programasCuali]).includes(c.carrera)) return false;
        if (sel.fac && !esEG && c.facultad !== sel.fac) return false;
        if (ciclosBuscados.length && ciclosBuscados.indexOf(c.ciclo) === -1) return false;
        return true;
      });
    }
  function anchoCuali(caja, minimo) {
    const w = caja && caja.clientWidth ? caja.clientWidth : 0;
    return Math.max(minimo || 420, Math.round(w || 640));
  }

    // Redibujo al cambiar el tamaño de la ventana (solo si el ancho cambió de verdad).
    let _cualiAncho = 0;
    window.addEventListener('resize', function () {
      const cajaMatriz = document.getElementById('cuali-matriz-intensidad');
      if (cajaMatriz && _matrizR && Math.abs(cajaMatriz.clientWidth - _matrizAncho) >= 24) {
        clearTimeout(window.__cualiMatrizTimer);
        window.__cualiMatrizTimer = setTimeout(function () { dibujarMatrizIntensidad(_matrizR); }, 220);
      }
      const caja = document.getElementById('cuali-matriz');
      if (!caja || !CUALI_ESTADO.dibujadas) return;
      if (Math.abs(caja.clientWidth - _cualiAncho) < 24) return;
      clearTimeout(window.__cualiResizeTimer);
      window.__cualiResizeTimer = setTimeout(function () {
        _cualiAncho = caja.clientWidth;
        if (CUALI_ESTADO.dibujadas) dibujarCualitativo(CUALI_ESTADO.dibujadas, _data.getSurveyData() || {});
      }, 220);
    });

    // El tema fino (Dimensión del libro) y la categoría que lo agrupa. En sentimiento.json
// el tema va en `categoria` y la categoría en `categoria_padre`; antes el informe leía un
// campo `dimension` que los datos no traen, así que la matriz caía toda en un único globo
// «(sin dimensión)» y la composición agrupaba temas finos donde iba la categoría.
    // Regla de los dos gráficos del bloque: con menos frases no se dibuja (no se lee).
    const MINIMO_FRASES = 8;

function temaDe(c) {
  return String((c && (c.categoria || c.aspecto_normalizado)) || '').trim();
}
function categoriaDe(c) {
  return String((c && (c.categoria_padre || c.categoria)) || 'Sin clasificar').trim();
}
// Las filas de los gráficos vienen de dos sitios con nombres distintos: las unidades
// llevan `tema` y `categoria`; los núcleos de resumen_cualitativo.json llevan
// `dimension` y `categoria`. Este ayudante acepta las dos formas.
function nombreFila(fila) {
  const f = fila || {};
  return String(f.tema || f.dimension || 'Todos');
}

function renderCualitativo() {
      const D = _data.getSurveyData() || {};
      const R = D.resumen_cualitativo;
      const filas = ((R && R.nucleos) || []).filter(function (f) { return f.n >= MINIMO_FRASES; });
      CUALI_ESTADO.filas = filas.length ? filas : null;
      if (filas.length) {
        const cajaM = document.getElementById('cuali-matriz');
        _cualiAncho = cajaM ? cajaM.clientWidth : 0;
        dibujarCualitativo(filas, D);
      }
      enlazarFiltrosCuali();

      const Sv = window.SurveySentimentView;
      if (Sv && typeof Sv.init === 'function') {
        const totalRespuestas = (D.resumen && D.resumen.encuestas) ||
          (D.sentimiento && D.sentimiento.comentarios ? D.sentimiento.comentarios.length : 0);
        Sv.init(D.sentimiento || {}, totalRespuestas, D._export || {}, D.nps_dist || null);
        Sv.updateDetalle();
      }
    }

    // ── Filtros de la sección (Facultad · Carrera · Ciclo) ──
  /** La selección de cualquier grupo de filtros (cuali, cualiComp, …). */
  function seleccionDeGrupo(grupo) {
    const g = (window.__surveyFilter && window.__surveyFilter[grupo]) || {};
    const lista = function (v) { return Array.isArray(v) ? v : (v ? [v] : []); };
    return {
      fac: /todas/i.test(g.fac || '') ? '' : (g.fac || ''),
      car: /todas/i.test(g.car || '') ? '' : (g.car || ''),
      grado: g.grado || '',
      ciclos: lista(g.ciclos),
    };
  }

    function seleccionCuali() {
      const g = (window.__surveyFilter && window.__surveyFilter.cuali) || {};
      const lista = function (v) { return Array.isArray(v) ? v : (v ? [v] : []); };
      return {
        fac: /todas/i.test(g.fac || '') ? '' : (g.fac || ''),
        car: /todas/i.test(g.car || '') ? '' : (g.car || ''),
        grado: g.grado || '',
        ciclos: lista(g.ciclos),
      };
    }

      function enlazarFiltrosCuali() {
        const F = _filters;
        if (!F) return;
        try {
          F.bindCustomSelect('srv-fac-cuali', 'cuali');
          F.bindCustomSelect('srv-car-cuali', 'cuali');
          F.bindMultiselect('srv-ciclo-cuali', 'cuali');
          F.bindCustomSelect('srv-fac-cualiComp', 'cualiComp');
          F.bindCustomSelect('srv-car-cualiComp', 'cualiComp');
          F.bindMultiselect('srv-ciclo-cualiComp', 'cualiComp');
          F.bindCustomSelect('srv-grado-cuali', 'cuali');
          F.bindCustomSelect('srv-grado-cualiComp', 'cualiComp');
        } catch (e) { /* los filtros son opcionales */ }
      }

    function hayFiltroCuali(sel) {
      return !!(sel.fac || sel.car || sel.grado || (sel.ciclos && sel.ciclos.length));
    }

    // El buscador de comentarios vive en su propio componente: al cambiar los filtros hay que
    // pedirle que vuelva a filtrar; si no, la tabla se queda con las filas anteriores.
    function refrescarExploradorCuali() {
      const Sv = window.SurveySentimentView;
      if (Sv && typeof Sv.updateDetalle === 'function') {
        try { Sv.updateDetalle(); } catch (e) { /* opcional */ }
      }
    }

  /** Los conteos de satisfacción y NPS del subconjunto elegido.
   *  Salen de los agregados publicados por carrera y por carrera-ciclo: no hay que leer
   *  respuestas.json ni recalcular nada en el navegador. Sin filtro devuelve null. */
  function conteosDelBloqueKpi(sel) {
    const D = _data.getSurveyData() || {};
    if (!sel || (!sel.fac && !sel.car && !sel.grado && !(sel.ciclos && sel.ciclos.length))) return null;

    // Estudios Generales solo se comporta como grupo derivado (por ciclos) en las encuestas que
    // miden ciclos; en 1.6 es una unidad de verdad y se filtra como cualquier otra.
    const declaraCiclos = !!((D.filtros || {}).has_ciclo);
    const esEG = declaraCiclos && !!(sel.fac && window.SurveyDOMHelpers
      && window.SurveyDOMHelpers.esEstudiosGen && window.SurveyDOMHelpers.esEstudiosGen(sel.fac));
    const ciclosEG = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.CICLOS_ESTUDIOS_GENERALES) || [];
    const ciclos = esEG
      ? ((sel.ciclos && sel.ciclos.length) ? sel.ciclos : ciclosEG)
      : (sel.ciclos || []);

    const porCiclo = ciclos.length > 0 || esEG;
    const programas = sel.car || _data.programasDelGrado(sel.grado);
    const pasa = function (f) {
      if (programas && !(Array.isArray(programas) ? programas : [programas]).includes(f.carrera)) return false;
      // En 1.6 la fila de Estudios Generales llega con la unidad en `facultad`; se acepta
      // también en `carrera` por si el publicador la dejó ahí.
      if (sel.fac && !esEG && f.facultad !== sel.fac && f.carrera !== sel.fac) return false;
      if (ciclos.length && ciclos.indexOf(f.ciclo) === -1) return false;
      return true;
    };

    const esc = ['Totalmente satisfecho', 'Muy satisfecho', 'Satisfecho', 'Insatisfecho', 'Totalmente insatisfecho'];
    const claves = esc.concat(['No utilizo', 'No conozco']);

    const sumar = function (filasCsat, filasNps) {
      const c = {};
      claves.forEach(function (k) { c[k] = 0; });
      const n = { promotores: 0, pasivos: 0, detractores: 0 };
      (filasCsat || []).forEach(function (f) {
        if (!pasa(f)) return;
        claves.forEach(function (k) { c[k] += Number(f[k] || 0); });
      });
      (filasNps || []).forEach(function (f) {
        if (!pasa(f)) return;
        n.promotores += Number(f.promotores || 0);
        n.pasivos += Number(f.pasivos || 0);
        n.detractores += Number(f.detractores || 0);
      });
      return { csat: c, nps: n };
    };

    /** Conteos → cifras de la tarjeta (incluye el Promedio Ponderado). */
    const cerrar = function (c, n) {
      const t2 = esc.reduce(function (s, k) { return s + c[k]; }, 0);
      const t3 = c['Totalmente satisfecho'] + c['Muy satisfecho'] + c['Satisfecho'];
      const td = c['Totalmente satisfecho'] + c['Muy satisfecho'];
      const nt = n.promotores + n.pasivos + n.detractores;
      const pond = t2 ? ((5 * c['Totalmente satisfecho'] + 4 * c['Muy satisfecho'] + 3 * c['Satisfecho']
        + 2 * c['Insatisfecho'] + 1 * c['Totalmente insatisfecho']) / t2) / 5 * 100 : 0;
      return {
        csat: Object.assign({}, c, {
          score: t2 ? Math.round((t3 / t2) * 10000) / 100 : 0,
          t2b_pct: t2 ? Math.round((td / t2) * 10000) / 100 : 0,
          ponderado: Math.round(pond * 100) / 100,
          total: t2,
        }),
        nps: Object.assign({}, n, {
          score: nt ? Math.round(((n.promotores - n.detractores) / nt) * 10000) / 100 : 0,
          total: nt,
        }),
      };
    };

    // Índice de Empleabilidad del subconjunto: el ETL publica sus conteos por unidad.
    const sumarEmpleo = function (filas) {
      let emp = 0, tot = 0;
      (filas || []).forEach(function (f) {
        if (!pasa(f)) return;
        emp += Number(f.empleados || 0);
        tot += Number(f.total || 0);
      });
      return tot ? { empleados: emp, total: tot, score: Math.round((emp / tot) * 10000) / 100 } : null;
    };

    const actual = sumar(porCiclo ? D.csat_ciclo_carrera : D.csat_carrera,
                         porCiclo ? D.nps_ciclo_carrera : D.nps_carrera);
    const totalActual = esc.reduce(function (s, k) { return s + actual.csat[k]; }, 0);
    if (!totalActual && !(actual.nps.promotores + actual.nps.pasivos + actual.nps.detractores)) return null;

    // El mismo subconjunto en el periodo anterior, si ese periodo publicó sus agregados.
    let previo = null;
    const antResumen = window.__anteriorResumen || null;
    if (antResumen && (antResumen.csat_carrera || antResumen.csat_ciclo_carrera)) {
      const ant = sumar(porCiclo ? antResumen.csat_ciclo_carrera : antResumen.csat_carrera,
                        porCiclo ? antResumen.nps_ciclo_carrera : antResumen.nps_carrera);
      const tAnt = esc.reduce(function (s, k) { return s + ant.csat[k]; }, 0);
      if (tAnt || (ant.nps.promotores + ant.nps.pasivos + ant.nps.detractores)) {
        previo = cerrar(ant.csat, ant.nps);
      }
    }

    const empleoActual = sumarEmpleo(porCiclo ? D.empleabilidad_ciclo_carrera : D.empleabilidad_carrera);
    let empleoPrevio = null;
    if (antResumen && (antResumen.empleabilidad_carrera || antResumen.empleabilidad_ciclo_carrera)) {
      empleoPrevio = sumarEmpleo(porCiclo
        ? antResumen.empleabilidad_ciclo_carrera : antResumen.empleabilidad_carrera);
    }

    return Object.assign(cerrar(actual.csat, actual.nps), {
      empleabilidad: empleoActual,
      previo: previo ? Object.assign({}, previo, { empleabilidad: empleoPrevio }) : null,
    });
  }

  /** Redibuja el bloque ejecutivo con el filtro elegido (o con las cifras del periodo). */
  function reRenderKpi() {
    const sel = seleccionDeGrupo('kpi');
    const datos = conteosDelBloqueKpi(sel);
    const caja = document.getElementById('kpi-grid');
    if (caja && window.__pintarKpiEjecutivo) {
      caja.innerHTML = window.__pintarKpiEjecutivo(datos);
    }
    if (datos) renderDistributions(datos.csat, datos.nps);
    else renderDistributions();
  }


    function aplicarFiltrosCuali() {
      const D = _data.getSurveyData() || {};
      const sel = seleccionCuali();
      const comentarios = (D.sentimiento && D.sentimiento.comentarios) || [];
      CUALI_ESTADO.sel = hayFiltroCuali(sel) ? sel : null;
      if (!hayFiltroCuali(sel)) {
        if (CUALI_ESTADO.filas) dibujarCualitativo(CUALI_ESTADO.filas, D);
        refrescarExploradorCuali();
        return;
      }
      const filas = agregarCuali(comentarios, sel).filter(function (f) { return f.n >= 3; });
      if (filas.length) {
        dibujarCualitativo(filas, D);
      } else {
        // Con un filtro muy fino no quedan temas con 3 frases o más: los gráficos no se dibujan,
        // pero las cifras del panel sí deben corresponder a lo filtrado (antes quedaban las de todo).
        const delFiltro = comentariosConFiltro(sel);
        let pos = 0, neg = 0, neu = 0;
        const ints = [];
        delFiltro.forEach(function (c) {
          if (c.es_valido === false) return;
          const s = (c.sentimiento || 'neutro').toLowerCase();
          if (s === 'positivo') pos += 1; else if (s === 'negativo') neg += 1; else neu += 1;
          if (c.intensidad) ints.push(Number(c.intensidad));
        });
        const n = pos + neg + neu;
        const poner = function (id, valor) {
          const el = document.getElementById(id);
          if (el) el.textContent = valor;
        };
        poner('cuali-n', fmtInt(n));
        poner('cuali-neg', fmtNum(n ? (100 * neg / n) : 0, 2) + ' %');
        poner('cuali-neu', fmtNum(n ? (100 * neu / n) : 0, 2) + ' %');
        poner('cuali-pos', fmtNum(n ? (100 * pos / n) : 0, 2) + ' %');
        poner('cuali-int', fmtNum(ints.length
          ? ints.reduce(function (a, b) { return a + b; }, 0) / ints.length : 0, 2));
      }
      refrescarExploradorCuali();
    }

    /** Agrega los comentarios del periodo con los mismos campos que el resumen publicado. */
    function agregarCuali(comentarios, sel) {
      const esEG = !!(sel.fac && window.SurveyDOMHelpers && window.SurveyDOMHelpers.esEstudiosGen
        && window.SurveyDOMHelpers.esEstudiosGen(sel.fac));
      const ciclosEG = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.CICLOS_ESTUDIOS_GENERALES) || [];
      const ciclosBuscados = esEG
        ? (sel.ciclos && sel.ciclos.length ? sel.ciclos : ciclosEG)
        : (sel.ciclos || []);
      const mapa = new Map();
      comentarios.forEach(function (c) {
        if (c.es_valido === false) return;
        const programasCuali2 = sel.car || (_data.programasDelGrado ? _data.programasDelGrado(sel.grado) : null);
        if (programasCuali2 && !(Array.isArray(programasCuali2) ? programasCuali2 : [programasCuali2]).includes(c.carrera)) return;
        if (sel.fac && !esEG && c.facultad !== sel.fac) return;
        if (ciclosBuscados.length && ciclosBuscados.indexOf(c.ciclo) === -1) return;
        const cat = temaDe(c) || '(sin tema)';
        let d = mapa.get(cat);
        if (!d) {
          d = { tema: cat, categoria: categoriaDe(c), n: 0, pos: 0, neg: 0,
            neu: 0, ints: [] };
          mapa.set(cat, d);
        }
        d.n += 1;
        const s = (c.sentimiento || 'neutro').toLowerCase();
        if (s === 'positivo') d.pos += 1; else if (s === 'negativo') d.neg += 1; else d.neu += 1;
        if (c.intensidad) d.ints.push(Number(c.intensidad));
      });
      const filas = [];
      mapa.forEach(function (d) {
        const n = d.n || 1;
        filas.push({
          tema: d.tema,
          categoria: d.categoria,
          n: d.n,
          n_neg: d.neg,
          n_pos: d.pos,
          n_neu: d.neu,
          pct_pos: Math.round(1000 * d.pos / n) / 10,
          pct_neg: Math.round(1000 * d.neg / n) / 10,
          pct_neu: Math.round(1000 * d.neu / n) / 10,
          int_media: d.ints.length
            ? Math.round(100 * (d.ints.reduce(function (a, b) { return a + b; }, 0) / d.ints.length)) / 100
            : 0,
        });
      });
      return filas.sort(function (a, b) { return b.n - a.n; });
    }

    function dibujarCualitativo(filas, D) {
      const caja = document.getElementById('cuali-matriz');
      if (!caja) return;
      CUALI_ESTADO.dibujadas = filas;
      // mr = 20: con el radio máximo de 18 la burbuja más grande toca justo el borde sin
      // recortarse (antes, con mr = 14 y radio 16, se recortaban 2 px por la derecha).
      const W = anchoCuali(caja, 420), H = 430, ml = 54, mr = 20, mt = 16, mb = 44;
      const aw = W - ml - mr, ah = H - mt - mb;
      const xmax = Math.max.apply(null, filas.map(function (f) { return f.n; }));
      const mediana = function (arr) {
        const s = arr.slice().sort(function (a, b) { return a - b; });
        const m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
      };
      const medN = mediana(filas.map(function (f) { return f.n; }));
      const medNeg = mediana(filas.map(function (f) { return f.pct_neg; }));
      const ex = function (n) { return ml + Math.sqrt(n / xmax) * aw; };
      const ey = function (p) { return mt + ah - (p / 100) * ah; };
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', '100%');
      svg.style.height = 'auto';
      svg.style.display = 'block';
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Prioridades por dimensión del análisis cualitativo');
      const add = function (tag, attrs, txt) {
        const e = document.createElementNS(NS, tag);
        Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
        if (txt != null) e.textContent = txt;
        svg.appendChild(e);
        return e;
      };
      // Cada fondo lleva la clase del color de los puntos que caen dentro:
      // pocos (naranja) arriba-izquierda, atender (rojo) arriba-derecha,
      // poco (gris) abajo-izquierda y mantener (ambar) abajo-derecha.
      add('rect', { x: ml, y: mt, width: ex(medN) - ml, height: ey(medNeg) - mt, class: 'cuali-zona pocos' });
      add('rect', { x: ex(medN), y: mt, width: ml + aw - ex(medN), height: ey(medNeg) - mt, class: 'cuali-zona atender' });
      add('rect', { x: ml, y: ey(medNeg), width: ex(medN) - ml, height: mt + ah - ey(medNeg), class: 'cuali-zona poco' });
      add('rect', { x: ex(medN), y: ey(medNeg), width: ml + aw - ex(medN), height: mt + ah - ey(medNeg), class: 'cuali-zona mantener' });
      // Los porcentajes del eje Y se alinean por su borde izquierdo: así todos quedan a la
      // misma distancia del título, como las marcas del eje X.
      const xEtiquetaY = 25;
      // Sin rejilla intermedia: solo se rotulan tres valores (el 0, la mediana marcada con su
      // línea discontinua y el 100 %).
      [[0, '0 %'], [medNeg, fmtNum(medNeg, 0) + ' %'], [100, '100 %']].forEach(function (par) {
        add('text', { x: xEtiquetaY, y: ey(par[0]) + 4, class: 'cuali-eje', 'text-anchor': 'start' },
          par[1]);
      });
      // Marcas del eje X: también tres, en la misma escala de raíz cuadrada que los puntos.
      // El 0 va pegado al extremo, la mediana en el centro de su línea y el final al borde.
      [[0, 'start'], [medN, 'middle'], [xmax, 'end']].forEach(function (par) {
        add('text', { x: ex(par[0]), y: mt + ah + 12, class: 'cuali-eje', 'text-anchor': par[1] },
          fmtNum(par[0], 0));
      });
      add('text', { x: ml + aw / 2, y: H - 8, class: 'cuali-eje cuali-eje-titulo', 'text-anchor': 'middle' },
        'Frases que hablan de la dimensión');
      // El título del eje Y se dibuja rotado; va a x = 10 para dejar los mismos 6 px de aire
      // respecto de sus números que deja el título del eje X (antes quedaban en 2 px).
      add('text', { x: 10, y: mt + ah / 2, class: 'cuali-eje cuali-eje-titulo', 'text-anchor': 'middle',
        transform: 'rotate(-90 10 ' + (mt + ah / 2) + ')' }, 'Porcentaje de frases negativas');
      add('line', { x1: ex(medN), y1: mt, x2: ex(medN), y2: mt + ah, class: 'cuali-division' });
      add('line', { x1: ml, y1: ey(medNeg), x2: ml + aw, y2: ey(medNeg), class: 'cuali-division' });

      filas.forEach(function (f) {
        const r = 5 + 13 * Math.sqrt(f.n / xmax);
        const clase = (f.pct_neg >= medNeg && f.n >= medN) ? 'atender'
          : (f.n >= medN) ? 'mantener'
            : (f.pct_neg >= medNeg) ? 'pocos' : 'poco';
        const c = add('circle', { cx: ex(f.n), cy: ey(f.pct_neg), r: r, class: 'cuali-punto-svg ' + clase });
        c.setAttribute('tabindex', '0');
        c.setAttribute('role', 'button');
        c.setAttribute('aria-label', nombreFila(f) + ': ' + f.n + ' frases, ' + f.pct_neg + ' % negativas');
        const titulo = document.createElementNS(NS, 'title');
        titulo.textContent = nombreFila(f) + ' · ' + fmtNum(f.n, 0) + ' frases · ' +
          fmtNum(f.pct_neg, 1) + ' % negativas';
        c.appendChild(titulo);
        const elegir = function () {
          // Si el globo ya estaba elegido, el segundo clic lo suelta y vuelve a «Todos».
          if (c.classList.contains('activo')) {
            marcarGlobo(null);
            pintarNucleo(null);
            return;
          }
          marcarGlobo(c);
          pintarNucleo(f);
        };
        c.addEventListener('click', elegir);
        c.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(); } });
      });

      // Anillo que marca el globo elegido (late suavemente).
      const anillo = add('circle', { cx: -99, cy: -99, r: 0, class: 'cuali-anillo' });
      anillo.setAttribute('aria-hidden', 'true');

      caja.innerHTML = '';
      caja.appendChild(svg);

      marcarGlobo = function (globo) {
        const previo = svg.querySelector('.cuali-punto-svg.activo');
        if (previo) previo.classList.remove('activo');
        // Sin globo: se apaga el anillo y no queda nada elegido.
        if (!globo) {
          anillo.setAttribute('cx', -99);
          anillo.setAttribute('cy', -99);
          anillo.setAttribute('r', 0);
          return;
        }
        globo.classList.add('activo');
        anillo.setAttribute('cx', globo.getAttribute('cx'));
        anillo.setAttribute('cy', globo.getAttribute('cy'));
        anillo.setAttribute('r', (Number(globo.getAttribute('r')) + 7).toFixed(1));
      };

      pintarNucleo(null);
        dibujarBarras(filasPorTemaPadre(seleccionDeGrupo('cualiComp')));
        dibujarMatrizIntensidad(matrizSegunFiltro('cualiComp'));

      function texto(id, valor) {
        const el = document.getElementById(id);
        if (el) el.textContent = valor;
      }
      // Todas las frases del tema elegido, con su sentimiento; la lista se pinta por
      // lotes de 120 y se amplía al llegar al final del scroll.

      // Frases de un tema o de una categoría; con `null` devuelve las de todos.
      function frasesDelTema(valor) {
        const grupos = { negativo: [], positivo: [] };
        const clave = valor ? String(valor) : '';
        comentariosConFiltro().forEach(function (c) {
          if (clave && temaDe(c) !== clave && categoriaDe(c) !== clave) return;
          const s = (c.sentimiento || '').toLowerCase();
          const texto = (c.fragmento_mostrar || '').trim();
          if (!texto || (s !== 'negativo' && s !== 'positivo')) return;
          grupos[s].push({ t: texto, i: Number(c.intensidad || 0) });
        });
        const orden = function (a, b) { return (b.i - a.i) || (b.t.length - a.t.length); };
        return {
          negativo: grupos.negativo.sort(orden).map(function (x) { return x.t; }),
          positivo: grupos.positivo.sort(orden).map(function (x) { return x.t; }),
        };
      }

      // Fila «Todos»: cifras del conjunto filtrado, para el panel cuando no hay dimensión elegida.
      function filaTodos() {
        const comentarios = comentariosConFiltro();
        let pos = 0, neg = 0, neu = 0;
        const ints = [];
        comentarios.forEach(function (c) {
          if (c.es_valido === false) return;
          const s = (c.sentimiento || 'neutro').toLowerCase();
          if (s === 'positivo') pos += 1; else if (s === 'negativo') neg += 1; else neu += 1;
          if (c.intensidad) ints.push(Number(c.intensidad));
        });
        const n = pos + neg + neu;
        return {
          tema: 'Todos',
          n: n,
          pct_pos: n ? Math.round(1000 * pos / n) / 10 : 0,
          pct_neg: n ? Math.round(1000 * neg / n) / 10 : 0,
          pct_neu: n ? Math.round(1000 * neu / n) / 10 : 0,
          int_media: ints.length
            ? Math.round(100 * (ints.reduce(function (a, b) { return a + b; }, 0) / ints.length)) / 100
            : 0,
        };
      }

      function pintarLista(id, cuentaId, textos) {
        const el = document.getElementById(id);
        const cuenta = document.getElementById(cuentaId);
        if (!el) return;
        if (cuenta) cuenta.textContent = textos.length ? '(' + fmtInt(textos.length) + ')' : '';
        el.innerHTML = '';
        el.dataset.total = String(textos.length);
        if (!textos.length) {
          el.innerHTML = '<p class="cuali-vacio">Sin comentarios en este grupo.</p>';
          return;
        }
        const lote = CUALI_ESTADO.lote;
        const crear = function (desde) {
          const frag = document.createDocumentFragment();
          textos.slice(desde, desde + lote).forEach(function (t) {
            const p = document.createElement('p');
            p.className = 'cuali-verbatim';
            p.textContent = '“' + t + '”';
            frag.appendChild(p);
          });
          el.appendChild(frag);
        };
        crear(0);
        el.onscroll = function () {
          const pintados = el.querySelectorAll('.cuali-verbatim').length;
          if (pintados >= textos.length) return;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
            const pista = document.createElement('p');
            pista.className = 'cuali-vacio';
            pista.textContent = 'Cargando más…';
            el.appendChild(pista);
            setTimeout(function () {
              if (pista.parentNode) pista.remove();
              crear(pintados);
            }, 60);
          }
        };
      }
      function pintarNucleo(f) {
        const fila = f || filaTodos();
        CUALI_ESTADO.seleccion = f || null;
        texto('cuali-cat', nombreFila(fila));
        texto('cuali-n', fmtInt(fila.n));
        texto('cuali-neg', fmtNum(fila.pct_neg, 2) + ' %');
        texto('cuali-neu', fmtNum(fila.pct_neu, 2) + ' %');
        texto('cuali-pos', fmtNum(fila.pct_pos, 2) + ' %');
        texto('cuali-int', fmtNum(fila.int_media, 2));
        const grupos = frasesDelTema(f ? (f.tema || f.dimension) : null);
        pintarLista('cuali-citas-neg', 'cuali-neg-cuenta', grupos.negativo);
        pintarLista('cuali-citas-pos', 'cuali-pos-cuenta', grupos.positivo);
      }
    }

      // Barras por CATEGORÍA: las 9 categorías del libro, cada una agrupando sus temas.
      function filasPorTemaPadre(seleccion) {
        const mapa = new Map();
        comentariosConFiltro(seleccion).forEach(function (c) {
          if (c.es_valido === false) return;
          const padre = categoriaDe(c);
          let g = mapa.get(padre);
          if (!g) {
            g = { tema: padre, categoria: padre, n: 0, n_neg: 0, n_pos: 0, n_neu: 0, ints: [] };
            mapa.set(padre, g);
          }
          const s = (c.sentimiento || 'neutro').toLowerCase();
          g.n += 1;
          if (s === 'positivo') g.n_pos += 1;
          else if (s === 'negativo') g.n_neg += 1;
          else g.n_neu += 1;
          if (c.intensidad) g.ints.push(Number(c.intensidad));
        });
        return Array.from(mapa.values()).map(function (g) {
          return {
            tema: g.categoria,
            categoria: g.categoria,
            n: g.n,
            n_neg: g.n_neg,
            n_pos: g.n_pos,
            n_neu: g.n_neu,
            pct_neg: g.n ? Math.round(1000 * g.n_neg / g.n) / 10 : 0,
            pct_pos: g.n ? Math.round(1000 * g.n_pos / g.n) / 10 : 0,
            pct_neu: g.n ? Math.round(1000 * g.n_neu / g.n) / 10 : 0,
            int_media: g.ints.length
              ? Math.round(100 * g.ints.reduce(function (a, b) { return a + b; }, 0) / g.ints.length) / 100
              : 0,
          };
        }).sort(function (a, b) { return b.n - a.n; })
          // Misma regla que los globos: las categorías con pocas frases no se dibujan.
          .filter(function (f) { return f.n >= MINIMO_FRASES; });
      }

    function dibujarBarras(filas) {
      const caja = document.getElementById('cuali-barras');
      if (!caja) return;
      if (!filas.length) {
        caja.innerHTML = '<p class="cuali-vacio">Ninguna categoría llega a ' + MINIMO_FRASES +
          ' frases con este filtro: sin volumen suficiente no se dibuja.</p>';
        return;
      }
      const top = filas.slice();   // todos los temas del periodo, ordenados por volumen
      // Ancho real disponible: se descuenta el relleno del contenedor para que 1 unidad del
      // viewBox sea 1 píxel (antes el SVG salía 6 px más estrecho y toda la escala se reducía).
      const estiloCaja = getComputedStyle(caja);
      const rellenoH = (parseFloat(estiloCaja.paddingLeft) || 0) +
        (parseFloat(estiloCaja.paddingRight) || 0);
      const W = Math.max(320, Math.round((caja.clientWidth || 640) - rellenoH));
      const alto = 26, oy = 10;
      // Las dos columnas de texto se miden con la fuente real, y los márgenes de los extremos
      // son iguales: así los rótulos no se pegan al borde izquierdo ni las cifras al derecho.
      const MARGEN = 8;
      const medirTexto = function (texto, clase) {
        const cont = document.createElement('span');
        cont.className = 'medidor-oculto';
        const hijo = document.createElement('span');
        hijo.className = clase;
        hijo.textContent = texto;
        cont.appendChild(hijo);
        document.body.appendChild(cont);
        const ancho = Math.ceil(hijo.getBoundingClientRect().width);
        document.body.removeChild(cont);
        return ancho;
      };
      const cifraDe = function (f) {
        return fmtNum(f.pct_neg, 2) + ' % · ' + fmtInt(f.n) + ' frases · ' + fmtNum(f.pct_pos, 2) + ' %';
      };
      const anchoRotulo = top.length
        ? Math.max.apply(null, top.map(function (f) {
          return medirTexto(f.categoria, 'cuali-eje cuali-etiqueta-tema');
        }))
        : 80;
      const anchoCifra = top.length
        ? Math.max.apply(null, top.map(function (f) { return medirTexto(cifraDe(f), 'cuali-eje'); }))
        : 120;
      const ox = Math.min(Math.max(anchoRotulo + 14, 70), Math.round(W * 0.45));
      const colDerecha = Math.min(anchoCifra + MARGEN, Math.round(W * 0.5));
      const H = oy + alto * top.length + 20;
      const semi = Math.max(24, (W - ox - colDerecha - MARGEN) / 2);
      const medio = ox + semi;
      // Ancho útil del rótulo: desde el margen izquierdo hasta la separación de las barras.
      const anchoEtiqueta = ox - 14;
      const partes = [];
      top.forEach(function (f, i) {
        const y = oy + i * alto;
        // Cada lado representa el 100 % de las frases: la barra no se recorta nunca.
        const neg = Math.min(semi * f.pct_neg / 100, semi);
        const pos = Math.min(semi * f.pct_pos / 100, semi);
        // El nombre va completo; se recorta después, midiendo el texto ya dibujado.
        partes.push('<text x="' + (ox - 10) + '" y="' + (y + 15) + '" ' +
          'class="cuali-eje cuali-etiqueta-tema" text-anchor="end">' + escapar(f.categoria) + '</text>');
        const datoNeg = 'data-tema="' + escapar(f.categoria) + '" data-lado="negativo"' +
          ' data-frases="' + (f.n_neg != null ? f.n_neg : Math.round(f.n * f.pct_neg / 100)) + '"' +
          ' data-pct="' + fmtNum(f.pct_neg, 2) + '"';
        const datoPos = 'data-tema="' + escapar(f.categoria) + '" data-lado="positivo"' +
          ' data-frases="' + (f.n_pos != null ? f.n_pos : Math.round(f.n * f.pct_pos / 100)) + '"' +
          ' data-pct="' + fmtNum(f.pct_pos, 2) + '"';
        partes.push('<rect x="' + (medio - neg) + '" y="' + (y + 3) + '" width="' + neg +
          '" height="13" rx="2" class="barra-neg" ' + datoNeg + '></rect>');
        partes.push('<rect x="' + medio + '" y="' + (y + 3) + '" width="' + pos +
          '" height="13" rx="2" class="barra-pos" ' + datoPos + '></rect>');
        // Los neutros, centrados en la línea: la mitad a cada lado del eje.
        const neu = Math.min(semi * (f.pct_neu || 0) / 100, semi);
        if (neu > 0) {
          const datoNeu = 'data-tema="' + escapar(f.categoria) + '" data-lado="neutro"' +
            ' data-frases="' + (f.n_neu != null ? f.n_neu : 0) + '"' +
            ' data-pct="' + fmtNum(f.pct_neu, 2) + '"';
          partes.push('<rect x="' + (medio - neu / 2) + '" y="' + (y + 3) + '" width="' + neu +
            '" height="13" rx="2" class="barra-neu" ' + datoNeu + '></rect>');
        }
        // Las cifras se centran en su columna y el porcentaje lleva su color: el negativo en
        // rojo y el positivo en verde, con el número de frases en el tono neutro del eje.
        // Alineadas a la derecha: los porcentajes terminan en el mismo punto.
        partes.push('<text x="' + (W - 2) + '" y="' + (y + 14) +
          '" class="cuali-eje" text-anchor="end">' +
          '<tspan class="cuali-cifra-neg">' + fmtNum(f.pct_neg, 2) + ' %</tspan>' +
          ' · ' + fmtInt(f.n) + ' frases · ' +
          '<tspan class="cuali-cifra-pos">' + fmtNum(f.pct_pos, 2) + ' %</tspan>' +
          '</text>');
      });
      // Pie del gráfico: el sentido de cada lado, como en el demo (ideas-graficos/demo.html).
      partes.push('<text x="' + (medio - 8) + '" y="' + (H - 15) +
        '" class="cuali-eje cuali-cifra-neg" text-anchor="end">← negativas</text>');
      partes.push('<text x="' + (medio + 8) + '" y="' + (H - 15) +
        '" class="cuali-eje cuali-cifra-pos" text-anchor="start">positivas →</text>');
      caja.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="height:auto;display:block" role="img" aria-label="Composición por categoría">' +
        '<line x1="' + medio + '" y1="' + oy + '" x2="' + medio + '" y2="' + (H - 14) + '" class="cuali-division"></line>' +
        partes.join('') + '</svg>';

      // El pie se alinea con el borde derecho de las cifras.

      // La ayuda del bloque se completa con las cifras de esta encuesta.
      const ayudaBarras = document.getElementById('cuali-ayuda-composicion');
      if (ayudaBarras && filas.length) {
        const dimensiones = (function () {
          const vistas = new Set();
          comentariosConFiltro().forEach(function (c) {
            if (c.es_valido === false) return;
            if (temaDe(c)) vistas.add(temaDe(c));
          });
          return vistas.size;
        })();
        const cats = filas.length;
        ayudaBarras.textContent = 'Las ' + fmtInt(dimensiones) + ' dimensiones se agrupan en ' +
          fmtInt(cats) + (cats === 1 ? ' categoría' : ' categorías') +
          ': a la izquierda el porcentaje de frases negativas, a la derecha el de positivas, y al ' +
          'final el número de frases. Ordenado de más a menos volumen y solo se dibujan las ' +
          'categorías con ' + MINIMO_FRASES + ' frases o más. Si el globo dice dónde mirar, ' +
          'esta tabla dice cómo está repartido el conjunto.';
      }

      // Tooltip de cada barra con sus frases y su porcentaje (módulo canónico SurveyTooltip).
      caja.querySelectorAll('rect.barra-neg, rect.barra-pos, rect.barra-neu').forEach(function (barra) {
        barra.addEventListener('mousemove', function (e) {
          const ttp = window.SurveyTooltip;
          if (!ttp || !ttp.show) return;
          const lado = barra.getAttribute('data-lado');
          const frases = barra.getAttribute('data-frases');
          const pct = barra.getAttribute('data-pct');
          ttp.show(e, barra.getAttribute('data-tema') + ' — ' +
            (lado === 'negativo' ? 'frases negativas: '
              : lado === 'neutro' ? 'frases neutras: ' : 'frases positivas: ') +
            fmtInt(Number(frases)) + ' (' + pct + ' %)', false);
        });
        barra.addEventListener('mouseleave', function () {
          const ttp = window.SurveyTooltip;
          if (ttp && ttp.hide) ttp.hide();
        });
      });

      // Ajuste fino: si un nombre no cabe de verdad, se acorta midiendo el texto dibujado.
      caja.querySelectorAll('text.cuali-etiqueta-tema').forEach(function (el) {
        if (el.getComputedTextLength() <= anchoEtiqueta) return;
        let texto = el.textContent;
        while (texto.length > 8 && el.getComputedTextLength() > anchoEtiqueta) {
          texto = texto.slice(0, -1);
          el.textContent = texto + '…';
        }
      });
    }

    // Matriz de sentimiento × intensidad: SVG con rectángulos redondeados (como el demo)
    // dibujado a tamaño real y, debajo, una tabla oculta para lectores de pantalla.
    let _matrizR = null;
    let _matrizAncho = 0;

  /** La matriz de intensidad del grupo pedido: la publicada si no hay filtro,
   *  o recalculada sobre los comentarios que pasan el filtro. */
  function matrizSegunFiltro(grupo) {
    const D = _data.getSurveyData() || {};
    const sel = seleccionDeGrupo(grupo);
    if (!hayFiltroCuali(sel)) return D.resumen_cualitativo;
    const matriz = { negativo: {}, neutro: {}, positivo: {} };
    comentariosConFiltro(sel).forEach(function (c) {
      const s = (c.sentimiento || 'neutro').toLowerCase();
      if (!matriz[s]) return;
      if (c.intensidad == null) return;
      const i = String(Math.min(Math.max(parseInt(c.intensidad, 10) || 1, 1), 5));
      matriz[s][i] = (matriz[s][i] || 0) + 1;
    });
    return { resumen: { matriz_intensidad: matriz } };
  }


    function dibujarMatrizIntensidad(R) {
      const caja = document.getElementById('cuali-matriz-intensidad');
      if (!caja || !R) return;
      _matrizR = R;
      const anchos = [1, 2, 3, 4, 5];
      const filas = ['negativo', 'neutro', 'positivo'];
      const nombre = { negativo: 'Negativo', neutro: 'Neutro', positivo: 'Positivo' };
      const matriz = (R.resumen && R.resumen.matriz_intensidad) || {};
      // Opacidad del demo (ideas-graficos/demo.html): alfa = 0,07 + 0,75·raíz(v/máx).
      // El rojo ya no va escrito a mano: se lee el token --ulima-red.
      const tintaDe = function (variable, respaldo) {
        const valor = (getComputedStyle(document.documentElement)
          .getPropertyValue(variable) || '').trim() || respaldo;
        const hexa = valor.replace('#', '');
        const completo = hexa.length === 3
          ? hexa.split('').map(function (c) { return c + c; }).join('')
          : hexa;
        return [
          parseInt(completo.slice(0, 2), 16),
          parseInt(completo.slice(2, 4), 16),
          parseInt(completo.slice(4, 6), 16),
        ].join(', ');
      };
      const tinta = {
        negativo: tintaDe('--ulima-red', '#FF0000'),
        neutro: '154, 163, 173',
        positivo: '46, 158, 91',
      };

      let mayor = 0;
      filas.forEach(function (s) {
        anchos.forEach(function (i) {
          const v = ((matriz[s] || {})[String(i)]) || 0;
          if (v > mayor) mayor = v;
        });
      });

      const W = Math.max(280, Math.round(caja.clientWidth || 640));
      _matrizAncho = W;
      const compacto = W < 520;
      const filaAlto = compacto ? 42 : 52;
      const hueco = compacto ? 6 : 10;
      // La columna de rótulos mide lo que mide el texto más ancho (más 10 px de separación),
      // y el resto se reparte en dos márgenes iguales a izquierda y derecha.
      const anchoRotulo = (function () {
        const lienzo = document.createElement('canvas').getContext('2d');
        lienzo.font = '700 12px Roboto, Lusitania, sans-serif';
        return Math.max.apply(null, filas.map(function (s) {
          return Math.ceil(lienzo.measureText(nombre[s]).width);
        }));
      })();
      const etiqueta = anchoRotulo + 10;
      const margen = Math.max(8, Math.round(W * 0.03));
      const anchoCelda = Math.max(24, (W - etiqueta - hueco * 4 - margen * 2) / 5);
      const inicio = margen + etiqueta;
      // La cabecera dice «Intensidad N» cuando el texto entra con al menos 6 px de aire
      // respecto de la etiqueta vecina; en tarjetas estrechas se queda en el número suelto.
      const cabeIntensidad = (function () {
        const lienzo = document.createElement('canvas').getContext('2d');
        lienzo.font = '500 10px Roboto, Lusitania, sans-serif';
        const ancho = Math.ceil(lienzo.measureText('Intensidad 5').width);
        return (anchoCelda + hueco) >= ancho + 6;
      })();
      const H = 24 + filaAlto * 3 + 6;
      const NS = 'http://www.w3.org/2000/svg';

      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', '100%');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Matriz de sentimiento e intensidad con el número de frases por celda');
      svg.style.height = 'auto';
      svg.style.display = 'block';

      const add = function (tag, attrs, texto) {
        const el = document.createElementNS(NS, tag);
        Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
        if (texto != null) el.textContent = texto;
        svg.appendChild(el);
        return el;
      };

      for (let c = 0; c < 5; c++) {
        add('text', { x: inicio + c * (anchoCelda + hueco) + anchoCelda / 2, y: 10,
          class: 'cuali-eje cuali-matriz-cabe', 'text-anchor': 'middle' },
          cabeIntensidad ? 'Intensidad ' + (c + 1) : String(c + 1));
      }

      filas.forEach(function (s, r) {
        const y = 18 + r * filaAlto;
        add('text', { x: margen + etiqueta - 10, y: y + (filaAlto - 6) / 2 + 4,
          class: 'cuali-matriz-rotulo ' + (s === 'negativo' ? 'neg' : s === 'positivo' ? 'pos' : 'neu'),
          'text-anchor': 'end' }, nombre[s]);
        anchos.forEach(function (i, c) {
          const valor = ((matriz[s] || {})[String(i)]);
          const razon = mayor > 0 ? (Number(valor) || 0) / mayor : 0;
          // El relleno va de un tono ya visible (0,22) al más intenso (0,82): así el número
          // blanco se lee también en los cubos de valor bajo. Antes el mínimo era 0,07
          // (casi blanco) y el número iba en negro, que sobre el rojo no se distinguía.
          const alfa = valor != null ? (0.07 + 0.75 * Math.sqrt(razon)).toFixed(2) : 0;
          add('rect', {
            x: inicio + c * (anchoCelda + hueco), y: y,
            width: anchoCelda, height: filaAlto - 6, rx: compacto ? 4 : 6,
            fill: 'rgba(' + tinta[s] + ', ' + alfa + ')'
          });
          // El número va en blanco en cuanto el cubo tiene color apreciable (alfa ≥ 0,25) y
          // solo queda en tinta oscura en los cubos casi blancos, donde el blanco no se vería.
          // Antes se aclaraba únicamente el máximo de cada fila y el resto se perdía.
          const enBlanco = valor != null && Number(alfa) >= 0.25;
          add('text', { x: inicio + c * (anchoCelda + hueco) + anchoCelda / 2,
            y: y + (filaAlto - 6) / 2 + 4,
            class: 'cuali-matriz-cifra' + (enBlanco ? ' clara' : ''), 'text-anchor': 'middle' },
            valor != null ? fmtNum(valor, 0) : '—');
        });
      });

      // Tabla oculta: los mismos datos, navegables por lectores de pantalla.
      let oculta = '<table class="sr-only"><caption>Sentimiento por intensidad</caption><thead><tr><th></th>';
      anchos.forEach(function (i) { oculta += '<th scope="col">Intensidad ' + i + '</th>'; });
      oculta += '</tr></thead><tbody>';
      filas.forEach(function (s) {
        oculta += '<tr><th scope="row">' + nombre[s] + '</th>';
        anchos.forEach(function (i) {
          const v = ((matriz[s] || {})[String(i)]);
          oculta += '<td>' + (v != null ? fmtNum(v, 0) : '—') + '</td>';
        });
        oculta += '</tr>';
      });
      oculta += '</tbody></table>';

      caja.innerHTML = '';
      caja.appendChild(svg);
      caja.insertAdjacentHTML('beforeend', oculta);

      // El pie se alinea con el borde derecho del último cubo.

      // Ayuda del bloque con el porcentaje real de frases de intensidad 2–3.
      const ayudaMatriz = document.getElementById('cuali-ayuda-matriz');
      if (ayudaMatriz) {
        let total = 0;
        let dosTres = 0;
        filas.forEach(function (s) {
          anchos.forEach(function (i) {
            const v = Number(((matriz[s] || {})[String(i)]) || 0);
            total += v;
            if (i === 2 || i === 3) dosTres += v;
          });
        });
        const pct = total > 0 ? Math.round((dosTres / total) * 1000) / 10 : 0;
        ayudaMatriz.textContent = 'Cruza el sentimiento con la fuerza con la que está escrita cada frase. ' +
          'Aquí la intensidad sirve para matizar, no para separar: el ' + fmtNum(pct, 1) + ' % de las ' +
          'frases se concentra en los niveles 2 y 3, así que como eje no distingue. Por eso se lee como ' +
          'detalle y no como coordenada.';
      }
    }


    function escapar(t) {
      return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // ── Distribución CSAT / NPS (barras apiladas por periodo) ──
    function renderDistributions(csatEntrada, npsEntrada) {
    const D = _data.getSurveyData() || {};
    const csat = csatEntrada || D.csat_dist || {};
    const nps = npsEntrada || D.nps_dist || {};

    const pct = (value, total) => (total > 0 ? (value / total) * 100 : 0);
    const fmtDecimal = (n, digits) => Number(n).toFixed(digits).replace('.', ',');
    const fmtPctSimple = (v, t) => (t === 0 ? '0,00 %' : fmtDecimal((v / t) * 100, 2) + ' %');
    const fmtPctDecimal = (v, t) => (t === 0 ? '0,00 %' : fmtDecimal((v / t) * 100, 2) + ' %');
    const fmtInt = (n) => fmtNum(n || 0, 0);

    function bindHover(barId, legendId) {
      document.querySelectorAll('#' + barId + ' .csat-segment').forEach(function (seg) {
        seg.addEventListener('mouseenter', function () {
          document.querySelectorAll('#' + legendId + ' .legend-item.highlight').forEach(function (el) { el.classList.remove('highlight'); });
          const item = document.querySelector('#' + legendId + ' .legend-item[data-label="' + seg.getAttribute('data-label') + '"]');
          if (item) item.classList.add('highlight');
        });
        seg.addEventListener('mouseleave', function () {
          document.querySelectorAll('#' + legendId + ' .legend-item.highlight').forEach(function (el) { el.classList.remove('highlight'); });
        });
      });
    }

    // NPS
    const prom = nps.promotores || 0;
    const pas = nps.pasivos || 0;
    const det = nps.detractores || 0;
    const npsTotal = prom + pas + det;
    const npsBar = $('nps-bar');
    const npsLegend = $('nps-legend');
    if (npsBar) {
      npsBar.innerHTML =
        '<div class="csat-bar-row">' +
          '<div class="csat-segment nps-prom" style="--w:' + pct(prom, npsTotal) + '%" data-label="Promotores (9-10)" data-value="' + fmtInt(prom) + ' (' + fmtPctDecimal(prom, npsTotal) + ')"><span class="csat-label">' + fmtPctSimple(prom, npsTotal) + '</span></div>' +
          '<div class="csat-segment nps-pas" style="--w:' + pct(pas, npsTotal) + '%" data-label="Pasivos (7-8)" data-value="' + fmtInt(pas) + ' (' + fmtPctDecimal(pas, npsTotal) + ')"><span class="csat-label">' + fmtPctSimple(pas, npsTotal) + '</span></div>' +
          '<div class="csat-segment nps-det" style="--w:' + pct(det, npsTotal) + '%" data-label="Detractores (0-6)" data-value="' + fmtInt(det) + ' (' + fmtPctDecimal(det, npsTotal) + ')"><span class="csat-label">' + fmtPctSimple(det, npsTotal) + '</span></div>' +
        '</div>';
      if (npsLegend) {
        npsLegend.innerHTML =
          '<div class="legend-item" data-label="Promotores (9-10)"><div class="legend-dot punto-gris700"></div>Promotores: ' + fmtInt(prom) + '</div>' +
          '<div class="legend-item" data-label="Pasivos (7-8)"><div class="legend-dot punto-gris400"></div>Pasivos: ' + fmtInt(pas) + '</div>' +
          '<div class="legend-item" data-label="Detractores (0-6)"><div class="legend-dot punto-naranja"></div>Detractores: ' + fmtInt(det) + '</div>';
        npsLegend.setAttribute('data-promotores', prom);
        npsLegend.setAttribute('data-pasivos', pas);
        npsLegend.setAttribute('data-detractores', det);
      }
      bindHover('nps-bar', 'nps-legend');
    }

    // CSAT
    const csatLabels = [
      { key: 'Totalmente satisfecho', color: 'var(--gray-900)' },
      { key: 'Muy satisfecho', color: 'var(--gray-600)' },
      { key: 'Satisfecho', color: 'var(--gray-400)' },
      { key: 'Insatisfecho', color: 'var(--ulima-orange)' },
      { key: 'Totalmente insatisfecho', color: 'var(--ulima-red)' }
    ];
    const csatTotal = csatLabels.reduce((s, item) => s + (csat[item.key] || 0), 0);
    const visibleLabels = csatLabels.filter((item) => (csat[item.key] || 0) > 0);
    const csatBar = $('csat-bar');
    const csatLegend = $('csat-legend');
    if (csatBar) {
      csatBar.innerHTML =
        '<div class="csat-bar-row">' +
          visibleLabels.map((item) => {
            const v = csat[item.key] || 0;
            return '<div class="csat-segment csat-var" style="--w:' + pct(v, csatTotal) + '%; --c:' + item.color + '" data-label="' + ET(item.key) + '" data-value="' + fmtInt(v) + ' (' + fmtPctDecimal(v, csatTotal) + ')"><span class="csat-label">' + fmtPctSimple(v, csatTotal) + '</span></div>';
          }).join('') +
        '</div>';
      if (csatLegend) {
        csatLegend.innerHTML = visibleLabels
          .map((item) => {
            const v = csat[item.key] || 0;
            return '<div class="legend-item" data-label="' + ET(item.key) + '"><div class="legend-dot punto-var" style="--c:' + item.color + '"></div>' + ET(item.key) + ': ' + fmtInt(v) + '</div>';
          })
          .join('');
      }
      bindHover('csat-bar', 'csat-legend');
    }

    adjustSegmentLabels('#nps-bar');
    adjustSegmentLabels('#csat-bar');
  }

  /**
   * Mide y ajusta de forma responsiva las etiquetas de segmentos de distribución.
   * Si la barra no cabe, renderiza etiquetas con líneas callout hacia arriba o abajo.
   */
  function adjustSegmentLabels(target) {
    let container, barRow;
    if (typeof target === 'string') {
      container = document.querySelector(target);
      if (!container) return;
      barRow = container.querySelector('.csat-bar-row');
    } else {
      barRow = target;
      container = barRow.parentElement;
    }
    if (!barRow || !container) return;

    const isDistBar = barRow.classList.contains('distribution-bar') || barRow.classList.contains('visibility-bar');
    const segSelector = isDistBar ? '.distribution-segment, .visibility-segment' : '.csat-segment';

    container.querySelectorAll('.csat-labels-above, .csat-labels-below').forEach((el) => el.remove());

    barRow.querySelectorAll(isDistBar ? '.dist-label' : '.csat-label').forEach((lbl) => {
      lbl.style.visibility = '';
    });

    const SAFETY_MARGIN = 16;
    const barWidth = barRow.offsetWidth;

    if (!barWidth) {
      barRow.addEventListener('animationend', function onEnd() {
        barRow.removeEventListener('animationend', onEnd);
        requestAnimationFrame(() => adjustSegmentLabels(target));
      }, { once: true });
      setTimeout(() => requestAnimationFrame(() => adjustSegmentLabels(target)), 1200);
      if (!container.dataset._visListener) {
        container.dataset._visListener = '1';
        document.addEventListener('visibilitychange', function visHandler() {
          if (!document.hidden) {
            document.removeEventListener('visibilitychange', visHandler);
            delete container.dataset._visListener;
            adjustSegmentLabels(target);
          }
        });
      }
      return;
    }

    const smallSegs = [];
    barRow.querySelectorAll(segSelector).forEach((seg) => {
      const segPct = isDistBar
        ? (parseFloat(seg.style.width) || 0) / 100
        : seg.offsetWidth / barWidth;
      const tooNarrow = isDistBar
        ? segPct < 0.015
        : seg.offsetWidth < 30;
      const tooSmall = segPct < 0.02;
      const textContent = (seg.textContent || '').trim();
      const textOverflows = isDistBar
        ? (textContent.length * 8 + SAFETY_MARGIN > seg.offsetWidth)
        : (() => { const lbl = seg.querySelector('.csat-label'); return lbl ? lbl.scrollWidth + SAFETY_MARGIN > seg.offsetWidth : false; })();
      const selected = textOverflows || tooNarrow || tooSmall;
      const isZero = isDistBar ? (parseFloat(seg.style.width) || 0) === 0 : segPct === 0;
      if (isZero || parseFloat(textContent.replace(',', '.')) === 0) {
        return;
      }
      if (selected) smallSegs.push(seg);
    });

    if (!smallSegs.length) {
      if (isDistBar) {
        const ROW_H = 6;
        const wa = document.createElement('div');
        wa.className = 'csat-labels-above';
        wa.style.height = (ROW_H + 4) + 'px';
        container.insertBefore(wa, barRow);
        const wb = document.createElement('div');
        wb.className = 'csat-labels-below';
        wb.style.height = (ROW_H + 4) + 'px';
        container.appendChild(wb);
      }
      return;
    }

    smallSegs.sort((a, b) => a.offsetWidth - b.offsetWidth);
    const aboveSegs = [];
    const belowSegs = [];
    smallSegs.forEach((seg, i) => {
      if (i % 2 === 0) aboveSegs.push(seg);
      else belowSegs.push(seg);
    });

    const ROW_H = 6;

    function createLabelWrap(className) {
      const w = document.createElement('div');
      w.className = className;
      return w;
    }

    const wrapAbove = createLabelWrap('csat-labels-above');
    container.insertBefore(wrapAbove, barRow);

    const wrapBelow = createLabelWrap('csat-labels-below');
    container.appendChild(wrapBelow);

    let distCumulativePct = 0;
    const distSegOffsets = [];
    if (isDistBar) {
      barRow.querySelectorAll(segSelector).forEach((seg) => {
        const pctWidth = parseFloat(seg.style.width) || 0;
        distSegOffsets.push({ seg, leftPct: distCumulativePct, pct: pctWidth });
        distCumulativePct += pctWidth;
      });
    }

    function renderLabelGroup(segs, wrap, isBelow) {
      if (!segs.length) return;
      const rows = [];
      const assignments = [];
      const wrapLeft = wrap.getBoundingClientRect().left;

      segs.forEach((seg) => {
        let cx;
        if (isDistBar) {
          const info = distSegOffsets.find((d) => d.seg === seg);
          cx = info ? ((info.leftPct + info.pct / 2) / 100) * barWidth : 0;
        } else {
          cx = (seg.getBoundingClientRect().left - wrapLeft) + seg.getBoundingClientRect().width / 2;
        }
        const txt = isDistBar ? (seg.textContent || '').trim() : (seg.querySelector('.csat-label')?.textContent || '');
        const temp = document.createElement('div');
        temp.className = 'csat-label-above';
        temp.textContent = txt;
        temp.className = 'medidor-oculto';
        document.body.appendChild(temp);
        const labelW = temp.scrollWidth || 30;
        document.body.removeChild(temp);

        const labelL = cx - labelW / 2;
        let row = 0;
        for (let r = 0; r <= rows.length; r++) {
          if (!rows[r] || labelL >= rows[r] + 10) { row = r; rows[r] = cx + labelW / 2; break; }
        }
        assignments.push({ seg, cx, labelW, row, txt });
      });

      const totalRows = rows.length || 1;

      assignments.forEach(({ seg, cx, row, txt }) => {
        const lbl = isDistBar ? seg.querySelector('.dist-label') : seg.querySelector('.csat-label');
        if (lbl) lbl.style.visibility = 'hidden';

        const segColor = getComputedStyle(seg).backgroundColor;
        const el = document.createElement('div');
        el.className = 'csat-label-above';
        el.textContent = txt;
        el.style.color = segColor;
        wrap.appendChild(el);
        el.style.left = cx + 'px';

        if (isBelow) {
          el.style.top = (row * ROW_H + 4) + 'px';
        } else {
          el.style.top = ((totalRows - row) * ROW_H - 12) + 'px';
        }

        const line = document.createElement('span');
        line.className = 'callout-line';
        line.style.background = segColor;
        if (isBelow) {
          line.style.top = 'auto';
          line.style.bottom = '100%';
          line.style.height = Math.max(4, (row * ROW_H + 4)) + 'px';
        } else {
          line.style.height = Math.max(4, (totalRows * ROW_H + 4) - el.offsetTop - el.offsetHeight) + 'px';
        }
        el.appendChild(line);

        const arm = document.createElement('span');
        arm.className = 'callout-arm';
        arm.style.background = segColor;
        line.appendChild(arm);

        const dot = document.createElement('span');
        dot.className = 'callout-dot';
        dot.style.background = segColor;
        el.appendChild(dot);
      });

      wrap.style.height = (totalRows * ROW_H + 4) + 'px';
    }

    renderLabelGroup(aboveSegs, wrapAbove, false);
    renderLabelGroup(belowSegs, wrapBelow, true);

    const hAbove = parseFloat(wrapAbove.style.height) || 0;
    const hBelow = parseFloat(wrapBelow.style.height) || 0;
    const maxH = Math.max(hAbove, hBelow);
    if (maxH > 0) {
      wrapAbove.style.height = maxH + 'px';
      wrapBelow.style.height = maxH + 'px';
    }
  }

  // Re-ajustar etiquetas externas al redimensionar la ventana (debounced)
  let resizeT;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      adjustSegmentLabels('#nps-bar');
      adjustSegmentLabels('#csat-bar');
      igualarCabecerasPromedio();
    }, 150);
  });

  window.SurveyPortalSurvey = {
    reRenderCuali: function () { aplicarFiltrosCuali(); },
    reRenderCualiComp: function () {
      const sel = seleccionDeGrupo('cualiComp');
      dibujarBarras(filasPorTemaPadre(sel));
      dibujarMatrizIntensidad(matrizSegunFiltro('cualiComp'));
    },
    reRenderKpi: function () { reRenderKpi(); },
    renderSurveyView: renderSurveyView,
    renderDistributions: renderDistributions,
    renderTop3Cards: renderTop3Cards,
    renderTop3Bars: renderTop3Bars,
    renderTablaDetalle: renderTablaDetalle,
    renderPreguntas: renderPreguntas,
    renderVisibilidad: renderVisibilidad,
    formatDimensionName: window.SurveyFormatters.formatDimensionName,
    showBarTooltip: showBarTooltip,
    initBarLabelTooltips: initBarLabelTooltips,
    adjustSegmentLabels: adjustSegmentLabels
  };
})();
