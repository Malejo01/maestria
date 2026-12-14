# LS441 · Fechas y horas coherentes

## Punto de partida

Ya existía el módulo central: `lib/fecha-ar.ts` (BD4, LS335, LS350, BE6), con `es-AR` y `America/Argentina/Buenos_Aires` fijas. Pero 26 archivos armaban la fecha por su cuenta, con la zona escrita a mano (la mayoría), sin zona (los de «examen» del autodidacta, que leían un día `AAAA-MM-DD` con el mediodía local) o con la hora en 12 h.

## Qué se hizo

- Se ampliaron los helpers de `lib/fecha-ar.ts`: `fechaCortaConCeroAR` («07/12»), `fechaConCeroYAnioAR`, `fechaLargaAR` («7 de diciembre»), `fechaLargaConAnioAR`, `fechaYHoraNumAR`, `horaAR` (24 h, con zona opcional para las etiquetas de tareas), `diaIsoAR`, `fechaCompletaDeDiaAR`, `diaDeSemanaCortoDeDiaAR` y `diaDeSemanaLargoDeDiaAR`. `fechaCortaAR` acepta una zona opcional.
- Los 26 archivos con formatos propios pasaron a usarlos (lista abajo). Cero cambios de comportamiento, salvo los dos de la sección siguiente.
- Guardia nueva `tests/fechas-en-un-solo-lugar.test.ts`, con el compilador de TypeScript: fuera de `lib/fecha-ar.ts` no hay `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat` ni `toLocaleString` con opciones de fecha u hora (`dateStyle`, `day`, `hour`…). Sin excepciones. Los números (`toLocaleString('es-AR')`, LS362) no se tocan.
- Tests en `lib/fecha-ar.test.ts`: una tarea que vence a las 23:30 de Argentina (02:30 UTC del día siguiente) dice 7/12 en todos los formatos; a las 02:59:59 UTC sigue siendo el 7 y a las 03:00 UTC pasa al 8; una zona pedida a propósito se respeta; un día `AAAA-MM-DD` se lee entero. Las fechas llevan la zona explícita, así que dan lo mismo con el proceso en UTC o en cualquier otra zona (la corrida de lo tocado se hizo con `TZ=UTC`).

## Lo que cambia a la vista

1. **Fecha y hora cortas con 24 h.** `toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })` daba «7/12/26, 11:30 p. m.»; el resto de la app usa 24 h («23:30»). Ahora dice «7/12/26, 23:30». Se ve en las tarjetas de tarea del alumno, el reporte del grupo, el buzón de reportes y el último respaldo en `/admin/salud`.
2. **Día de la semana y fecha del plan del autodidacta, y fecha del examen/pase**: antes se armaban con el mediodía de la zona del que mira; ahora salen del día `AAAA-MM-DD` en hora de Argentina. El texto es igual para quien está en Argentina; en el servidor (UTC) y en otra zona ya no hay riesgo de desajuste al hidratar.

## Archivos migrados

Componentes: `compartir-informe`, `buzon-de-reportes`, `classroom-report-parts`, `tarjeta-de-tarea`, `diagnosticos-del-grupo`, `informe-para-imprimir`, `invitar-docente`, `gasto-anuncios`, `alumnos-del-programa`, `estado-del-plan`, `contador-del-plan`, `cambiar-fecha-del-examen`.
Páginas: `teacher/institucion`, `informe/[token]`, `admin/codigos`, `admin/salud`, `autodidacta` (lista y detalle).
Lib: `planes-server`, `distintivo-del-plan`, `autodidacta` (`diaArgentino`, `fechaDeFilaDelPlan`), `avisos/armar`, `avisos-ay`, `avisos-de-reporte`, `titulo-de-borrador`, `etiqueta-de-tarea`.

## Revisado y dejado como está

- `lib/fecha-de-columna.ts`: lee una columna DATE de Postgres; usa partes UTC o locales a propósito (el driver entrega medianoche de la zona del proceso). Cambiarlo a «día de Argentina» lo rompería.
- Los `toISOString().slice(0, 10)` de `lib/*` (autodidacta, topes-por-plan, mail-practico, gasto-ia, etc.) son aritmética de días sobre claves `AAAA-MM-DD` (mediodía UTC o corrimiento de -3 h a mano), no texto que ve alguien. Un caso aparte, sin cambios: `lib/referidos-server.ts:115` escribe la fecha UTC en una nota interna de admin; `lib/observability.ts`, `lib/origen.ts`, `lib/respaldo.ts` usan UTC para nombres/claves. Si se quiere unificar esas claves con `diaIsoAR`, es una tarea aparte (cambia datos guardados).
- «Hace X» sigue con una sola implementación (`haceCuanto`, `lib/alumnos-docente.ts`) sobre `diaEnAR`.

## Para Mauro

- Cambio visible: la fecha y hora de las tarjetas de tarea, el reporte del grupo, el buzón y el respaldo ahora van en 24 h («7/12/26, 23:30»), como el resto de la app.
- Sin migraciones ni variables.
