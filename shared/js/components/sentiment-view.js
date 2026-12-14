/**
 * SURVEY SENTIMENT VIEW — Renderizador del análisis cualitativo y semántico.
 *
 * Muestra KPIs de comentarios, chips de temas semánticos principales,
 * tarjetas de insights cualitativos (insatisfacción/mejora/fortalezas) con frases reales,
 * y la tabla detallada de comentarios agrupados por carrera.
 *
 * Dependencias: SurveyFormatters, SurveyDOMHelpers, SurveySanitizer (globales)
 *
 * @module components/sentiment-view
 * @version 3.0.0
 */
window.SurveySentimentView = (() => {

  'use strict';

  // Los cortes de la escala del NPS viven en config/constants.js.
  const CORTE_PROMOTOR = window.SURVEY_META?.('NPS_PROMOTOR');
  const CORTE_PASIVO = window.SURVEY_META?.('NPS_PASIVO');

  const _fmt = window.SurveyFormatters;
  const _dh = window.SurveyDOMHelpers;
  const _san = window.SurveySanitizer;
  const _ttp = window.SurveyTooltip;

  const C = window.SURVEY_CONFIG || {};
  const CICLOS_ESTUDIOS_GENERALES = C.CICLOS_ESTUDIOS_GENERALES;

  const esEstudiosGen = _dh.esEstudiosGen;
  const $ = _dh.$;

  // State for the Paginated Comment Explorador
  const state = {
    originalComments: [],
    filteredComments: [],
    currentPage: 0,
    pageSize: 10,          // comentarios por bloque (la tabla muestra 10 y carga más al desplazarse)
    renderizadas: 0,       // cuántas filas hay ahora mismo en el DOM
    sentimentCache: null
  };



  // Populate dynamic category selector
  function populateExploradorTopicsDropdown(comentarios) {
    const select = $('explorador-categoria');
    if (!select) return;

    const currentVal = select.value;
    const categoriasDe = function (c) { return c.categoria_padre || c.categoria || ''; };
    const categories = [...new Set(comentarios.filter(c => c.es_valido).map(categoriasDe))].filter(Boolean).sort();

    select.innerHTML = '<option value="">Todas las categorías</option>';
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    });

    if (categories.includes(currentVal)) {
      select.value = currentVal;
    }

    if (select.__custom) {
      select.__custom.update();
    }
  }

  /** Llena Dependencia y Carrera con lo que traen los comentarios visibles.
   *  La segunda se limita a la dependencia elegida, para no ofrecer combinaciones vacías. */
  /** El filtro de la primera columna de la tabla (Carrera, Programa o Dependencia).
   *  Los valores salen de los comentarios visibles: así nunca ofrece uno vacío. */
  function populateExploradorUnidad(comentarios) {
    const sel = $('explorador-unidad');
    if (!sel) return;
    const limpio = (v) => (v == null ? '' : String(v).trim());
    const actual = sel.value;
    const valores = [...new Set(comentarios.map(c => limpio(c.carrera)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'));

    const textoVacio = sel.getAttribute('data-vacio') || 'Todos';
    sel.innerHTML = '<option value="">' + textoVacio + '</option>';
    valores.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
    if (valores.includes(actual)) sel.value = actual;

    const grupo = $('explorador-unidad-grupo');
    if (grupo) grupo.hidden = !valores.length;
    if (sel.__custom) sel.__custom.update();
  }


  function resetExploradorFilters() {
    const searchInput = $('explorador-search');
    if (searchInput) searchInput.value = '';
    
    const catSelect = $('explorador-categoria');
    if (catSelect) {
      catSelect.value = '';
      if (catSelect.__custom) catSelect.__custom.update();
    }
    
    const sentSelect = $('explorador-sentimiento');
    if (sentSelect) {
      sentSelect.value = '';
      if (sentSelect.__custom) sentSelect.__custom.update();
    const unidadSelect = $('explorador-unidad');
    if (unidadSelect) {
      unidadSelect.value = '';
      if (unidadSelect.__custom) unidadSelect.__custom.update();
    }
    }
    
    applyExploradorFilters();
  }

  // Texto comparable: sin tildes, sin mayúsculas y con los espacios recortados. Así «academico»
  // encuentra «académico» y un espacio de más al pegar una palabra no deja la tabla vacía.
  function normalizarParaBuscar(valor) {
    return (valor == null ? '' : String(valor))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Filter comments for the paginated list
  function applyExploradorFilters() {
    const searchVal = normalizarParaBuscar($('explorador-search')?.value);
    const catVal = $('explorador-categoria')?.value || '';
    const sentVal = $('explorador-sentimiento')?.value || '';
    const unidadVal = $('explorador-unidad')?.value || '';

    // First, apply the independent business filters for this specific block
    const baseComments = getFilteredSubset('cuali');

    // Then, apply the explorador specific filters
    state.filteredComments = baseComments.filter(c => {
      // El filtro «Categoría» compara con la categoría del libro (la que agrupa los temas);
      // antes usaba `categoria`, que en estos datos es el tema fino.
      const itemParent = c.categoria_padre || c.categoria;
      if (catVal && itemParent !== catVal) return false;
        if (unidadVal && String(c.carrera || '').trim() !== unidadVal) return false;
      if (sentVal && c.sentimiento !== sentVal) return false;

      if (searchVal) {
        // Solo el texto que se ve en la columna «Comentario»: lo que escribió el encuestado.
        const comentario = normalizarParaBuscar(c.comentario_original || c.fragmento_original);
        if (comentario.indexOf(searchVal) === -1) return false;
      }

      return true;
    });

    state.currentPage = 0;
    state.renderizadas = 0;
    renderExplorerTable();
    asegurarBarraDeScroll();
  }

  // ¿Algún comentario del ítem trae ciclo de verdad? Los datos ausentes llegan como «NA».
  function hayCicloReal() {
    return (state.originalComments || []).some(function (c) {
      const v = (c.ciclo == null ? '' : String(c.ciclo)).trim();
      return v && !/^(na|n\/a|s\/d|sin dato|sin datos)$/i.test(v);
    });
  }

  // La columna «Ciclo» solo se muestra si aporta información.
  function ajustarColumnaCiclo() {
    const tabla = $('tabla-explorador-comentarios');
    if (!tabla) return;
    tabla.classList.toggle('sin-ciclo', !hayCicloReal());
  }

  // Resalta dentro del comentario original el trozo que se analizó en «Comentario analizado».
  // El texto mostrado es siempre el original; solo se le añade la negrita al fragmento.
  // Se admite diferencia de mayúsculas y de espacios dobles (el analizado viene normalizado).
  function conFragmentoResaltado(original, fragmento) {
    const texto = original == null ? '' : String(original);
    const trozo = fragmento == null ? '' : String(fragmento).trim();
    if (!texto || !trozo) return _san.escapeHTML(texto);

    const patron = trozo
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
    let coincidencia = null;
    try {
      coincidencia = new RegExp(patron, 'i').exec(texto);
    } catch (e) {
      coincidencia = null;
    }
    if (!coincidencia) return _san.escapeHTML(texto);

    const inicio = coincidencia.index;
    const fin = inicio + coincidencia[0].length;
    return _san.escapeHTML(texto.slice(0, inicio)) +
      '<strong>' + _san.escapeHTML(texto.slice(inicio, fin)) + '</strong>' +
      _san.escapeHTML(texto.slice(fin));
  }

  // Render rows in the comments table
  function renderExplorerTable() {
    const tbody = $('tbody-explorador-comentarios');
    if (!tbody) return;

    tbody.replaceChildren();
    ajustarColumnaCiclo();
    // Se pintan los bloques ya cargados: 10 al empezar y 10 más cada vez que se llega al final.
    state.renderizadas = Math.min(
      Math.max(state.pageSize, state.renderizadas || 0),
      state.filteredComments.length
    );
    const start = 0;
    const end = state.renderizadas;
    const pageComments = state.filteredComments.slice(start, end);

    if (pageComments.length === 0) {
      const columnas = $('tabla-explorador-comentarios').classList.contains('sin-ciclo') ? 7 : 8;
      tbody.innerHTML = '<tr><td colspan="' + columnas + '" class="text-center celda-vacia">' +
        'No se encontraron comentarios con los filtros actuales.</td></tr>';
      return;
    }

    const fragment = document.createDocumentFragment();
    pageComments.forEach(c => {
      const tr = document.createElement('tr');

      let sentBadge = '';
      if (!c.es_valido) {
        const motivoLabel = c.motivo_invalidez === 'spam_o_ruido' ? 'Ruido' : 'Sin opinión';
        sentBadge = `<span class="insignia insignia-ruido">${motivoLabel}</span>`;
      } else {
        let estado = 'neutro', label = 'Neutro';
        if (c.sentimiento === 'positivo') {
          estado = 'positivo';
          label = 'Positivo';
        } else if (c.sentimiento === 'negativo') {
          estado = 'negativo';
          label = 'Negativo';
        }
        sentBadge = `<span class="insignia insignia-${estado}">${label}</span>`;
      }

      let nivelNps = 'det';
      if (c.nps_score >= CORTE_PROMOTOR) nivelNps = 'prom';
      else if (c.nps_score >= CORTE_PASIVO) nivelNps = 'pas';
      const npsBadge = `<span class="insignia-nps insignia-nps-${nivelNps}">${c.nps_score}</span>`;

      let safeCiclo = '-';
      if (c.ciclo) {
        safeCiclo = _fmt.formatCicloText(c.ciclo).replace(/\s*ciclo\s*/i, '');
      }

      const textoAbiertoText = c.comentario_original || c.fragmento_original;
      const ideaAnalizadaText = c.fragmento_mostrar || c.fragmento_original;
      // El trozo analizado se marca en negrita dentro del comentario original.
      const textoAbierto = conFragmentoResaltado(textoAbiertoText, ideaAnalizadaText);

      tr.innerHTML = `
        <td class="celda-carrera-izq">${_san.escapeHTML(c.carrera)}</td>
        <td class="text-center celda-suave">${safeCiclo}</td>
        <td class="text-center">${npsBadge}</td>
        <td class="celda-texto">${textoAbierto}</td>
        <td class="celda-suave">${_san.escapeHTML(c.categoria || '-')}</td>
        <td class="text-center">${sentBadge}</td>
        <td class="text-center celda-destacada">${c.intensidad ? Math.round(Number(c.intensidad)) : '-'}</td>
      `;
      fragment.appendChild(tr);
    });
    tbody.appendChild(fragment);
  }

  // Las diez filas caben justas en la caja, así que no habría desborde y la barra desaparecería: sin
  // barra no se puede llegar al final, y sin llegar al final no se cargaría el siguiente bloque. Este
  // ajuste carga bloques hasta que el contenido desborde y la barra tenga sentido.
  function asegurarBarraDeScroll() {
    const tabla = $('tabla-explorador-comentarios');
    const caja = tabla ? tabla.closest('.table-scroll') : null;
    if (!caja) return;
    let vueltas = 0;
    while (state.renderizadas < state.filteredComments.length &&
           caja.scrollHeight <= caja.clientHeight + 1 &&
           vueltas < 4) {
      state.renderizadas = Math.min(state.renderizadas + state.pageSize, state.filteredComments.length);
      renderExplorerTable();
      vueltas += 1;
    }
  }

  // Carga el siguiente bloque de comentarios cuando la tabla llega al final.
  function ampliarExplorador() {
    const total = state.filteredComments.length;
    if ((state.renderizadas || 0) >= total) return;
    state.renderizadas = Math.min((state.renderizadas || 0) + state.pageSize, total);
    renderExplorerTable();
  }

  // Set up event listeners
  function setupExploradorListeners() {
    const searchInput = $('explorador-search');
    if (searchInput && !searchInput.dataset.listener) {
      searchInput.addEventListener('input', () => {
        applyExploradorFilters();
      });
      searchInput.dataset.listener = 'true';
    }

    const _cs = window.SurveyCustomSelect;

    const catSelect = $('explorador-categoria');
    if (catSelect && !catSelect.__custom && _cs) {
      catSelect.__custom = _cs.create(catSelect, () => {
        applyExploradorFilters();
      });
    }

    const sentSelect = $('explorador-sentimiento');
    if (sentSelect && !sentSelect.__custom && _cs) {
      sentSelect.__custom = _cs.create(sentSelect, () => {
        applyExploradorFilters();
      });

    const unidadSelect = $('explorador-unidad');
    if (unidadSelect && !unidadSelect.__custom && _cs) {
      unidadSelect.__custom = _cs.create(unidadSelect, () => {
        applyExploradorFilters();
      });
    }
    }



    const resetBtn = $('explorador-reset');
    if (resetBtn && !resetBtn.dataset.listener) {
      resetBtn.addEventListener('click', () => {
        resetExploradorFilters();
      });
      resetBtn.dataset.listener = 'true';
    }

    // La tabla carga más comentarios al llegar al final de su barra de desplazamiento.
    const scrollExplorador = document.querySelector('#tabla-explorador-comentarios')
      ? document.querySelector('#tabla-explorador-comentarios').closest('.table-scroll')
      : null;
    if (scrollExplorador && !scrollExplorador.dataset.listener) {
      scrollExplorador.addEventListener('scroll', () => {
        const margen = 60;
        if (scrollExplorador.scrollTop + scrollExplorador.clientHeight >=
            scrollExplorador.scrollHeight - margen) {
          ampliarExplorador();
        }
      });
      scrollExplorador.dataset.listener = 'true';
    }
  }

  function getFilteredSubset(prefix) {
    if (!state.originalComments) return [];
    let filtroFac = $(`srv-fac-${prefix}`)?.value || '';
    const filtroGrado = $(`srv-grado-${prefix}`)?.value || '';
    let filtroCar = $(`srv-car-${prefix}`)?.value || '';
    const filtroCiclo = _dh.getSelectedValues($(`srv-ciclo-${prefix}`)) || '';
    
    // Defensa extra contra valores residuales del select original (placeholders sin value vacío)
    if (filtroFac.toLowerCase().includes('todas')) filtroFac = '';
    if (filtroCar.toLowerCase().includes('todas')) filtroCar = '';

    return state.originalComments.filter(c => {
      if (filtroCar && c.carrera !== filtroCar) return false;
      if (!filtroCar && filtroGrado && window.SurveyPortalData
        && window.SurveyPortalData.gradoDePrograma(c.carrera) !== filtroGrado) return false;
      if (filtroFac) {
        // «Estudios Generales» solo actúa como pseudo-filtro por ciclo en las encuestas que
        // tienen ciclo; en Docentes Pregrado es un grupo real de docentes.
        const fil = (window.SurveyPortalData && window.SurveyPortalData.getSurveyData)
          ? (window.SurveyPortalData.getSurveyData() || {}).filtros || {} : {};
        const pseudoEG = !!fil.has_ciclo && esEstudiosGen(filtroFac);
        if (pseudoEG) {
          const cycles = filtroCiclo ? (Array.isArray(filtroCiclo) ? filtroCiclo : [filtroCiclo]) : CICLOS_ESTUDIOS_GENERALES;
          if (!cycles.includes(c.ciclo)) return false;
        } else if (c.facultad !== filtroFac) {
          return false;
        }
      } else if (filtroCiclo) {
        const selectedCycles = Array.isArray(filtroCiclo) ? filtroCiclo : [filtroCiclo];
        if (selectedCycles.length > 0 && !selectedCycles.includes(c.ciclo)) return false;
      }
      return true;
    });
  }

  function init(sentimientoData, totalRespuestasGlobal, exportConfig, npsData) {
    if (!sentimientoData) return;

    // Cargar comentarios directamente desde la raíz del JSON
    state.originalComments = sentimientoData.comentarios || [];
    state.sentimentCache = sentimientoData;
    state.totalRespuestasGlobal = totalRespuestasGlobal;
    state.exportConfig = exportConfig || null;
  state.npsData = npsData || null;

    const kpiGrid = $('sentiment-kpis');
    if (kpiGrid && (!sentimientoData.topicos || !sentimientoData.topicos.length)) {
      kpiGrid.innerHTML = `<p class="sin-datos sin-datos-lg">
        No hay datos de análisis semántico disponibles para este período.</p>`;
    }

    // Renderizar insights IA (Fase 8)
  }


  function updateDetalle() {
    const subset = getFilteredSubset('cuali');
    populateExploradorTopicsDropdown(subset);
      populateExploradorUnidad(subset);
    setupExploradorListeners();
    applyExploradorFilters();
  }

  return {
    init,
    updateDetalle,
    applyExploradorFilters,
  };
})();
