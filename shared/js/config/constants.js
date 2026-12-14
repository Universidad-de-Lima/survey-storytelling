/**
 * SURVEY CONFIG — Constantes de negocio externalizadas.
 * 
 * Este archivo es la fuente canónica de configuración para todos los dashboards.
 * dashboard.js usará estos valores si están disponibles, con fallback a sus
 * hardcodeados internos para mantener compatibilidad backward.
 * 
 * Para modificar metas, ciclos especiales o labels:
 * 1. Editar este archivo
 * 2. El cambio aplica a TODOS los dashboards sin tocar dashboard.js
 * 
 * @module config/constants
 * @version 1.0.0
 */

window.SURVEY_CONFIG = {
  // ── Metas institucionales ──
  META_NPS: 60,
  META_CSAT: 90,
  META_T2B: 70,
  META_PONDERADO: 80,
  META_EMPLEABILIDAD: 85,
  // La línea media del NPS (para las pantallas que pintan el rango medio).
  META_NPS_MEDIO: 50,
  // El corte ámbar del Nivel de Satisfacción: entre la meta y este valor, aviso.
  META_CSAT_MEDIO: 80,
  // Los cortes de la escala del NPS: de 9 a 10 promotor, de 7 a 8 pasivo, el resto detractor.
  META_NPS_PROMOTOR: 9,
  META_NPS_PASIVO: 7,

  // ── Carreras y facultades con 12 ciclos (en lugar de 10) ──
  CARRERAS_12_CICLOS: ['Derecho', 'Psicología'],
  FACULTADES_12_CICLOS: ['Facultad de Derecho', 'Facultad de Psicología'],

  // ── Programa de Estudios Generales ──
  PROGRAMA_ESTUDIOS_GENERALES: 'Programa de Estudios Generales',
  CICLOS_ESTUDIOS_GENERALES: ['1° Ciclo', '2° Ciclo'],

  // ── Claves de niveles de satisfacción ──
  // NO modificar a menos que Zoho Survey cambie sus etiquetas
  SAT_KEYS: [
    'Totalmente satisfecho',
    'Muy satisfecho',
    'Satisfecho',
    'Insatisfecho',
    'Totalmente insatisfecho',
  ],

  // ── Subset para Top 2 Box (las dos respuestas más positivas) ──
  // Invariante de alineación: debe ser SAT_KEYS.slice(0, 2) y mantener el
  // orden de más positivo a más negativo, igual que CSAT_WEIGHTS.
  SAT_TOP2_KEYS: ['Totalmente satisfecho', 'Muy satisfecho'],

  // ── Escala publicada por el ETL (una por encuesta) ──
  // Las encuestas de posgrado no usan la escala de satisfacción de texto: el
  // alumno responde de acuerdo/en desacuerdo y el docente una satisfacción con
  // punto neutro. El JSON del periodo (dashboard_data.json y filtros.json) trae
  // el bloque `escala`; `aplicarEscala` lo deja aquí. Mientras no llegue, se usa
  // el top 3 de la escala de texto, que es lo que hacía el portal hasta ahora.
  SAT_POSITIVAS: null,
  SAT_ETIQUETAS: null,

  // ── Pesos de la escala Likert para el Promedio Ponderado ──
  // Debe estar alineado posicionalmente con SAT_KEYS (más positivo → peso mayor).
  CSAT_WEIGHTS: [5, 4, 3, 2, 1],
  CSAT_SCALE_MAX: 5,

  // ── Asistente (ítem 1.9): qué significa "trabajar" en las encuestas ──
  // El trabajo formal y las prácticas no son lo mismo: con estos dos grupos la página entrega
  // las dos lecturas (con prácticas / solo trabajo) sin que el modelo cuente nada.
  VALORES_TRABAJO: ['Trabajador dependiente', 'Trabajador independiente'],
  VALORES_PRACTICA: ['Prácticas profesionales', 'Prácticas pre - profesionales'],

  // ── Placeholder texts ──
  FACULTAD_PLACEHOLDER: 'Todas las unidades académicas',
  FACULTAD_PLACEHOLDER_PROG: 'Todas las unidades académicas',

  // ── Ciclos ──
  MAX_CICLOS_DEFAULT: 10,
  MAX_CICLOS_ESPECIALES: 12,

  // ── Umbrales visuales ──
  MIN_BAR_LABEL_PCT: 4,
  MIN_EXTERNAL_LABEL_PCT: 0.5,
  MIN_SEGMENT_WIDTH: 30,
  SEGMENT_LABEL_HIDE_PCT: 0.0001,
  SEGMENT_EXTERNAL_LABEL_PCT: 0.02,

  // ── Visualización ──
  RADAR_LABEL_MAXLEN: 26,
  ANIMATION_FALLBACK_MS: 1200,

};

/**
 * Aplica el bloque `escala` que publica el ETL para el periodo.
 *
 * - `positivas`: los contadores que cuentan como respuesta positiva (en posgrado
 *   son cuatro y cinco; en la escala de texto, los tres primeros).
 * - `etiquetas`: el texto visible de cada contador (en posgrado dice "De acuerdo",
 *   no "Satisfecho").
 *
 * Se llama al cargar el JSON del periodo; si no llega nada, el portal se queda con
 * la escala de texto de siempre.
 */
window.SURVEY_CONFIG.aplicarEscala = function (escala) {
  var cfg = window.SURVEY_CONFIG;
  if (!escala) return;
  if (Object.prototype.toString.call(escala.positivas) === '[object Array]' &&
      escala.positivas.length) {
    cfg.SAT_POSITIVAS = escala.positivas.slice();
  }
  if (escala.etiquetas && typeof escala.etiquetas === 'object') {
    cfg.SAT_ETIQUETAS = escala.etiquetas;
  }
};

/**
 * Los contadores que cuentan como positivo (con respaldo en la escala de texto).
 * Se consulta en cada cálculo, no al cargar el módulo, porque la escala llega con
 * el JSON del periodo.
 */
window.SURVEY_POSITIVAS = function () {
  var cfg = window.SURVEY_CONFIG || {};
  if (cfg.SAT_POSITIVAS && cfg.SAT_POSITIVAS.length) return cfg.SAT_POSITIVAS;
  return (cfg.SAT_KEYS || []).slice(0, 3);
};

/**
 * El texto visible de un contador según la escala del periodo (o el mismo contador).
 */
window.SURVEY_ETIQUETA = function (contador) {
  var cfg = window.SURVEY_CONFIG || {};
  var etiquetas = cfg.SAT_ETIQUETAS || {};
  return etiquetas[contador] || contador;
};

/**
 * El acceso único a las metas de negocio. Las pantallas preguntan por la suya con
 * SURVEY_META('CSAT') y NUNCA escriben el número ni su propio respaldo: si este archivo no cargó,
 * devuelve undefined y la pantalla no juzga — mejor no juzgar que juzgar con un número viejo.
 */
window.SURVEY_META = function (nombre) {
  var cfg = window.SURVEY_CONFIG || {};
  var valor = cfg['META_' + nombre];
  return (typeof valor === 'number') ? valor : undefined;
};
