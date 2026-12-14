# Encuestas de Satisfacción — Universidad de Lima

Portal estático de resultados de las encuestas de satisfacción de la Universidad de Lima.

- **Web publicada:** https://universidad-de-lima.github.io/survey-storytelling/
- **Publicación:** GitHub Pages sirve lo que despliega `.github/workflows/pages.yml` (empaqueta `main` en `_site` y lo publica). El sitio es HTML/CSS/JS sin paso de compilación.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `index.html` | Portal público (variante `publica`). |
| `directores.html`, `dpa.html`, `dup.html` | Variantes internas; `dpa.html` incluye «Subir datos». |
| `<nivel>/<periodo>/json/` | Datos que consumen los dashboards (`dashboard_data`, `dimensiones`, `filtros`, `respuestas`, `resumenes`, `sentimiento`, `alertas`, `resumen_cualitativo`). |
| `<nivel>/periodos.json` | Períodos publicados de cada encuesta. |
| `shared/` | CSS, JS, imágenes y documentación del sistema de diseño. |
| `api/interpretar.js` | Intérprete del asistente (función Node para Vercel). |
| `package.json`, `vercel.json` | Configuración del despliegue en Vercel (módulo ESM y 300 s de máximo). |

Niveles: `students/undergraduate`, `students/postgraduate`, `students/graduate`, `facultystaff/undergraduate`, `facultystaff/postgraduate`, `nonfacultystaff`, `alumni/undergraduate`, `employers`.

## Asistente de IA

El asistente (`POST /api/interpretar`) no puede correr en GitHub Pages. El handler `api/interpretar.js` se despliega como función Node en Vercel y el portal lo llama por su URL absoluta cuando se sirve desde `*.github.io` (`shared/js/portal/portal-preguntas.js`, `endpointDeIA`); en local sigue usando `/api/interpretar` del servidor del proyecto.

- **URL:** https://survey-storytelling.vercel.app/api/interpretar
- **Proyecto Vercel:** `universidad-de-limas-projects/survey-storytelling`
- **Secreto:** `IA_PORTAL_OPENCODE_KEY` en las variables de entorno de *Production* (no está en el repo).
- Solo acepta `Origin: https://universidad-de-lima.github.io`; responde 403 al resto.

Para redeplegar el intérprete si cambia `api/interpretar.js`:

```bash
npx vercel --prod --scope universidad-de-limas-projects
```

## Qué necesita servidor local

- «Subir datos» (`dpa.html`): `POST /api/subir-csv` y `GET /api/estado`; solo funciona contra el servidor del proyecto (`servidor/servidor-local.js`).
- El resto —dashboards, filtros, análisis de sentimiento y descargas— funciona solo con los JSON del repositorio.

## Actualizar un período

1. Copiar los JSON generados a `<nivel>/<periodo>/json/`.
2. Declarar el período en `<nivel>/periodos.json`.
3. Los paquetes `exports/*.zip` no se commitean ni se publican (contienen comentarios crudos de estudiantes; ver `.gitignore`).
