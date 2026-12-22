# Recorrido EQB20 · 22/12 · Laura (curso) y Mónica (particular)

Staging en :3400, entrada por id (`eqb-laura-1`, `eqb-monica-2`). No se llamó a la IA ni se mandaron mails. Capturas en `laura/` y `monica/`. No se commiteó nada.

**Resultado: no hay P0 ni P1. Lo cambiado en EQB20 funciona.** Quedan un «grupos» en «Hoy» de Laura, un aviso de hidratación anterior a esta tanda y detalles P3.

## Verificación

| # | Qué | Sí / No | Captura |
|---|---|---|---|
| 1a | Laura 1280 y 390: Alumnos sin «Importar una lista», con el texto del link y «Copiar el link» (copia `/aula/EQBLA2`) | Sí. El botón dice «Copiar el link»; el de la cabecera, «Copiar link» (P3) | `laura/02-alumnos-curso-*.png`, `laura/03-copiado-*.png` |
| 1b | Mis alumnos, ficha y diálogo de quitar dicen «curso» | Sí: «¿Quitar a Lucas Prueba EQB de tus cursos?», «Quitar de mis cursos» | `laura/04` a `laura/06` |
| 1c | Informe para imprimir dice «curso» y la pestaña «Informe para imprimir» | Sí | `laura/07-imprimir-*.png` |
| 1d | Ningún «grupo» en las pantallas de Laura | **No**: «Hoy» dice «Los últimos 7 días en tus grupos.» (H1) | `laura/08-hoy-*.png` |
| 2a | «Desde» futuro, a todo el curso (Laura 390) y a todos (Mónica 1280) | Sí: «Todavía no la ven: les aparece en Mis tareas el 29/12 a las 09:00.» y «Se abre el martes 29/12 a las 09:00.» | `laura/12-curso-mandada-390.png`, `monica/12-todos-mandada-1280.png` |
| 2b | A un alumno (Mónica 390) | Sí: «Todavía no la ve: …» y «Hola Julieta, … Se abre …». Laura no puede mandar a uno solo (plan Aula, se lo dice) | `monica/12-una-mandada-390.png` |
| 3a | «Hoy» con datos reales | En ninguna aparece el recordatorio general: alguien practicó. La fila del curso de Laura ofrece «Tarea 2», abierta | `*/20-hoy-real-*.png` |
| 3b | Recordatorio con la tarea programada | Sí, **simulando** en el navegador «nadie practicó» con la tarea que devuelve la consulta real: «Se abre el martes 29/12 a las 09:00.». Que excluya las cerradas lo leí en la consulta, no lo probé en pantalla | `*/21-hoy-recordatorio-simulado-*.png` |
| 4 | Revisar con una pregunta editada: dos renglones, sin scroll horizontal | Sí. Barra de **91 px** a 390 y **105 px** a 320 (antes 123). A 320 el contador se parte en dos y los botones no quedan mitad y mitad (P3) | `laura/32-revisar-editada-*.png` |
| 5 | Mónica 390: «Copiar link» no corre la pantalla al cargar | Sí: «Ver link» queda en el mismo lugar. En la carga directa hubo un cuadro de unos 50 ms corrido 56 px, que no se ve a simple vista | `monica/40-*.png`, `monica/41-*.png` |
| 6 | Práctica de invitados, prendida y apagada (Laura) | Sí: sin frase repetida y sin «desactivala» apagada. Dice «curso». Quedó prendida | `laura/50-practica-*-390.png` |
| 7a | axe WCAG 2.1 AA, claro y oscuro, pantallas 1, 2 y 4 | Sí, salvo un caso al pasar el mouse por «Listo» en claro (H4) | `*-oscuro.png` |
| 7b | Consola sin errores ni hidratación | **No**: aviso de hidratación intermitente en «Hoy» y en la ficha (H2) | |

## Hallazgos

### P0 y P1
Ninguno.

### P2

**H1 · Laura lee «grupos» en «Hoy»** (1280 y 390, `laura/08-hoy-1280.png`).
- Ve: «Esta semana · Los últimos 7 días en tus grupos.», y debajo su curso.
- La frena: en el resto de la app es «curso».
- Propuesta: en `components/docente/esta-semana.tsx` pasar `T.detalle` (`lib/textos.ts:448`) por `vocabularioDe`: `Los últimos 7 días en tus cursos.`
- Esfuerzo S. Impacto medio.

**H2 · Aviso de hidratación; el HTML del servidor arma el recordatorio sin dominio** (anterior a EQB20, viene de AT2).
- Ve: en modo desarrollo, «1 Issue». Apareció en dos corridas y no se repitió en las siguientes.
- La frena: el HTML del servidor de «Hoy» trae el WhatsApp de «Recordarles» con `/aula/EQBLA2`, sin dominio (`FilaDeCurso`, `typeof window === 'undefined'`). Si la docente toca antes de que la página termine de cargar, el alumno recibe un link que no abre. Después de cargar, en mis corridas el link quedó completo.
- En la ficha, con movimiento reducido, las barras de temas salen del servidor en 0 y del cliente con su ancho. Se ven bien.
- Propuesta: armar el link con el origen recién después de montar (o recibirlo del servidor); en las barras, el mismo `initial` en servidor y cliente. Sin cambios de texto.
- Esfuerzo S. Impacto medio.

### P3

- **H3 · Dos botones para copiar el mismo link** (Laura, Alumnos): «Copiar link» arriba y «Copiar el link» en la pestaña. Propuesta: dejar en la pestaña solo el texto, `En el plan Aula tus alumnos entran con el link del curso, el de arriba: mandáselo y se anotan con su nombre.` S.
- **H4 · «Listo» en Revisar, al pasar el mouse** (claro): 4,39 a 1, pide 4,5. Propuesta: `hover:bg-accion-hover` en vez del primario al 90 %. S.
- **H5 · Revisar a 320**: «0 de 4 revisadas · 1 editada» ocupa dos líneas. Propuesta: botones en `grid grid-cols-2 gap-2`; debajo de 360 px, contador corto `0 de 4 · 1 editada`. S.
- **H6 · Diálogo de mandar a varios**: al pie dice «Tu alumno entra con su nombre. No necesita cuenta.», también con 24 alumnos. Texto para varios: `Tus alumnos entran con su nombre. No necesitan cuenta.` (`lib/textos.ts`, `COMPARTIR_TAREA.lista.recordatorio`). S.

## 3 cambios de mejor impacto/esfuerzo
1. H1: «cursos» en «Esta semana».
2. H2: que el recordatorio nunca salga sin dominio.
3. H6: el pie del diálogo en plural cuando va a varios.

## Datos que toqué en staging
- Creadas **1902** `eqb-recorrido20 · a todos` (Laura, asignación 1507), **1903** `eqb-recorrido20 · a todos` (Mónica, 1508) y **1904** `eqb-recorrido20 · a una` (Mónica a Julieta, 1511). Las tres abren el 29/12 09:00 y cierran el 5/1 23:59. No las borré.
- 1902 y 1903 se mandaron primero sin «Desde» (abiertas, cierre 29/12) y se volvieron a mandar con las fechas de arriba.
- Curso 1275: práctica de invitados apagada y vuelta a prender.
- En 1892 edité el enunciado sin guardar; la base quedó igual.
