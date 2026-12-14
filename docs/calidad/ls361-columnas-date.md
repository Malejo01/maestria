# LS361 · Columnas DATE sin pasar por la zona

Una columna DATE (`fecha_examen`, `pase_hasta`) no tiene hora ni zona. El driver la entrega como texto o como `Date`: medianoche UTC, o medianoche de la zona del proceso (lo que arma `pg-types` con `new Date(a, m, d)`). Leerla con `new Date(String(x)).toISOString().slice(0, 10)` anda con el servidor en UTC (Vercel) pero corre un día en una máquina con otra zona, por ejemplo la de quien desarrolla en Argentina.

## Helper

`lib/fecha-de-columna.ts` · `fechaDeColumna(valor): string | null` → «AAAA-MM-DD».
- Texto «AAAA-MM-DD» (con o sin hora detrás): se queda con el día que trae.
- `Date` que cae justo en una medianoche UTC: sus partes UTC. Cualquier otro `Date` (medianoche de la zona del proceso): sus partes locales. Los dos casos dan el mismo día en UTC, en Argentina y en Tokio.
- Vacío, basura, número o fecha inválida: `null`.

`fechaComoTexto` de `lib/fichas.ts` queda como alias, así que quienes ya lo usaban no cambian.

## Pasado al helper

| Archivo | Lectura |
|---|---|
| `lib/autodidacta-server.ts` (3 sitios) | `fechaExamen` de la materia personal, de la lista y de la ficha |
| `lib/repaso-server.ts` | días al examen para comprimir el repaso |
| `lib/opiniones-server.ts` | días al examen para decidir si se muestra la encuesta |
| `lib/progreso-compartido-server.ts` | `fechaExamen` del progreso compartido |
| `lib/informe-examenes-server.ts` | fechas de examen del informe |
| `lib/preparacion.ts` | rama `Date` de `leerPreparacion` |
| `lib/fichas.ts` | `fechaComoTexto` |

## Tests

- `lib/fecha-de-columna.test.ts`: corrido en rojo (módulo inexistente) y luego en verde con `TZ=UTC`, `TZ=America/Argentina/Buenos_Aires` y `TZ=Asia/Tokyo` (incluye el `Date` de medianoche UTC y el de medianoche local).
- `tests/columnas-date.test.ts`: guardia de fuente. Ninguna columna `fecha_examen`/`pase_hasta`/`fechaExamen` se lee con `new Date(...)` ni `toISOString()` en `app/`, `lib/` y `components/` (con autotest).
- Los 22 archivos relacionados (autodidacta, fichas, preparacion, opiniones, repaso, progreso compartido, informe de exámenes) pasan con `TZ=UTC` y con `TZ=America/Argentina/Buenos_Aires` (288 tests).

## No se tocó

- `pase_hasta`: se lee con `to_jsonb(...) ->> 'pase_hasta'`, o sea siempre como texto; no pasa por `Date`.
- `lib/embudo-hitos-server.ts` (`semana.slice(0, 10)`): asume texto del driver; dudoso, no se cambió.
- Los `new Date(String(x)).toISOString()` de `creado_el`, `acreditado_el`, etc. son instantes (timestamps), no días.
- `lib/ai-usage.ts` y `lib/diagnostic-report-server.ts`: quedan para Mauro (LS350).
