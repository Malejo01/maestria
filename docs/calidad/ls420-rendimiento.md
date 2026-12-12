# LS420 · Rendimiento sin migraciones

Se cotejaron las propuestas de `docs/calidad/ls309-rendimiento.md` contra lo que ya entró en `loop4/integracion`:

| Propuesta de LS309 | Estado |
|---|---|
| P1 latido liviano, P2 panel en vivo en paralelo, P4 `GET` de la tarea | Hechas en LS313 (`e5a08c1c`, `07356e2c`). |
| P3 (a) lecturas de `save-result` juntas, (b) `resolverPorAciertos`, P6 «Hoy» | Hechas en LS314 / LS314b (`aa1fde62`, `3fd9e6ff`). El aviso semanal ya recorre los docentes con un grupo de trabajadores en paralelo (`lib/aviso-semanal-server.ts`). |
| P5 campanita liviana, P7 ficha por membresías de un alumno | Hechas en LS315 / LS315b. |
| `leerTemas` sin `json_agg` sin límite | LS320. |
| Exportador a Moodle fuera del bundle | LS346. |
| P8 índice `classroom_assignments (teacher_quiz_id)` | Fuera de alcance: pide un índice. |
| **P3 (d) `laBaseAceptaElTipo` sin caché** | **Hecha acá.** |
| P3 (c) `SELECT id FROM users` de `save-result` («red de seguridad») | No se tocó: es 1 consulta por guardado y cambiarla por un `INSERT … ON CONFLICT` no ahorra ninguna ida y vuelta. |

## Lo que se hizo: `laBaseAceptaElTipo` (válvula de la 042)

`save-result` la llama una vez por cada tipo Moodle distinto de la tarea (`matching`, `gaps`, `ordering`, …) y en cada guardado, y cada llamada leía `pg_constraint`.

| Pedido (`save-result`) | Consultas a `pg_constraint` antes | Después |
|---|---|---|
| tarea con 3 tipos Moodle (emparejar, huecos, ordenar) | 3 por guardado | 1 la primera vez de la instancia; 0 después |
| tarea sin tipos Moodle | 0 | 0 |
| cada guardado siguiente, 1 tipo Moodle | 1 | 0 (con la 042 aplicada) / 1 cada 10 s como máximo (sin ella) |

Cómo: una sola lectura de las definiciones del CHECK responde por todos los tipos y por las llamadas que llegan juntas (comparten la consulta en vuelo). Un «sí» se recuerda para siempre (las migraciones solo amplían el CHECK); un «no», 10 s, por si se aplica la 042 (el mismo recuerdo corto que las demás válvulas). Un error de la base no se recuerda y avisa a Sentry, como antes. La respuesta para cada tipo es la misma que antes.

Tests: `lib/tipos-moodle-server.test.ts` (7) fija las cantidades: 3 tipos juntos = 1 consulta, 3 tipos seguidos = 1, un «sí» no vuelve a consultar, un «no» vuelve a los 10 s, un tipo que la base no acepta no contagia a los demás, sin CHECK acepta todo, error pasajero = false, avisa y no se recuerda. Estaba en rojo (5 casos) antes de la implementación. `app/api/quiz/save-result/route.test.ts` ahora olvida el recuerdo en su `beforeEach`: un test anterior dejaba cacheado un «sí» y el de «sin la 042» dependía de ese orden.

No hubo cambios de cliente, así que no hay medida de bundle.

## Candidatos revisados y no hechos

- **`getViewer()` / `getTeacherViewer()` repetidos en una misma pantalla.** `app/(app)/layout.tsx` y la página los llaman cada uno; un invitado paga el `SELECT users` dos veces. Envolverlos con `React.cache()` ahorraría esa consulta, pero 10 rutas de `app/api/` y 3 páginas los llaman dos veces en el mismo pedido; si en alguna lo segundo depende de algo que cambió entre medio, `cache()` devolvería lo viejo. Hace falta revisar caso por caso: es un ítem aparte.
- **`app/api/teacher/banco/importar`**: guarda las preguntas nuevas de una en una (`guardarEnElBanco`) y corta en el tope del plan; paralelizarlo cambiaría qué se guarda cuando el tope se alcanza.
- **Cliente**: LS346 ya hizo el relevamiento de peso (`canvas-confetti` y `zod` quedaron anotados con su razón); no apareció nada nuevo con una ganancia clara y sin tocar comportamiento.

## Para Mauro
Sin migraciones ni variables. Con la 042 sin aplicar, aplicarla se nota hasta 10 s después en un servidor que ya había consultado (antes, en el guardado siguiente).
