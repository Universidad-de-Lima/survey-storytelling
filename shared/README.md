# shared

Componentes reutilizables compartidos entre todos los módulos de encuesta del sistema. Contiene estilos, JavaScript e imágenes utilizados por los dashboards de todos los niveles académicos.

## Purpose

Proveer la capa de presentación base (CSS, JS, imágenes) que consume cada instancia de dashboard de periodo y el portal v5.0, garantizando consistencia visual y comportamental sin duplicación de código.

## Architecture Role

Capa de presentación base. Proporciona el sistema de diseño (CSS), la lógica de visualización (JS) y los assets gráficos que consumen:
- **Portal v5.0** (`zoho-survey/index.html` + `portal.js`): navegación multi-fase entre tipos de encuesta y periodos.
- **Fichas por periodo** (`template/index.html` + `informe.js`): renderizado de JSONs estáticos con el mismo módulo del portal (variante `informe`).

## Key Files

| File | Lines | Responsibility |
| --- | --- | --- |
| `css/tokens.css` | 136 | Design tokens: colores institucionales, tipografía (Roboto), z-index, espaciados, radios, sombras. Se carga primero. |
| `css/reset.css` | 63 | Reset universal + utilidades base (`.skip-link`, `.sr-only`, `.text-center`). Lo cargan las 3 páginas. |
| `css/common.css` | 588 | Base compartida (filtros, KPI, tablas, leyendas, globo `.tooltip`, barras). Se carga después de `tokens.css`. |
| `css/generated.css` | 307 | Estilos de los elementos que los módulos de JavaScript construyen al vuelo (barras por dato, insignias, radar SVG, tabla del globo). Lo cargan el portal y las fichas, y va **al final** para poder ajustar sus reglas. |
| `css/layout.css` | 820 | Capa única de maquetación (fusión `portal/base.css` + `dashboard/layout.css`, plan v3.1): armazón app, rejilla, cabeceras, cortes 480/768/1100. |
| `css/components.css` | 1141 | Capa única de componentes (fusión `portal/*` + `dashboard/*`, plan v3.1): tarjetas, KPI, barras, tablas, filtros, leyendas, globo, insignias. La piel del portal manda. |
| `js/portal.js` | 660 | Orquestador del portal: init, renderSidebar, navegación de fases, carga de periodos. Los iconos viven en `components/icons.js`. |
| `js/portal/` | — | 3 módulos de vista del portal: `portal-data.js` (608), `portal-dashboard.js` (212), `portal-filters.js` (272). El render vive en `js/informe.js`. |
| `js/informe.js` | 1287 | **Módulo único** de la vista de encuesta (plan v3.1): lo usan el portal y las fichas. Secciones, filtros portales, radar canónico, panel de contexto, arranque por variante. Titulares de sección y notas colapsables (`details.insight-detalle`). Expone `window.SurveyPortalSurvey` (compat) y `window.Informe`. Se construye con `tools/construir-informe.py` sobre `tools/fuentes/`; ver `docs/MIGRACION-20261102-DISENO.md`. |
| `js/config/constants.js` | 71 | `window.SURVEY_CONFIG`: metas, carreras/facultades 12 ciclos, SAT_KEYS, umbrales visuales, configuración radar. |
| `js/utils/formatters.js` | 105 | `window.SurveyFormatters`: formateo es-PE (integer, decimal, percent, pctSimple, pctDecimal, date, ciclo text, dimension name). |
| `js/utils/sanitizer.js` | 100 | `window.SurveySanitizer`: `escapeHTML`, `sanitizeHTML` (whitelist: 9 tags — `br`, `strong`, `em`, `i`, `span`, `table`, `tr`, `td`, `th`). |
| `js/utils/dom-helpers.js` | 120 | `window.SurveyDOMHelpers`: `$`, `esEstudiosGen`, `sumKeys`, `getSelectedValues`, `setSelectedValues`, `formatMultiselectLabel`, placeholders. |
| `js/components/tooltip.js` | 141 | `window.SurveyTooltip`: `show`, `hide`, `move`, `bindToSegments`. |
| `js/components/progress-bar.js` | 77 | `window.SurveyProgressBar.init(options)`: barra de scroll con IntersectionObserver. |
| `js/components/custom-select.js` | 157 | `window.SurveyCustomSelect.create(sel, onChange)`: selectores desplegables personalizados con ARIA. |
| `js/components/multiselect.js` | 161 | `window.SurveyMultiselect.create(selCic, onChange, defaultLabel, itemName)`: listas de selección múltiple. |
| `js/components/radar.js` | 454 | Radar canónico (plan v3.1, antes `portal/portal-radar.js`): `window.SurveyPortalRadar.{renderRadarIndependiente, radarRender, updateInsightFortaleza, formatDimensionNameSVG}`. Sin dependencia de portal-survey. |
| `js/components/icons.js` | 66 | `window.SurveyIcons` + `window.ICONS` + `window.svg(name, size)`: iconos SVG estilo Lucide (extraídos de `portal.js`). |
| `js/components/sentiment-view.js` | 1,036 | `window.SurveySentimentView.{init, updateMacro, updateAspectos, updateNpsCarrera, updateDetalle, applyExploradorFilters}`: visual cualitativo v3.0.0. |
| `img/` | — | `logo-horizontal.png`, `logo-vertical.png`, `logo-isotipo.png`, `favicon.png`, `todo-posible.webp`. |

## Grupos del dashboard (desde los datos, no desde el código)

Las tarjetas de **Top 3 por grupo** (`informe.js`) ya **no** tienen
una lista fija de seis categorías: se agrupan por la `categoria` que trae cada fila de
`dimensiones.json`, que es el **Grupo** del `Consolidado.xlsx`. La lista del código solo
fija el orden y el título visible de los grupos conocidos; si aparece un grupo nuevo, la
tarjeta se crea sola al final. Un grupo sin datos en la vista actual se oculta.

Regla asociada: una dimensión **sin ninguna respuesta** no llega en el JSON (el ETL no la
publica) y, si llegara, la tarjeta se oculta. Tener respuestas negativas no es «no tener
datos»: una dimensión con 0 % de top 3 box se muestra igual.

## Data Flow

### Portal v5.0 (producción)

```
index.html → portal.js (IIFE)
    ↓
fetch periodos.json por fase (undergraduate/graduate/etc.)
    ↓
renderSidebar (pills por fase + periodos expandibles)
    ↓
Usuario selecciona fase → renderDashboardCards (NPS bar + KPIs por periodo)
    ↓
Usuario selecciona periodo → informe.js renderiza vista completa (sin iframe)
    ↓
Consume JSONs del periodo directamente (dashboard_data, dimensiones, nps_ciclo_carrera, csat_ciclo_carrera, filtros, sentimiento, ids)
```

### Ficha por periodo (template, variante `informe`)

```
template/index.html → bootstrap inline (nivel+periodo desde la URL) → informe.js render()
    ↓
fetch ./json/: dashboard_data + filtros + dimensiones (críticos), sentimiento + resumenes (opcionales)
    ↓
normaliza con SurveyPortalData.normalizeData (el mismo código del portal)
    ↓
dibuja la vista portal (KPI, distribuciones, hallazgos, operativo+radar, detallado,
visibilidad, cualitativo) + globo de ciclo en el operativo; sin metaCard
    ↓
filtros portales (srv-*) via SurveyPortalFilters; progreso via SurveyProgressBar
```

## Design Tokens (CSS)

Variables CSS en `tokens.css` (`:root`):

- Colores institucionales: `--ulima-orange: #FF5117`, `--ulima-red: #FF0000`, escala de grises `--gray-50` a `--gray-900`.
- Estados semánticos: `--success-pastel/text`, `--warning-pastel/text`, `--danger-pastel/text`.
- Tipografía: `--font-family-primary: 'Roboto'`, pesos 400/500/600/700/900.
- Accesibilidad: `--focus-outline`, `--focus-outline-offset`.
- Z-index: 5 niveles (`--z-base: 1`, `--z-filter-open`, `--z-filter-panel`, `--z-tooltip: 1100`, `--z-skip-link: 9999`).
- Espaciados: 8 escalas (`--space-xs: 4px` a `--space-4xl: 48px`).
- Radios: 8 niveles (`--radius-xs: 2px` a `--radius-full: 9999px`).
- Splash bg: `--splash-bg: #F37021`.

## APIs globales (`window.Survey*`)

| Módulo | API pública | Dependencias internas |
| --- | --- | --- |
| `constants.js` | `window.SURVEY_CONFIG` (objeto plano) | Ninguna. |
| `formatters.js` | `window.SurveyFormatters.{formatInteger, formatDecimal, formatPercent, formatPctSimple, formatPctDecimal, formatDate, formatCicloText, cortarTexto, formatDimensionName, formatDimensionNameSVG, formatDimensionNameForAttr}` | Ninguna. Funciones puras. |
| `sanitizer.js` | `window.SurveySanitizer.{escapeHTML, sanitizeHTML}` | Ninguna. |
| `dom-helpers.js` | `window.SurveyDOMHelpers.{$, esEstudiosGen, sumKeys, getSelectedValues, setSelectedValues, getPlaceholderText, formatCustomLabel, formatMultiselectLabel}` | Ninguna. Helpers de negocio acceden a `SURVEY_CONFIG` internamente. |
| `tooltip.js` | `window.SurveyTooltip.{show, hide, bindToSegments}` | `SurveySanitizer` (opcional, fallback a escape manual). `move` NO existe. |
| `progress-bar.js` | `window.SurveyProgressBar.init(options)` | Ninguna. |
| `custom-select.js` | `window.SurveyCustomSelect.create(sel, onChange)` → `{update, close, button, wrapper}` | `SurveyDOMHelpers` (requerida). |
| `multiselect.js` | `window.SurveyMultiselect.create(selCic, onChange, defaultLabel, itemName)` → wrapper HTMLElement con `.update()` | `SurveyDOMHelpers` (requerida). |
| `components/radar.js` | `window.SurveyPortalRadar.{renderRadarIndependiente, radarRender, updateInsightFortaleza, formatDimensionNameSVG}` | `SurveyFormatters`, `SurveyPortalFilters`, `SurveyPortalData`. |
| `components/icons.js` | `window.SurveyIcons`, `window.ICONS`, `window.svg(name, size)` | Ninguna. |
| `sentiment-view.js` | `window.SurveySentimentView.{init, updateMacro, updateAspectos, updateNpsCarrera, updateDetalle, applyExploradorFilters}` | `SurveyFormatters`, `SurveyDOMHelpers`, `SurveySanitizer`, `SurveyTooltip`, `SurveyCustomSelect`, `SURVEY_CONFIG`. |
| `informe.js` | `window.Informe.{render, renderSurveyView, variante}` + `window.SurveyPortalSurvey` (compat: mismas funciones que antes) | `SurveyPortalCore/Data/Filters/Dashboard/Radar`, `SurveyDOMHelpers`, `SurveyFormatters`, `SurveyTooltip`, `SurveySentimentView`. En ficha además `SurveyProgressBar`. |
| `portal.js` | `window.openPhase`, `window.switchFile`, `window.state`, `window.$`, `window.el`, `window.escapeHtml`, `window.renderMarkdown` | `SurveyPortalCore`, `SurveyPortalData`, `SurveyPortalDashboard`, `SurveyPortalFilters`, `SurveyPortalRadar`, `SurveyPortalSurvey`, `window.svg`, `window.ICONS` (de `components/icons.js`). |

## Order of Script Loading (Critical)

El orden de carga es crítico y verificado por `zoho-survey/scripts/tests/test_html_contract.py`.

### Template (`template/index.html` y fichas `*/<periodo>/index.html`) — 14 scripts

```html
<!-- 1. Config primero -->
<script src=".../config/constants.js"></script>
<!-- 2. Utils (sin dependencias internas) -->
<script src=".../utils/sanitizer.js"></script>
<script src=".../components/tooltip.js"></script>
<script src=".../utils/dom-helpers.js"></script>
<script src=".../utils/formatters.js"></script>
<script src=".../components/sentiment-view.js"></script>
<!-- 3. Components con dependencias -->
<script src=".../components/custom-select.js"></script>
<script src=".../components/multiselect.js"></script>
<script src=".../components/icons.js"></script>
<script src=".../components/progress-bar.js"></script>
<!-- 4. Datos + vista -->
<script src=".../portal/portal-data.js"></script>
<script src=".../components/radar.js"></script>
<script src=".../portal/portal-filters.js"></script>
<!-- 5. Módulo único + arranque inline (nivel+periodo desde la URL) -->
<script src=".../informe.js"></script>
```

> **Advertencia crítica:** `dom-helpers.js` debe cargarse **siempre antes** que `custom-select.js` y `multiselect.js`. Sin esto, `window.SurveyDOMHelpers` es undefined al evaluar el IIFE de custom-select y cualquier interacción falla con `TypeError`.

### Portal (`sitio/index.html`, `sitio/directores.html`) — 16 scripts

```html
<script src=".../config/constants.js"></script>
<script src=".../utils/sanitizer.js"></script>
<script src=".../components/tooltip.js"></script>
<script src=".../utils/dom-helpers.js"></script>
<script src=".../utils/formatters.js"></script>
<script src=".../components/sentiment-view.js"></script>
<script src=".../components/custom-select.js"></script>
<script src=".../components/multiselect.js"></script>
<script src=".../components/icons.js"></script>
<script src=".../portal/portal-data.js"></script>
<script src=".../portal/portal-dashboard.js"></script>
<script src=".../components/radar.js"></script>
<script src=".../portal/portal-filters.js"></script>
<script src=".../informe.js"></script>
<script src=".../portal/portal-preguntas.js"></script>
<script src=".../portal.js"></script>
```
(más `portal/portal-subir.js` al inicio del `<body>` para el botón de subida).

## Configuration

Constantes en `config/constants.js` (`window.SURVEY_CONFIG`):

- `META_NPS = 50` — umbral target NPS.
- `META_CSAT = 93` — umbral target CSAT.
- `META_EMPLEABILIDAD = 85` — umbral target empleabilidad.
- `CARRERAS_12_CICLOS = ['Derecho', 'Psicología']` — carreras con 12 ciclos.
- `FACULTADES_12_CICLOS` — facultades con 12 ciclos.
- `CICLOS_ESTUDIOS_GENERALES = ['1° Ciclo', '2° Ciclo']` — ciclos limitados para Estudios Generales.
- `SAT_KEYS` — 5 niveles Zoho Survey (`Totalmente satisfecho`, `Muy satisfecho`, `Satisfecho`, `Insatisfecho`, `Totalmente insatisfecho`).
- Umbrales visuales: `>= META_CSAT (93) → high`, `>= 80 → medium`, `< 80 → low`.
- Visibilidad: `>= 50% → critico`, `25-50% → moderado`.

`informe.js` se construye desde la copia intacta de `portal-survey.js` (respaldo `backup/migracion-20261102/`) + bloque ficha; ver `docs/MIGRACION-20261102-DISENO.md`. No editar a mano: regenerar con `tools/construir-informe.py` (+ `tools/bloque-ficha.js`).

## Technical Debt

- **Módulos JS sin tests unitarios directos**: la cobertura JS es vía navegador sin ventana (consola + DOM + computed style) con `tools/verificar-ui.mjs`; la suite Python (465 pruebas) cubre datos, contratos HTML y guardianes CSS.
- **No hay sistema de módulos ES**: usa IIFE + closures. El orden de carga es crítico.
- **Custom select dropdowns**: implementación manual (~200 líneas entre `custom-select.js` y `multiselect.js`). Posible fuente de bugs cross-browser.
- **`tooltip.move(e)`**: implementado en `tooltip.js` (boundary detection); usado en `sentiment-view.js` para listeners `mousemove`.

## Improvement Opportunities

- Migrar a ES modules (`<script type="module">`) para eliminar dependencia de orden de carga.
- (Hecho) boundary detection y `move()` en `tooltip.js`.
- (Hecho, plan v3.1/v3.2) La cobertura de la web es el verificador `tools/verificar-ui.mjs` (consola, números, ids, barra, pie, clases y selectores) más la suite Python.
- Implementar carga lazy de JSON por sección.
- (Hecho, plan v3.1, 2026-11-02) Unificar en `informe.js` + capa CSS única: ver `docs/MIGRACION-20261102-DISENO.md`.

## AI Agent Notes

- Los **IDs HTML son contratos públicos** con `informe.js` y los módulos portal. No renombrar sin actualizar simultáneamente el JS.
- IDs críticos: `informeBody` (contenedor de la vista), `artifactBody` (portal), `error-banner`, `progress-fill`, `informe-periodo`, `tbody-preguntas`, `tbody-detalle`, `tbody-visibilidad`, `radar-chart`, `top3-cards`, `csat-bar`/`nps-bar` + `csat-legend`/`nps-legend`, filtros `srv-{fac,car,ciclo}-{top3,radar,preguntas,detalle,visibilidad}`, explorador (`explorador-search/categoria/sentimiento`, `tbody-explorador-comentarios`), `insight-{hallazgos,fortaleza,atencion,cualitativo,cualitativo-categorias}`, `sentiment-kpis`, `cualitativo-section`.
- Las funciones globales son `window.SurveyTooltip.show` / `window.SurveyTooltip.hide` (NO `window.showTooltip` / `window.hideTooltip`).
- `data-portal-variant` vale `publica` | `directores` | `informe` y decide el cualitativo (en
  `publica` no se dibuja), la cabecera y si se ofrecen el ZIP y su peso (solo `directores`).
- `#progress-fill` es requerido para la barra de progreso de scroll.
- **`SurveyTooltip.move(e)`** implementado; usado en `sentiment-view.js` para listeners `mousemove`.