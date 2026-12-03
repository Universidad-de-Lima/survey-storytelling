/* ============================================================
   SURVEY PORTAL SUBIR — Subir los CSV de Zoho desde la cabecera.

   El boton "Subir datos" (cabecera, junto a "Dashboard") abre la ventana (el
   cuadro de dialogo de directores.html): ahi se eligen uno o varios CSV (hasta 10)
   y se mandan al servidor local (POST /api/subir-csv), que los deja en la
   carpeta de entradas del proyecto con un nombre unico, los lleva a data/ con
   el nombre canonico de cada encuesta y ejecuta el proceso que publica en
   sitio/.

   SOLO EXISTE EN EL PORTAL DE DIRECCION: la version publica (index.html) no
   tiene el boton ni la ventana, y tampoco carga este modulo. Si el boton no
   esta en la pagina, iniciar() no hace nada.

   Los archivos se procesan EN FILA, uno tras otro: el servidor atiende una
   subida a la vez (responde 409 si se solapan), asi que la ventana espera a
   que termine cada archivo antes de empezar el siguiente y muestra el avance
   (que archivo va, cuales terminaron y con que numeros, y cuales faltan). Si
   un archivo no corresponde a ninguna encuesta conocida (400) o el proceso
   falla (500), se marca ese archivo y SE SIGUE con los demas: la tanda no se
   cancela.

   La ventana del flujo viejo pedia una llave (Personal Access Token) porque
   sube el CSV al servidor local; aqui no hay ninguna llave.

   Vanilla JS, IIFE, window.Survey*, sin manejadores en linea.
   ============================================================ */
window.SurveyPortalSubir = (function () {
  'use strict';

  // La ruta del servidor local. Relativa: el portal se sirve desde el mismo
  // servidor que atiende /api/subir-csv.
  var ENDPOINT = '/api/subir-csv';

  // El boton de la cabecera (index.html).
  var BOTON = 'uploadBtn';

  // Reglas del flujo viejo (documentadas): 1 a 10 archivos por subida,
  // 5 MB por archivo y 50 MB en total.
  var MAX_ARCHIVOS = 10;
  var MAX_BYTES_ARCHIVO = 5 * 1024 * 1024;
  var MAX_BYTES_TOTAL = 50 * 1024 * 1024;

  var subiendo = false;
  var enVuelo = false;     // hay una peticion de subida abierta ahora mismo
  // Tope del navegador para una subida: el servidor corta el proceso a las 2 h, así
  // que a las 3 h se da por perdida. Sin esto, una peticion que se queda colgada
  // (por ejemplo, si la PC se apaga a mitad) dejaria el boton deshabilitado siempre.
  var ESPERA_MAXIMA_MS = 3 * 60 * 60 * 1000;
  var archivos = [];       // los CSV elegidos (File)
  var avance = [];         // { file, estado, mensaje, html }: el avance por archivo
  var focoPrevio = null;   // el foco que habia antes de abrir la ventana
  var els = {};            // referencias al marcado de la ventana
  var actual = 0;          // archivo de la tanda que se esta enviando (1..total)
  var totalTanda = 0;      // cuantos archivos tiene la tanda

  function $(id) { return document.getElementById(id); }

  /** Escapa lo que viene del servidor: nunca se inserta como HTML crudo. */
  function esc(texto) {
    var san = window.SurveySanitizer;
    if (san && typeof san.escapeHTML === 'function') return san.escapeHTML(texto);
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /** Enteros sin separador de miles, como en el resto del proyecto. */
  function n(valor) {
    return Number.isFinite(Number(valor)) ? String(Number(valor)) : 'sin dato';
  }

  /** Tamaño legible de un archivo. */
  function tamano(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  /**
   * Avisa en el mismo lugar donde el portal ya avisa: el aviso flotante del
   * orquestador (#portalAviso, clase .aviso-refresco). Se usa solo cuando la
   * ventana no esta en la pagina (respaldo), para no dejar la subida sin
   * respuesta visible.
   */
  function avisar(texto) {
    if (window.SurveyPortalAviso) { window.SurveyPortalAviso(texto); return; }
    // Sin orquestador: se reutiliza el mismo aviso y la misma clase del portal.
    var aviso = $('portalAviso');
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = 'portalAviso';
      aviso.setAttribute('role', 'status');
      aviso.className = 'aviso-refresco';
      document.body.appendChild(aviso);
    }
    aviso.textContent = texto;
    aviso.style.display = 'block';
    clearTimeout(aviso.dataset.timer || 0);
    aviso.dataset.timer = setTimeout(function () { aviso.style.display = 'none'; }, 7000);
  }

  /**
   * Muestra el estado en la ventana. `html` solo lleva texto del proyecto y
   * valores del servidor YA escapados con esc(), por eso se asigna a
   * innerHTML: no se inyecta HTML crudo del servidor. `texto` es la misma
   * informacion en una linea, para el aviso del portal (respaldo).
   */
  function mostrarEstado(tipo, html, texto) {
    if (!els.status) { avisar(texto || html.replace(/<[^>]*>/g, ' ')); return; }
    els.status.className = 'upload-status upload-status-' + (tipo === 'error' ? 'error' : 'info');
    els.status.hidden = false;
    els.status.innerHTML = html;
  }

  /** El resumen del servidor, como pares etiqueta/valor. */
  function partesResumen(datos) {
    var r = datos.resumen || {};
    var partes = [
      ['Filas', n(r.filas)],
      ['Identificadores únicos', n(r.identificadores_unicos)],
      ['COMPLETED', n(r.completas)],
      ['PARTIAL', n(r.parciales)]
    ];
    if (r.columnas_faltantes && r.columnas_faltantes.length) {
      partes.push(['Faltan', r.columnas_faltantes.join(', ')]);
    }
    if (datos.archivo) partes.push(['Guardado como', datos.archivo]);
    return partes;
  }

  /** Los numeros publicados que devuelve el proceso, como pares etiqueta/valor. */
  function partesNumeros(datos) {
    var nu = datos && datos.numeros;
    if (!nu) return [];
    var partes = [];
    if (nu.periodo != null) partes.push(['Período', String(nu.periodo)]);
    partes.push(['Encuestados', n(nu.encuestados)]);
    partes.push(['NPS (Net Promoter Score)', n(nu.nps)]);
    partes.push(['CSAT (Customer Satisfaction Score)', n(nu.csat)]);
    return partes;
  }

  /** Los nombres de archivo aceptados, cuando el subido no coincide con ninguno. */
  function aceptadosHTML(datos) {
    var lista = (datos && datos.nombres_aceptados) || [];
    if (!lista.length) return '';
    return '<br>Nombres aceptados:<br>' + lista.map(function (a) { return '· ' + esc(a); }).join('<br>');
  }

  /** El resultado de la actualizacion de un archivo (varias lineas). */
  function resumenHTML(datos) {
    var partes = [['Encuesta', datos.encuesta || '(desconocida)']]
      .concat(partesResumen(datos))
      .concat(partesNumeros(datos));
    var lineas = partes.map(function (p) { return esc(p[0]) + ': ' + esc(p[1]); });
    return '<strong>Portal actualizado</strong><br>' + lineas.join('<br>');
  }

  /** Texto del estado de un archivo de la tanda. */
  function etiquetaEstado(estado) {
    if (estado === 'procesando') return 'procesando…';
    if (estado === 'ok') return 'listo';
    if (estado === 'error') return 'con aviso';
    return 'en cola';
  }

  /** El registro de avance de un archivo, o null si todavia no empezo. */
  function avanceDe(f) {
    for (var i = 0; i < avance.length; i++) if (avance[i].file === f) return avance[i];
    return null;
  }

  /** Normaliza lo que llega (File, FileList o arreglo) a un arreglo de File. */
  function normalizar(entrada) {
    if (entrada == null) return [];
    if (Array.isArray(entrada)) return entrada.filter(Boolean);
    if (typeof entrada.length === 'number' && typeof entrada.name !== 'string') {
      return Array.prototype.slice.call(entrada);
    }
    return [entrada];
  }

  /** Pinta la lista de archivos elegidos con su avance. */
  function pintarArchivos() {
    if (!els.fileList) return;
    els.fileList.textContent = '';
    archivos.forEach(function (f) {
      var a = avanceDe(f);
      var estado = a ? a.estado : 'pendiente';
      var item = document.createElement('div');
      item.className = 'upload-file-item' + (
        estado === 'ok' ? ' has-ok' :
        estado === 'error' ? ' has-error' :
        estado === 'procesando' ? ' has-pending' : '');
      var nombre = document.createElement('div');
      nombre.className = 'upload-file-name';
      nombre.textContent = f.name;   // textContent: nunca se inyecta HTML
      var meta = document.createElement('div');
      meta.className = 'upload-file-meta';
      meta.textContent = tamano(f.size) + ' · CSV · ' + etiquetaEstado(estado);
      item.appendChild(nombre);
      item.appendChild(meta);
      if (estado === 'error' && a && a.mensaje) {
        var err = document.createElement('div');
        err.className = 'upload-file-errors';
        err.textContent = a.mensaje;
        item.appendChild(err);
      }
      els.fileList.appendChild(item);
    });
    if (els.summary) els.summary.textContent = resumenTanda();
    if (els.submit) els.submit.disabled = subiendo || !archivos.length;
  }

  /** Resumen en una linea de la tanda (cuantos listos, con aviso, en cola). */
  function resumenTanda() {
    if (!archivos.length) return '';
    if (!avance.length) {
      return archivos.length === 1 ? '1 archivo listo para subir' : archivos.length + ' archivos listos para subir';
    }
    var ok = 0, err = 0, proc = 0;
    avance.forEach(function (a) {
      if (a.estado === 'ok') ok++;
      else if (a.estado === 'error') err++;
      else if (a.estado === 'procesando') proc++;
    });
    var pend = archivos.length - avance.length;
    var partes = [];
    if (ok) partes.push(ok + ' listo' + (ok === 1 ? '' : 's'));
    if (err) partes.push(err + ' con aviso');
    if (proc) partes.push(proc + ' procesando');
    if (pend) partes.push(pend + ' en cola');
    return archivos.length + ' archivo' + (archivos.length === 1 ? '' : 's') + ' · ' + partes.join(' · ');
  }

  /** El aviso de la ventana mientras se procesa el archivo i de total. */
  function progresoHTML(i, total, f) {
    return 'Subiendo y procesando ' + esc(f.name) + '…<br>' +
      'Archivo ' + i + ' de ' + total + '. La actualización del portal puede tardar unos minutos; ' +
      'los archivos se procesan uno tras otro.';
  }

  /**
   * Lo que el servidor está haciendo en este momento (`GET /api/estado`): la encuesta
   * en curso, lo que lleva y la última línea útil del log del ETL. Sin esto la ventana
   * se quedaba en «Archivo 1 de 9» durante la hora y media que puede durar una corrida.
   */
  function trazaHTML(datos) {
    if (!datos || !datos.enProceso) return '';
    var partes = [];
    if (datos.encuesta) partes.push(esc(String(datos.encuesta).replace(/\.csv$/i, '')));
    if (datos.duracion_s > 0) {
      var min = Math.floor(datos.duracion_s / 60);
      partes.push(min >= 1 ? 'lleva ' + min + ' min' : 'lleva ' + datos.duracion_s + ' s');
    }
    var linea = (datos.ultimas && datos.ultimas.length) ? datos.ultimas[datos.ultimas.length - 1] : '';
    return '<br><span class="upload-traza texto-tenue">' + (partes.length ? partes.join(' · ') + ' — ' : '') +
      esc(linea) + '</span>';
  }

  /** Pregunta al servidor cómo va y repinta el estado; si falla, no molesta. */
  function seguirAvance(f) {
    var reloj = setInterval(function () {
      fetch('/api/estado', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (datos) { mostrarEstado('info', progresoHTML(actual, totalTanda, f) + trazaHTML(datos)); })
        .catch(function () { /* sin estado: se sigue esperando la respuesta del archivo */ });
    }, 4000);
    return reloj;
  }

  /** El resultado de la tanda, con el detalle de cada archivo. */
  function finalHTML() {
    var ok = 0, err = 0;
    avance.forEach(function (a) { if (a.estado === 'ok') ok++; else err++; });
    var cabecera = err
      ? (ok ? 'Tanda terminada: ' + ok + ' actualizada(s), ' + err + ' con aviso'
            : 'La tanda terminó con avisos')
      : (avance.length > 1 ? 'Portal actualizado (' + ok + ' encuestas)' : 'Portal actualizado');
    var detalle = avance.map(function (a) {
      return '<strong>' + esc(a.file.name) + '</strong><br>' + (a.html || '');
    }).join('<br><br>');
    return '<strong>' + cabecera + '</strong><br>' + detalle;
  }

  /** El resumen de la tanda en una sola linea (para el aviso del portal). */
  function finalTexto() {
    var ok = 0, err = 0;
    avance.forEach(function (a) { if (a.estado === 'ok') ok++; else err++; });
    return 'Subida terminada · ' + ok + ' actualizada(s), ' + err + ' con aviso';
  }

  /** Manda un archivo al servidor y llama a `cb` con su resultado. */
  function enviarUno(f, cb) {
    var url = ENDPOINT + '?nombre=' + encodeURIComponent(f.name);
    var msg;
    // Tope del navegador: si la peticion no termina en 3 h se corta y se sigue con
    // el archivo siguiente (el servidor corta el proceso a las 2 h).
    var control = (typeof AbortController === 'function') ? new AbortController() : null;
    var reloj = control ? setTimeout(function () { control.abort(); }, ESPERA_MAXIMA_MS) : null;
    enVuelo = true;
    // Mientras el servidor procesa, la ventana pregunta cada pocos segundos por el
    // estado real: así se ve la encuesta en curso y su última línea del log.
    var seguimiento = (typeof fetch === 'function') ? seguirAvance(f) : null;
    var liberar = function () {
      if (reloj) clearTimeout(reloj);
      if (seguimiento) clearInterval(seguimiento);
      enVuelo = false;
    };

    // El archivo viaja en el cuerpo de la peticion, en crudo (sin multipart).
    fetch(url, { method: 'POST', body: f, signal: control ? control.signal : undefined })
      .then(function (respuesta) {
        return respuesta.json().catch(function () { return null; }).then(function (datos) {
          return { ok: respuesta.ok, estado: respuesta.status, datos: datos };
        });
      })
      .then(function (r) {
        liberar();
        var datos = r.datos || {};
        if (r.estado === 409) {
          msg = datos.error || 'Ya hay una actualización en curso.';
          cb({ ok: false, mensaje: msg, html: esc(msg) });
        } else if (r.ok && datos.ok) {
          cb({ ok: true, html: resumenHTML(datos) });
        } else if (datos.nombres_aceptados) {
          msg = datos.error || 'El archivo no corresponde a ninguna encuesta conocida.';
          cb({ ok: false, mensaje: msg, html: esc(msg) + aceptadosHTML(datos) });
        } else if (r.estado === 500 && datos.proceso) {
          var cola = String(datos.proceso.salida || '').split('\n').slice(-8).join('\n');
          cb({ ok: false, mensaje: datos.error || 'El proceso terminó con error.',
            html: 'La actualización no terminó bien.<br>' + esc(datos.error || '') +
              (cola ? '<br>Salida del proceso:<br>' + esc(cola).replace(/\n/g, '<br>') : '') });
        } else {
          msg = datos.error || 'el servidor no devolvió un resultado válido.';
          cb({ ok: false, mensaje: msg,
            html: 'No se pudo actualizar el portal: ' + esc(msg) });
        }
      })
      .catch(function (error) {
        liberar();
        var cortado = error && error.name === 'AbortError';
        var texto = cortado
          ? 'La subida se cortó por tiempo de espera. Revisa el portal: puede que el proceso sí haya terminado.'
          : 'Sin conexión con el servidor local. Revisa que esté encendido en este equipo.';
        cb({ ok: false, mensaje: texto, html: texto });
      });
  }

  /** Manda la tanda: un archivo por vez, en orden, sin cancelar si uno falla. */
  function procesarTanda() {
    subiendo = true;
    avance = [];
    pintarArchivos();
    if (els.submit) els.submit.disabled = true;
    var i = 0;
    totalTanda = archivos.length;
    function siguiente() {
      if (i >= archivos.length) { terminarTanda(); return; }
      var f = archivos[i];
      actual = i + 1;
      var registro = { file: f, estado: 'procesando' };
      avance.push(registro);
      pintarArchivos();
      mostrarEstado('info', progresoHTML(i + 1, archivos.length, f));
      enviarUno(f, function (r) {
        registro.estado = r.ok ? 'ok' : 'error';
        registro.mensaje = r.mensaje;
        registro.html = r.html;
        pintarArchivos();
        i++;
        siguiente();
      });
    }
    siguiente();
  }

  /** Cierra la tanda y muestra el resultado. */
  function terminarTanda() {
    subiendo = false;
    pintarArchivos();
    var hayError = avance.some(function (a) { return a.estado === 'error'; });
    mostrarEstado(hayError ? 'error' : 'info', finalHTML(), finalTexto());
  }

  /**
   * Entrada publica: manda `entrada` (un File, un FileList o un arreglo) o,
   * sin argumento, los archivos ya elegidos. Mantiene el flujo de un solo
   * archivo (respaldo sin ventana).
   */
  function enviar(entrada) {
    if (subiendo) return;
    if (entrada != null) archivos = normalizar(entrada);
    if (!archivos.length) return;
    procesarTanda();
  }

  /** Reemplaza la seleccion actual por los archivos elegidos (o arrastrados). */
  function agregarArchivos(fileList) {
    if (subiendo) return;
    var nuevos = normalizar(fileList);
    if (!nuevos.length) return;
    if (nuevos.length > MAX_ARCHIVOS) {
      mostrarEstado('error', 'Máximo ' + MAX_ARCHIVOS + ' archivos por carga. Elegiste ' + nuevos.length + '.');
      return;
    }
    var total = nuevos.reduce(function (s, f) { return s + (f.size || 0); }, 0);
    if (total > MAX_BYTES_TOTAL) {
      mostrarEstado('error', 'El tamaño total supera ' + tamano(MAX_BYTES_TOTAL) + '. Sube menos archivos o más pequeños.');
      return;
    }
    archivos = nuevos;
    avance = [];
    pintarArchivos();
    if (els.status) { els.status.hidden = true; els.status.replaceChildren(); }
    var grandes = archivos.filter(function (f) { return (f.size || 0) > MAX_BYTES_ARCHIVO; });
    if (grandes.length) {
      mostrarEstado('error', 'Cada archivo debe pesar como máximo ' + tamano(MAX_BYTES_ARCHIVO) +
        '. Superan el límite: ' + grandes.map(function (f) { return esc(f.name); }).join(', '));
    }
  }

  /** Sin ventana en la pagina: se abre el selector de archivo directamente. */
  function abrirSelector() {
    var campo = $('uploadCsvInput');
    if (!campo) {
      campo = document.createElement('input');
      campo.type = 'file';
      campo.id = 'uploadCsvInput';
      campo.accept = '.csv,text/csv';
      campo.multiple = true;
      campo.hidden = true;
      document.body.appendChild(campo);
      campo.addEventListener('change', function () {
        // Copia a un arreglo ANTES de resetear el campo: `input.files` es una
        // lista VIVA y hacer `value = ''` la vacía (Chrome/Edge). Sin la copia,
        // el manejador recibiría la lista ya vacía.
        var elegidos = Array.prototype.slice.call(campo.files);
        campo.value = '';   // poder volver a subir los mismos archivos
        if (elegidos.length) enviar(elegidos);
      });
    }
    campo.click();
  }

  /** Abre la ventana y deja el foco dentro. */
  function abrirVentana() {
    if (!els.overlay) { abrirSelector(); return; }
    // Si no hay ninguna peticion en vuelo, la ventana se abre limpia: asi un
    // intento anterior que se quedo a medias (p. ej. la PC se apago) no deja el
    // boton «Subir datos» deshabilitado para siempre.
    if (!enVuelo) subiendo = false;
    archivos = [];
    avance = [];
    pintarArchivos();
    if (els.status) { els.status.hidden = true; els.status.replaceChildren(); }
    focoPrevio = document.activeElement;
    els.overlay.hidden = false;
    if (els.close) els.close.focus();
  }

  /** Cierra la ventana y devuelve el foco a donde estaba.
   *
   *  Si en esta tanda se publicó al menos una encuesta, la página se recarga al
   *  cerrar: así los gráficos muestran lo recién publicado sin recargar a mano. Si
   *  todavía hay una subida en vuelo NO se recarga (cortaría los archivos que
   *  faltan por enviar); en ese caso se avisa en el mensaje de la ventana.
   */
  function cerrarVentana() {
    if (!els.overlay || els.overlay.hidden) return;
    var publicados = avance.filter(function (a) { return a.estado === 'ok'; }).length;
    els.overlay.hidden = true;
    if (!subiendo && publicados > 0) {
      // Recarga normal (no forzada): el navegador reutiliza el CSS y solo pide los JSON.
      window.location.reload();
      return;
    }
    archivos = [];
    avance = [];
    pintarArchivos();
    if (els.fileInput) els.fileInput.value = '';
    var destino = (focoPrevio && typeof focoPrevio.focus === 'function') ? focoPrevio : $(BOTON);
    if (destino) destino.focus();
  }

  /** Conecta el boton de la cabecera con la ventana (una sola vez). */
  function iniciar() {
    var boton = $(BOTON);
    if (!boton || boton.dataset.subirListo === '1') return;
    boton.dataset.subirListo = '1';

    els.overlay = $('uploadModalOverlay');
    els.close = $('uploadModalClose');
    els.browse = $('uploadBrowseBtn');
    els.fileInput = $('uploadFileInput');
    els.dropzone = $('uploadDropzone');
    els.fileList = $('uploadFileList');
    els.summary = $('uploadSummary');
    els.submit = $('uploadSubmitBtn');
    els.status = $('uploadStatus');

    boton.addEventListener('click', abrirVentana);

    if (els.close) els.close.addEventListener('click', cerrarVentana);
    // La ventana SOLO se cierra con la X: no se cierra al pulsar fuera de ella ni con
    // la tecla Escape, para poder leer el resultado del proceso sin perderlo.
    if (els.browse) els.browse.addEventListener('click', function () {
      if (els.fileInput) els.fileInput.click();
    });
    if (els.fileInput) els.fileInput.addEventListener('change', function () {
      // Copia a un arreglo ANTES de resetear el campo: `input.files` es una
      // lista VIVA y hacer `value = ''` la vacía (Chrome/Edge). Sin la copia,
      // `elegidos` llegaría vacío y no se seleccionaría ningún archivo.
      var elegidos = Array.prototype.slice.call(els.fileInput.files);
      els.fileInput.value = '';   // poder volver a elegir los mismos archivos
      agregarArchivos(elegidos);
    });
    if (els.dropzone) {
      ['dragover', 'dragenter'].forEach(function (ev) {
        els.dropzone.addEventListener(ev, function (e) {
          e.preventDefault();
          els.dropzone.classList.add('dragover');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        els.dropzone.addEventListener(ev, function (e) {
          e.preventDefault();
          els.dropzone.classList.remove('dragover');
        });
      });
      els.dropzone.addEventListener('drop', function (e) {
        agregarArchivos(e.dataTransfer ? e.dataTransfer.files : null);
      });
    }
    if (els.submit) els.submit.addEventListener('click', function () {
      if (!subiendo) enviar();
    });
    // Sin cierre con Escape: la ventana se queda abierta hasta que se pulse la X.
  }

  return { iniciar: iniciar, enviar: enviar, agregarArchivos: agregarArchivos };
})();
