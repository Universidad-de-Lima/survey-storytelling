/* ============================================================
   SURVEY PORTAL PREGUNTAS — Motor del asistente (ventana flotante).
   Responde SOLO con lo que esta en los JSON publicados de las encuestas.
   Si un dato no esta en esos JSON, lo dice y no improvisa: no hay respuestas
   sobre hora, clima, noticias ni nada que no venga de las encuestas.
   Cada respuesta cita la encuesta de la que salio.
   ============================================================ */
window.SurveyPortalPreguntas = (function () {
  'use strict';

  // Las nueve encuestas publicadas: el asistente ve todas, no solo alumnos.
  var FASE_NIVEL = {
    '1.1': 'students/undergraduate',
    '1.2': 'students/postgraduate',
    '1.3': 'students/graduate',
    '1.4': 'alumni/undergraduate',
    '1.5': 'alumni/postgraduate',
    '1.6': 'facultystaff/undergraduate',
    '1.7': 'facultystaff/postgraduate',
    '1.8': 'nonfacultystaff',
    '1.9': 'employers'
  };
  var FASE_NOMBRE = {
    '1.1': 'Estudiantes Pregrado',
    '1.2': 'Estudiantes Posgrado',
    '1.3': 'Graduados Pregrado',
    '1.4': 'Egresados Pregrado',
    '1.5': 'Egresados Posgrado',
    '1.6': 'Docentes Pregrado',
    '1.7': 'Docentes Posgrado',
    '1.8': 'Personal No Docente',
    '1.9': 'Empleadores'
  };
  // Todos los periodos publicados de cada encuesta. Solo el mas reciente se carga al abrir;
  // los demas se anuncian en el catalogo y se piden cuando la pregunta los necesita.
  var PERIODOS_POR_ENCUESTA = {};
  var PRESUPUESTO_MENU = 36000;
  // «Programa de Estudios Generales» no es un valor del CSV: en las encuestas con ciclo
  // agrupa los dos primeros. La definición vive en config/constants.js.
  var CICLOS_ESTUDIOS_GENERALES = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.CICLOS_ESTUDIOS_GENERALES) || ['1° Ciclo', '2° Ciclo'];
  // Los cinco resumenes del periodo llegan juntos en resumenes.json.
  var ARCHIVOS = ['dashboard_data', 'resumenes', 'filtros'];

  /** Las encuestas (niveles) que esta página ofrece: index, dpa, directores o dup. */
  function fasesPermitidas() {
    var todas = Object.keys(FASE_NIVEL);
    var items = window.__itemsDeLaPagina;
    if (!items || !items.length || !window.SurveyPortalData || !window.SurveyPortalData.nivelDeFase) return todas;
    var niveles = {};
    items.forEach(function (id) {
      var nv = window.SurveyPortalData.nivelDeFase(id);
      if (nv) niveles[nv] = true;
    });
    var vistas = todas.filter(function (f) { return niveles[FASE_NIVEL[f]]; });
    return vistas.length ? vistas : todas;
  }

  /** ¿Esta página dibuja el Análisis Cualitativo? (la portada pública no). */
  function cualitativoVisible() {
    var marca = (document.body && document.body.getAttribute('data-portal-variant')) || '';
    if (marca) return marca !== 'publica';
    return /directores/i.test(window.location.pathname || '');
  }

  // Primero dice qué datos hay que leer; después redacta con ellos.
  // No calcula ni inventa (ver survey-tracker/apps/backend/api/interpretar.js).
  //
  // Dónde está la IA:
  //  - En local o en la intranet, el portal se sirve desde el mismo servidor que atiende
  //    /api/interpretar: la ruta es relativa.
  //  - En GitHub Pages no hay backend: el handler api/interpretar.js se despliega en
  //    Vercel y se llama por su URL absoluta (la función solo acepta este origen).
  var IA_REMOTA = 'https://survey-storytelling.vercel.app/api/interpretar';
  function endpointDeIA() {
    var host = (typeof location !== 'undefined' && location.hostname) || '';
    if (/(^|\.)github\.io$/i.test(host)) return IA_REMOTA;
    return '/api/interpretar';
  }

  var CATALOGO = null;   // periodos con sus JSON chicos
  var TABLAS = {};       // respuestas.json por periodo (grande: se lee solo si hace falta)
  var COMENTARIOS = {};   // comentarios por periodo (solo donde hay Analisis Cualitativo)
  var CONTEXTO = null;   // el contexto del asistente (que es, como estan los datos, reglas)
  var MEMORIA = [];      // los ultimos turnos (pregunta y respuesta), para entender "y del 2025?"

  // ---------- utilidades ----------
  function esc(t) {
    if (window.SurveySanitizer && window.SurveySanitizer.escapeHTML) return window.SurveySanitizer.escapeHTML(t);
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sin(texto) {
    return String(texto == null ? '' : texto).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Un nombre de pregunta pegado a un "de" ("la carrera de Economia", "la facultad de
  // Derecho") no es el tema de la pregunta: ahi "carrera" o "facultad" describen el
  // grupo. Sin este candado, "que porcentaje de graduados de la carrera de economia
  // trabajan" elegia "La carrera" como objetivo y respondia otra cosa.


  // Numeros como en el resto del proyecto: sin separador de miles, coma decimal.
  function n(valor) {
    if (valor == null || isNaN(valor)) return 'sin dato';
    var entero = Math.abs(valor) >= 1000 ? String(Math.round(valor)) : String(valor);
    if (!(Math.abs(valor) >= 1000)) entero = String(Math.round(valor * 100) / 100).replace('.', ',');
    return entero;
  }

  function pct(valor) {
    if (valor == null || isNaN(valor)) return 'sin dato';
    return (Math.round(valor * 100) / 100).toString().replace('.', ',') + ' %';
  }

  function leer(ruta) {
    return fetch(ruta, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('sin archivo');
      return r.json();
    });
  }

  // ---------- carga de los JSON publicados ----------
  function periodosDeFase(fase) {
    var nivel = FASE_NIVEL[fase];
    if (!nivel) return Promise.resolve([]);
    return leer(nivel + '/periodos.json').then(function (lista) {
      return (lista || []).filter(function (p) { return p && p.id && p.id !== 'proximamente'; })
        .map(function (p) { return p.id; });
    }).catch(function () { return []; });
  }

  function cargarPeriodo(fase, periodo) {
    var base = FASE_NIVEL[fase] + '/' + periodo + '/json/';
    return Promise.all(ARCHIVOS.map(function (a) {
      return leer(base + a + '.json').catch(function () { return null; });
    })).then(function (r) {
      var res = r[1] || {};
      return {
        fase: fase, nivel: FASE_NIVEL[fase], nombre: FASE_NOMBRE[fase], periodo: periodo,
        base: base,
        dash: r[0], resumenes: res,
        npsCarrera: res.nps_carrera || [], csatCarrera: res.csat_carrera || [],
        npsCiclo: res.nps_ciclo_carrera || [], csatCiclo: res.csat_ciclo_carrera || [],
        filtros: r[2] || {}, ids: res.ids || []
      };
    });
  }

  function cargar() {
    if (CATALOGO) return Promise.resolve(CATALOGO);
    var fases = fasesPermitidas();
    return Promise.all(fases.map(function (f) {
      return periodosDeFase(f).then(function (periodos) {
        PERIODOS_POR_ENCUESTA[f] = periodos.slice();
        // Del mas reciente hacia atras: solo se carga el primero (el resto, a demanda).
        return periodos.length ? cargarPeriodo(f, periodos[0]) : Promise.resolve(null);
      });
    })).then(function (grupos) {
      CATALOGO = [];
      grupos.forEach(function (p) { if (p && p.dash) CATALOGO.push(p); });
      return CATALOGO;
    });
  }


  /** El nombre con el que se conoce una encuesta: "Estudiantes Pregrado 2026-1". */
  function etiquetaDe(p) {
    return p.nombre + ' ' + p.periodo;
  }

  /** La cita de una respuesta: la encuesta (y, si hace falta, de qué parte habla). */
  function fuente(p, detalle) {
    return 'Fuente: ' + etiquetaDe(p) + (detalle ? ' — ' + detalle : '');
  }

  /** Lee respuestas.json de un periodo (grande: solo cuando hace falta) y lo deja en memoria. */
  function cargarTabla(p) {
    // Por base y no por periodo: varias encuestas comparten el periodo "2026".
    if (TABLAS[p.base]) return Promise.resolve(TABLAS[p.base]);
    return leer(p.base + 'respuestas.json').then(function (r) {
      if (r && r.cabeceras) {
        // Los filtros del periodo viajan con la tabla: el grupo de Estudios Generales
        // necesita saber si la encuesta tiene ciclo.
        r.filtros = p.filtros || {};
        TABLAS[p.base] = r;
      }
      return TABLAS[p.base] || null;
    }).catch(function () { return null; });
  }

  /** El contexto del asistente (el mismo para todas las preguntas). */
  function cargarContexto() {
    if (CONTEXTO) return Promise.resolve(CONTEXTO);
    return leer('shared/config/asistente_contexto.json').then(function (c) {
      CONTEXTO = c || {};
      return CONTEXTO;
    }).catch(function () { CONTEXTO = {}; return CONTEXTO; });
  }

  /** El contexto como texto, tal como viaja al modelo. */
  /** Las metas vigentes, leídas de la configuración del sitio (no escritas aquí). */
  function textoMetas() {
    var meta = function (n) {
      return (window.SURVEY_META ? window.SURVEY_META(n) : undefined);
    };
    var entero = function (v) { return String(Math.round(Number(v) * 100) / 100).replace('.', ','); };
    var lineas = [];
    var nps = meta('NPS'), npsMedio = meta('NPS_MEDIO');
    if (nps != null && npsMedio != null) {
      lineas.push('- NPS: meta ' + entero(nps) + ' y línea media ' + entero(npsMedio) +
        '. Verde desde ' + entero(nps) + ', ámbar de ' + entero(npsMedio) + ' a ' +
        entero(nps - 0.01) + ' y rojo por debajo de ' + entero(npsMedio) + '.');
    }
    var csat = meta('CSAT'), csatMedio = meta('CSAT_MEDIO');
    if (csat != null && csatMedio != null) {
      lineas.push('- Nivel de Satisfacción (CSAT): meta ' + entero(csat) + ' y línea media ' +
        entero(csatMedio) + '. Verde desde ' + entero(csat) + ', ámbar de ' + entero(csatMedio) +
        ' a ' + entero(csat - 0.01) + ' y rojo por debajo de ' + entero(csatMedio) + '.');
    }
    var t2b = meta('T2B'), pond = meta('PONDERADO'), empleo = meta('EMPLEABILIDAD');
    var otras = [];
    if (t2b != null) otras.push('Top 2 Box meta ' + entero(t2b));
    if (pond != null) otras.push('Promedio Ponderado meta ' + entero(pond) + ' (su tarjeta va siempre en gris)');
    if (empleo != null) otras.push('Índice de Empleabilidad meta ' + entero(empleo));
    if (otras.length) lineas.push('- Otras metas: ' + otras.join('; ') + '.');
    var prom = meta('NPS_PROMOTOR'), pas = meta('NPS_PASIVO');
    if (prom != null && pas != null) {
      lineas.push('- En el NPS cada respuesta se clasifica así: promotor de ' + entero(prom) +
        ' a 10, pasivo de ' + entero(pas) + ' a ' + entero(prom - 1) + ' y detractor del resto hacia abajo.');
    }
    if (!lineas.length) return '';
    lineas.push('- Estas son las metas vigentes en esta instalación: se citan tal cual y no se inventan otras.');
    return '## Metas institucionales\n' + lineas.join('\n');
  }


  function textoDeContexto(c) {
    var partes = [];
    [['que_es', 'Qué es'], ['como_estan_los_datos', 'Cómo están los datos'],
      ['como_esta_organizado', 'Cómo está organizado el cuestionario'], ['reglas', 'Reglas'],

      ['cierre_de_la_encuesta', 'El cierre de la encuesta'],
      ['columnas_que_no_son_preguntas', 'Columnas que no son preguntas'],
      ['dimensiones', 'Dimensiones (qué preguntas forman cada una)'],
      ['palabras_coloquiales', 'Cómo se pregunta por las cosas']]
      .forEach(function (par) {
        var v = c && c[par[0]];
        if (!v) return;
        if (Array.isArray(v)) {
          partes.push('## ' + par[1] + '\n' + v.map(function (x) { return '- ' + x; }).join('\n'));
        } else if (typeof v === 'object' && !Array.isArray(v)) {
          partes.push('## ' + par[1] + '\n' + Object.keys(v).map(function (k) {
            return '- ' + k + ' → se pide como: ' + (Array.isArray(v[k]) ? v[k].join(', ') : v[k]);
          }).join('\n'));
        } else {
          partes.push('## ' + par[1] + '\n' + v);
        }
      });
    var metas = textoMetas();
    if (metas) partes.splice(Math.min(4, partes.length), 0, metas);
    return ('# Contexto del asistente\n' + partes.join('\n\n')).slice(0, 24000);
  }

  /** La declaración de cada columna publicada, por nombre (o null si el JSON no la trae). */
  function declaracionesDe(tabla) {
    var lista = (tabla && tabla.preguntas) || [];
    if (!lista.length || !(tabla && tabla.cabeceras && tabla.cabeceras.length)) return null;
    var porNombre = {};
    lista.forEach(function (d) { if (d && d.nombre) porNombre[d.nombre] = d; });
    return Object.keys(porNombre).length ? porNombre : null;
  }

  /** La declaración publicada (id, nombre, tipo, escala) de la columna con ese id, o null. */
  function declaracionDeId(tabla, id) {
    var lista = (tabla && tabla.preguntas) || [];
    for (var i = 0; i < lista.length; i++) {
      if (lista[i] && lista[i].id === id) return lista[i];
    }
    return null;
  }

  /**
   * El nombre publicado de la columna declarada con ese id. Renombrar la pregunta en la
   * declaración del ETL no toca este código. Si el JSON todavía no trae la declaración, se
   * usa el nombre de siempre (compatibilidad con lo ya publicado).
   */
  function columnaDeId(tabla, id, nombreHeredado) {
    var d = declaracionDeId(tabla, id);
    if (d && d.nombre) return d.nombre;
    return nombreHeredado || null;
  }

  /** Un renglón del menú: el nombre de la columna y, si tiene, sus opciones publicadas. */
  /** ¿La columna pedida es la de Facultad y la encuesta tiene ciclo? */
  function esLaFacultad(tabla, nombre) {
    var fac = columnaDeId(tabla, 'facultad', 'Facultad');
    return !!fac && sin(nombre) === sin(fac);
  }

  /** El grupo de Estudios Generales se añade a las opciones de Facultad (no está en el CSV). */
  function opcionesConEstudiosGenerales(tabla, nombre, valores) {
    var lista = (valores || []).slice();
    if (!tabla || !tabla.filtros || !tabla.filtros.has_ciclo) return lista;
    if (!esLaFacultad(tabla, nombre)) return lista;
    if (lista.some(function (o) { return /estudios generales/i.test(String(o)); })) return lista;
    lista.push('Programa de Estudios Generales');
    return lista;
  }

  function lineaDeColumna(nombre, valores) {
    var ops = (valores || []).filter(function (o) { return o && o !== '(sin respuesta)'; });
    return '- ' + nombre + (ops.length ? ': ' + ops.slice(0, 40).join(' | ') : '');
  }

  /**
   * El menú de un periodo: cada columna con el papel que declara el bloque `preguntas`
   * del respuestas.json publicado — las de agrupación (se agrupa y se compara por ellas)
   * y las que se miden (con su escala). Sin cifras.
   */
  function construirMenu(p, tabla) {
    var cab = (tabla && tabla.cabeceras) || [];
    var ops = (tabla && tabla.opciones) || {};
    var decl = declaracionesDe(tabla);
    var lineas = ['## Menú — ' + etiquetaDe(p)];
    // El Análisis Cualitativo solo se ofrece donde la página lo dibuja, y sus cifras son
    // COMENTARIOS, no respuestas: el modelo solo puede contarlos.
    var comentarios = cualitativoVisible();

    // Un respuestas.json publicado antes de la declaración no trae `preguntas`: el menú
    // se arma como siempre (la lista plana de columnas con sus opciones).
    if (!decl) {
      cab.forEach(function (q) { lineas.push(lineaDeColumna(q, opcionesConEstudiosGenerales(tabla, q, ops[q]))); });
      // El Análisis Cualitativo se ofrece solo donde la página lo dibuja. Son conteos de
      // COMENTARIOS (no de respuestas): sirven para «cuántos negativos hay en tal unidad».
      if (comentarios) {
        lineas.push('');
        lineas.push('## Comentarios (Análisis Cualitativo) — cuántos COMENTARIOS hay, no respuestas');
        lineas.push('- Sentimiento del comentario: negativo | neutro | positivo');
        lineas.push('- Dimensión del comentario: la dimensión del libro a la que se refiere');
        lineas.push('- Tema del comentario: el tema concreto dentro de la dimensión');
        lineas.push('Se pueden acotar por Carrera, Facultad o Ciclo, y contar por cualquiera de esas columnas.');
      }
      return lineas.join('\n').slice(0, 12000);
    }

    var agrupacion = [];
    var escalas = [];
    var porEscala = {};
    var otras = [];
    cab.forEach(function (q) {
      var d = decl[q] || {};
      if (d.tipo === 'agrupacion') agrupacion.push(lineaDeColumna(q, opcionesConEstudiosGenerales(tabla, q, ops[q])));
      else if (d.tipo === 'medida') {
        var e = d.escala || 'sin escala';
        if (!porEscala[e]) { porEscala[e] = []; escalas.push(e); }
        porEscala[e].push(lineaDeColumna(q, opcionesConEstudiosGenerales(tabla, q, ops[q])));
      } else otras.push(lineaDeColumna(q, opcionesConEstudiosGenerales(tabla, q, ops[q])));
    });

    if (agrupacion.length) {
      lineas.push('### Agrupación — columnas para agrupar y comparar (no se miden)');
      lineas = lineas.concat(agrupacion);
    }
    escalas.forEach(function (e) {
      lineas.push('### Medida — preguntas que se miden con la escala ' + e);
      lineas = lineas.concat(porEscala[e]);
    });
    if (otras.length) {
      lineas.push('### Otras columnas (no son preguntas)');
      lineas = lineas.concat(otras);
    }
    if (tabla && tabla.filtros && tabla.filtros.has_ciclo) {
      lineas.push('- Nota: el valor "Programa de Estudios Generales" solo existe en la columna Facultad '
        + '(no en Carrera ni en Dependencia) y no es un valor del CSV: agrupa los ciclos '
        + CICLOS_ESTUDIOS_GENERALES.join(' y ') + '. Para pedirlo, usa ese único filtro de Facultad.');
    }
    return lineas.join('\n').slice(0, 12000);
  }

  // ---------- los datos: el portal los busca, el modelo los redacta ----------

  var PASO_PLAN = 'plan';
  var PASO_RESPUESTA = 'respuesta';
  var LIMITE_BLOQUES = 20000;
  // Las columnas por las que se agrupa y compara, por su id declarado (no por su nombre):
  // renombrar 'Carrera' en la declaración del ETL no toca este código.
  var GRUPOS = [['carrera', 'Carrera'], ['facultad', 'Facultad'], ['ciclo', 'Ciclo']];

  /** Los nombres publicados de las columnas de agrupación que usa el asistente. */
  function nombresDeGrupos(tabla) {
    return GRUPOS.map(function (g) { return columnaDeId(tabla, g[0], g[1]); });
  }

  /** Una llamada al servicio: el plan (qué leer) o la redacción (con los datos). */
  var ULTIMO_MOTIVO = '';   // por qué falló la última llamada, para decirlo en pantalla

  function pedirAlServicio(cuerpo) {
    ULTIMO_MOTIVO = '';
    return fetch(endpointDeIA(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    }).then(function (r) {
      if (r.ok) return r.json();
      return r.json().catch(function () { return {}; }).then(function (d) {
        ULTIMO_MOTIVO = (d && (d.detalle || d.error)) || ('HTTP ' + r.status);
        return null;
      });
    }).catch(function (e) {
      ULTIMO_MOTIVO = 'sin conexión' + (e && e.message ? ': ' + e.message : '');
      return null;
    });
  }

  /** Traduce el motivo técnico a un aviso que se entienda. */
  function mensajeDeFallo(motivo) {
    var m = String(motivo || '');
    if (/\b(429|503)\b/.test(m)) {
      return 'El intérprete no tiene cuota disponible ahora mismo. Reintenta en unos segundos.';
    }
    if (/IA_PORTAL_OPENCODE_KEY|OPENCODE_KEY/.test(m)) {
      return 'Falta configurar la clave del intérprete en el servidor (ia.env).';
    }
    if (/no interpretable|respuesta vacía|respuesta vacia/i.test(m)) {
      return 'El intérprete respondió algo que no pude entender; reintenta o reformula la pregunta.';
    }
    if (/^sin conexión/.test(m)) {
      return 'No hay conexión con el intérprete. Revisa la red y vuelve a intentarlo.';
    }
    return 'No pude consultar al intérprete en este momento. Vuelve a intentarlo en unos segundos.';
  }

  /** Paso 1: que datos hay que leer para responder la pregunta. */
  function planificar(texto, contexto, menu) {
    return pedirAlServicio({
      paso: PASO_PLAN,
      pregunta: String(texto).slice(0, 300),
      contexto: String(contexto || '').slice(0, 24000),
      menu: String(menu || '').slice(0, 40000)
    }).then(function (d) { return (d && d.plan) ? d.plan : null; });
  }

  /** Paso 2: la redaccion, con los datos que el portal encontro. */
  function redactar(texto, bloques) {
    return pedirAlServicio({
      paso: PASO_RESPUESTA,
      pregunta: String(texto).slice(0, 300),
      bloques: String(bloques || '').slice(0, LIMITE_BLOQUES)
    }).then(function (d) {
      if (!d || !d.respuesta) return null;
      return { texto: d.respuesta, modelo: d.modelo || '' };
    });
  }

  /** Los numeros que aparecen en un texto (para comprobarlos contra los datos). */
  function numerosDe(texto) {
    return String(texto).match(/\d+(?:[.,]\d+)?/g) || [];
  }

  /** La linea de la fuente, leida de la respuesta del modelo. */
  function fuenteDelTexto(texto) {
    var m = String(texto).match(/^\s*Fuente:\s*(.+)$/im);
    return m ? m[1].trim() : '';
  }

  /** El texto sin la linea de la fuente (lo que se comprueba y lo que se muestra). */
  function sinFuente(texto) {
    return String(texto).replace(/^\s*Fuente:.*$/im, '').trim();
  }

  /** ¿Son el mismo numero? (con la tolerancia del redondeo a dos decimales). */
  function casiIgual(a, b) {
    return Math.abs(a - b) < 0.011;
  }

  /** Los numeros que hay en los datos, como valores, para comprobar la aritmetica. */
  function valoresDeDatos(bloques) {
    return numerosDe(bloques).map(function (x) { return Number(String(x).replace(',', '.')); })
      .filter(function (v) { return !isNaN(v); });
  }

  /**
   * ¿La cifra se puede obtener de dos que SI estan en los datos? Se permiten las cuentas simples
   * (resta, suma, multiplicacion, division, cambio porcentual y proporcion), que es como se responde
   * "cuanto subio" o "cuantos son en total" sin inventar: cada operando esta publicado y el resultado
   * se escribe con dos decimales, como el resto del proyecto. Una cifra que se parezca a una publicada
   * pero no sea ella (73 en vez de 72,61) NO pasa: eso es mostrar un numero que no esta.
   */
  function derivable(x, valores) {
    var grande = Math.abs(x) >= 10 || String(x).indexOf('.') !== -1;
    if (!grande) return false;
    for (var i = 0; i < valores.length; i++) {
      for (var j = 0; j < valores.length; j++) {
        if (i === j) continue;
        var a = valores[i], b = valores[j];
        if (casiIgual(x, a - b) || casiIgual(x, b - a) || casiIgual(x, a + b)) return true;
        if (casiIgual(x, a * b)) return true;                         // multiplicar
        if (b) {
          if (casiIgual(x, a / b)) return true;                       // dividir
          if (casiIgual(x, Math.round(((a - b) / b) * 10000) / 100)) return true;   // cambio porcentual
          if (casiIgual(x, Math.round((a / b) * 10000) / 100)) return true;         // proporcion
        }
      }
    }
    return false;
  }

  /**
   * ¿Todo lo que dice la respuesta esta en los datos? Cada numero tiene que estar publicado tal cual
   * (72,61) o salir de una cuenta simple entre dos cifras publicadas (72,61 - 61,31 = 11,3): lo que
   * no se puede es escribir una cifra que no venga de los datos de ninguna de las dos formas.
   */
  function respuestaSostenida(texto, bloques) {
    var datos = String(bloques);
    var valores = valoresDeDatos(bloques);
    return numerosDe(sinFuente(texto)).every(function (num) {
      if (datos.indexOf(num) !== -1 || datos.indexOf(num.replace('.', ',')) !== -1) return true;
      var x = Number(String(num).replace(',', '.'));
      return !isNaN(x) && derivable(x, valores);
    });
  }

  /** La columna publicada que corresponde a un nombre pedido (exacto o parecido). */
  function nombrePublicado(tabla, pregunta) {
    var cab = tabla.cabeceras || [];
    var x = sin(pregunta);
    var exacta = cab.filter(function (c) { return sin(c) === x; })[0];
    if (exacta) return exacta;
    var parecidas = cab.filter(function (c) { return sin(c).indexOf(x) !== -1 || x.indexOf(sin(c)) !== -1; });
    return parecidas.length === 1 ? parecidas[0] : null;
  }

  /** Las filas que cumplen los filtros pedidos (los nombres se validan contra lo publicado). */
  /** ¿Este filtro pide el grupo de Estudios Generales en la columna de Facultad? */
  function esFiltroEstudiosGenerales(tabla, f) {
    if (!tabla || !tabla.filtros || !tabla.filtros.has_ciclo) return false;
    if (!esLaFacultad(tabla, f.pregunta)) return false;
    return (f.valores || []).some(function (v) { return /estudios generales/i.test(String(v)); });
  }

  function aplicarFiltros(tabla, filas, filtros) {
    return (filtros || []).reduce(function (acc, f) {
      var cab = tabla.cabeceras || [];

      // El grupo de Estudios Generales se aplica sobre la columna Ciclo: son los dos primeros.
      if (esFiltroEstudiosGenerales(tabla, f)) {
        var iCiclo = cab.indexOf(columnaDeId(tabla, 'ciclo', 'Ciclo'));
        if (iCiclo === -1) return acc;
        var opsCiclo = tabla.opciones[cab[iCiclo]] || [];
        var idsCiclo = CICLOS_ESTUDIOS_GENERALES
          .map(function (c) { return opsCiclo.indexOf(c); })
          .filter(function (k) { return k !== -1; });
        if (!idsCiclo.length) return acc;
        return acc.filter(function (fila) { return idsCiclo.indexOf(fila[iCiclo]) !== -1; });
      }

      var i = cab.indexOf(nombrePublicado(tabla, f.pregunta) || '');
      if (i === -1) return acc;
      var ops = tabla.opciones[nombrePublicado(tabla, f.pregunta)] || [];
      var ids = (f.valores || []).map(function (v) {
        return ops.filter(function (o) { return sin(o) === sin(v); })[0];
      }).filter(Boolean).map(function (o) { return ops.indexOf(o); });
      if (!ids.length) return acc;
      return acc.filter(function (fila) { return ids.indexOf(fila[i]) !== -1; });
    }, filas);
  }

  function textoDeFiltros(filtros) {
    return (filtros || []).map(function (f) { return f.pregunta + ' = ' + (f.valores || []).join(' o '); }).join('; ');
  }

  /** Cuenta y mide un grupo de filas: respuestas, NPS y satisfaccion (los tres mejores niveles). */
  function medir(tabla, filas) {
    var cab = tabla.cabeceras || [];
    var iNps = cab.indexOf(columnaDeId(tabla, 'nps', 'Recomiendas la Universidad de Lima'));
    var iSat = cab.indexOf(columnaDeId(tabla, 'csat_universidad', 'La Universidad de Lima'));
    var buenos = NIVELES.slice(0, 3);   // los tres mejores niveles, de la escala de la configuración
    var prom = 0, pas = 0, det = 0, conNps = 0, conSat = 0, bien = 0;
    filas.forEach(function (f) {
      if (iNps !== -1) {
        var v = Number((tabla.opciones[cab[iNps]] || [])[f[iNps]]);
        // Los cortes de la escala del NPS vienen de config/constants.js.
        if (!isNaN(v)) { conNps += 1; if (v >= CORTE_PROMOTOR) prom += 1; else if (v >= CORTE_PASIVO) pas += 1; else det += 1; }
      }
      if (iSat !== -1) {
        var s = (tabla.opciones[cab[iSat]] || [])[f[iSat]];
        if (s && s !== '(sin respuesta)') { conSat += 1; if (buenos.indexOf(s) !== -1) bien += 1; }
      }
    });
    return {
      respuestas: filas.length,
      nps: conNps ? Math.round(((prom - det) / conNps) * 10000) / 100 : null,
      promotores: prom, pasivos: pas, detractores: det,
      satisfaccion: conSat ? Math.round((bien / conSat) * 10000) / 100 : null
    };
  }

  /** Un renglon de un grupo: "Psicologia: 316 respuestas, NPS 71,2, satisfaccion 96,5 %." */
  function renglonDeGrupo(nombre, m) {
    var partes = [nombre + ': ' + n(m.respuestas) + ' respuestas'];
    if (m.nps !== null && m.nps !== undefined) partes.push('NPS ' + n(m.nps));
    if (m.satisfaccion !== null && m.satisfaccion !== undefined) partes.push('satisfaccion ' + pct(m.satisfaccion));
    return '- ' + partes.join(', ') + '.';
  }

  /** El bloque de un grupo (Carrera, Facultad, Ciclo): cuantas respuestas y sus numeros. */
  function bloqueDeGrupo(p, tabla, pregunta, filtros) {
    var campo = nombrePublicado(tabla, pregunta);
    if (!campo) return null;
    var cab = tabla.cabeceras || [];
    var i = cab.indexOf(campo);
    var filas = aplicarFiltros(tabla, tabla.filas, filtros);
    var valores = (tabla.opciones[campo] || []).filter(function (o) { return o && o !== '(sin respuesta)'; });
    var lineas = valores.map(function (v) {
      var suyas = filas.filter(function (f) { return (tabla.opciones[campo] || [])[f[i]] === v; });
      return suyas.length ? renglonDeGrupo(v, medir(tabla, suyas)) : null;
    }).filter(Boolean);
    if (!lineas.length) return null;
    return {
      titulo: campo + (filtros.length ? ' (' + textoDeFiltros(filtros) + ')' : '') + ' en ' + etiquetaDe(p),
      lineas: ['- Total: ' + n(filas.length) + ' respuestas.'].concat(lineas)
    };
  }

  /** El bloque del NPS del periodo. */
  function bloqueDeNps(p) {
    var rr = p.dash && p.dash.resumen && p.dash.resumen.nps;
    if (!rr) return null;
    return {
      titulo: 'NPS en ' + etiquetaDe(p),
      lineas: ['- NPS ' + n(rr.score) + ' sobre ' + n(rr.total) + ' respuestas (promotores ' + n(rr.promotores) +
               ', pasivos ' + n(rr.pasivos) + ', detractores ' + n(rr.detractores) + ').']
    };
  }

  /** El bloque de la satisfaccion general del periodo. */
  function bloqueDeSatisfaccion(p) {
    var c = p.dash && p.dash.resumen && p.dash.resumen.csat;
    if (!c) return null;
    var lineas = ['- ' + pct(c.score) + ' de satisfaccion (los tres mejores niveles: ' + n(c.t3b) +
      ' de ' + n(c.total) + ' respuestas).'];
    // El promedio ponderado no se muestra en las pantallas, pero sigue publicado: si lo
    // preguntan, el asistente lo puede citar.
    if (c.ponderado !== null && c.ponderado !== undefined) {
      lineas.push('- Promedio ponderado: ' + pct(c.ponderado) + '.');
    }
    return {
      titulo: 'Satisfaccion en ' + etiquetaDe(p),
      lineas: lineas
    };
  }

  // Los cortes de la escala del NPS viven en config/constants.js.
  var CORTE_PROMOTOR = window.SURVEY_META?.('NPS_PROMOTOR');
  var CORTE_PASIVO = window.SURVEY_META?.('NPS_PASIVO');

  // Los niveles de la escala de satisfaccion tambien (config/constants.js -> SAT_KEYS).
  var NIVELES = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.SAT_KEYS) || [];

  var ESCALA_SATISFACCION = NIVELES;

  /** La satisfacción de un grupo con una pregunta de escala: los tres mejores niveles. */
  function satisfaccionDe(tabla, filas, campo) {
    var ops = tabla.opciones[campo] || [];
    var i = (tabla.cabeceras || []).indexOf(campo);
    if (i === -1 || !ESCALA_SATISFACCION.some(function (nivel) { return ops.indexOf(nivel) !== -1; })) return null;
    var cuenta = {}, conRespuesta = 0;
    filas.forEach(function (f) {
      var v = ops[f[i]];
      if (!v || v === '(sin respuesta)') return;
      conRespuesta += 1;
      cuenta[v] = (cuenta[v] || 0) + 1;
    });
    if (!conRespuesta) return null;
    var bien = ESCALA_SATISFACCION.slice(0, 3).reduce(function (total, nivel) { return total + (cuenta[nivel] || 0); }, 0);
    return { bien: bien, total: conRespuesta, pct: Math.round((bien / conRespuesta) * 10000) / 100 };
  }

  /** Lo que significa "trabajar": el trabajo formal y, aparte, las prácticas (constants.js). */
  function gruposDeTrabajo() {
    var cfg = window.SURVEY_CONFIG || {};
    var trabajo = cfg.VALORES_TRABAJO || [];
    var practica = cfg.VALORES_PRACTICA || [];
    return (trabajo.length && practica.length) ? { trabajo: trabajo, practica: practica } : null;
  }

  /**
   * Las dos lecturas de "trabajan" (con prácticas / solo trabajo formal) y, de los que trabajan,
   * su tiempo laboral. Los grupos son configuración de negocio: el modelo no tiene que decidir
   * si una práctica es trabajo ni sumar porcentajes.
   */
  function lecturasDeTrabajo(tabla, campo, filas) {
    var grupos = gruposDeTrabajo();
    var ops = tabla.opciones[campo] || [];
    if (!grupos || !ops.length) return [];
    var faltan = grupos.trabajo.concat(grupos.practica).filter(function (v) { return ops.indexOf(v) === -1; });
    if (faltan.length) return [];
    var i = (tabla.cabeceras || []).indexOf(campo);
    function cuenta(valores) {
      var suma = valores.reduce(function (total, v) {
        var k = ops.indexOf(v);
        return total + (k === -1 ? 0 : filas.filter(function (f) { return f[i] === k; }).length);
      }, 0);
      return { n: suma, pct: filas.length ? Math.round((suma / filas.length) * 10000) / 100 : 0 };
    }
    var formal = cuenta(grupos.trabajo);
    var amplio = cuenta(grupos.trabajo.concat(grupos.practica));
    var lineas = [
      '- Trabajan (trabajo formal: ' + grupos.trabajo.join(' o ') + '): ' + n(formal.n) + ' de ' + n(filas.length) + ' (' + pct(formal.pct) + ').',
      '- Si se cuentan también las prácticas: ' + n(amplio.n) + ' de ' + n(filas.length) + ' (' + pct(amplio.pct) + ').'
    ];
    // El tiempo laboral solo se le pregunta a quien trabaja: se cuenta sobre el trabajo formal.
    // La columna se identifica por su id, no por su nombre publicado.
    var colTiempo = columnaDeId(tabla, 'tiempo_laboral', 'Tiempo laboral');
    var iTiempo = (tabla.cabeceras || []).indexOf(colTiempo);
    if (iTiempo !== -1 && formal.n) {
      var trabajan = filas.filter(function (f) {
        return grupos.trabajo.some(function (v) { return f[i] === ops.indexOf(v); });
      });
      var partes = (tabla.opciones[colTiempo] || []).map(function (o, k) {
        if (!o || o === '(sin respuesta)') return null;
        var c = trabajan.filter(function (f) { return f[iTiempo] === k; }).length;
        return o + ' ' + n(c) + ' (' + pct(Math.round((c / trabajan.length) * 10000) / 100) + ')';
      }).filter(Boolean);
      if (partes.length) lineas.push('- El tiempo laboral de esos ' + n(trabajan.length) + ': ' + partes.join(' · ') + '.');
    }
    return lineas;
  }

  /** El bloque del reparto de una pregunta: cuantas respuestas hay de cada opcion. */
  function bloqueDeReparto(p, tabla, pregunta, filtros) {
    var campo = nombrePublicado(tabla, pregunta);
    if (!campo) return null;
    var cab = tabla.cabeceras || [];
    var i = cab.indexOf(campo);
    var filas = aplicarFiltros(tabla, tabla.filas, filtros);
    var ops = tabla.opciones[campo] || [];
    var conteo = ops.map(function (o, k) {
      return { valor: o, cuenta: filas.filter(function (f) { return f[i] === k; }).length };
    }).filter(function (x) { return x.valor && x.valor !== '(sin respuesta)' && x.cuenta > 0; })
      .sort(function (a, b) { return b.cuenta - a.cuenta; });
    if (!conteo.length) return null;
    var extra = [];
    var rr = p.dash && p.dash.resumen && p.dash.resumen.csat;
    // La cifra del portal es la del período completo: solo vale decirlo cuando no hay filtro.
    if (campo === columnaDeId(tabla, 'csat_universidad', 'La Universidad de Lima') && rr && !filtros.length) {
      extra.push('- Satisfacción del período: ' + pct(rr.score) + ' (la cifra que usa el portal).');
    }
    var sat = satisfaccionDe(tabla, filas, campo);
    if (sat) {
      extra.push('- Los tres mejores niveles: ' + n(sat.bien) + ' de ' + n(sat.total) + ' (' + pct(sat.pct) + ').');
    }
    return {
      titulo: campo + (filtros.length ? ' (' + textoDeFiltros(filtros) + ')' : '') + ' en ' + etiquetaDe(p),
      lineas: ['- Total: ' + n(filas.length) + ' respuestas.'].concat(conteo.map(function (x) {
        return '- ' + x.valor + ': ' + n(x.cuenta) + ' (' + pct(filas.length ? 100 * x.cuenta / filas.length : 0) + ').';
      })).concat(extra).concat(lecturasDeTrabajo(tabla, campo, filas))
    };
  }

  /** ¿El pedido es el NPS? Se resuelve por su id declarado (no por un trozo del nombre). */
  function esElNps(tabla, pregunta) {
    var d = declaracionDeId(tabla, 'nps');
    var x = sin(pregunta);
    if (d && (sin(d.nombre) === x || sin(d.pregunta) === x)) return true;
    // Compatibilidad: un respuestas.json anterior a la declaración usaba el nombre heredado.
    var col = columnaDeId(tabla, 'nps', 'Recomiendas la Universidad de Lima');
    return !!col && sin(col) === x;
  }

  /** ¿El pedido alude a la Universidad en general (la satisfacción global del período)? */
  function pideLaUniversidad(tabla, pregunta) {
    var d = declaracionDeId(tabla, 'csat_universidad');
    var texto = (d && d.pregunta) || columnaDeId(tabla, 'csat_universidad', 'La Universidad de Lima');
    return !!texto && sin(pregunta).indexOf(sin(texto)) !== -1;
  }

  /** El bloque que corresponde a una pregunta pedida. */
  function bloqueDeUna(p, tabla, pregunta, filtros) {
    if (!pregunta) return null;
    var x = sin(pregunta);
    if (nombresDeGrupos(tabla).some(function (g) { return sin(g) === x; })) return bloqueDeGrupo(p, tabla, pregunta, filtros);
    // El NPS y la satisfacción global se reconocen por su id declarado (o su tipo),
    // no por un fragmento del nombre: renombrar la pregunta no rompe esto.
    if (esElNps(tabla, pregunta)) return bloqueDeNps(p);
    if (pideLaUniversidad(tabla, pregunta) && !nombrePublicado(tabla, pregunta)) return bloqueDeSatisfaccion(p);
    return bloqueDeReparto(p, tabla, pregunta, filtros);
  }

  /**
   * Los datos que pidio el plan, sacados de los JSON publicados. Devuelve el texto que se le
   * manda al modelo para redactar y las encuestas de las que salio.
   */

/** ¿La pregunta del plan es una de las de comentarios? */
function esDeComentarios(nombre) {
  var x = sin(nombre);
  return x.indexOf('comentario') !== -1 || x.indexOf('sentimiento del') !== -1 ||
    x.indexOf('dimension del') !== -1 || x.indexOf('tema del') !== -1;
}

/** Los comentarios del período (una sola lectura por período). */
function cargarComentarios(p) {
  if (COMENTARIOS[p.base] !== undefined) return Promise.resolve(COMENTARIOS[p.base]);
  return leer(p.base + 'sentimiento.json').then(function (s) {
    COMENTARIOS[p.base] = (s && s.comentarios) || [];
    return COMENTARIOS[p.base];
  }).catch(function () {
    COMENTARIOS[p.base] = [];
    return [];
  });
}

/** Qué campo de un comentario toca una condición del plan (null si no es de comentarios). */
function condicionDeComentarios(filtro) {
  var q = sin(filtro && filtro.pregunta);
  if (q.indexOf('sentimiento') !== -1) return 'sentimiento';
  if (q.indexOf('dimension') !== -1) return 'categoria_padre';
  if (q.indexOf('tema') !== -1) return 'categoria';
  if (q.indexOf('comentario') !== -1) return 'comentario';
  return null;
}

/**
 * Cuenta comentarios del subconjunto pedido. Solo cifras: cuántos positivos, neutros y
 * negativos, y el reparto por la columna que se pida (carrera, facultad, ciclo...).
 */
function bloqueDeComentarios(plan, tablas, alcance) {
  if (!cualitativoVisible()) return Promise.resolve(null);
  var dichas = ((plan && plan.preguntas) || []).concat(((plan && plan.filtros) || []).map(function (f) {
    return f && f.pregunta;
  }));
  if (!dichas.some(esDeComentarios)) return Promise.resolve(null);

  // Solo las encuestas que esta página muestra y, si hay un ítem abierto, solo ese:
  // el asistente no informa de encuestas que el portal no está mostrando.
  var permitidas = fasesPermitidas();
  var soloFase = (alcance && alcance.fase) || null;
  var visibles = tablas.filter(function (x) {
    return permitidas.indexOf(x.p.fase) !== -1 && (!soloFase || x.p.fase === soloFase);
  });
  var fases = ((plan && plan.periodos) || []).map(sin);
  var elegidas = visibles.filter(function (x) {
    if (!fases.length) return true;
    return fases.some(function (f) {
      return sin(x.p.periodo).indexOf(f) !== -1 || f.indexOf(sin(x.p.periodo)) !== -1;
    });
  });
  if (!elegidas.length) elegidas = visibles;
  if (!elegidas.length) return Promise.resolve(null);

  var cuentaDe = function (lista, campo) {
    var m = {};
    lista.forEach(function (c) {
      var k = String(c[campo] == null ? 'sin dato' : c[campo]);
      m[k] = (m[k] || 0) + 1;
    });
    return m;
  };

  return Promise.all(elegidas.map(function (x) {
    return cargarComentarios(x.p).then(function (todos) { return { p: x.p, comentarios: todos }; });
  })).then(function (paquetes) {
    paquetes = paquetes.filter(function (q) { return q.comentarios.length; });
    if (!paquetes.length) return null;

    var texto = ['## Comentarios analizados (Analisis Cualitativo) - cifras de COMENTARIOS, no de respuestas'];
    paquetes.forEach(function (q) {
      var filtros = (plan.filtros || []).filter(function (f) {
        var c = condicionDeComentarios(f);
        return c !== null || sin(f && f.pregunta).length > 0;
      });
      var pasa = function (c) {
        if (c.es_valido === false) return false;
        var ok = true;
        filtros.forEach(function (f) {
          var valores = (f.valores || []).map(sin);
          if (!valores.length) return;
          var campo = condicionDeComentarios(f);
          if (campo === 'sentimiento') ok = ok && valores.indexOf(sin(c.sentimiento)) !== -1;
          else if (campo === 'categoria_padre') ok = ok && valores.indexOf(sin(c.categoria_padre)) !== -1;
          else if (campo === 'categoria') ok = ok && valores.indexOf(sin(c.categoria)) !== -1;
          else if (campo === null) {
            var q2 = sin(f.pregunta);
            var v = q2.indexOf('carrera') !== -1 ? c.carrera
              : q2.indexOf('facultad') !== -1 ? c.facultad
              : q2.indexOf('ciclo') !== -1 ? c.ciclo : null;
            ok = ok && v != null && valores.indexOf(sin(v)) !== -1;
          }
        });
        return ok;
      };
      var delFiltro = q.comentarios.filter(pasa);
      var porSent = cuentaDe(delFiltro, 'sentimiento');
      texto.push('- ' + etiquetaDe(q.p) + ': ' + n(delFiltro.length) + ' comentarios' +
        (delFiltro.length ? ' (negativos ' + n(porSent.negativo || 0) + ', neutros ' +
          n(porSent.neutro || 0) + ', positivos ' + n(porSent.positivo || 0) + ')' : ''));

      (plan.preguntas || []).forEach(function (preg) {
        var qp = sin(preg);
        var campo = qp.indexOf('sentimiento') !== -1 ? 'sentimiento'
          : qp.indexOf('carrera') !== -1 ? 'carrera'
          : qp.indexOf('facultad') !== -1 ? 'facultad'
          : qp.indexOf('ciclo') !== -1 ? 'ciclo'
          : qp.indexOf('dimension') !== -1 ? 'categoria_padre'
          : qp.indexOf('tema') !== -1 ? 'categoria' : null;
        if (!campo) return;
        var m = cuentaDe(delFiltro, campo);
        var claves = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 25);
        if (!claves.length) return;
        texto.push('  ' + preg + ': ' + claves.map(function (k) { return k + ' ' + n(m[k]); }).join(' - '));
      });
    });
    return { texto: texto.join('\n'), fuentes: ['Analisis Cualitativo'] };
  });
}
  function bloquesDe(plan, tablas) {
    var partes = [];
    var fuentes = [];
    (plan.periodos || []).forEach(function (dicho) {
      var x = tablas.filter(function (y) {
        return sin(etiquetaDe(y.p)) === sin(dicho) || sin(y.p.periodo) === sin(dicho) ||
          sin(etiquetaDe(y.p)).indexOf(sin(dicho)) !== -1;
      })[0];
      if (!x) return;
      if (fuentes.indexOf(etiquetaDe(x.p)) === -1) fuentes.push(etiquetaDe(x.p));
      var pedidas = (plan.preguntas || []).slice();
      // Sin preguntas en el plan se compara por la columna de agrupación (carrera),
      // identificada por su id declarado y no por su nombre publicado.
      if (!pedidas.length) pedidas = [columnaDeId(x.tabla, 'carrera', 'Carrera')];
      pedidas.forEach(function (preg) {
        var b = bloqueDeUna(x.p, x.tabla, preg, plan.filtros || []);
        if (b) partes.push('## Datos — ' + etiquetaDe(x.p) + '\n### ' + b.titulo + '\n' + b.lineas.join('\n'));
      });
    });
    return { texto: partes.join('\n\n').slice(0, LIMITE_BLOQUES), fuentes: fuentes };
  }

  // ---------- comparativo publicado de todas las encuestas ----------
  var RESUMENES = null;   // una fila por encuesta y período, leída de los dashboard_data.json

  /** La satisfacción y el NPS publicados de cada encuesta en cada período. */
  function cargarResumenes() {
    if (RESUMENES) return Promise.resolve(RESUMENES);
    // Sin el catálogo no se sabe qué períodos tiene cada encuesta: hay que cargarlo primero.
    return cargar().then(function () {
      var tareas = [];
      fasesPermitidas().forEach(function (fase) {
        (PERIODOS_POR_ENCUESTA[fase] || []).forEach(function (periodo) {
          tareas.push(cargarPeriodo(fase, periodo));
        });
      });
      return Promise.all(tareas);
    }).then(function (periodos) {
      RESUMENES = periodos
        .filter(function (p) { return p && p.dash && p.dash.resumen; })
        .map(function (p) {
          var r = p.dash.resumen || {};
          return {
            fase: p.fase,
            encuesta: FASE_NOMBRE[p.fase] || p.fase,
            periodo: p.periodo,
            satisfaccion: (r.csat || {}).score,
            nps: (r.nps || {}).score,
            respuestas: r.encuestas
          };
        });
      return RESUMENES;
    }).catch(function () { return []; });
  }

  /** Ese comparativo como texto, para que viaje dentro del menú que ve el modelo. */
  function textoResumenes(lista) {
    var lineas = ['## Comparativo publicado: cada encuesta en cada período',
      'Satisfacción (los tres mejores niveles) y NPS de cada encuesta publicada en cada período, con su ' +
      'número de respuestas. Son cifras publicadas: sirven para comparar entre encuestas y entre períodos.'];
    lista.forEach(function (x) {
      lineas.push('- ' + x.encuesta + ' ' + x.periodo + ': satisfacción ' + pct(x.satisfaccion) +
        ', NPS ' + n(x.nps) + ', ' + n(x.respuestas) + ' respuestas');
    });
    return lineas.join('\n');
  }

  /**
   * Responde: pide el plan, busca los datos publicados, deja que el modelo redacte con ellos y
   * comprueba que cada cifra escrita este en los datos. El modelo nunca calcula ni inventa.
   */
  function responderPregunta(texto, alcance) {
    var global = !!(alcance && !alcance.fase);
    return Promise.all([
      cargarTodasLasTablas(),
      cargarContexto(),
      global ? cargarResumenes() : Promise.resolve([])
    ]).then(function (cargados) {
      var tablas = cargados[0];
      var ctx = cargados[1];
      var resumenes = cargados[2] || [];
      if (!tablas.length) return { aviso: 'Todavía no hay datos publicados: el portal está vacío hasta que se carguen las encuestas.' };
      // Alcance opcional (ventana flotante): se queda solo con la encuesta elegida y, si ese
      // período está entre los cargados, también con ese período.
      if (alcance && alcance.fase) {
        var acotadas = tablas.filter(function (t) { return t.p.fase === alcance.fase; });
        if (alcance.periodo) {
          var delPeriodo = acotadas.filter(function (t) { return t.p.periodo === alcance.periodo; });
          if (delPeriodo.length) acotadas = delPeriodo;
        }
        if (acotadas.length) tablas = acotadas;
      }
      // La conversación reciente va primero: si algo se recorta, que no sea esto.
      var reciente = conversacionReciente();
      var contexto = reciente ? reciente + '\n\n' + textoDeContexto(ctx) : textoDeContexto(ctx);
      var menu = construirMenuGlobal(tablas);
      // Sin ítem abierto el comparativo va delante: el modelo ve todas las encuestas y períodos.
      if (resumenes.length) menu = textoResumenes(resumenes) + '\n\n' + menu;
      return planificar(texto, contexto, menu).then(function (plan) {
        if (!plan) {
          return { aviso: mensajeDeFallo(ULTIMO_MOTIVO) };
        }
        if (plan.se_puede === false && /meta|objetivo|umbral|corte|color|escala/.test(sin(texto))) {
          var soloMetas = textoMetas();
          if (soloMetas) {
            return redactar(texto, soloMetas).then(function (escrito) {
              if (!escrito) return { aviso: 'No pude redactar la respuesta en este momento.' };
              return {
                texto: sinFuente(escrito.texto),
                fuente: 'Fuente: Metas institucionales',
                modelo: escrito.modelo,
                datos: soloMetas
              };
            });
          }
        }
        if (plan.se_puede === false) {
          return { aviso: plan.motivo || 'Solo respondo con los datos de las encuestas publicadas.' };
        }
        return ampliarTablas(tablas, plan).then(function (todas) {
          var datos = bloquesDe(plan, todas);
          // Las cifras del Analisis Cualitativo se suman cuando la pregunta las pide.
          var conComentarios = function (d) {
            return bloqueDeComentarios(plan, todas, alcance).then(function (cualis) {
              if (!cualis) return d;
              return {
                texto: (d.texto ? d.texto + String.fromCharCode(10, 10) : '') + cualis.texto,
                fuentes: d.fuentes.concat(cualis.fuentes)
              };
            });
          };
        if (/meta|objetivo|umbral|corte|color|escala/.test(sin(texto))) {
          var sumarMetas = textoMetas();
          if (sumarMetas) {
            datos = { texto: (datos.texto ? datos.texto + '\n\n' : '') + sumarMetas,
                      fuentes: datos.fuentes.concat('Metas institucionales') };
          }
        }
        // El comparativo publicado es dato, no adorno: si el modelo lo cita, tiene que validar.
        if (resumenes.length) {
          var extra = textoResumenes(resumenes);
          datos = {
            texto: (datos.texto ? datos.texto + '\n\n' : '') + extra,
            fuentes: datos.fuentes
          };
        }
        return conComentarios(datos).then(function (datosFinal) {
          datos = datosFinal;
          if (!datos.texto) {
            return { aviso: 'No encontre esos datos entre los publicados.' };
          }
          return redactar(texto, datos.texto).then(function (escrito) {
            if (!escrito) {
              return { aviso: ULTIMO_MOTIVO ? mensajeDeFallo(ULTIMO_MOTIVO)
                : 'No pude redactar la respuesta en este momento. Vuelve a intentarlo.' };
            }
            if (!respuestaSostenida(escrito.texto, datos.texto)) {
              return {
                aviso: 'Preferí no responder: la respuesta traía cifras que no estan en los datos publicados.',
                datos: datos.texto
              };
            }
            return {
              texto: sinFuente(escrito.texto),
              fuente: 'Fuente: ' + ((fuenteDelTexto(escrito.texto) || datos.fuentes.join(' y '))),
              modelo: escrito.modelo,
              datos: datos.texto
            };
          });
        });
        });
      });
    });
  }

  /**
   * Deja los numeros como los pide el proyecto: enteros sin separador de miles (4239), decimales con
   * coma (72,61) y porcentajes con la coma y el espacio antes del signo (97,85 %).
   */
  function formatearNumeros(texto) {
    var x = String(texto == null ? '' : texto);
    x = x.replace(/\b\d{1,3}(?:\.\d{3})+\b/g, function (v) { return v.replace(/\./g, ''); });
    x = x.replace(/\b\d{1,3}(?:,\d{3})+\b/g, function (v) { return v.replace(/,/g, ''); });
    x = x.replace(/(\d)\.(\d)/g, '$1,$2');
    x = x.replace(/(\d)\s*%/g, '$1 %');
    return x;
  }

  /** Parte una línea de tabla por " | " y limpia los espacios de cada celda. */
  function partirFila(linea) {
    return String(linea).split('|').map(function (c) { return c.trim(); });
  }

  /**
   * Separa el bloque de tabla que el modelo agrega al final de la respuesta.
   * Devuelve { texto, encabezados, filas }. Si el bloque no está bien formado, encabezados queda null.
   */
  function separarTabla(texto) {
    var lineas = String(texto == null ? '' : texto).split('\n');
    var i = -1;
    for (var k = 0; k < lineas.length; k++) {
      if (/^\s*Tabla:\s*\S/.test(lineas[k])) { i = k; break; }
    }
    if (i === -1) return { texto: texto, encabezados: null, filas: [] };
    var encabezados = partirFila(lineas[i].replace(/^\s*Tabla:\s*/, ''));
    var filas = [];
    for (var j = i + 1; j < lineas.length; j++) {
      if (!/\S/.test(lineas[j])) continue;
      var celdas = partirFila(lineas[j]);
      if (celdas.length !== encabezados.length || celdas.length < 2) { filas = []; break; }
      filas.push(celdas);
    }
    var soloTexto = lineas.slice(0, i).join('\n').trim();
    if (!encabezados.length || filas.length < 2) {
      // Una tabla de una sola fila no aporta nada: se descarta el bloque.
      return { texto: soloTexto, encabezados: null, filas: [] };
    }
    return { texto: soloTexto, encabezados: encabezados, filas: filas };
  }

  /** Dibuja la tabla con los estilos que ya usa el portal (survey-table dentro de table-scroll). */
  function pintarTabla(encabezados, filas) {
    var html = '<div class="table-scroll"><table class="survey-table"><thead><tr>';
    for (var c = 0; c < encabezados.length; c++) {
      html += '<th scope="col">' + esc(formatearNumeros(encabezados[c])) + '</th>';
    }
    html += '</tr></thead><tbody>';
    for (var f = 0; f < filas.length; f++) {
      html += '<tr>';
      for (var d = 0; d < filas[f].length; d++) {
        html += '<td>' + esc(formatearNumeros(filas[f][d])) + '</td>';
      }
      html += '</tr>';
    }
    return html + '</tbody></table></div>';
  }


  /** Guarda el turno para que la próxima pregunta pueda referirse a él ("y del 2025?"). */
  function recordar(texto, r) {
    if (!r || (!r.texto && !r.aviso)) return;
    MEMORIA.unshift({
      pregunta: String(texto).trim().slice(0, 160),
      respuesta: String(r.texto || r.aviso).slice(0, 300)
    });
    MEMORIA = MEMORIA.slice(0, 2);
  }

  /** La conversacion reciente, tal como viaja al modelo (vacio si es la primera pregunta). */
  function conversacionReciente() {
    if (!MEMORIA.length) return '';
    return '## Conversación reciente (para entender "y del…", "y en…", "y eso")\n' +
      MEMORIA.map(function (m, i) {
        return '- ' + (i === 0 ? 'Última' : 'Anterior') + ' pregunta: ' + m.pregunta +
          '\n  Respuesta que se dio: ' + m.respuesta;
      }).join('\n');
  }

  /**
   * El menu que viaja al modelo: primero el catalogo (que encuesta tiene que periodos) y
   * despues el detalle del periodo cargado de cada encuesta, repartiendo un presupuesto
   * de caracteres para no pasarse del tope del servidor (40 000).
   */
  function construirMenuGlobal(tablas) {
    var catalogo = ['## Encuestas y periodos publicados'];
    fasesPermitidas().forEach(function (fase) {
      var periodos = PERIODOS_POR_ENCUESTA[fase] || [];
      if (!periodos.length) return;
      catalogo.push('- ' + FASE_NOMBRE[fase] + ': ' + periodos.join(', '));
    });
    var cabecera = catalogo.join('\n');
    var resto = Math.max(6000, PRESUPUESTO_MENU - cabecera.length);
    var porEncuesta = tablas.length ? Math.max(2000, Math.floor(resto / tablas.length)) : resto;
    var menus = tablas.map(function (x) {
      return construirMenu(x.p, x.tabla).slice(0, porEncuesta);
    });
    return (cabecera + '\n\n' + menus.join('\n\n')).slice(0, PRESUPUESTO_MENU);
  }

  /** Carga los periodos que el plan menciona y que no estaban en la lista cargada. */
  function ampliarTablas(tablas, plan) {
    var dichos = ((plan && plan.periodos) || []).map(function (d) { return sin(d); });
    var faltan = dichos.filter(function (d) {
      return !tablas.some(function (t) {
        return sin(t.p.periodo) === d || sin(etiquetaDe(t.p)).indexOf(d) === 0;
      });
    });
    if (!faltan.length) return Promise.resolve(tablas);
    var tareas = [];
    fasesPermitidas().forEach(function (fase) {
      (PERIODOS_POR_ENCUESTA[fase] || []).forEach(function (periodo) {
        var coincide = faltan.some(function (f) {
          return sin(periodo).indexOf(f) !== -1 || f.indexOf(sin(periodo)) !== -1;
        });
        if (coincide) tareas.push([fase, periodo]);
      });
    });
    return Promise.all(tareas.map(function (par) {
      return cargarPeriodo(par[0], par[1]).then(function (p) {
        return cargarTabla(p).then(function (tabla) {
          return (tabla && tabla.cabeceras) ? { p: p, tabla: tabla } : null;
        });
      });
    })).then(function (extra) {
      return tablas.concat(extra.filter(Boolean));
    });
  }

  /** Las tablas de TODOS los periodos publicados: el menu va con todas, no con una. */
  function cargarTodasLasTablas() {
    return cargar().then(function () {
      return Promise.all((CATALOGO || []).map(function (p) {
        return cargarTabla(p).then(function (tabla) {
          return (tabla && tabla.cabeceras) ? { p: p, tabla: tabla } : null;
        });
      }));
    }).then(function (x) { return x.filter(Boolean); });
  }


  return {
    // Solo para comprobar el contexto que viaja al modelo (no se usa en la interfaz).
    // Metas vigentes (para responder sin IA y para sumarlas a los datos de una respuesta).
    metasTexto: textoMetas,
    contextoTexto: function () {
      return cargarContexto().then(function (c) { return textoDeContexto(c); });
    },
    comentariosDe: function (plan, tablas, alcance) {
    return Promise.resolve(tablas && tablas.length ? tablas : null).then(function (hechas) {
      return hechas || cargarTodasLasTablas();
    }).then(function (todas) { return bloqueDeComentarios(plan, todas, alcance); });
  },
    cargar: cargar,
    responderPregunta: responderPregunta,
    planificar: planificar,
    redactar: redactar,
    bloquesDe: bloquesDe,
    endpointDeIA: endpointDeIA,
    respuestaSostenida: respuestaSostenida,
    formatearNumeros: formatearNumeros,
    medir: medir,
    construirMenu: construirMenu,
    textoDeContexto: textoDeContexto,
    recordar: recordar,
    conversacionReciente: conversacionReciente,
    cargarTodasLasTablas: cargarTodasLasTablas,
    // Piezas reutilizadas por la ventana flotante del asistente (misma tabla, mismo texto).
    separarTabla: separarTabla,
    pintarTabla: pintarTabla,
    periodosDe: function (fase) { return (PERIODOS_POR_ENCUESTA[fase] || []).slice(); },
    cargarResumenes: cargarResumenes,   // comparativo de todas las encuestas y periodos
    nombreDeFase: function (fase) { return FASE_NOMBRE[fase] || fase; },
    catalogo: function () { return CATALOGO; }
  };
})();
