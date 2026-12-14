/* ============================================================
   SURVEY PORTAL FILTERS — Sistema de filtros en cascada de la
   vista 1.1 (grupos independientes: top3 / radar / detalle).
   Expone window.SurveyPortalFilters.
   NOTA: se reutilizan los componentes externos SurveyCustomSelect
   y SurveyMultiselect (window.SurveyCustomSelect/SurveyMultiselect)
   en bindCustomSelect/bindMultiselect. El SurveyFilterController
   externo NO se usa: su esquema de IDs (filter-facultad-*) y su
   reset centralizado son incompatibles con los grupos independientes
   de la vista 1.1 (srv-fac-*, reset por grupo, select de categorías
   en radar, y grupo detalle sin select de carrera).
   ============================================================ */
(function () {
  'use strict';

  var _core = window.SurveyPortalCore;
  var _data = window.SurveyPortalData;
  var _dh = window.SurveyDOMHelpers;
  var esc = _core.esc;
  var fmtNum = _core.fmtNum;
  var formatCicloText = _core.formatCicloText;

  // En posgrado la columna de agrupación se declara como «Programa» (no «Carrera»): el
  // filtro y su opción vacía se rotulan con ese nombre. El resto de encuestas no cambia.
  function usaPrograma() {
    var d = _data.getSurveyData ? _data.getSurveyData() : null;
    var decl = d && d.filtros && d.filtros.preguntas;
    if (!Array.isArray(decl)) return false;
    var fila = decl.filter(function (x) { return x && x.id === 'carrera'; })[0];
    return !!fila && String(fila.nombre || '').trim() === 'Programa';
  }

  function etiquetaDeCarrera() {
    var u = _data.unidad ? _data.unidad() : null;
    // El filtro se rotula con la dimensión del libro («Carrera», «Programa», «Dependencia»).
    // «Carrera o Programa» describe la tabla, pero como nombre de filtro se usa «Carrera».
    var base = (u && u.dimension) ? u.dimension : (usaPrograma() ? 'Programa' : 'Carrera');
    return base + ':';
  }

  // En posgrado el ciclo se declara como «Nivel / Semestre actual:»; se usa ese nombre.
  function declaracionDeColumna(id) {
    var d = _data.getSurveyData ? _data.getSurveyData() : null;
    var decl = d && d.filtros && d.filtros.preguntas;
    if (!Array.isArray(decl)) return null;
    return decl.filter(function (x) { return x && x.id === id; })[0] || null;
  }

  function etiquetaDeCiclo() {
    // En posgrado el filtro se llama «Nivel:» (la pregunta es por el nivel o semestre actual).
    return declaracionDeColumna('nivel_semestre_actual') ? 'Nivel:' : 'Ciclo:';
  }

  // Posgrado no tiene unidades academicas: su unica «facultad» es «Otra» y el filtro no aporta.
  // Se decide por la declaracion de la columna (Programa), no por el numero de valores, para no
  // tocar otras encuestas que tambien publican una sola dependencia.
  function sinFiltroDeFacultad() {
    // Posgrado declara la columna de agrupación como «Programa» y no tiene facultades; No
    // Docentes agrupa por dependencia y tampoco. Cuando el JSON no publica facultades, el
    // filtro no aporta y se oculta (antes mostraba «Otra»).
    var d = _data.getSurveyData ? _data.getSurveyData() : null;
    var F = (d && d.filtros) || {};
    if (Array.isArray(F.facultades) && F.facultades.length === 0) return true;
    return usaPrograma();
  }

  // La opción vacía del filtro acompaña a su etiqueta: en posgrado se repite el nombre del
  // filtro («Nivel / Semestre actual»); en el resto, «Todos los ciclos».
  function opcionVaciaDeCiclo() {
    return etiquetaDeCiclo() === 'Ciclo:' ? 'Todos los ciclos' : 'Todos los niveles';
  }

  // El filtro de ciclo solo existe en Alumnos Pregrado (1.1). En posgrado (1.2) lo sustituye
  // «Nivel / Semestre actual:». El resto de encuestas no lo muestran.
  function muestraFiltroDeCiclo() {
    var fase = (window.state && window.state.activePhaseId) || '';
    if (fase === '1.1') return true;
    return !!declaracionDeColumna('nivel_semestre_actual');
  }

  function opcionVaciaDeCarrera() {
    var u = _data.unidad ? _data.unidad() : null;
    var plural = (u && u.plural) ? u.plural : (usaPrograma() ? 'programas' : 'carreras');
    // El filtro se llama «Carrera», así que su opción vacía dice «Todas las carreras».
    if (plural === 'carreras o programas') plural = 'carreras';
    // El artículo depende del sustantivo, no de su terminación: «dependencias», «carreras» y
    // «facultades» son femeninos; «programas» es masculino. Antes solo se reconocía «carrera»,
    // así que en No Docentes salía «Todos los dependencias».
    var MASCULINOS = { programa: 1, programas: 1 };
    var singular = (u && u.singular) ? String(u.singular) : (usaPrograma() ? 'programa' : 'carrera');
    var masculino = !!MASCULINOS[singular];
    return ((masculino ? 'Todos los ' : 'Todas las ') + plural);
  }
  var $ = _dh.$;

  // Reemplaza las <option> de un select conservando la selección previa
  // cuando el valor sigue existiendo en la nueva lista.
  function populateSelect(sel, placeholder, values, displayValues) {
    if (!sel) return;
    let prev;
    if (sel.multiple) {
      prev = Array.from(sel.selectedOptions).map(o => o.value).filter(Boolean);
    } else {
      prev = sel.value;
    }
    sel.innerHTML = '<option value="">' + esc(placeholder) + '</option>';
    (values || []).forEach((v, i) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = (displayValues && displayValues[i]) || v;
      if (sel.multiple) {
        if (prev.indexOf(v) !== -1) opt.selected = true;
      } else if (prev === v) {
        opt.selected = true;
      }
      sel.appendChild(opt);
    });
  }

  function getCatsOptions() {
    const cats = [];
    (_data.getSurveyData().dims || []).forEach(d => { if (d.categoria && cats.indexOf(d.categoria) === -1) cats.push(d.categoria); });
    cats.sort();
    return cats;
  }

  // Carreras del filtro: «Programa de Estudios Generales» primero, como en el filtro de
  // facultad, y el resto por orden alfabético.
  /** Los grados académicos que hay en la encuesta, en orden Maestría → Doctorado. */
  function gradosDeLaEncuesta() {
    const carreras = _data.getCarrerasForFiltro('') || [];
    const vistos = [];
    carreras.forEach(function (c) {
      const g = _data.gradoDePrograma ? _data.gradoDePrograma(c) : '';
      if (g && vistos.indexOf(g) === -1) vistos.push(g);
    });
    const orden = { 'Maestría': 0, 'Doctorado': 1 };
    return vistos.sort(function (a, b) {
      const oa = orden[a] === undefined ? 9 : orden[a];
      const ob = orden[b] === undefined ? 9 : orden[b];
      return oa - ob || a.localeCompare(b, 'es');
    });
  }

  function opcionesDeCarrera(fac, grado) {
    var todas = (_data.getCarrerasForFiltro(fac) || []).slice();
    if (grado) todas = todas.filter(function (c) {
      return (_data.gradoDePrograma ? _data.gradoDePrograma(c) : '') === grado;
    });
    // Estudios Generales no es una carrera: si se elige como unidad, la lista queda vacía
    // y el desplegable solo muestra «Todas las carreras».
    const esUnidadEG = !!(fac && _data.esEstudiosGenPortal && _data.esEstudiosGenPortal(fac));
    if (esUnidadEG) return [];
    todas = todas.filter(function (c) { return c !== _data.PROGRAMA_ESTUDIOS_GENERALES; });
    // Alfabético: antes se forzaba Estudios Generales al principio y en 1.8 (dependencias)
    // rompía el orden.
    return todas.sort(function (a, b) { return a.localeCompare(b, 'es'); });
  }

  // Actualiza las opciones de carrera/ciclo (y categorías en radar) sin
  // re-renderizar la vista. No toca la selección de facultad.
  function refreshSelects(grupo) {
    const g = window.__surveyFilter ? window.__surveyFilter[grupo] : null;
    if (!g) return;

    const gradoSel = $('srv-grado-' + grupo);
    g.grado = gradoSel ? gradoSel.value : '';
    const carSel = $('srv-car-' + grupo);
    if (carSel) {
      populateSelect(carSel, opcionVaciaDeCarrera(), opcionesDeCarrera(g.fac, g.grado));
      if (carSel.__custom && carSel.__custom.update) carSel.__custom.update();
    }

    const cicSel = $('srv-ciclo-' + grupo);
    const ciclos = _data.getCiclosForFiltro(g.fac, g.car);
    if (cicSel) {
      populateSelect(cicSel, opcionVaciaDeCiclo(), ciclos, ciclos.map(formatCicloText));
      if (cicSel.__multiselect && cicSel.__multiselect.update) cicSel.__multiselect.update();
    }

    if (grupo === 'radar') {
      const catSel = $('srv-cat-radar');
      if (catSel) {
        populateSelect(catSel, 'Todas las categorías', getCatsOptions());
        if (catSel.__multiselect && catSel.__multiselect.update) catSel.__multiselect.update();
      }
    }
  }

  function buildFiltroHtml(grupo) {
    const sel = window.__surveyFilter[grupo];
    const isRadar = grupo === 'radar';
    const isDetalle = grupo === 'detalle';
    const F = _data.getSurveyData().filtros;

    function facOptionsHtml() {
      const hasCiclo = !!F.has_ciclo;
      const todas = (F.facultades || []).toSorted();
      const resto = todas.filter(f => f !== _data.PROGRAMA_ESTUDIOS_GENERALES);
      // «Estudios Generales» encabeza siempre la lista: en las encuestas con ciclo es el
      // pseudo-filtro de los dos primeros ciclos y en Docentes Pregrado una unidad académica más.
      const items = (hasCiclo || todas.length !== resto.length)
        ? [_data.PROGRAMA_ESTUDIOS_GENERALES].concat(resto)
        : resto;
      return '<option value="">Todas las unidades académicas</option>' +
        items.map(f => '<option value="' + esc(f) + '"' + (sel.fac === f ? ' selected' : '') + '>' + esc(f) + '</option>').join('');
    }
    function carOptionsHtml() {
      const cars = opcionesDeCarrera(sel.fac, sel.grado);
      return '<option value="">' + opcionVaciaDeCarrera() + '</option>' +
        cars.map(c => '<option value="' + esc(c) + '"' + (sel.car === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    }
    function cicloOptionsHtml() {
      const ciclos = _data.getCiclosForFiltro(sel.fac, sel.car);
      const selCic = Array.isArray(sel.ciclos) ? sel.ciclos : [];
      return '<option value="">' + opcionVaciaDeCiclo() + '</option>' +
        ciclos.map(c => '<option value="' + esc(c) + '"' + (selCic.indexOf(c) !== -1 ? ' selected' : '') + '>' + esc(formatCicloText(c)) + '</option>').join('');
    }
    function catOptionsHtml() {
      const cats = getCatsOptions();
      return '<option value="">Todas las categorías</option>' +
        cats.map(c => '<option value="' + esc(c) + '"' + (sel.cats.indexOf(c) !== -1 ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    }

    // Solo se pinta la barra si hay al menos un control: en las encuestas por programa la
    // tabla «Detalle por Programa» no tiene filtros (ni facultad, ni programa, ni ciclo) y antes
    // quedaba una barra con el botón «Limpiar» suelto, sin nada que limpiar.
    const muestraFac = !sinFiltroDeFacultad();
    const muestraCar = !isDetalle;
    const muestraCic = muestraFiltroDeCiclo();
    if (!isRadar && !muestraFac && !muestraCar && !muestraCic) return '';

    let html = '<div class="filter-container' + (isRadar ? ' filter-container-wrap' : '') + '" role="group" aria-label="Filtros de ' + grupo + '">';

    if (isRadar) {
      html += '<div class="filter-group">' +
        '<label class="filter-label" for="srv-cat-radar">Categoría:</label>' +
        '<select class="filter-select" id="srv-cat-radar" multiple data-multiselect="true">' + catOptionsHtml() + '</select></div>';
    }

    if (muestraFac) {
      html += '<div class="filter-group">' +
        '<label class="filter-label" for="srv-fac-' + grupo + '">' +
          // En Alumnos Pregrado el filtro incluye el Programa de Estudios Generales,
          // así que se rotula «Unidad»; en el resto sigue siendo «Facultad».
          (['1.1', '1.3', '1.4', '1.6'].indexOf(window.state && window.state.activePhaseId) !== -1
            ? 'Unidad' : 'Facultad') + ':</label>' +
        '<select class="filter-select" id="srv-fac-' + grupo + '">' + facOptionsHtml() + '</select></div>';
    }

    // En posgrado la encuesta mide programas de dos grados: elegir el grado agrupa sus
    // programas, igual que la facultad agrupa las carreras.
    const grados = gradosDeLaEncuesta();
    if (muestraCar && grados.length > 1) {
      html += '<div class="filter-group">' +
        '<label class="filter-label" for="srv-grado-' + grupo + '">Grado:</label>' +
        '<select class="filter-select" id="srv-grado-' + grupo + '">' +
          '<option value="">Todos los grados</option>' +
          grados.map(function (g) {
            return '<option value="' + esc(g) + '">' + esc(g) + '</option>';
          }).join('') +
        '</select></div>';
    }

    if (muestraCar) {
      html += '<div class="filter-group">' +
        '<label class="filter-label" for="srv-car-' + grupo + '">' + etiquetaDeCarrera() + '</label>' +
        '<select class="filter-select" id="srv-car-' + grupo + '">' + carOptionsHtml() + '</select></div>';
    }

    if (muestraCic) {
      html += '<div class="filter-group">' +
        '<label class="filter-label" for="srv-ciclo-' + grupo + '">' + etiquetaDeCiclo() + '</label>' +
        '<select class="filter-select" id="srv-ciclo-' + grupo + '" multiple data-multiselect="true">' + cicloOptionsHtml() + '</select></div>';
    }

    html += '<button class="filter-reset" type="button" data-grupo="' + esc(grupo) + '">Limpiar</button>';

    html += '</div>';

    return html;
  }

  // Re-renderiza SOLO la sección afectada por el filtro del grupo.
  function reRenderGrupo(grupo) {
    if (grupo === 'top3') window.SurveyPortalSurvey.renderTop3Cards(_data.getDimsTop3());
    else if (grupo === 'radar') window.SurveyPortalRadar.renderRadarIndependiente();
    else if (grupo === 'detalle') window.SurveyPortalSurvey.renderTablaDetalle();
    else if (grupo === 'visibilidad') window.SurveyPortalSurvey.renderVisibilidad();
    else if (grupo === 'preguntas') window.SurveyPortalSurvey.renderPreguntas();
    else if (grupo === 'cuali' && window.SurveyPortalSurvey.reRenderCuali)
      window.SurveyPortalSurvey.reRenderCuali();
    else if (grupo === 'cualiComp' && window.SurveyPortalSurvey.reRenderCualiComp)
      window.SurveyPortalSurvey.reRenderCualiComp();
      else if (grupo === 'kpi' && window.SurveyPortalSurvey.reRenderKpi)
      window.SurveyPortalSurvey.reRenderKpi();
  }

/**
 * Al cambiar de periodo (o de ítem) la vista se redibuja con el filtro guardado; aquí solo
 * se descartan los valores que ya no existen en el periodo nuevo (otra encuesta, otro año).
 * Los bloques no se repintan: ya se dibujan con el filtro puesto.
 */
function restaurarGrupos() {
  const est = window.__surveyFilter;
  if (!est) return;
  Object.keys(est).forEach(function (grupo) {
    const g = est[grupo];
    if (!g) return;
    if (g.car) {
      const validas = _data.getCarrerasForFiltro(g.fac || '');
      if (validas.indexOf(g.car) === -1) g.car = '';
    }
    if (g.grado) {
      const programas = _data.programasDelGrado ? _data.programasDelGrado(g.grado) : null;
      if (programas && !programas.length) g.grado = '';
    }
  });
}

  // Filtros de la vista 1.1 (grupos independientes: top3 / radar / detalle)
  function __applyFilter(grupo) {
    const filter = window.__surveyFilter = window.__surveyFilter || {
      top3: { fac: '', car: '', ciclos: [] },
      radar: { fac: '', car: '', ciclos: [], cats: [] },
      preguntas: { fac: '', car: '', ciclos: [] },
      detalle: { fac: '', ciclos: [] },
      cuali: { fac: '', car: '', ciclos: [] }
    };
    const g = filter[grupo] = filter[grupo] || { fac: '', car: '', ciclos: [] };
    // Encuestas por programa (posgrado) no dibujan el filtro Facultad: sin este guardia
    // la lectura de `.value` lanzaba TypeError y ningún filtro del grupo se aplicaba.
    const facSel = $('srv-fac-' + grupo);
    g.fac = facSel ? facSel.value : '';
    const carSel = $('srv-car-' + grupo);
    g.car = carSel ? carSel.value : '';
    // Un programa de otro grado deja de valer: el grado elegido manda.
    if (g.grado && g.car && _data.gradoDePrograma && _data.gradoDePrograma(g.car) !== g.grado) {
      g.car = '';
    }
    const cicSel = $('srv-ciclo-' + grupo);
    const cicVals = cicSel ? Array.from(cicSel.selectedOptions).map(o => o.value).filter(Boolean) : [];
    g.ciclos = cicVals.length ? cicVals : '';
    if (grupo === 'radar') {
      const catSel = $('srv-cat-radar');
      g.cats = catSel ? Array.from(catSel.selectedOptions).map(o => o.value) : [];
    }
    // Si cambia facultad, resetear carrera si ya no aplica
    if (g.fac && g.car) {
      const cars = _data.getCarrerasForFiltro(g.fac);
      if (cars.indexOf(g.car) === -1) g.car = '';
    }
    refreshSelects(grupo);
    reRenderGrupo(grupo);
  }

  function __resetFilter(grupo) {
    const filter = window.__surveyFilter = window.__surveyFilter || {};
    if (grupo === 'detalle') {
      filter.detalle = { fac: '', ciclos: [] };
    } else if (grupo === 'radar') {
      filter.radar = { fac: '', car: '', grado: '', ciclos: [], cats: [] };
    } else if (grupo === 'preguntas') {
      filter.preguntas = { fac: '', car: '', grado: '', ciclos: [] };
    } else if (grupo === 'visibilidad') {
      filter.visibilidad = { fac: '', car: '', grado: '', ciclos: [] };
      } else if (grupo === 'cuali') {
        filter.cuali = { fac: '', car: '', grado: '', ciclos: [] };
      } else if (grupo === 'cualiComp') {
        filter.cualiComp = { fac: '', car: '', grado: '', ciclos: [] };
      } else if (grupo === 'kpi') {
        filter.kpi = { fac: '', car: '', grado: '', ciclos: [] };
      } else {
      filter.top3 = { fac: '', car: '', grado: '', ciclos: [] };
    }

    // Resetear el DOM de los selects del grupo (los widgets custom/multiselect no se re-crean)
    const facSel = $('srv-fac-' + grupo);
    if (facSel) {
      facSel.value = '';
      if (facSel.__custom && facSel.__custom.update) facSel.__custom.update();
    }
    const gradoSel = $('srv-grado-' + grupo);
    if (gradoSel) {
      gradoSel.value = '';
      if (gradoSel.__custom && gradoSel.__custom.update) gradoSel.__custom.update();
    }
    const carSel = $('srv-car-' + grupo);
    if (carSel) {
      carSel.value = '';
      if (carSel.__custom && carSel.__custom.update) carSel.__custom.update();
    }
    const cicSel = $('srv-ciclo-' + grupo);
    if (cicSel) {
      Array.from(cicSel.options).forEach(o => { o.selected = false; });
      if (cicSel.__multiselect && cicSel.__multiselect.update) cicSel.__multiselect.update();
    }
    if (grupo === 'radar') {
      const catSel = $('srv-cat-radar');
      if (catSel) {
        Array.from(catSel.options).forEach(o => { o.selected = false; });
        if (catSel.__multiselect && catSel.__multiselect.update) catSel.__multiselect.update();
      }
    }

    refreshSelects(grupo);
    reRenderGrupo(grupo);
  }

  // ── Binding de widgets (reutiliza los componentes externos) ──
  // SurveyCustomSelect.create(sel, onChange) -> {update, close, button, wrapper}
  function bindCustomSelect(id, grupo) {
    const sel = $(id);
    if (!sel) return null;
    sel.__custom = window.SurveyCustomSelect.create(sel, function () { __applyFilter(grupo); });
    return sel.__custom;
  }

  // SurveyMultiselect.create(sel, onChange, defaultLabel, itemName) -> wrapper con .update()
  function bindMultiselect(id, grupo, defaultLabel, itemName) {
    const sel = $(id);
    if (!sel) return null;
    // El texto visible del multiselect es este rótulo: para el ciclo depende de la encuesta
    // («Nivel / Semestre actual» en posgrado, «Todos los ciclos» en el resto).
    const etiqueta = defaultLabel
      || (String(id).indexOf('srv-ciclo-') === 0 ? opcionVaciaDeCiclo() : undefined);
    sel.__multiselect = window.SurveyMultiselect.create(sel, function () { __applyFilter(grupo); }, etiqueta, itemName);
    return sel.__multiselect;
  }

  // Etiqueta de multiselect (delega al helper compartido; se conserva
  // como API pública por compatibilidad).
  function formatMultiselectLabel(labels, placeholder, itemName) {
    return _dh.formatMultiselectLabel(labels, placeholder, itemName);
  }

  // Exposición pública (compatibilidad: otros módulos y pruebas usan estas
  // funciones directamente; ya no se generan manejadores en linea).
  window.__applyFilter = __applyFilter;
  window.__resetFilter = __resetFilter;

  // Delegacion de eventos: un unico listener atiende los botones "Limpiar" de
  // todos los grupos. Los botones llevan data-grupo y se crean con innerHTML,
  // asi que la delegacion es la unica forma de enlazarlos sin onclick en linea
  // (regla del proyecto: nada de manejadores en linea).
  document.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('.filter-reset[data-grupo]') : null;
    if (!btn) return;
    ev.preventDefault();
    __resetFilter(btn.getAttribute('data-grupo'));
  });

  window.SurveyPortalFilters = {
    buildFiltroHtml: buildFiltroHtml,
    __applyFilter: __applyFilter,
    __resetFilter: __resetFilter,
    refreshSelects: refreshSelects,
    populateSelect: populateSelect,
    getCatsOptions: getCatsOptions,
    bindCustomSelect: bindCustomSelect,
    bindMultiselect: bindMultiselect,
    reRenderGrupo: reRenderGrupo,
    restaurarGrupos: restaurarGrupos,
    formatMultiselectLabel: formatMultiselectLabel
  };
})();
