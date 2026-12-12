# LS290 · Privacidad de los datos de la persona (11/12/2026)

Revisión de lectura del código y del esquema, sin funciones nuevas. Repo público: sin datos reales. Lo que se arregló va marcado; el resto es para Mauro.

## 1. Borrar la cuenta

- **No hay una función de borrar la cuenta**, ni para la persona ni para el docente ni un script de administración. La política (sección 6, derechos ARCO) manda el pedido por mail desde la casilla de la cuenta; para el invitado, por el docente del grupo. Hoy el borrado sería un `DELETE FROM users WHERE id = ...` a mano.
- Ese `DELETE` limpia casi todo: **toda clave que apunta a `users(id)` es `ON DELETE CASCADE` o `SET NULL`** (ninguna en NO ACTION). Lo asegura `tests/privacidad-datos.test.ts` (nuevo): una clave nueva sin acción rompe el test.
- Con CASCADE se van: intentos y respuestas, errores y apuntes (`student_misconceptions`), grupos y membresías, tareas individuales, fichas, rachas, uso de IA (`ai_usage_log`), mails enviados y preferencias, pistas, respuestas reveladas, progreso en vivo, práctica extra, avisos, pagos, usos de descuento, referidos, opiniones, programas y todo lo del docente.
- **Queda a propósito o por descuido (para decidir):**
  - `pagos` y `ai_usage_log` se borran con la persona: si hay una obligación de conservar comprobantes de pago, el CASCADE la rompe. Hay que decidir si los pagos se conservan sin la persona (anonimizados) antes de borrar un docente que pagó.
  - `feedback_reports.user_id` pasa a NULL, pero la `description`, la ruta y el `user_agent` quedan: texto libre que puede traer datos personales.
  - `instituciones.creada_por`, `invitaciones_institucion.creada_por/usada_por`: pasan a NULL, no quedan datos de la persona, solo la fila.
  - Sin clave a `users` (ids como texto, quedan huérfanos con un id opaco, sin nombre): `reparto_practicas.user_ids` (lista de ids de alumnos), `gasto_anuncios.cargado_por`, `hitos_docente.ref`. No identifican a nadie por sí solos.
  - `verification_tokens` guarda el email de quien pidió un código (`codigo:<email>`, `pedido:<email>`, `intento:<email>`) hasta 24 horas, y se limpia solo cuando alguien pide el siguiente código: puede quedar una fila vieja con un email hasta entonces.
  - Los **invitados** nunca se borran: el claim los marca (`claimed_by_user_id`) y la fila `users` queda con su nombre.
  - Fuera de la base: respaldos (`docs/backups.md`) y el historial de Neon conservan lo borrado hasta que rotan; Sentry y Resend tienen sus propios plazos.

## 2. Invitado que crea una cuenta (`/api/student/guest/claim`)

- Mueve: intentos (y sus respuestas), errores y apuntes, racha, membresías (la de la cuenta gana si ya estaba), uso de IA, tareas y diagnósticos individuales.
- **Arreglado:** las listas de «tarea para varios alumnos» (`classroom_assignment_alumnos`, 052) quedaban con el id del invitado: la tarea seguía siendo «de varios» pero la cuenta nueva ya no estaba en la lista y dejaba de verla. Ahora se pasan a la cuenta (o se borran si ya estaba). `lib/destinatario-server.ts`, con test.
- **Queda con el id del invitado** (el invitado puede escribir ahí y el claim no lo mueve): `respuestas_reveladas`, `pistas_en_tareas`, `progreso_en_vivo`, `practicas_extra`, `avisos_lectura`, `avisos_guardados`, `diagnostico_resultados_impresos`. Efectos: el docente no ve en vivo lo viejo de esa persona bajo su cuenta; la pista y la práctica extra del invitado no cuentan para la cuenta (puede volver a pedirlas); y esos datos, con el nombre en `users`, solo se borran borrando al invitado. No se movieron porque tienen claves compuestas por intento y mover mal rompería la corrección fijada; es un ítem aparte. `tests/privacidad-datos.test.ts` clasifica cada tabla: una nueva sin clasificar falla.

## 3. Alumno que sale del grupo o es quitado

- Quitar es **suave**: `classroom_members.status = 'removed'` (con `removed_at`). No se borra nada: intentos, respuestas, errores y dominio siguen en la base, y «Volver a sumar» o entrar de nuevo con el link lo devuelve con su historia.
- Lo que ve el docente: el alumno desaparece de los listados (la mayoría de las consultas del docente filtran `status = 'active'`), pero sus respuestas viejas siguen asociadas al grupo y a las tareas. Es lo correcto para que quitar a alguien no reescriba el historial del docente.
- **El link del informe para la familia** (`informes_compartidos`) de ese alumno: desde LS328b, al quitarlo (de todos sus grupos con esa docente) sus links quedan **revocados** y «Volver a sumar» no los resucita. Antes no se revocaba: el link dejaba de mostrar datos (no hay ficha sin membresía activa) pero revivía al volver a sumar al alumno. Ver `ls328-informe-familia.md`.
- El alumno no tiene «salir del grupo» propio en la API (solo lo quita el docente).

## 4. Sentry y logs

- Ya estaba cubierto por BL2 (`tests/datos-y-logs.test.ts`): `scrubEvent` en servidor, edge y navegador, sin PII por defecto, sin replays; ningún `console.*` imprime respuestas, nombres ni emails. Se revisó de nuevo: las etiquetas (`setTag`) son constantes de la app (endpoint, modelo, uso); solo se manda el `id` del usuario (un UUID).
- **Arreglado:** los errores de Postgres repiten el valor que no cerró («Key (display_name)=(…) already exists», «invalid input syntax for type integer: "…"»); un valor corto no llegaba al corte de las citas largas y salía a Sentry. `redactTexto` ahora lo saca (`lib/sentry-scrub.ts`, con test).
- Pendiente (menor): los mensajes de error de la base fuera de esos dos formatos y las citas de menos de 40 caracteres no se filtran por texto; hoy ningún pedido arma valores de alumnos en sentencias que den ese error.

## 5. Lo que va al modelo

- Ningún prompt lleva nombre ni email: el email solo se usa para decidir si alguien es administrador (`ai-guard`, `extract`, `guide`). La ficha del alumno que llega a la generación es solo lo pedagógico (lista cerrada de `lib/perfil-alumnos.ts`), y la política lo dice.
- Lo que sí llega: lo que escribió el alumno en una respuesta corta o el texto de una pregunta propia, necesarios para corregir o explicar. Con tope de largo desde LS280.

## Para Mauro

1. Definir el procedimiento de supresión (hoy manual): quién lo corre, y qué hacer con `pagos` y con los textos libres de `feedback_reports`. Un script `scripts/` con `--env=staging` primero, si se quiere.
2. Decidir si el claim debe mover también las 7 tablas que quedan con el invitado (ítem aparte, con cuidado por las claves compuestas).
3. ~~Decidir si quitar a un alumno revoca su link de informe.~~ Resuelto en LS328b: lo revoca (queda «para revisar» por Mauro).
