# LS476 · Fechas y horas sin desfase entre el servidor y el navegador

## Barrido

Se revisaron en `app/`, `components/`, `lib/` y `hooks/`: `toLocale*`, `Intl.DateTimeFormat`, los métodos de fecha de zona local (`getDate`, `getHours`, `setHours`, `toDateString`…), `new Date(...)` con texto sin zona, `toISOString().slice(0, 10)`, `Date.now()` y el SQL (`CURRENT_DATE`, `::date`, `DATE_TRUNC`).

**Formateo visible: ya estaba resuelto** (LS350, LS441). Fuera de `lib/fecha-ar.ts` no hay `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat` ni `toLocaleString` con opciones de fecha (`tests/fechas-en-un-solo-lugar.test.ts`, `tests/zona-horaria.test.ts`). Las únicas excepciones de zona local son numéricas (`toLocaleString('es-AR')` de números y moneda). Los `useState(() => Date.now())` de las pantallas del docente solo alimentan cuentas (minutos desde…), no un texto con fecha, así que no hay desajuste de hidratación.

**La lógica de «hoy», «vencida» y «faltan N días»** usa el día de Argentina (`diaEnAR`, `diaIsoAR`, `hoyArgentino`, restas de días UTC sobre días calendario) en todos los casos revisados. `assignmentState` compara instantes, que no dependen de la zona.

## Lo que se encontró y se arregló

| Dónde | Problema | Arreglo |
|---|---|---|
| `lib/classrooms-server.ts` `parseOptionalDate` | un texto con hora y sin zona (`2026-12-15T23:30:00`) lo leía `new Date` en la zona del servidor: en Vercel (UTC) 23:30 quedaba como 20:30 de Argentina, la tarea vencía 3 horas antes; en la máquina de desarrollo daba otra cosa | con hora y sin zona se lee como hora de Argentina (`-03:00`). Lo que trae `Z` o desplazamiento no cambia. El navegador manda `toISOString()` (con `Z`), así que la pantalla no cambia; es para llamadas directas a la API |
| `lib/ai-usage.ts` (admin, uso de IA) | agrupaba por `DATE_TRUNC('day', created_at)` y calculaba «hace N días» con `CURRENT_DATE`: día UTC. De 21 a 24 h de Argentina el «Hoy» del admin mostraba el día siguiente y mezclaba los consumos | el día y «hoy» salen de `AT TIME ZONE 'America/Argentina/Buenos_Aires'` |
| `lib/referidos-server.ts` | la nota del plan («2026-12-08 · +30 días por un referido») tomaba el día UTC | `diaIsoAR(ahora)` |

Rojo → verde: el test nuevo de `parseOptionalDate` falla con `TZ=UTC` antes del arreglo y pasa después (el cambio del SQL de admin no tiene test de base de datos: lo cubre la guardia nueva de SQL).

## Guardias nuevas

- `tests/fechas-sin-desfase.test.ts`:
  - ningún archivo usa los métodos de fecha de zona local. Excepción con motivo: `lib/fecha-de-columna.ts` (columna `DATE` que el driver arma en hora local del proceso; LS361);
  - ninguna consulta toma el día UTC (`CURRENT_DATE`, `<instante>::date`, `DATE_TRUNC` sobre una columna sin zona). Excepción con motivo: `lib/diagnostic-report-server.ts` (reporte histórico de un diagnóstico con fecha fija; no es «hoy»).
  Las excepciones que dejan de hacer falta hacen fallar el test.
- `tests/fechas-hoy-con-servidor-utc.test.ts` (10 tests, `TZ=UTC` y las 23:00 de Argentina = 02:00Z): la tarea que vence a las 23:30 sigue disponible a las 23:00 y vence a las 23:31; la que abre a las 00:00 sigue programada; `hoyArgentino`, «faltan N días» (tres variantes), validez de la fecha del examen, «practicó hoy/ayer», lunes de la semana, inicio del día argentino y textos de fecha y hora.

## Para Mauro

- **Fecha sin hora** (`parseOptionalDate('2026-12-15')`) sigue dando medianoche UTC (hay un test de LS272 que lo fija así): como vencimiento sería 21:00 del día anterior en Argentina. La pantalla no manda ese formato. Si la API se usa desde afuera, conviene decidir: medianoche argentina para `opensAt` y fin del día argentino para `dueAt`.
- **`datetime-local`** de «mandar tarea» (`components/share-quiz-dialog.tsx`): lo interpreta el navegador en su zona. Para una docente fuera de Argentina el «23:59» sería el de su zona. Es lo que se espera, pero las pantallas de los alumnos lo muestran en hora de Argentina. Decisión de producto.
- **`lib/diagnostic-report-server.ts`** compara `completed_at::date` (día UTC) con una fecha fija de diagnóstico: un intento de 21 a 24 h de Argentina de ese día quedaría fuera. Es un reporte histórico, así que no se tocó; pasar a `AT TIME ZONE` si se reusa.
- **`diasQueQuedan` de la garantía** (`lib/garantia.ts`) cuenta tramos de 24 horas desde el pago, no días calendario. No es un desfase de zona, pero «le queda 1 día» puede cambiar a la tarde. Si se quiere por calendario, usar `diaEnAR`.
- No hay migraciones ni variables.
