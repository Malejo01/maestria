# LS484 · Consultas en bucle (N+1)

## Método

Barrido con el compilador de TypeScript sobre `app/**` y `lib/**`: todo `sql` escrito dentro de un `for`, `while`, `do`, `map`, `forEach`, `flatMap` o `reduce`. Límite: no ve una consulta escondida en una función que el bucle llama (por ejemplo `await leerAlgo(id)` dentro de un `for`); esas hay que revisarlas a mano.

## Casos

| Archivo:línea | Qué es | Vueltas en un caso real | Decisión |
| --- | --- | --- | --- |
| `lib/reparto-practica-server.ts:350` (`deshacerReparto`) | Lectura: `COUNT(*)` de intentos por práctica | una por práctica del reparto (5 a 10 unidades) | **Arreglado**: una consulta `assignment_id = ANY(${ids}) ... GROUP BY` |
| `app/api/quiz/save-result/route.ts:393` | Escritura: un INSERT por respuesta, juntos en una transacción | 20 por cuestionario de 20 preguntas | Se deja: ya viajan en una sola transacción (un viaje); unirlos en un `unnest` cambia el armado de columnas y el manejo de `ungraded` |
| `lib/a-reforzar-alumno-server.ts:69` | Escritura: INSERT condicional por tema que trae el navegador | pocos (tope por validación), una sola vez | Se deja: cada INSERT mira lo ya insertado |
| `lib/materia-de-ejemplo-server.ts:93,174-231` | Escrituras de la materia de ejemplo | unas 8 alumnas x 2 cuestionarios, una vez por docente | Se deja: el orden crea las claves |
| `lib/reparto-practica-server.ts:119,355-363` | Escrituras de un reparto (una por unidad) y su deshacer | 5 a 10 | Se deja: orden y borrado del reparto si falla |
| `lib/referidos-server.ts:25-29,140-142` | Reintento acotado (5) del código; premio por referido pagado | 1 a 2 | Se deja: condicional y en orden |
| `lib/classrooms-server.ts:14`, `lib/programas-compartidos-server.ts:215` | Reintento acotado (8 y 5) por código o slug repetido | 1 casi siempre | No es N+1: no depende de los datos |
| `lib/embudo-hitos-server.ts:112,116`, `lib/embudo-mails-server.ts:35` | Falsos positivos: el `.map` es sobre el resultado de la consulta | 1 | Sin cambio (el escáner de la guardia ya los descarta) |

## Arreglo

`deshacerReparto` hacía una consulta `COUNT(*)` por práctica. Ahora una sola, con `ANY(${ids})` y `GROUP BY`; las tareas sin intentos no aparecen y cuentan 0. Prueba en `lib/reparto-practica-server.test.ts` («LS484 · cuenta los intentos de todas las tareas en UNA consulta»): tres prácticas, una consulta a `quiz_attempts`, mismo resultado (2 retiradas, 1 cerrada). Las otras 5 pruebas de `deshacerReparto` siguen verdes con el mock ajustado a la forma nueva.

## Guardia

`tests/sql-en-bucle.test.ts`: un `sql` dentro de un bucle falla salvo en la lista con motivo y cantidad exacta por archivo (solo puede achicarse). El escáner trata como bucle solo la función que se repite, no lo que se recorre.

## Propuestas (sin hacer)

- Escrituras de `save-result`: un INSERT con `unnest` por columnas sería un solo statement, pero requiere decidir cómo se manejan `options`/`answer_payload` JSON por fila. Mauro: no cambia el comportamiento, solo el costo; no urgente.
- Revisar a mano las consultas dentro de funciones llamadas desde bucles (la guardia no las ve).
- Sin migraciones ni índices nuevos.
