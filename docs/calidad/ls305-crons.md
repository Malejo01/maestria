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
3. **`TABLAS_CRITICAS` quedó vieja** (26 tablas; `docs/backups.md` dice 27). Faltan tablas que existen: `mails_preferencias` (las bajas: restaurar sin ella puede volver a mandar mails a quien se dio de baja), `mails_enviados` (sin ella, un restore reenvía la bienvenida y el semanal), `classroom_assignment_alumnos` (tareas «para varios» quedarían sin destinatarios), `respuestas_reveladas`, `pistas_en_tareas`, `topic_mastery`, `banco_guardadas`, `programas_compartidos`, `instituciones`, `miembros_institucion`, `invitaciones_institucion`, `hitos_docente`, `opiniones_materia`, `repartos_de_practica`, `reparto_practicas`, `progreso_en_vivo`. Agregarlas es cambiar `lib/respaldo.ts` y `scripts/restaurar-respaldo.ts` (orden de restauración) y sumar datos personales al archivo: no lo hice sin tu OK, sobre todo si se decide cifrar.
4. **`maxDuration` del respaldo en 60 s** (ver arriba): subirlo a 300 es de una línea.
5. **El respaldo y la `CRON_SECRET`.** El respaldo compara contra `RESPALDO_SECRETO`, pero Vercel solo manda `CRON_SECRET`: tienen que valer lo mismo. Si alguna vez difieren, el cron contesta 401 todos los días sin hacer ruido más que en `/admin/salud`. Se podría aceptar cualquiera de los dos o avisar en Sentry; no lo cambié.

## Observaciones menores (sin tocar)

- Sin autenticación, `respaldo` contesta 503 con los nombres de las variables que faltan y los otros dos devuelven `configurado: true/false`. Nada secreto, pero es información de configuración para quien no tiene el secreto.
- `mails-docente`: el contador del tope suma también los mails omitidos (preferencia apagada, sin verificar). Con muchos docentes en ese estado el tope de 200 podría cortar antes de llegar a los que sí reciben. Se ve en `cortadoPorElTope`.
- La alerta de gasto corre en paralelo dentro de `mails-docente`; si el cron se corta, solo se pierde esa alerta del día (la clave es el día evaluado, así que vuelve a salir si se llama de nuevo).
