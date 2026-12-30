# Publicidad y comercialización de enero 2027 (lo decidió Mauro el 29/12, a la tarde)

Esto reemplaza la fecha del 2/1 de [despues-de-l48-2026-12-29.md](despues-de-l48-2026-12-29.md): **los anuncios pagos arrancan el lunes 11/1**, no el 2/1. Lo que tiene que estar listo para esa fecha es la prioridad de enero (N6).

## Decisiones
| # | Decisión | Quién |
|---|---|---|
| **N1** | **Arranque el lunes 11/1** de las dos campañas en Meta: clases particulares de Mauro y MaestrIA para docentes particulares. | Mauro prende |
| **N2** | **Presupuesto: $3.000 + $3.000 por día** ($6.000 diarios). MaestrIA reparte los suyos en 3 conjuntos de $1.000, uno por ángulo (a1, a2, a3). | — |
| **N3** | **MaestrIA no se prende si falta alguno de estos cuatro hitos** (revisión el sábado 9/1; si alguno falla, se espera): **H1** el píxel y el embudo de docentes midiendo en producción; **H2** el recorrido completo en producción, de un docente nuevo que llega del anuncio hasta mandar una tarea, sin errores; **H3** banco suficiente en las materias del anuncio (Matemática de secundaria); **H4** `/profes` y `/profes/a1–a3` con un solo botón y nada que la app no haga. | A (H1, H2, H4), Claude (H3), Mauro (píxel) |
| **N4** | **Autodidactas («Me preparo solo») desde el 18/1** solo si MaestrIA ya se paga la mitad de su anuncio: si los pagos aprobados de MaestrIA del 11/1 al 17/1 llegan a la mitad de lo gastado en Meta para MaestrIA esos días, se suman $3.000 por día para autodidactas. Si queda muy por debajo, se le pregunta a Mauro. Necesita K1–K4 publicados y `/alumnos` (M2). | Claude mide, Mauro decide |
| **N5** | **La regla de los lunes: costo por docente registrado.** A los 7 días, el ángulo más barato recibe más plata y el que pase de **$3.000 por docente registrado** se pausa. Claude lo propone, Mauro lo cambia en Meta. | Claude, Mauro |
| **N6** | **Prioridad de desarrollo en enero: lo que venden los anuncios.** Hasta el 15/1: N3 (H1, H2, H4), K1–K4 y `/alumnos`. **LTI 1.3 para Moodle desde el 18/1.** | A y B |
| **N7** | **Los anuncios los arma Claude en pausa y los prende Mauro.** Cada cambio de presupuesto lo propone Claude y lo confirma Mauro. | Claude, Mauro |
| **N8** | **El instituto del piloto:** Mauro habla con los directivos del 4 al 8/1; el link del portal llega a los alumnos desde el 11/1, para las mesas de febrero. Sin anuncios pagos para alumnos (C16). | Mauro |
| **N9** | **Clases particulares, 4 videos que compiten:** el Reel A Chibi rehecho con fechas de febrero, el Reel B (familia) actualizado, la versión del A sin Chibi y uno de Mauro a cámara (15 s, lo graba él; Claude edita subtítulos y cierre). Meta reparte; a los 7 días quedan los dos mejores. | Claude, Mauro |
| **N10** | **Seguimiento:** informe automático cada lunes (gasto de Meta, embudo por público, pagos y qué cambiar) y aviso al celular si un anuncio gasta sin traer registros. | Claude |

## Calendario
| Cuándo | Qué |
|---|---|
| **29–31/12** | Merges de #601 y #603 (Mauro), migraciones 085, 087, 091, 092 y 093, y `MAESTRIA_COORDINACION_TOTALES_LINK`. Mauro crea el píxel. |
| **2–8/1** | Hitos H1–H4. Claude arma las campañas en pausa y los videos de clases particulares; Mauro sube los videos de MaestrIA a Meta y graba el suyo a cámara. Mauro habla con los directivos del instituto del piloto. |
| **Sábado 9/1** | Revisión de N3. Si falta algo, MaestrIA espera; clases particulares sale igual. |
| **Lunes 11/1** | Mauro prende las dos campañas. El link del portal llega a los alumnos del instituto del piloto. |
| **Lunes 18/1** | Primer informe con la regla N5 y la decisión de N4 (autodidactas). Empieza LTI. |
| **15/2** | Docentes de curso (plan Aula), con `/cursos`. |
| **28/2 y 15/3** | Aviso y fin del piloto del instituto. |

## Para el equipo A
- Sumar a `docs/roadmap.md` una sección «Comercialización y publicidad» con este calendario y los hitos de N3, en la próxima PR de integración.
- H2 se prueba en producción **solo leyendo**: el recorrido lo hace Mauro o Claude con una cuenta real; los agentes lo reproducen en staging.
