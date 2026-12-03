# Encuestas de Satisfacción — Universidad de Lima

Portal estático de resultados de las encuestas de satisfacción de la Universidad de Lima.

- **Web publicada:** https://universidad-de-lima.github.io/survey-storytelling/
- **Publicación:** GitHub Pages sirve la raíz de la rama `main`. El sitio es HTML/CSS/JS sin paso de compilación: se publica tal cual.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `index.html` | Portal público (variante `publica`). |
| `directores.html` | Variante interna; incluye el botón «Subir datos». |
| `<nivel>/<periodo>/json/` | Datos que consumen los dashboards (`dashboard_data`, `dimensiones`, `filtros`, `respuestas`, `resumenes`, `sentimiento`, `alertas`, `resumen_cualitativo`). |
| `<nivel>/periodos.json` | Períodos publicados de cada encuesta. |
| `<nivel>/<periodo>/exports/` | Paquete ZIP descargable desde el dashboard. |
| `shared/` | CSS, JS, imágenes y documentación del sistema de diseño. |

Niveles: `students/undergraduate`, `students/postgraduate`, `students/graduate`, `facultystaff/undergraduate`, `facultystaff/postgraduate`, `nonfacultystaff`, `alumni/undergraduate`, `employers`.

## Qué necesita servidor

Dos funciones dependen de un backend que GitHub Pages no provee, así que aquí no responden (muestran un aviso, no rompen la página):

- Asistente de preguntas: `POST /api/interpretar`.
- Subir datos, solo en `directores.html`: `POST /api/subir-csv` y `GET /api/estado`.

El resto —dashboards, filtros, análisis de sentimiento y descargas— funciona solo con los JSON del repositorio.

## Actualizar un período

1. Copiar los JSON generados a `<nivel>/<periodo>/json/`.
2. Copiar el ZIP a `<nivel>/<periodo>/exports/`.
3. Declarar el período en `<nivel>/periodos.json` (`[{"id": "2026-2", "isNew": true}]`).
