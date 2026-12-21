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
- **Supresión:** todo conteo de 1 a 4 sale `"<5"`. Un porcentaje se calcula solo con base de 5 o más y con una parte que se pueda mostrar. El promedio de la encuesta sale solo con 3 o más respuestas.
- **Sin la 078:** el TP sale `sin dato (falta la 078)`, nunca 0. El script decide con `to_regclass('public.trabajos_entregados')`, en una lectura `READ ONLY` previa.
- **Producción:** el script usa `resolveDbTarget` con `destructive: true`: sin `--env=staging` pide el id del proyecto o `CONFIRM_PRODUCTION=<id>` antes de leer. No escribe archivos.
- Límite conocido: con `invitados` y `cuentas` por separado, un programa con total de 5 o más y una de las dos partes en `"<5"` deja acotada esa parte. Es lo que pide el encargo (conteos exactos desde 5) y no se agrega supresión complementaria.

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

Entorno staging, con la 078 presente. Programas con materias en la ventana (solo ids y conteos):

| programa | entraron | invitados | cuentas | con_resultado | practicaron | dos_o_mas | tp |
|---|---|---|---|---|---|---|---|
| 134 | <5 | <5 | 0 | 0 | 0 | 0 | 0 |
| 135 | <5 | 0 | <5 | 0 | 0 | 0 | 0 |
| 136 | <5 | <5 | <5 | 0 | 0 | 0 | 0 |
| 138 | 6 | 5 | <5 | <5 | <5 | 0 | 0 |
| 139 | <5 | <5 | 0 | 0 | 0 | 0 | 0 |
| 141 | <5 | 0 | <5 | 0 | 0 | 0 | 0 |

Sin diagnóstico, examen pasado ni respuestas de encuesta en ningún programa. Tiempo: unos 12 s en total desde el comando (arranque de `tsx` y conexión incluidos).
