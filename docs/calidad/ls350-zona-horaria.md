# LS350 · Fechas y zonas horarias

Vercel corre en UTC; la gente que usa la app está en Argentina (UTC-3). Entre las 21:00 y las 24:00 de Argentina, un servidor en UTC ya está en el día siguiente. Un componente `'use client'` también se dibuja en el servidor la primera vez: si formatea con la zona del proceso, el HTML del servidor (UTC) y el del navegador (Argentina) difieren y React avisa al hidratar.

Se buscó en `lib/`, `app/`, `components/` y `hooks/`: (a) `toLocale*String` / `Intl.DateTimeFormat` sin `timeZone`, (b) `getDate/getDay/getHours/getMonth/getFullYear/setHours` sobre fechas reales, (c) `new Date('AAAA-MM-DD')` y `toISOString().slice(0, 10)`. También se miró el SQL (`CURRENT_DATE`, `::date`, `date_trunc`).

Helpers nuevos en `lib/fecha-ar.ts` (con test): `fechaCompletaAR` («10/12/2026»), `anioEnAR`, `diaDeLaSemanaEnAR`. Ya existían `fechaCortaAR`, `diaEnAR`, `fechaHoraCortaAR`, `hoyArgentino`.

## Corregido

| Dónde | Qué pasaba | ¿Otro día en servidor UTC 21-24 AR? | ¿Hidratación? |
|---|---|---|---|
| `lib/compartir-tarea.ts` `fechaParaMensaje` | Día de la semana y fecha con `getDay/getDate` locales. Lo usa `lib/mails-bienvenida-server.ts` (servidor) para «Tenés tiempo hasta…». Un plazo de las 23:59 AR salía como el día siguiente (y con otro día de la semana). | Sí, real | no |
| `lib/esta-semana.ts` `textoParaCopiar` («del 20/11 al 27/11») | `getDate/getMonth` locales; lo usa el aviso semanal (cron en servidor) y el botón «Copiar resumen» (navegador). | Sí | no |
| `lib/fichas.ts` `diasHastaExamen` («Rinde en 12 días», Mis alumnos) | `ahora.getDate()` local: un docente en otra zona, o un servidor, contaba otro «hoy». | Sí | no |
| `app/admin/planes/page.tsx` (servidor) | `toLocaleDateString('es-AR')` sin zona: el vencimiento de un plan que vence a las 22:00 AR se veía un día después. | Sí, real | no |
| `components/admin/buzon-de-reportes.tsx`, `components/classroom-report-parts.tsx`, `components/alumno/tarjeta-de-tarea.tsx` (fechas y «otro año») | `toLocaleString`/`toLocaleDateString` sin zona en componentes de cliente. | Sí al dibujar en servidor | Sí (HTML distinto al hidratar) |
| `components/docente/revision-en-vivo.tsx` (`useState(() => new Date()…)`), `components/docente/grupo/informe-para-imprimir.tsx` («hoy») | La fecha de hoy sin zona, calculada al dibujar. | Sí | Sí |
| `components/docente/mis-tareas.tsx`, `quitar-alumnos.tsx`, `grupo/diagnosticos-del-grupo.tsx`, `grupo/tareas-del-grupo.tsx` (`diaYMes`), `institucion/invitar-docente.tsx`, `admin/acreditar-plan.tsx` | Fechas de intentos, quitados, vencimientos sin zona o con `getDate/getMonth` locales. | Sí | Sí si llegan en el primer dibujo |

Tests (TZ=UTC, hora fijada en 22:30-23:59 de Argentina): `lib/fecha-ar.test.ts` (31/12 23:30 AR sigue siendo 31/12/2026, jueves), `lib/compartir-tarea.test.ts` (plazo 23:59 AR del viernes 11/12 dice «el viernes 11/12»), `lib/fichas.test.ts` (22:30 AR, examen mañana = 1 día), `lib/esta-semana.test.ts` (rango termina el 27/11 a las 22:30 AR). Los tests existentes que armaban fechas locales (`new Date(2026, 10, 15)`) pasaron a fechas con `-03:00` explícito. Guardia nueva `tests/zona-horaria.test.ts`: ninguna fecha de la app se formatea sin zona (con autotest y dos excepciones revisadas).

## Revisado y correcto (no se tocó)

- `app/(app)/autodidacta/page.tsx`, `autodidacta/[id]/page.tsx`, `components/alumno/cambiar-fecha-del-examen.tsx`, `lib/autodidacta.ts` `fechaDeFilaDelPlan`: fechas de solo día armadas con `T12:00:00` local; dan el mismo día en cualquier zona.
- `lib/avisos-de-reporte.ts`, `lib/avisos/armar.ts` (`diasDeCalendario`), `lib/mail-practico.ts`, `lib/avisos-guardados-server.ts`, `lib/topes-por-plan.ts` (`diaDeHace`, `lunesDe`), `lib/aviso-semanal.ts` (`lunesDe`), `lib/gasto-ia*.ts`, `lib/mails-seguimiento*.ts`, `lib/preparacion.ts` (`hoyArgentino`, `diasHasta`): ya restan 3 horas o usan `timeZone` explícito.
- SQL con `AT TIME ZONE 'America/Argentina/Buenos_Aires'`: portada y salud de admin, avisos del docente, progreso, evidencia del muro, gasto de IA, tope diario de práctica extra.
- Los `new Date(x).toISOString()` de `due_at`, `vence_el`, etc. son instantes (se compara con `ahora`), no días.

## Dudosos (no se tocaron; decide el lead o Mauro)

| Dónde | Duda |
|---|---|
| `lib/ai-usage.ts:211` (`CURRENT_DATE - DATE_TRUNC('day', created_at)::date`) | Días «atrás» en UTC, no AR; es de admin (gráfico de uso). Entre las 21 y las 24 AR cuenta un día de más. |
| `lib/diagnostic-report-server.ts` (`completed_at::date = $1::date`, 5 veces) | Compara por día UTC. Un diagnóstico terminado a las 22:00 AR cae en el día siguiente. Hay que ver si la fecha `$1` la elige el admin (en tal caso, pasar a `AT TIME ZONE`). |
| `lib/referidos-server.ts:114` (`ahora.toISOString().slice(0, 10)` en una nota) y `lib/origen.ts:119` | Solo texto de registro / clave de deduplicación: no muestra fechas a la gente. |
| `new Date(String(f.fecha_examen)).toISOString().slice(0, 10)` (`autodidacta-server`, `repaso-server`, `opiniones-server`, `progreso-compartido-server`, `informe-examenes-server`) | Columna `DATE`. Anda mientras el servidor esté en UTC y el driver devuelva medianoche UTC o el texto `AAAA-MM-DD`; en una máquina con zona negativa (la de desarrollo en Argentina) correría el día. No hay caso real hoy; un helper que lea `AAAA-MM-DD` evitaría la fragilidad. |
| `components/docente/calendario-de-examenes.tsx:97` | `Date.UTC(...)` sobre números de un día ya dado: correcto. |
| Tests que arman fechas locales (`new Date(2026, …)`) en otros archivos | No se revisaron los que no tocan estas funciones; con `TZ=UTC` los de los archivos tocados pasan, y también en `America/Argentina/Buenos_Aires`. |
