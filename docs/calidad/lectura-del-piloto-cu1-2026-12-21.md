# La lectura del piloto (CU1, 21/12/2026)

Herramienta para el día de BT1: por programa compartido, cuántos entraron, cuántos practicaron, cuántos hicieron 2 o más prácticas, cuántos entregaron un TP, cuántos ya pasaron la fecha del examen, y el promedio de la encuesta. Solo lectura. **Esta tanda no la corrió en producción.**

## Qué mide

Por programa (identificado solo por id; se reconoce en `/admin/programas`), en una ventana de 1 a 90 días sobre la fecha de creación de la materia personal:

| Columna | Qué cuenta |
|---|---|
| `entraron` | materias personales creadas desde ese programa |
| `invitados` / `cuentas` | lo mismo, separado por `users.is_guest` |
| `con_resultado` | con al menos un diagnóstico, práctica o simulacro |
| `diagnostico` | con al menos un diagnóstico |
| `practicaron` | con al menos una práctica |
| `dos_o_mas` | con 2 o más prácticas |
| `tp` | con un trabajo práctico entregado (tabla de la 078) |
| `examen_pasado` | con `fecha_examen` anterior a hoy, en la fecha de Argentina |
| `enc_*` | respuestas de la encuesta y promedio, por momento (`segunda_practica`, `post_examen`) |

Cada paso trae también el porcentaje sobre el anterior.

## Garantías

- **Solo lectura:** las tres consultas pasan `esSoloLectura` (se verifica antes de correr) y van en una transacción `READ ONLY`: la base rechazaría una escritura. El test de staging lo prueba.
- **Sin personas:** la consulta no lee nombres, mails, ids de usuario, el texto de la encuesta, ni el nombre del programa o de la carrera. Los tests de `lib/lectura-del-piloto.test.ts` lo exigen sobre el texto de la consulta.
- **Supresión:** todo conteo de 1 a 4 sale `"<5"`. Un porcentaje se calcula solo con base de 5 o más y con una parte que se pueda mostrar.
- **Supresión complementaria:** si `invitados` o `cuentas` queda entre 1 y 4, las dos salen `"<5"`. En `con_resultado`, `diagnostico`, `practicaron`, `dos_o_mas` y `tp`, si la diferencia con `entraron` queda entre 1 y 4, el paso sale `"<5"` y sin porcentaje; el porcentaje de un paso tampoco se calcula si su paso anterior salió suprimido. Así no se deduce un conteo de 1 a 4 restando columnas (tests en `lib/lectura-del-piloto.test.ts`). Efecto: con 6 entraron y 5 con dos prácticas, ese paso sale `"<5"`.
- **Promedio de la encuesta (para revisar con Mauro):** sale con 3 o más respuestas, no con 5. Es una decisión del encargo (`docs/tandas/loop-2026-12-12.md`, promedios «con 3 o más respuestas»), distinta de la supresión de conteos <5. Se dejó en 3; el conteo de respuestas, si es de 1 a 4, igual sale `"<5"`, pero el promedio de 3 o 4 respuestas sí se ve.
- **Sin la 078:** el TP sale `sin dato (falta la 078)`, nunca 0. El script decide con `to_regclass('public.trabajos_entregados')`, en una lectura `READ ONLY` previa.
- **Sin la encuesta (072):** el script decide con `to_regclass('public.opiniones_materia')` en la misma lectura previa; si falta, usa una consulta sin la encuesta y las columnas `enc_*` salen `sin dato (falta la 072)`. `programas_compartidos` (071) es obligatoria: sin ella la consulta falla.
- **Aviso de producción:** si el destino no es staging, antes de imprimir el script muestra una línea: son datos agregados de alumnos reales, no pegarlos en lugares públicos (con `--json` va por stderr).
- **Producción:** el script usa `resolveDbTarget` con `destructive: true`: sin `--env=staging` pide el id del proyecto o `CONFIRM_PRODUCTION=<id>` antes de leer. No escribe archivos.
- Límite conocido: `examen_pasado` y los conteos de la encuesta se suprimen solos (1 a 4), sin complementaria; no se pueden deducir de otra columna.

## Cómo correrlo el día de BT1

```
npx tsx scripts/qa/lectura-del-piloto.ts --env=staging [--dias=14] [--institucion=<id>] [--json]
```

En producción (solo con los links y el OK de Mauro), el mismo comando sin `--env=staging`, con `CONFIRM_PRODUCTION=<id del proyecto>` o escribiendo el id cuando lo pida. Con `--json` imprime solo el JSON. Los comentarios de la encuesta no se leen: eso se hace a mano y parafraseado.

El test contra staging siembra 6 invitados `stg-cu1-` con materia en un programa publicado sin materias, con 6 prácticas, 5 con dos y 2 con diagnóstico, y lo borra al terminar:

```
LECTURA_PILOTO_STAGING=1 npx vitest run tests/lectura-del-piloto-staging.test.ts
```

## Corrida real en staging (`--dias=90`, 21/12/2026)

Entorno staging, con la 078 y la 072 presentes. Programas con materias en la ventana (solo ids y conteos):

| programa | entraron | invitados | cuentas | con_resultado | practicaron | dos_o_mas | tp |
|---|---|---|---|---|---|---|---|
| 134 | <5 | <5 | <5 | <5 | <5 | <5 | <5 |
| 135 | <5 | <5 | <5 | <5 | <5 | <5 | <5 |
| 136 | <5 | <5 | <5 | <5 | <5 | <5 | <5 |
| 138 | 6 | <5 | <5 | <5 | <5 | 0 | 0 |
| 139 | <5 | <5 | <5 | <5 | <5 | <5 | <5 |
| 141 | <5 | <5 | <5 | <5 | <5 | <5 | <5 |

Con la supresión complementaria los ceros de los programas de menos de 5 también salen `"<5"` (con 3 entraron, un 0 deja deducir cuántos faltan).
Sin examen pasado ni respuestas de encuesta en ningún programa. Tiempo: unos 12 s en total desde el comando (arranque de `tsx` y conexión incluidos).
