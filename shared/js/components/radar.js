/* ============================================================
   RADAR CANÓNICO (plan v3.1) — antes portal/portal-radar.js.
   Sin dependencias de portal-survey: el formateador sale de
   window.SurveyFormatters. Expone window.SurveyPortalRadar.
   ============================================================ */
/* ============================================================
   SURVEY PORTAL RADAR — Gráfico radar SVG de la vista 1.0.
   Expone window.SurveyPortalRadar.
   NOTA: se mantiene el renderizado interno (radarRender) en lugar
   de SurveyRadarChart externo porque NO es compatible con la vista
   del portal: (1) el select de categorías del portal es
   #srv-cat-radar (ya poblado y enlazado por portal-filters) y el
   externo busca #filter-categoria-radar; (2) el tooltip del portal
   usa #radarTooltip.bar-tooltip (estilos propios) mientras el
   externo usa SurveyTooltip (#tooltip.tooltip, sin estilos en el
   portal); (3) el insight del portal renderiza formatDimensionName
   con <span><i>Software</i></span> sin escapar, el externo lo
   escapa. Mismas funciones internas adaptadas (sin copias _new).
   ============================================================ */
(function () {
  'use strict';

  var _core = window.SurveyPortalCore;
  var _data = window.SurveyPortalData;
  var _dh = window.SurveyDOMHelpers;
  var esc = _core.esc;
  var fmtNum = _core.fmtNum;
  var $ = _dh.$;

  // ── Constantes del radar (desde constants.js, fuente canónica) ──
  const RADAR_META_CSAT = window.SURVEY_META?.('CSAT');
  const RADAR_META_CSAT_MEDIO = window.SURVEY_META?.('CSAT_MEDIO');
  const RADAR_LABEL_MAXLEN = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.RADAR_LABEL_MAXLEN) || 26;
  // Los niveles de la escala viven en config/constants.js (SAT_KEYS).
  const RADAR_SAT_KEYS = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.SAT_KEYS) || [];
  const RADAR_SAT_TOP3_KEYS = RADAR_SAT_KEYS.slice(0, 3);
  // Positivos según la escala del periodo (en posgrado cuentan solo 4 y 5).
  const radarPositivas = () => (window.SURVEY_POSITIVAS ? window.SURVEY_POSITIVAS() : RADAR_SAT_TOP3_KEYS);

  function fmtDecimal(n, digits) {
    return Number(n).toFixed(digits).replace('.', ',');
  }
  function sumKeys(row, keys) {
    return keys.reduce((acc, key) => acc + (row[key] || 0), 0);
  }
  function getSelectedValues(sel) {
    if (!sel) return '';
    if (sel.multiple) {
      const vals = Array.from(sel.selectedOptions).map((opt) => opt.value).filter(Boolean);
      return vals.length ? vals : '';
    }
    const opt = sel.options[sel.selectedIndex];
    return opt ? opt.value : '';
  }
  function formatDimensionNameForAttr(d) {
    return d.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }
  function formatDimensionNameSVG(dim, maxlen) {
    // Una sola regla para las dos vistas: el formateador compartido ya pone «software»
    // en cursiva (tspan) y escapa el texto. Solo se usa el local si faltara.
    const compartido = window.SurveyFormatters;
    if (compartido && compartido.formatDimensionNameSVG) {
      return compartido.formatDimensionNameSVG(dim, maxlen);
    }
    const formatDimensionName = window.SurveyFormatters.formatDimensionName;
    const plain = formatDimensionName(dim).replace(/<[^>]*>/g, '');
    const truncated = plain.length > maxlen ? plain.slice(0, maxlen - 1) + '…' : plain;
    return truncated;
  }
  function dimensionAplica(rows, dim) {
    return rows.some((r) => r.dimension === dim && sumKeys(r, RADAR_SAT_KEYS) > 0);
  }

  // Tooltip local del radar (div flotante; HTML rico: pie + barras)
  function showRadarTooltip(e, html) {
    let tip = document.getElementById('radarTooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'radarTooltip';
      tip.className = 'bar-tooltip radar-tooltip';
      document.body.appendChild(tip);
    }
    tip.innerHTML = html;
    tip.style.display = 'block';
    const x = e.clientX + 12;
    const y = e.clientY + 12;
    tip.style.left = (x + tip.offsetWidth > window.innerWidth ? e.clientX - tip.offsetWidth - 12 : x) + 'px';
    tip.style.top = (y + tip.offsetHeight > window.innerHeight ? e.clientY - tip.offsetHeight - 12 : y) + 'px';
  }
  function hideRadarTooltip() {
    const tip = document.getElementById('radarTooltip');
    if (tip) tip.style.display = 'none';
  }

  // Actualiza el cuadro de texto de insights del gráfico radar.
  function updateInsightFortaleza(allDims, fac, car, cic) {
    const insightEl = $('insight-fortaleza');
    if (!insightEl) return;

    const formatDimensionName = window.SurveyFormatters.formatDimensionName;

    if (!allDims.length) {
      insightEl.innerHTML = 'Sin datos suficientes para el análisis.';
      return;
    }

    const fortalezas = allDims.filter((d) => d.pct >= RADAR_META_CSAT).sort((a, b) => b.pct - a.pct);
    const adecuados = allDims.filter((d) => d.pct >= RADAR_META_CSAT_MEDIO && d.pct < RADAR_META_CSAT).sort((a, b) => b.pct - a.pct);
    const atencion = allDims.filter((d) => d.pct < RADAR_META_CSAT_MEDIO).sort((a, b) => a.pct - b.pct);

    const hayFiltro = fac || car || (Array.isArray(cic) ? cic.length > 0 : cic);
    const contexto = hayFiltro ? [fac, car, Array.isArray(cic) ? cic.join(', ') : cic].filter(Boolean).join(' · ') : '';
    const cleanContexto = esc(contexto);
    const fmtP = (v) => fmtNum(v, 2) + ' %';
    const fmtD = (d) => formatDimensionName(d);
    let txt = '';

    if (hayFiltro) {
      txt += `<strong class="resumen-contexto">${cleanContexto}</strong><br>`;
      if (fortalezas.length) {
        txt += `${fortalezas.length === 1 ? 'La dimensión mejor evaluada es' : 'Las dimensiones mejor evaluadas son'} `;
        txt += fortalezas
          .slice(0, 3)
          .map((d) => `<strong>${fmtD(d.dim)}</strong> (${fmtP(d.pct)})`)
          .join(', ');
        txt += `. En total, <strong>${fortalezas.length}</strong> de ${allDims.length} dimensiones superan el ${RADAR_META_CSAT} %.`;
      } else {
        txt += `Ninguna dimensión alcanza el umbral de <strong>${RADAR_META_CSAT} %</strong> (Fortaleza). `;
        if (adecuados.length) {
          txt += `Las más cercanas son ${adecuados
            .slice(0, 2)
            .map((d) => `<strong>${fmtD(d.dim)}</strong> (${fmtP(d.pct)})`)
            .join(' y ')}.`;
        }
      }
      if (atencion.length) {
        txt += ` ${atencion.length === 1 ? 'Requiere' : 'Requieren'} atención: `;
        txt += atencion
          .slice(0, 2)
          .map((d) => `<strong>${fmtD(d.dim)}</strong> (${fmtP(d.pct)})`)
          .join(' y ');
        txt += ` por estar debajo del ${RADAR_META_CSAT_MEDIO} %.`;
      }
    } else {
      if (fortalezas.length) {
        txt += `La satisfacción en ${fortalezas
          .slice(0, 2)
          .map((d) => `<strong>${fmtD(d.dim)}</strong> (${fmtP(d.pct)})`)
          .join(' y ')} son las mejor evaluadas. `;
        txt += `En total, <strong>${fortalezas.length}</strong> de ${allDims.length} dimensiones se encuentran en rango de Fortaleza (≥${RADAR_META_CSAT} %).`;
      } else {
        txt += `Actualmente ninguna dimensión alcanza el umbral de <strong>${RADAR_META_CSAT} %</strong> (Fortaleza).`;
      }
      if (atencion.length) {
        txt += ` ${atencion.length === 1 ? 'La dimensión' : 'Las dimensiones'} `;
        txt += atencion
          .slice(0, 2)
          .map((d) => `<strong>${fmtD(d.dim)}</strong> (${fmtP(d.pct)})`)
          .join(' y ');
        txt += ` ${atencion.length === 1 ? 'requiere' : 'requieren'} atención prioritaria.`;
      }
    }
    insightEl.innerHTML = txt;
  }

  // Renderiza el Radar Chart en el SVG (adaptación autocontenida).
  function radarRender(options) {
    const o = options || {};
    const svgId = o.svgId || 'radar-chart';
    const filteredDimensions = o.filteredDimensions || [];
    const rawDimensions = o.rawDimensions || [];
    const fac = o.fac || '';
    const car = o.car || '';
    const cic = o.cic || '';
    const svg = $(svgId);
    if (!svg) return;

    // Texto de la pregunta de cada dimensión: viene del CSV y el ETL lo publica en
    // dimensiones.json (campo `preguntas`). Una dimensión puede agrupar varias
    // (posgrado), así que se muestran juntas en el tooltip.
    const preguntasPorDimension = new Map();
    rawDimensions.forEach(function (r) {
      if (!r || !r.dimension) return;
      const lista = Array.isArray(r.preguntas) ? r.preguntas : [];
      if (!lista.length) return;
      const previas = preguntasPorDimension.get(r.dimension) || [];
      lista.forEach(function (p) { if (p && previas.indexOf(p) === -1) previas.push(p); });
      preguntasPorDimension.set(r.dimension, previas);
    });
    const textoPregunta = function (dim) {
      const lista = preguntasPorDimension.get(dim);
      return lista && lista.length ? lista.join(' · ') : dim;
    };
    // Valor seguro para un atributo HTML (comillas, <, > y &).
    const atributo = function (t) {
      return String(t == null ? '' : t)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    };

    svg.setAttribute('viewBox', '-80 0 760 500');

    // Filtro de categorías: leer del select srv-cat-radar (inicializado con SurveyMultiselect)
    const selCat = $('srv-cat-radar');
    const selectedCats = selCat ? getSelectedValues(selCat) : null;

    // Agrupar satisfacción por dimensión
    const dims = {};
    filteredDimensions.forEach((r) => {
      if (!dimensionAplica(filteredDimensions, r.dimension)) return;
      if (!dims[r.dimension]) dims[r.dimension] = { total: 0, top3: 0, categoria: r.categoria, totSat: 0, muySat: 0, sat: 0, insat: 0, totInsat: 0 };
      const d = dims[r.dimension];
      d.total += sumKeys(r, RADAR_SAT_KEYS);
      d.top3 += sumKeys(r, radarPositivas());
      d.totSat += (r['Totalmente satisfecho'] || 0);
      d.muySat += (r['Muy satisfecho'] || 0);
      d.sat += (r['Satisfecho'] || 0);
      d.insat += (r['Insatisfecho'] || 0);
      d.totInsat += (r['Totalmente insatisfecho'] || 0);
    });

    const allDims = Object.entries(dims)
      .filter(([, v]) => v.total > 0)
      .map(([dim, v]) => {
        const top2box = ((v.totSat + v.muySat) / v.total) * 100;
        const ponderado = ((5 * v.totSat + 4 * v.muySat + 3 * v.sat + 2 * v.insat + 1 * v.totInsat) / v.total) / 5 * 100;
        return { dim, pct: (v.top3 / v.total) * 100, categoria: v.categoria, top2box, ponderado, counts: { 'Totalmente satisfecho': v.totSat, 'Muy satisfecho': v.muySat, 'Satisfecho': v.sat, 'Insatisfecho': v.insat, 'Totalmente insatisfecho': v.totInsat }, total: v.total };
      })
      .filter((d) => !selectedCats || selectedCats.length === 0 || selectedCats.includes(d.categoria));

    if (!allDims.length) {
      svg.innerHTML = '<text class="radar-sin-datos" x="300" y="250" text-anchor="middle">Sin datos</text>';
      updateInsightFortaleza([], fac, car, cic);
      return;
    }
    allDims.sort((a, b) => b.pct - a.pct);

    const cx = 300;
    const cy = 250;
    const maxR = 200;
    const R_label = maxR + 26;
    const n = allDims.length;
    const parts = [];

    [0.25, 0.5, 0.75, 1].forEach((f) =>
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${maxR * f}" class="radar-anillo"/>`),
    );

    const labels = allDims.map((d, i) => {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const x2 = cx + maxR * Math.cos(angle);
      const y2 = cy + maxR * Math.sin(angle);
      parts.push(`<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" class="radar-eje"/>`);

      const lx = cx + R_label * Math.cos(angle);
      const ly = cy + R_label * Math.sin(angle);

      const cosA = Math.cos(angle);
      let anchor = 'middle';
      if (cosA > 0.0001) {
        anchor = 'start';
      } else if (cosA < -0.0001) {
        anchor = 'end';
      }

      return {
        dim: d.dim,
        pregunta: textoPregunta(d.dim),
        pct: d.pct,
        top2box: d.top2box,
        ponderado: d.ponderado,
        angle: angle,
        x: lx,
        y: ly,
        rawY: ly,
        anchor: anchor,
        cosA: cosA
      };
    });

    // Separar por lados (derecho e izquierdo) para resolver colisiones verticales
    const rightLabels = labels.filter(l => l.cosA >= -0.001);
    const leftLabels = labels.filter(l => l.cosA <= 0.001);

    const minY = 20;
    const maxY = 480;
    const gap = 15;

    const adjustSpacing = (list) => {
      const len = list.length;
      if (len <= 1) return;

      list.sort((a, b) => a.rawY - b.rawY);

      list[0].y = Math.max(list[0].y, minY);
      for (let i = 1; i < len; i++) {
        if (list[i].y < list[i - 1].y + gap) {
          list[i].y = list[i - 1].y + gap;
        }
      }

      if (list[len - 1].y > maxY) {
        list[len - 1].y = maxY;
        for (let i = len - 2; i >= 0; i--) {
          if (list[i].y > list[i + 1].y - gap) {
            list[i].y = list[i + 1].y - gap;
          }
        }
      }
    };

    adjustSpacing(rightLabels);
    adjustSpacing(leftLabels);

    labels.forEach((l) => {
      if (l.anchor !== 'middle') {
        const dy = Math.min(Math.abs(l.y - cy), R_label - 1);
        const signX = Math.cos(l.angle) >= 0 ? 1 : -1;
        l.x = cx + signX * Math.sqrt(R_label * R_label - dy * dy);
      }

      const rEnd = (l.pct / 100) * maxR;
      const pxEnd = cx + rEnd * Math.cos(l.angle);
      const pyEnd = cy + rEnd * Math.sin(l.angle);
      parts.push(`<line x1="${l.x}" y1="${l.y}" x2="${pxEnd}" y2="${pyEnd}" class="radar-linea-etiqueta radar-clicable"
                  data-dim="${formatDimensionNameForAttr(l.dim)}"
                  data-pregunta="${atributo(l.pregunta)}"
                  data-pct="${fmtDecimal(l.pct, 2)}"
                  data-t2b="${fmtDecimal(l.top2box, 2)}"
                  data-pond="${fmtDecimal(l.ponderado, 2)}"/>`);

      parts.push(`<text x="${l.x}" y="${l.y}" class="radar-rotulo radar-clicable"
                  text-anchor="${l.anchor}" dominant-baseline="middle"
                  data-dim="${formatDimensionNameForAttr(l.dim)}"
                  data-pregunta="${atributo(l.pregunta)}"
                  data-pct="${fmtDecimal(l.pct, 2)}"
                  data-t2b="${fmtDecimal(l.top2box, 2)}"
                  data-pond="${fmtDecimal(l.ponderado, 2)}">${formatDimensionNameSVG(l.dim, RADAR_LABEL_MAXLEN)}</text>`);
    });

    const outer = allDims
      .map((d, i) => {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2;
        return `${cx + maxR * Math.cos(a)},${cy + maxR * Math.sin(a)}`;
      })
      .join(' ');

    const data = allDims
      .map((d, i) => {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2;
        const r = (d.pct / 100) * maxR;
        return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
      })
      .join(' ');

    parts.push(`<polygon points="${outer}" class="radar-area">
      <animate attributeName="points" from="${outer}" to="${data}" dur="0.8s" fill="freeze" calcMode="spline" keySplines="0.25 0.1 0.25 1"/>
    </polygon>`);

    allDims.forEach((d, i) => {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      const rFinal = (d.pct / 100) * maxR;
      const ox = cx + maxR * Math.cos(a);
      const oy = cy + maxR * Math.sin(a);
      const px = cx + rFinal * Math.cos(a);
      const py = cy + rFinal * Math.sin(a);
      const color = d.pct >= RADAR_META_CSAT ? 'var(--gray-700)' : d.pct >= RADAR_META_CSAT_MEDIO ? 'var(--gray-400)' : 'var(--ulima-red)';

      parts.push(`<circle cx="${ox}" cy="${oy}" r="4" fill="${color}" class="radar-invisible"
                  data-dim="${formatDimensionNameForAttr(d.dim)}"
                  data-pregunta="${atributo(textoPregunta(d.dim))}"
                  data-pct="${fmtDecimal(d.pct, 2)}"
                  data-t2b="${fmtDecimal(d.top2box, 2)}"
                  data-pond="${fmtDecimal(d.ponderado, 2)}">
                  <animate attributeName="cx" from="${ox}" to="${px}" dur="0.8s" fill="freeze" calcMode="spline" keySplines="0.25 0.1 0.25 1"/>
                  <animate attributeName="cy" from="${oy}" to="${py}" dur="0.8s" fill="freeze" calcMode="spline" keySplines="0.25 0.1 0.25 1"/>
                  <animate attributeName="opacity" from="0" to="1" dur="0.3s" begin="0.5s" fill="freeze"/>
                </circle>`);
    });

    svg.innerHTML = parts.join('');

    // Bind tooltip events to radar labels via addEventListener (CSP-friendly)
    svg.querySelectorAll('text[data-dim], circle[data-dim], line[data-dim]').forEach((el) => {
      const dim = el.getAttribute('data-dim');
      const pct = el.getAttribute('data-pct');
      // Texto que se muestra: la pregunta tal como viene en el CSV; si esa dimensión
      // no trae preguntas publicadas, el nombre de la dimensión (como antes).
      const texto = el.getAttribute('data-pregunta') || dim;
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', texto + ' (satisfaccion: ' + pct + '%)');
      // Resumen al pasar el mouse: solo texto, junto a la etiqueta. El tooltip rico
      // (pastel de la escala + T3B/T2B/Ponderado) se retiró porque no aportaba.
      const mostrarResumen = () => {
        const caja = el.getBoundingClientRect();
        const punto = { clientX: caja.left + 20, clientY: caja.top };
        // El texto se arma como HTML escapado para poder poner «software» en cursiva.
        // Ojo: `fmt` no existe en este ámbito (es local de otra función), así que se
        // toma el formateador global y, si faltara, se usa el `esc` del módulo.
        const formateador = window.SurveyFormatters;
        const cuerpo = (formateador && formateador.cursivaSoftware)
          ? formateador.cursivaSoftware(texto)
          : esc(texto);
        showRadarTooltip(punto, cuerpo + ': ' + pct + ' % de satisfacción');
      };
      el.addEventListener('mousemove', mostrarResumen);
      el.addEventListener('mouseleave', () => hideRadarTooltip());
      // El mismo resumen con teclado (Tab) y con clic.
      el.addEventListener('focus', mostrarResumen);
      el.addEventListener('blur', () => hideRadarTooltip());
    });

    setTimeout(() => {
      svg.querySelectorAll('animate').forEach((anim) => {
        try {
          anim.beginElement();
        } catch (e) {}
      });
    }, 10);

    updateInsightFortaleza(allDims, fac, car, cic);
  }

  // Render del radar independiente del resto de la vista 1.0.
  function renderRadarIndependiente() {
    const g = window.__surveyFilter ? window.__surveyFilter.radar : null;
    const fac = g ? g.fac : '';
    const car = g ? g.car : '';
    const rawCic = g ? g.ciclos : '';
    const ciclos = (Array.isArray(rawCic) && rawCic.length) ? rawCic : '';
    const D = _data.getSurveyData();
    const grado = g ? g.grado : '';
    const programas = car || (_data.programasDelGrado ? _data.programasDelGrado(grado) : null);
    const filtered = _data.filtrarDatos(D.dimensiones_raw, fac, programas, ciclos);
    radarRender({
      svgId: 'radar-chart',
      filteredDimensions: filtered,
      rawDimensions: D.dimensiones_raw,
      fac: fac,
      car: car,
      cic: ciclos
    });
  }

  window.SurveyPortalRadar = {
    renderRadarIndependiente: renderRadarIndependiente,
    radarRender: radarRender,
    updateInsightFortaleza: updateInsightFortaleza,
    showRadarTooltip: showRadarTooltip,
    hideRadarTooltip: hideRadarTooltip,
    formatDimensionNameSVG: formatDimensionNameSVG
  };
})();
