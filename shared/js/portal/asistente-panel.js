/* ============================================================
   VENTANA FLOTANTE DEL ASISTENTE
   ------------------------------------------------------------
   Botón con el icono de la universidad (abajo a la derecha) que abre un panel tipo chat.
   Reutiliza el motor del ítem 1.9 (`window.SurveyPortalPreguntas`): el modelo solo elige un
   formulario, el portal calcula con los JSON publicados y aquí solo se pinta.

   Cada respuesta sale como texto más su tabla, con un conmutador para ver el mismo dato en
   barras horizontales. El alcance (encuesta y período) es el que se está viendo en el portal:
   ítem que se está viendo.
   ============================================================ */
window.PortalAsistentePanel = (function () {
  'use strict';


  var alcance = { fase: null, periodo: null };
  var construido = false;
  var ocupado = false;
  var turno = 0;              // sube en cada pregunta y al cerrar: invalida respuestas viejas
  var ultimaPregunta = '';    // para el botón «Reintentar»

  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** El motor solo existe donde hay ítem 1.9; si falta, el botón no se pinta. */
  function motor() { return window.SurveyPortalPreguntas || null; }

  // ---------- construcción ----------
  function construir() {
    if (construido || !motor()) return;
    construido = true;

    var boton = document.createElement('button');
    boton.type = 'button';
    boton.id = 'asistenteBoton';
    boton.className = 'asistente-boton';
    boton.setAttribute('aria-label', 'Abrir el Asistente de Encuestas de Satisfacción');
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', 'asistentePanel');
    boton.innerHTML = '<img src="shared/img/favicon.png" alt="" width="30" height="30">';
    boton.addEventListener('click', function () { alternar(); });

    var panel = document.createElement('div');
    panel.id = 'asistentePanel';
    panel.className = 'asistente';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-label', 'Asistente de Encuestas de Satisfacción');
    panel.hidden = true;
    panel.innerHTML =
      '<header class="asistente-cabecera">' +
        '<img class="asistente-icono" src="shared/img/favicon.png" alt="" width="22" height="22">' +
        '<span class="asistente-titulo">Asistente de Encuestas de Satisfacción</span>' +
        '<button type="button" class="icon-btn asistente-cerrar" id="asistenteCerrar" ' +
          'aria-label="Cerrar el asistente">' + (window.svg ? window.svg('x', 16) : '×') + '</button>' +
      '</header>' +
      '<div class="asistente-hilo portal-scrollbar" id="asistenteHilo" aria-live="polite"></div>' +
      '<form class="asistente-form" id="asistenteForm">' +
        '<input class="asistente-campo" id="asistenteTexto" type="text" autocomplete="off" ' +
          'placeholder="Escribe tu pregunta…" aria-label="Tu pregunta">' +
        '<button class="preguntas-boton asistente-enviar" type="submit">Preguntar</button>' +
      '</form>';

    document.body.appendChild(panel);
    document.body.appendChild(boton);

    $('asistenteCerrar').addEventListener('click', cerrar);
    $('asistenteForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var entrada = $('asistenteTexto');
      var texto = (entrada.value || '').trim();
      if (!texto || ocupado) return;
      entrada.value = '';
      preguntar(texto);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('asistentePanel').hidden) cerrar();
    });

    medirPie();
    window.addEventListener('resize', medirPie);

    sugerencias();
  }

  // ---------- alcance ----------
  /**
   * Sobre qué datos responde: la encuesta y el período que se están viendo. Sin listas en la ventana,
   * el alcance se toma del portal en cada pregunta.
   */
  /**
   * Sobre qué datos responde. En el panel general (vista de dashboard) no hay ítem abierto, así que
   * responde con todas las encuestas y todos sus períodos; con un ítem abierto se limita a ese ítem
   * y al período que se está viendo.
   */
  function alcanceActual() {
    var estado = window.state || {};
    if (estado.view !== 'phase') {
      alcance.fase = null;
      alcance.periodo = null;
      return { fase: null, periodo: null };
    }
    var fase = estado.activePhaseId || null;
    var periodo = estado.activeFile || null;
    alcance.fase = fase;
    alcance.periodo = periodo;
    return { fase: fase, periodo: periodo };
  }

  // ---------- abrir y cerrar ----------
  function alternar() {
    var panel = $('asistentePanel');
    if (!panel) return;
    if (panel.hidden) abrir(); else cerrar();
  }

  function abrir() {
    var panel = $('asistentePanel');
    if (!panel) return;
    panel.hidden = false;
    $('asistenteBoton').setAttribute('aria-expanded', 'true');
    $('asistenteBoton').classList.add('abierto');
    setTimeout(function () { $('asistenteTexto').focus(); }, 30);
    bajar();
  }

  function cerrar() {
    var panel = $('asistentePanel');
    if (!panel) return;
    // Si se cierra mientras se consulta, la pregunta se cancela: fuera el aviso de espera y su
    // burbuja, para que al reabrir no quede un «Consultando…» colgado para siempre.
    if (ocupado) {
      var hilo = $('asistenteHilo');
      var espera = hilo.querySelector('.asistente-espera');
      if (espera && espera.parentNode) espera.parentNode.removeChild(espera);
      var preguntas = hilo.querySelectorAll('.preguntas-burbuja-pregunta');
      if (preguntas.length) preguntas[preguntas.length - 1].parentNode.removeChild(preguntas[preguntas.length - 1]);
    }
    panel.hidden = true;
    $('asistenteBoton').setAttribute('aria-expanded', 'false');
    $('asistenteBoton').classList.remove('abierto');
    // Lo que estuviera consultándose ya no se pinta: al cerrar se invalida el turno.
    turno += 1;
    ocupado = false;
    marcarOcupado(false);
    $('asistenteBoton').focus();
  }

  /** La altura del pie de página, para que el botón y el panel no lo tapen. */
  function medirPie() {
    var pie = document.querySelector('.footer');
    var alto = pie ? Math.round(pie.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--alto-pie', (alto || 38) + 'px');
  }

  function marcarOcupado(esta) {
    var boton = document.querySelector('.asistente-enviar');
    var hilo = $('asistenteHilo');
    if (boton) boton.disabled = !!esta;
    if (hilo) hilo.setAttribute('aria-busy', esta ? 'true' : 'false');
  }

  function bajar() {
    var hilo = $('asistenteHilo');
    if (hilo) hilo.scrollTop = hilo.scrollHeight;
  }

  // ---------- mensajes ----------
  function sugerencias() {
    var hilo = $('asistenteHilo');
    hilo.innerHTML =
      '<div class="asistente-inicio">' +
        '<p class="asistente-inicio-texto">Respondo solo con los datos publicados de las encuestas. ' +
        'Puedes empezar con una de estas preguntas:</p>' +
        '<div class="asistente-sugerencias">' +
          '<button type="button" class="asistente-sugerencia">¿Cuál es el Nivel de Satisfacción general?</button>' +
          '<button type="button" class="asistente-sugerencia">¿Cómo está el Nivel de Satisfacción por dimensión?</button>' +
          '<button type="button" class="asistente-sugerencia">¿Qué carreras tienen el Nivel de Satisfacción más bajo?</button>' +
        '</div>' +
      '</div>';
    Array.prototype.forEach.call(hilo.querySelectorAll('.asistente-sugerencia'), function (b) {
      b.addEventListener('click', function () {
        if (ocupado) return;
        preguntar(b.textContent.trim());
      });
    });
  }

  function burbujaPregunta(texto) {
    var d = document.createElement('p');
    d.className = 'preguntas-burbuja-pregunta';
    d.innerHTML = '<span>' + esc(texto) + '</span>';
    $('asistenteHilo').appendChild(d);
    bajar();
  }

  function burbujaEspera() {
    var d = document.createElement('div');
    d.className = 'preguntas-burbuja-respuesta asistente-espera';
    d.innerHTML = '<p class="preguntas-resultado">Consultando los datos publicados…</p>';
    $('asistenteHilo').appendChild(d);
    bajar();
    return d;
  }

  // ---------- tabla ----------
  /** Saca la tabla que trae el texto de la respuesta, validando que sus cifras estén en los datos. */
  function tablaDeRespuesta(texto, datos) {
    var m = motor();
    if (!m || !texto) return null;
    var partes = m.separarTabla(texto);
    if (!partes || !partes.encabezados || !partes.encabezados.length) return null;
    if (partes.filas.length < 2) return null;
    var plano = partes.encabezados.concat(partes.filas.reduce(function (a, f) { return a.concat(f); }, [])).join(' ');
    if (!m.respuestaSostenida(plano, datos)) return null;
    return partes;
  }

  function respuestaHTML(r, pregunta) {
    var m = motor();
    var aviso = r && r.aviso;
    var cuerpo = m.formatearNumeros((r && (r.texto || r.aviso)) || '');

    var html = '<div class="preguntas-burbuja-respuesta">';
    var tabla = !aviso ? tablaDeRespuesta(cuerpo, r.datos) : null;

    html += '<p class="preguntas-resultado">' +
      esc(tabla ? tabla.texto : cuerpo).replace(/\n/g, '<br>') + '</p>';

    // La respuesta se muestra como tabla: aquí una cifra con su etiqueta se lee mejor que en un dibujo.
    if (tabla) {
      html += '<div class="asistente-figura">' +
        m.pintarTabla(tabla.encabezados, tabla.filas) + '</div>';
    }

    if (aviso && r.reintentable) {
      html += '<button type="button" class="asistente-reintentar">Reintentar</button>';
    }

    if (r && r.fuente && !aviso) {
      html += '<p class="preguntas-fuente">' + esc(r.fuente) + '</p>';
    }
    html += '</div>';

    var bloque = document.createElement('div');
    bloque.className = 'preguntas-respuesta' + (aviso ? ' fuera-de-alcance' : '');
    if (pregunta) bloque.innerHTML = '<p class="preguntas-burbuja-pregunta"><span>' + esc(pregunta) + '</span></p>';
    bloque.innerHTML += html;

    var reintentar = bloque.querySelector('.asistente-reintentar');
    if (reintentar) {
      reintentar.addEventListener('click', function () {
        if (ocupado) return;
        preguntar(ultimaPregunta || 'Vuelve a intentarlo');
      });
    }
    return bloque;
  }

  /** Texto comparable: sin tildes, sin mayúsculas y con espacios normalizados. */
  function llano(valor) {
    return (valor == null ? '' : String(valor))
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /**
   * Estas preguntas se contestan con los KPI publicados (comparativos, NPS y satisfacción de cabecera).
   * Si la pregunta baja al detalle (dimensión, carrera, ciclo, tema, comentario), va al modelo.
   */
  function pideComparativo(texto) {
    var t = llano(texto);
    if (/dimension|carrera|ciclo|facultad|tema|comentario|pregunta |estudios generales/.test(t)) return false;
    // Metas, umbrales, cortes y colores no son un comparativo: son cifras de configuracion,
    // asi que la pregunta sigue su camino normal (el modelo las tiene en el contexto).
    if (/meta|objetivo|umbral|corte|color|escala/.test(t)) return false;
    return /comparativ|comparar|compara |versus|cada encuesta|todas las encuestas|entre encuestas|cada periodo|todos los periodos|\bnps\b|satisfaccion/.test(t);
  }

  /** Pregunta que solo pide metas, umbrales, cortes o colores (no un dato de las encuestas). */
  function pideMetas(texto) {
    var t = llano(texto);
    if (!/meta|objetivo|umbral|corte|color|escala/.test(t)) return false;
    return !/dimension|carrera|ciclo|facultad|tema|comentario|encuesta|periodo|promedio|avance|brecha|alcanz/.test(t);
  }

  /** Las metas se responden con la configuracion vigente, sin gastar IA. */
  function respuestaMetas() {
    var m = motor();
    var texto = (m && m.metasTexto) ? m.metasTexto() : '';
    if (!texto) return null;
    return {
      texto: texto.replace(/^##\s*Metas institucionales\s*/i, '').trim(),
      fuente: 'Fuente: metas vigentes del portal'
    };
  }

  function dosDecimales(v) {
    return (Math.round(v * 100) / 100).toString().replace('.', ',');
  }

  /**
   * El comparativo de todas las encuestas y períodos, armado con los KPI publicados de cada
   * dashboard_data.json. Se arma aquí para que las cifras sean exactamente las publicadas.
   */
  function comparativoGlobal() {
    var m = motor();
    if (!m || !m.cargarResumenes) return null;
    return m.cargarResumenes().then(function (filas) {
      if (!filas || filas.length < 2) return null;
      // Orden del menú: primero el ítem (1.1, 1.2…) y dentro de cada uno, el período.
      var orden = filas.slice().sort(function (a, b) {
        if (a.fase !== b.fase) {
          var na = parseFloat(a.fase), nb = parseFloat(b.fase);
          if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
          return String(a.fase) < String(b.fase) ? -1 : 1;
        }
        return a.periodo < b.periodo ? -1 : (a.periodo > b.periodo ? 1 : 0);
      });
      var mejor = orden.slice().sort(function (a, b) { return b.satisfaccion - a.satisfaccion; })[0];
      var peor = orden.slice().sort(function (a, b) { return a.satisfaccion - b.satisfaccion; })[0];
      var mejorNps = orden.slice().sort(function (a, b) { return b.nps - a.nps; })[0];
      var peorNps = orden.slice().sort(function (a, b) { return a.nps - b.nps; })[0];

      var texto = 'Hay ' + orden.length + ' combinaciones publicadas de encuesta y período. ' +
        'La satisfacción más alta es la de ' + mejor.encuesta + ' ' + mejor.periodo + ', con ' +
        dosDecimales(mejor.satisfaccion) + ' %, y la más baja la de ' + peor.encuesta + ' ' +
        peor.periodo + ', con ' + dosDecimales(peor.satisfaccion) + ' %. ' +
        'El NPS más alto es el de ' + mejorNps.encuesta + ' ' + mejorNps.periodo + ', con ' +
        dosDecimales(mejorNps.nps) + ', y el más bajo el de ' + peorNps.encuesta + ' ' +
        peorNps.periodo + ', con ' + dosDecimales(peorNps.nps) + '.';

      var encabezados = ['Encuesta', 'Período', 'Satisfacción', 'NPS', 'Respuestas'];
      var filasTabla = orden.map(function (x) {
        return [x.encuesta, x.periodo, dosDecimales(x.satisfaccion) + ' %',
                dosDecimales(x.nps), String(x.respuestas)];
      });

      return {
        texto: texto + '\n\nTabla: ' + encabezados.join(' | ') + '\n' +
          filasTabla.map(function (f) { return f.join(' | '); }).join('\n'),
        fuente: 'Fuente: satisfacción y NPS publicados de cada encuesta y período.',
        datos: texto + ' ' + encabezados.join(' ') + ' ' +
          filasTabla.map(function (f) { return f.join(' '); }).join(' ')
      };
    });
  }

  /**
   * La pregunta tal como viaja al motor. Sin ítem abierto (panel general) se le dice explícitamente que
   * el comparativo es de todas las encuestas publicadas y todos sus períodos, que es lo que el catálogo
   * del menú ya lleva.
   */
  function preguntaParaElMotor(texto, alcance) {
    if (alcance && alcance.fase) return texto + ' (encuesta: ' + alcance.fase + ', período: ' +
      (alcance.periodo || 'el actual') + ')';
    return texto + ' — comparando todas las encuestas publicadas y todos sus períodos.';
  }

  // ---------- preguntar ----------
  function preguntar(texto) {
    var m = motor();
    if (!m || ocupado) return;
    ocupado = true;
    marcarOcupado(true);
    ultimaPregunta = texto;
    var miTurno = ++turno;
    burbujaPregunta(texto);
    var espera = burbujaEspera();

    function quitarEspera() {
      if (espera && espera.parentNode) espera.parentNode.removeChild(espera);
    }

    var alcance = alcanceActual();

    // Comparativo pedido por la persona con el portal en el panel general: se arma con los KPI
    // publicados de todas las encuestas y períodos (cifras exactas, sin depender del modelo).
    var metas = pideMetas(texto) ? respuestaMetas() : null;
    var aMedida = metas
      ? Promise.resolve(metas)
      : ((!alcance.fase && pideComparativo(texto))
        ? comparativoGlobal().then(function (r) { return r || respuestaDelMotor(); })
        : respuestaDelMotor());

    function respuestaDelMotor() {
      return m.responderPregunta(preguntaParaElMotor(texto, alcance), alcance);
    }

    aMedida.then(function (r) {
      if (miTurno !== turno) return;          // se cerró el panel o hubo otra pregunta
      quitarEspera();
      var respuesta = respuestaHTML(r || { aviso: 'No se pudo responder en este momento.', reintentable: true });
      $('asistenteHilo').appendChild(respuesta);
      bajar();
      if (r && !r.aviso) m.recordar(texto, r);
    }).catch(function () {
      if (miTurno !== turno) return;
      quitarEspera();
      $('asistenteHilo').appendChild(respuestaHTML({
        aviso: 'No se pudieron leer los datos publicados en este momento. Vuelve a intentarlo.',
        reintentable: true
      }));
      bajar();
    }).then(function () {
      if (miTurno !== turno) return;
      ocupado = false;
      marcarOcupado(false);
    });
  }

  // ---------- arranque ----------
  function iniciar() {
    if (!motor()) return;
    construir();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  return {
    abrir: abrir,
    cerrar: cerrar,
    alternar: alternar,
    preguntar: preguntar,
    alcance: alcanceActual
  };
})();
