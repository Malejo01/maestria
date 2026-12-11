# LS341 · El endpoint de Sentry es la ruta real

Formato en uso: la ruta con los segmentos dinámicos como `[id]` (`/api/autodidacta/[id]/compartir`), sin grupos `(...)`.

**Qué se encontró.** Revisadas todas las `app/**/route.ts`: solo dos no coincidían, copias de una ruta anterior sin el segmento dinámico.
- `app/api/teacher/correcciones/[answerId]/confirmar/route.ts`: decía `/api/teacher/correcciones/confirmar`.
- `app/api/teacher/correcciones/[answerId]/sugerir/route.ts`: decía `/api/teacher/correcciones/sugerir`.

Ya dicen la ruta real. Solo cambia el texto del tag.

**Helpers de lib/.** Los que escriben una ruta (`/api/pagos/mercadopago`, `/api/cron/respaldo`, `/api/cron/aviso-semanal`, `/api/generate-quiz`, `/api/teacher/plan`, `/api/classrooms/join`) apuntan a rutas que existen. Ningún helper recibe el endpoint por parámetro. Los demás usan un nombre de función (`lib/...`, `leerFichaAlumno`, `contexto-alumno`, `ficha-inicial`): no son rutas y se dejaron.

**Guardia.** `tests/endpoint-sentry-es-la-ruta.test.ts`: en cada `route.ts` el `endpoint` es la ruta del archivo, no se arma con una variable, y todo endpoint con forma de ruta escrito en `lib/` existe como ruta.
