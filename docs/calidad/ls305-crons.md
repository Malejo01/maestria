# LS305 · Revisión de los crons (respaldo, aviso semanal, mails del docente)

Alcance: `app/api/cron/respaldo`, `aviso-semanal`, `mails-docente` y lo que llaman (`lib/respaldo*.ts`, `lib/aviso-semanal*.ts`, `lib/mails-bienvenida-server.ts`, `lib/email/enviar-server.ts`, `lib/email/registro-server.ts`, `lib/gasto-ia-alerta-server.ts`). Solo lectura salvo los dos arreglos de abajo.

## Resumen

| Pregunta | Respuesta |
|---|---|
| Secreto en tiempo constante | Sí: los tres usan `pedidoAutorizado` (`lib/respaldo.ts`), que compara en largo fijo con XOR. Solo el largo se filtra, y no es un secreto. Confirmado. |
| Mail doble si corre dos veces | No. La fila de `mails_enviados` se reserva antes de mandar (UNIQUE `user_id, tipo, clave`) y Resend recibe `Idempotency-Key`. La campanita usa `avisos_guardados` con `ON CONFLICT DO NOTHING`. |
| Horarios | Coinciden con los comentarios: `0 12 * * 1` = lunes 09:00 AR, `0 13 * * *` = 10:00 AR, `30 6 * * *` = 03:30 AR. Argentina no tiene horario de verano, así que no se desfasan. `lunesDe` y `diaArgentino` calculan con -3 h. |
| Base de su entorno | Los tres usan `sql` (`DATABASE_URL` del deploy). Vercel solo corre crons en el deploy de producción. Los mails además exigen `produccionRealParaMails` (deploy de producción y base marcada `production`). El respaldo no miraba el entorno: arreglado (ver abajo). |

## Arreglado (con test en rojo antes)

1. **El respaldo corría en un preview.** Con `BLOB_READ_WRITE_TOKEN`, `RESPALDO_SECRETO` y el secreto en la mano, un deploy de preview (con otra base) escribía `respaldos-json/maestria-<hoy>.json.gz` con `allowOverwrite: true`: pisaba el respaldo de producción del día con datos de otra base, si comparten el Blob store. Ahora, con `VERCEL_ENV` distinto de `production`, responde 403 y no escribe. Fuera de Vercel (dev, e2e contra staging) `VERCEL_ENV` no existe y todo sigue igual. Tests: `app/api/cron/respaldo/route.test.ts`.
2. **Limpiar los viejos tiraba el respaldo ya subido.** Si `list` o `del` fallaban después del `put`, la ruta contestaba 500 aunque el archivo del día estaba guardado. Ahora se avisa a Sentry (`limpiar_viejos`) y se devuelve el respaldo con `borrados: 0`. Test: `lib/respaldo-server.test.ts`.

## Corte a mitad de camino (maxDuration)

- **Respaldo (60 s).** Arma todo en memoria y sube al final: un corte no deja un archivo a medias; el del día anterior sigue. Vercel no reintenta un cron, así que ese día queda sin respaldo y `/admin/salud` muestra el último. Antes se midieron 10 s para 420 KB: con la base creciendo, 60 s es el techo más bajo de los tres (los otros dos tienen 300). Decisión de Mauro: subir `maxDuration` a 300 (no lo toqué).
- **Aviso semanal (300 s).** Recorre docentes en serie, siempre por `created_at`. Si se corta, los de más abajo no reciben nada esa semana (ni campanita ni mail) y los mismos quedan siempre al final. Volver a llamar la ruta retoma sin repetir (idempotente). Hoy el tope de mails es 200 por corrida.
- **Mails del docente (300 s).** Igual: idempotente, y lo no enviado sale al otro día porque la ventana de candidatos es de 2 a 15 días.
- **Mail reservado y cortado.** Si el corte llega entre la reserva y `cerrarEnvio`, la fila queda `enviando`; a los 10 minutos se puede volver a reservar, y Resend deduplica con la misma `Idempotency-Key`. Esa deduplicación dura 24 h (dato de Resend, a confirmar): en el cron diario cae justo en el límite y en el semanal no alcanza. Riesgo chico (hay que cortar justo ahí y que Resend ya haya aceptado el mail), pero no es cero para el semanal.

## Respaldo: dónde queda y quién lo lee

- **Dónde.** Vercel Blob, prefijo `respaldos-json/`, `access: 'private'`. Lo lee quien tenga `BLOB_READ_WRITE_TOKEN` (hoy: el proyecto de Vercel y quien lo haya copiado a su máquina para restaurar). El mismo token sirve para los `db-backups/` cifrados.
- **Datos personales.** Sí: `users` (email, nombre, foto), `classroom_members` (nombre en el grupo), `quiz_answers` (respuestas de los alumnos, incluidos menores), `fichas_alumno`, `student_misconceptions`, `correcciones_ensayo` (texto de los alumnos), `pagos`, `feedback_reports` (`reporter_email`). No lleva `accounts` ni `verification_tokens` (tokens de Google y de ingreso). `informes_compartidos` guarda el hash del token, no el token.
- **Cifrado.** No hay cifrado propio. `docs/backups.md` §7 ya lo dice: es privado pero sin passphrase, a diferencia del `pg_dump` con `gpg`. Lo que cifre el proveedor en reposo no lo controla la app.
- **Retención.** 14 días, sin borrar nunca el más nuevo. El borrado es de Blob (`del`): no hay copia aparte de lo borrado.

## Para decidir (Mauro)

1. **¿Cifrar el respaldo JSON con la passphrase** (como el `pg_dump`)? Costo: restaurar pide la passphrase; si se pierde, no hay recuperación. Beneficio: un token de Blob filtrado ya no entrega nombres, emails y respuestas de menores.
2. **¿14 días son los correctos?** Con datos personales de menores, menos días es menos exposición; más días, más margen para un error que se descubre tarde. Hoy no hay una política escrita.
3. **Tablas que faltaban en el respaldo (LS305b).** Ver la sección de abajo: se sumaron tres; el resto queda para decidir.
4. **`maxDuration` del respaldo en 60 s** (ver arriba): subirlo a 300 es de una línea.
5. **El respaldo y la `CRON_SECRET`.** El respaldo compara contra `RESPALDO_SECRETO`, pero Vercel solo manda `CRON_SECRET`: tienen que valer lo mismo. Si alguna vez difieren, el cron contesta 401 todos los días sin hacer ruido más que en `/admin/salud`. Se podría aceptar cualquiera de los dos o avisar en Sentry; no lo cambié.

## Observaciones menores (sin tocar)

- Sin autenticación, `respaldo` contesta 503 con los nombres de las variables que faltan y los otros dos devuelven `configurado: true/false`. Nada secreto, pero es información de configuración para quien no tiene el secreto.
- `mails-docente`: el contador del tope suma también los mails omitidos (preferencia apagada, sin verificar). Con muchos docentes en ese estado el tope de 200 podría cortar antes de llegar a los que sí reciben. Se ve en `cortadoPorElTope`.
- La alerta de gasto corre en paralelo dentro de `mails-docente`; si el cron se corta, solo se pierde esa alerta del día (la clave es el día evaluado, así que vuelve a salir si se llama de nuevo).

## LS305b · Las tablas del respaldo, una por una

Regla aplicada: se suma solo lo que no agrega un tipo nuevo de dato personal y cuya falta rompe algo al restaurar. `docs/backups.md` decía 27 tablas y la lista tenía 26; ahora son 29. `tests/respaldo-tablas.test.ts` exige que toda tabla con clave a `users(id)` esté en `TABLAS_CRITICAS` o en su lista de «afuera, con motivo».

**Sumadas** (van al final de los grupos que corresponden, madres antes que hijas):

| Tabla | Qué guarda | Datos personales | Por qué entra |
|---|---|---|---|
| `mails_preferencias` | por docente: qué mails acepta y `baja_total_el` | solo `user_id` y banderas | sin ella, un restore vuelve a mandar mails a quien se dio de baja (riesgo legal) |
| `mails_enviados` | por docente: tipo, clave, estado, id de Resend | `user_id` e id de Resend; sin emails | sin ella, un restore reenvía la bienvenida, el semanal y los «tu alumno practicó» |
| `classroom_assignment_alumnos` | destinatarios de una tarea «para varios» | solo ids (`user_id` o `invitation_id`) | sin ella, esas tareas quedan marcadas «para varios» y sin destinatarios: nadie las ve |

**Quedan afuera, con motivo** (las que dicen PENDIENTE son para Mauro):

| Tabla | Qué guarda | Datos personales | ¿Conviene sumarla? |
|---|---|---|---|
| `respuestas_reveladas` | la primera opción elegida por intento de una tarea | ids y respuestas (el mismo tipo que `quiz_answers`) | No: estado de un intento en curso; sin ella se regenera al rendir. |
| `pistas_en_tareas` | qué pistas pidió el alumno por intento | solo ids y hora | No: estado de un intento en curso. |
| `progreso_en_vivo` | por qué pregunta va el alumno, en vivo | ids y su respuesta del momento | No: efímera. |
| `avisos_guardados`, `avisos_lectura` | la campanita y cuándo se vio | ids y textos armados | No: se vuelven a generar. |
| `topic_mastery`, `ai_generation_log` | sin uso hoy | ids | No. |
| `ai_usage_log`, `accounts`, `teacher_program_uploads` | ya estaban afuera a propósito | tokens, registro de IA, archivos | No. |
| `banco_guardadas` | preguntas que el docente guardó en su banco | ninguno (contenido del docente) | **Sí, sugiero sumarla**: perderla es perder trabajo del docente. Falta tu OK por la regla de no sumar sin decidir. |
| `instituciones`, `miembros_institucion`, `invitaciones_institucion` | instituciones, quién es de cuál y hashes de invitaciones | ids y rol | **Sí, sugiero sumarlas juntas**: sin ellas se pierde la coordinación. Las invitaciones (hash, vencen) podrían quedar afuera. |
| `hitos_docente` | hitos del docente con canal, UTM y si aceptó las cookies de Meta | dato de marketing y consentimiento | **Decisión tuya**: sin ella no se recupera el consentimiento (queda en «no», el lado seguro). |
| `opiniones_materia` | puntaje, recomendaría y comentario libre del alumno | texto libre: tipo nuevo | No sin tu OK. |
| `repartos_de_practica`, `reparto_practicas` | el reparto de práctica del docente y los ids de alumnos por práctica | ids | Poco valor: las tareas ya creadas viven en `classroom_assignments`. |
| `programas_compartidos` | programas curados por admin (sin clave a `users`) | ninguno | Contenido de referencia; se carga con sus scripts como `curriculum`. |
| `gasto_anuncios` | gasto de publicidad cargado a mano (sin clave a `users`) | ninguno | Se puede volver a cargar. |

Nota: los tres sumados se restauran con `scripts/restaurar-respaldo.ts` sin cambios (usa `TABLAS_CRITICAS`, reintenta choques y ajusta secuencias por `id`; `mails_preferencias` no tiene `id`). El respaldo anonimizado para staging no necesita tocar nada: no llevan emails ni nombres.

## LS305c · Restaurar un respaldo viejo y el TRUNCATE ... CASCADE

`scripts/restaurar-respaldo.ts` vaciaba `TABLAS_CRITICAS` presentes en el archivo y en el destino (`tablas`), pero con `CASCADE`. Eso arrastra a toda tabla con una clave hacia ellas, **aunque el respaldo no la traiga**: al vaciar `users` se vaciaban `mails_preferencias` y `mails_enviados` (las bajas y el registro de envíos), `respuestas_reveladas`, `opiniones_materia`, `hitos_docente`, etc., y con un respaldo de antes de LS305b no se reponían. Pasaba solo en staging con datos (una base nueva está vacía y no entra en ese camino), pero es justo el riesgo de reenvío que se quería evitar.

Arreglo: el script consulta las claves foráneas, calcula con `hijasAlcanzadasPorCascade` (`lib/respaldo.ts`, con test) qué tablas más alcanzaría el CASCADE, las lista y **no sigue** sin `--vaciar-tambien-las-hijas`. Con un respaldo nuevo (que trae las tres tablas de LS305b) siguen quedando afuera las del cuadro de arriba (p. ej. `respuestas_reveladas`, `opiniones_materia`): el aviso las va a mostrar y habrá que pasar el flag a conciencia, sabiendo que quedan vacías en staging. El script no se puede correr entero en un test; la lógica está en la función pura.

Con LS290: `tests/privacidad-datos.test.ts` (loop4) y `tests/respaldo-tablas.test.ts` leen los `.sql` por separado y clasifican cosas distintas (traspaso del invitado vs respaldo). Comprobado contra loop4 (42 tablas con clave a `users`): ninguna queda sin clasificar en alguno de los dos y no se contradicen en ninguna.
