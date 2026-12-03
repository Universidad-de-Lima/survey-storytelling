/**
 * SURVEY FORMATTERS — Funciones puras de formateo.
 *
 * Extraídas de dashboard.js (v2.0). Sin dependencias externas.
 * Usar como: SurveyFormatters.formatDecimal(3.14159, 2) → "3,14"
 *
 * Contrato:
 * - formatDecimal(n, digits=2): SIEMPRE muestra `digits` decimales, incluso
 *   cuando todos son cero. Ejemplo: formatDecimal(1.5) → "1,50"; formatDecimal(3.0) → "3,00".
 *   Usa toFixed() que trunca (no redondea) en casos de float impreciso
 *   (ej. 1.2345 → "1,234" porque 1.2345 en float es 1.2344999...).
 *
 * @module utils/formatters
 * @version 1.1.0
 */
window.SurveyFormatters = (() => {
  'use strict';

  // ── Números ──
  const formatInteger = (n) => {
    if (n === null || n === undefined) return '';
    // Enteros SIN separador de miles (1000, no 1,000)
    return Number(n).toLocaleString('es-PE', { useGrouping: false });
  };

  const formatDecimal = (n, digits = 2) => {
    if (n === null || n === undefined) return '';
    return n.toFixed(digits).replace('.', ',');
  };

  const formatPercent = (n, digits = 2) => formatDecimal(n, digits) + ' %';

  // Formatea un indicador de satisfacción preservando precisión interna y
  // redondeando únicamente al mostrar (contrato de T2B y Promedio Ponderado).
  const formatScore = (n, digits = 2) => {
    if (n === null || n === undefined) return '';
    return formatDecimal(n, digits) + ' %';
  };

  // Label de barra con 2 decimales (valor real). El layout ajusta el ancho
  // si el texto desborda el segmento (ver adjustSegmentLabels en dashboard.js).
  const formatPctSimple = (v, t) => (t === 0 ? '0,00 %' : formatDecimal((v / t) * 100, 2) + ' %');

  // Alias explícito para casos donde se quiera 2 decimales con símbolo %.
  const formatPctSimple2 = (v, t) => (t === 0 ? '0,00 %' : formatDecimal((v / t) * 100, 2) + ' %');

  const formatPctDecimal = (v, t) => {
    if (t === 0) return '0,00 %';
    return formatDecimal((v / t) * 100, 2) + ' %';
  };

  // ── Fechas ──
  const formatDate = (ds) =>
    new Date(`${ds}T12:00:00`).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' });

  // ── Ciclos ──
  const formatCicloText = (ciclo) => {
    const match = ciclo.match(/^(\d+)/);
    if (!match) return ciclo;
    const num = match[1];
    return num === '1' || num === '3' ? `${num}.ᵉʳ ciclo` : `${num}.º ciclo`;
  };

  // ── Texto ──
  const cortarTexto = (t, max) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

  // ── Nombres de dimensión ──
  const escapeHTML = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );

  // La dimensión "Software" se reconoce por su id declarado, nunca por su nombre
  // publicado: si la declaración publicada renombra la pregunta, la cursiva debe
  // seguir cayendo en su primera palabra. La declaración viaja en el bloque
  // `preguntas` de los resúmenes que el portal carga (filtros.json).
  const ID_DIMENSION_SOFTWARE = 'software_especializado_empleado_en_la_carrera';
  const NOMBRE_SOFTWARE_HEREDADO = 'Software especializado empleado en la carrera';

  const nombreDeDimensionSoftware = () => {
    try {
      const portal = window.SurveyPortalData;
      const datos = portal && portal.getSurveyData ? portal.getSurveyData() : null;
      const lista = (datos && datos.filtros && datos.filtros.preguntas) || [];
      const decl = lista.filter((x) => x && x.id === ID_DIMENSION_SOFTWARE)[0];
      if (decl && decl.nombre) return decl.nombre;
    } catch (e) {
      /* sin datos del portal: se usa el nombre heredado */
    }
    return NOMBRE_SOFTWARE_HEREDADO;
  };

  const esDimensionSoftware = (dim) => dim === nombreDeDimensionSoftware();

  // ── Corrección de estilo: la palabra «software» va siempre en cursiva ──────
  // Aparezca donde aparezca (en el nombre de la dimensión o dentro del texto de la
  // pregunta) y en cualquier combinación de mayúsculas. Devuelve HTML ya escapado.
  // `etiqueta = 'tspan'` para SVG (el radar), `<i>` para el resto.
  const RE_SOFTWARE = /\bsoftware\b/gi;

  const cursivaSoftware = (texto, etiqueta) => {
    const plano = String(texto == null ? '' : texto);
    const abre = etiqueta === 'tspan' ? '<tspan font-style="italic">' : '<i>';
    const cierra = etiqueta === 'tspan' ? '</tspan>' : '</i>';
    let salida = '';
    let ultimo = 0;
    plano.replace(RE_SOFTWARE, (coincidencia, indice) => {
      salida += escapeHTML(plano.slice(ultimo, indice)) + abre + escapeHTML(coincidencia) + cierra;
      ultimo = indice + coincidencia.length;
      return coincidencia;
    });
    return salida + escapeHTML(plano.slice(ultimo));
  };

  const formatDimensionName = (dim) => cursivaSoftware(dim);

  const formatDimensionNameSVG = (dim, maxLen = 26) =>
    cursivaSoftware(cortarTexto(String(dim == null ? '' : dim), maxLen), 'tspan');

  // Para atributos (data-*): texto plano escapado, sin etiquetas.
  const formatDimensionNameForAttr = (dim) =>
    escapeHTML(String(dim == null ? '' : dim))
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  return {
    formatInteger,
    formatDecimal,
    formatPercent,
    formatScore,
    formatPctSimple,
    formatPctSimple2,
    formatPctDecimal,
    formatDate,
    formatCicloText,
    cortarTexto,
    formatDimensionName,
    formatDimensionNameSVG,
    formatDimensionNameForAttr,
    esDimensionSoftware,
    cursivaSoftware,
    textoDeKpi,
    colorTextoSobre,
    colorDeNivel,
    colorDeNps,
  };

  /**
   * Color de la tarjeta «Nivel de Satisfacción» y de la barra de satisfaccion del
   * Dashboard: >= 90 verde, >= 80 ambar, menos rojo. Sin dato, gris de Empleabilidad.
   */
  function colorDeNivel(valor) {
    const v = Number(valor);
    if (!isFinite(v)) return 'var(--kpi-neutro)';
    const alto = window.SURVEY_META ? window.SURVEY_META('CSAT') : undefined;
    const medio = window.SURVEY_META ? window.SURVEY_META('CSAT_MEDIO') : undefined;
    if (alto === undefined || medio === undefined) return 'var(--kpi-neutro)';
    if (v >= alto) return 'var(--ulima-green)';
    return v >= medio ? 'var(--ulima-yellow)' : 'var(--ulima-red)';
  }

  /**
   * Color del «Indice Promotor Neto» y de los anillos del Dashboard:
   * >= 60 verde, >= 40 ambar, menos rojo. Sin dato, gris.
   */
  function colorDeNps(valor) {
    const v = Number(valor);
    if (!isFinite(v)) return 'var(--kpi-neutro)';
    const alto = window.SURVEY_META ? window.SURVEY_META('NPS') : undefined;
    const medio = window.SURVEY_META ? window.SURVEY_META('NPS_MEDIO') : undefined;
    if (alto === undefined || medio === undefined) return 'var(--kpi-neutro)';
    if (v >= alto) return 'var(--ulima-green)';
    return v >= medio ? 'var(--ulima-yellow)' : 'var(--ulima-red)';
  }

  /**
   * Devuelve el token de TEXTO que corresponde a un color de relleno de KPI.
   * Los tonos vivos (#10B981, #F59E0B, ...) no llegan a WCAG AA como texto pequeno;
   * sus parejas oscuras si. Si el color no esta en la tabla se devuelve tal cual.
   */
  function textoDeKpi(color) {
    const mapa = {
      'var(--ulima-green)': 'var(--ulima-green)',
      'var(--ulima-yellow)': 'var(--ulima-yellow)',
      'var(--kpi-neutro)': 'var(--kpi-neutro-text)',
      'var(--ulima-orange)': 'var(--ulima-orange)',
      'var(--ulima-red)': 'var(--ulima-red)',
      'var(--black)': 'var(--foreground)',
      'var(--gray-900)': 'var(--foreground)',
    };
    return mapa[String(color || '').trim()] || color;
  }

  /**
   * Elige negro o blanco para el texto segun la luminancia del fondo real.
   * Se usa en las etiquetas que van encima de una barra de color, donde el fondo
   * cambia por tramo y el blanco fijo no siempre cumple contraste.
   */
  function colorTextoSobre(fondo) {
    const c = String(fondo || '');
    const m = c.match(/rgba?\(([^)]+)\)/);
    let r = 255, g = 255, b = 255;
    if (m) {
      const p = m[1].split(',').map(Number);
      r = p[0]; g = p[1]; b = p[2];
    } else if (c.charAt(0) === '#') {
      const hex = c.slice(1);
      const n = hex.length === 3
        ? hex.split('').map(function (x) { return parseInt(x + x, 16); })
        : [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
      r = n[0]; g = n[1]; b = n[2];
    } else {
      return '';
    }
    function canal(v) {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    }
    const lum = 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
    // Se elige el candidato con MÁS contraste (no un umbral fijo): con fondos medios,
    // el casi negro se queda corto y el negro puro sí pasa.
    function contraste(color) {
      function lum2(hex) {
        const h = hex.slice(1);
        const n = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
        return 0.2126 * canal(n[0]) + 0.7152 * canal(n[1]) + 0.0722 * canal(n[2]);
      }
      const a = lum2(color);
      return (Math.max(a, lum) + 0.05) / (Math.min(a, lum) + 0.05);
    }
    const candidatos = ['#ffffff', '#111827', '#000000'];
    return candidatos.reduce(function (mejor, c) {
      return contraste(c) > contraste(mejor) ? c : mejor;
    }, candidatos[0]);
  }
})();
