# LS395 · Respuestas viejas que pisan a las nuevas

Método: se recorrieron los `useEffect` de componentes de cliente, `hooks/` y `lib/use-*` que hacen `fetch`, `pedirJson` o `fetchCompartido` (55) y se miró cuáles dependen de algo que el usuario cambia (filtro, búsqueda, pestaña, id, URL) y si ignoran la respuesta cuando la dependencia ya cambió. Además, las lecturas disparadas desde un manejador (clic, tecla) en las pantallas con filtros.

## Resultado

El patrón ya está resuelto en casi todo el código: **`useCargaInicial`** (`lib/use-carga-inicial.ts`, LS2) entrega a cada carga una función `vigente()` que pasa a `false` al desmontar o al cambiar las dependencias, y los efectos propios usan la misma bandera (`vigente` o `isMounted`, que se apaga en el cleanup). Revisados y correctos, entre otros: Banco, planilla del grupo y de la tarea, ficha del alumno, historial (lista, intento traído y «ver más»), Mis materias y Mis tareas (`use-panel-docente`, filtros por nombre, nivel, modo, fecha y materia), elegir alumnos, traer alumnos, en vivo, reportes del grupo, buzón del admin, pase con código, repasar hoy, práctica extra, temas de tu profe, corregir tipos, resumen de pago, buscador de la barra (una sola lectura en curso) y el selector de currículo del asistente de materias.

Por eso **no armé un hook nuevo**: ya existe y el patrón repetido no es una carencia.

## Corregido

| Dónde | Qué pasaba | Arreglo |
|---|---|---|
| `components/subject-content.tsx` (preguntas que llegan del Banco por `&preguntas=` en la URL) | El efecto pide las preguntas de la URL. Si la URL cambiaba (otras claves, o «reintentar») mientras el primer pedido seguía en camino, la respuesta vieja llegaba después y **se sumaba** a las elegidas y pisaba el aviso de la nueva | La respuesta se ignora si ya se pidió otra huella (`clavesYaCargadas.current !== huella`). No se usó un `vigente` de cleanup porque el efecto vuelve a correr con la misma huella (cambia `sobranDelBanco`, por ejemplo) y cancelaría una respuesta que todavía vale |

Test: `components/subject-content.test.tsx`, «LS395 · si cambian las preguntas pedidas, la respuesta lenta de las anteriores no pisa a la nueva» (dos pedidos; el primero resuelve después; se ve «Del banco: 1» y no «Del banco: 2»). Rojo sin el arreglo, verde con él.

## Revisado y sin cambio

- `aviso-de-reporte.tsx`, `sincroniza-contexto.tsx`, `importar-de-moodle.tsx`, `pestanas-de-tareas.tsx`, `traer-de-examen-viejo.tsx`, `aviso-sesion-vencida.tsx`, `tips-del-alumno.tsx`: sus pedidos no dependen de nada que el usuario cambie (solo al montar) o son escrituras (marcar visto); no hay respuesta vieja que pueda pisar.
- `historial-cliente.tsx:143`: depende de `isLoaded` y `isSignedIn`, no de un filtro; el filtro de materias del historial se aplica en el cliente.
- No se agregó `AbortController`: dejar de pintar la respuesta vieja alcanza y no hay errores de aborto que ocultar; abortar el pedido de red sería un ahorro de ancho de banda, no de corrección.
